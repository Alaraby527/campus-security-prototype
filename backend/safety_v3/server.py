from pathlib import Path
from datetime import datetime,timezone,timedelta
from threading import RLock
from typing import Literal
from uuid import uuid4
import os,json,sqlite3,time,hashlib
from fastapi import FastAPI,Body,HTTPException,Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response,FileResponse
from pydantic import BaseModel,Field,AwareDatetime,ConfigDict
import vision,policy,crowd,dispatch

here=Path(__file__).resolve().parent
root=Path(os.getenv('PC_DEMO_ASSETS',here.parent))
data=Path(os.getenv('SAFETY_DATA',here/'runs'))
data.mkdir(exist_ok=True,parents=True)
crowd.init_baseline(os.getenv('SAFETY_FLOW_DB') or str(data/'flow.db'))
cfg=json.loads((here/'cameras.json').read_text('utf-8'))
dispatch.load_config(here/'config.yaml')
dispatch.load(here/'guards.json')
db=sqlite3.connect(data/'security.db',check_same_thread=False)
db.executescript("""
CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY, source TEXT, stamp TEXT, body TEXT, image BLOB, closed INTEGER);
CREATE INDEX IF NOT EXISTS recent ON events(source,closed,stamp);
CREATE TABLE IF NOT EXISTS actions(id TEXT, stamp TEXT, body TEXT);
""")
lock=RLock()
state=dict(monitor=None,guard=None,action=None)
app=FastAPI(title='校园安防本机后端 v3')
app.add_middleware(CORSMiddleware,allow_origins=[f'http://{h}:{p}' for h in ('localhost','127.0.0.1')
    for p in (5173,8000,8001,8002,8080)],allow_methods=['GET','POST'],allow_headers=['Content-Type'])
api='/api/security'
def iso(dt):
    return dt.astimezone(timezone.utc).isoformat(timespec='microseconds').replace('+00:00','Z')
def now():
    return datetime.now(timezone.utc)
def camera_info(cam):
    return cfg.get(cam,dict(areaName='位置待核实',campusId='c_east',scene='gate'))

def publish(cam,demo,decision,image=None,**extra):
    kind,level,reason,phones=decision
    c=camera_info(cam)
    source=json.dumps([cam,demo,kind])
    routing=policy.route(kind,level,phones,demo)
    with lock,db:
        dt=now()
        old=db.execute('SELECT body FROM events WHERE source=? AND closed=0 AND stamp>? ORDER BY stamp DESC LIMIT 1',
            (source,iso(dt-timedelta(seconds=60)))).fetchone()
        previous=json.loads(old[0]) if old else None
        if previous and phones:
            prior=previous['previewNumbers'] if demo else previous['emergencyNumbers']
            phones=list(dict.fromkeys(prior+phones))
            routing=policy.route(kind,level,phones,demo)
        if previous and previous['level']>=f'L{level}' and set(phones)<=set(previous['emergencyNumbers']+previous['previewNumbers']):
            return dict(previous,deduplicated=True)
        last=db.execute('SELECT max(stamp) FROM events').fetchone()[0]
        if last and iso(dt)<=last:
            dt=datetime.fromisoformat(last.replace('Z','+00:00'))+timedelta(microseconds=1)
        uid='AI-'+uuid4().hex[:16]
        row=dict(id=uid,createdAt=iso(dt),type=kind,level=f'L{level}',cameraId=cam,
            campusId=c['campusId'],buildingName=c.get('buildingName','待核实'),areaName=c['areaName'],
            scene=c['scene'],floor=c.get('floor','待核实'),buildingId=c.get('buildingId','unknown'),
            demo=demo,triggerReason=('【演示】' if demo else '')+reason+' · '+routing['prompt'],
            summary=f"{c['campusId']} {c['areaName']} {cam} {iso(dt)} {reason}",**routing,**extra)
        row['reportReason']=reason
        if phones:
            row['callBrief']=('【模拟，请勿拨号】' if demo else '')+row['summary']+'。请说明准确地址、入口、伤亡和回拨号码。'
        if kind=='vehicle_speed' and demo and cam=='demo-speed':
            row['clipUrl']=api+'/speed-clip'
        if previous:
            row['supersedes']=previous['id']
            db.execute('UPDATE events SET closed=1 WHERE id=?',(previous['id'],))
        if image:
            row['evidence']={'snapshotUrl':'/evidence/'+uid+'.jpg'}
        if 'clipUrl' in row:
            row['evidence']['clipUrl']=row['clipUrl']
        db.execute('INSERT INTO events VALUES(?,?,?,?,?,0)',(uid,source,iso(dt),json.dumps(row),image))
        return row

@app.get(api+'/events')
def events(since:AwareDatetime|None=None):
    with lock:
        return [json.loads(b) for b, in db.execute('SELECT body FROM events WHERE stamp>? ORDER BY stamp',
            (iso(since) if since else '',))]
@app.get('/evidence/{uid}.jpg')
def evidence(uid:str):
    with lock:
        r=db.execute('SELECT image FROM events WHERE id=?',(uid,)).fetchone()
    if not r or not r[0]:
        raise HTTPException(404)
    return Response(r[0],media_type='image/jpeg')
@app.get(api+'/status')
def status():
    return dict(state,weights={w:(root/'models'/w).is_file() for w in ('best.pt','yolo11s.pt')})

class Action(BaseModel):
    action:Literal['confirm','false_alarm','dispatch','broadcast','clear']
    operatorId:str
    operatorName:str
    note:str|None=None
@app.post(api+'/events/{uid}/actions')
def action(uid:str,a:Action):
    with lock,db:
        r=db.execute('SELECT body FROM events WHERE id=?',(uid,)).fetchone()
        if not r:
            raise HTTPException(404)
        row=json.loads(r[0])
        if a.action in ('clear','false_alarm'):
            db.execute('UPDATE events SET closed=1 WHERE id=?',(uid,))
            crowd.streams.pop((row["cameraId"],row["demo"]),None)
            policy.duty.pop(((row['cameraId'],row['demo']),row['type']),None)
            for key in list(policy.history):
                if key[0]==(row['cameraId'],row['demo']):
                    del policy.history[key]
        stamp=iso(now())
        db.execute('INSERT INTO actions VALUES(?,?,?)',(uid,stamp,a.model_dump_json()))
        state['action']=dict(eventId=uid,at=stamp,**a.model_dump())
    return {'ok':True}

@app.post(api+'/frames')
def frames(mode:Literal['auto','crowd','vehicle','fire']='auto',image:bytes=Body(media_type='image/jpeg'),
           cameraId:str='CAM-UNKNOWN',threshold:int|None=Query(None,ge=1),demo:bool=False,
           smokeAlarm:bool=False,heatAlarm:bool=False,flow:Literal['unknown','slow','blocked','moving']='unknown',
           demoAt:AwareDatetime|None=None):
    if demoAt and not demo:
        raise HTTPException(422,'仅演示模式可以指定时间')
    at=demoAt or now()
    sample_time=time.monotonic()
    if smokeAlarm or heatAlarm:
        mode='auto' if mode!='fire' else mode
    c=camera_info(cameraId)
    roi=c.get('roi')
    im=vision.decode(image)
    boxes=[]
    failures=[]
    people_ok=False
    for fire in (True,False):
        if mode!='auto' and fire!=(mode=='fire'):
            continue
        try:
            raw=vision.predict(root,im,fire)
            people_ok |= not fire
            boxes+=vision.select(raw,None if fire else roi)
        except HTTPException as e:
            failures.append(e.detail)
    if failures and (mode!='auto' or len(failures)==2) and not (smokeAlarm or heatAlarm):
        state['monitor']=dict(camera=cameraId,error=failures,at=iso(now()))
        raise HTTPException(503,failures)
    if mode=='vehicle':
        boxes=[b for b in boxes if b[0] in vision.vehicles]
    if mode=='crowd':
        boxes=[b for b in boxes if b[0]=='person']
    digest=hashlib.sha256(im.tobytes()).hexdigest()
    with lock:
        decisions,n,cars,scores=policy.visual((cameraId,demo),mode,boxes,time.monotonic(),digest,
            threshold or c.get('limit',4),bool(roi and c.get('restricted')),smokeAlarm,heatAlarm)
        context=None
        if people_ok and mode in ('auto','crowd'):
            context,alert=crowd.assess((cameraId,demo),c,at,sample_time,digest,
                [b for k,score,b in boxes if k=='person'],threshold,flow)
            if alert:
                decisions.append(alert)
        count=n if mode=='crowd' else len(boxes)
        state['monitor']=dict(camera=cameraId,count=count,at=iso(now()),demo=demo,errors=failures)
        info=dict(crowdContext=context,count=count,people=n,vehicles=cars,scores=scores,boxes=boxes,errors=failures,
                  restrictedZoneConfigured=bool(roi and c.get('restricted')))
        shot=vision.snapshot(im,boxes) if decisions else None
        conf=round(float(max((s for _,s,_ in boxes),default=0)),3)
        sensors=dict(smoke='triggered' if smokeAlarm else 'offline',
                     temp='high' if heatAlarm else 'offline',manual='offline')
        rows=[]
        for d in decisions:
            extra=dict(info,confidence=conf,count=n if d[0]=='crowd' else len(cars) if d[0]=='vehicle_intrusion' else sum(b[0] in ('fire','smoke') for b in boxes))
            if d[0]=='crowd':
                extra['density']=n
            rows.append(publish(cameraId,demo,d,shot,**extra,sensors=sensors))
        rows.sort(key=lambda r:r['level'],reverse=True)
        result=rows[0] if rows else dict(message='识别不完整，请人工核查' if failures else '未触发规则')
        return {**info,**result,'current':info,'events':rows}

class Source(BaseModel):
    model_config=ConfigDict(extra='forbid',allow_inf_nan=False)
    demo:bool=False
class Vitals(Source):
    guardId:str=Field(min_length=1,max_length=40)
    heartRate:int=Field(gt=0,le=300)
    spo2:float=Field(gt=0,le=100)
    alarm:bool=False
@app.post(api+'/vitals')
def vitals(v:Vitals):
    state['guard']=dict(**v.model_dump(),at=iso(now()))
    if not v.alarm:
        return {'ok':True,'message':'已记录，设备未发出报警'}
    return publish(v.guardId,v.demo,policy.signal(None,'sos',False,0),vitals=v.model_dump())

class Signal(Source):
    cameraId:str=Field(min_length=1)
    kind:Literal['violence','conflict','collision','fire','crush','fall','sos','guard_absent','guard_sleep','guard_phone']
    injured:bool=False
    trapped:bool=False
    activeThreat:bool=False
@app.post(api+'/signals')
def signals(s:Signal):
    with lock:
        if s.kind.startswith('guard_') and s.injured:
            kind,level,reason,phones='health_risk',3,'现场报告保安受伤',['120']
        else:
            kind,level,reason,phones=policy.signal((s.cameraId,s.demo),s.kind,s.injured,time.monotonic())
        if s.trapped:
            reason+='，有人受困'
            phones.append('119')
        if s.activeThreat:
            reason+='，存在现实人身威胁'
            phones.append('110')
        if phones:
            level=3
        return publish(s.cameraId,s.demo,(kind,level,reason,list(dict.fromkeys(phones))))

class Passage(Source):
    cameraId:str
    trackId:str=Field(min_length=1)
    seconds:float=Field(gt=0,le=300)
@app.post(api+'/passage')
def passage(p:Passage):
    c=camera_info(p.cameraId)
    if not c.get('calibrated') or not c.get('distanceM') or not c.get('limitKmh'):
        raise HTTPException(422,'请先实测两线间距并配置限速')
    speed=c['distanceM']*3.6/p.seconds
    meta=dict(speedKmh=round(speed,2),trackId=p.trackId,calibrated=True,elapsedSeconds=p.seconds,
              distanceM=c['distanceM'],limitKmh=c['limitKmh'])
    if speed<=c['limitKmh']:
        return meta
    return publish(p.cameraId,p.demo,('vehicle_speed',2,f'区间估速 {speed:.1f} km/h，请复核',[]),**meta)

@app.get(api+'/speed-clip')
def clip():
    if not (root/'examples/speed.mp4').exists():
        raise HTTPException(404)
    return FileResponse(root/'examples/speed.mp4',media_type='video/mp4')

@app.post(api+'/examples/{name}')
def example(name:Literal['fire','crowd','entrance','dense','offpeak','blocked','vehicle','guard','speed','violence','rescue','crush','injured_fire','periph']):
    if name in ('violence','rescue','crush','injured_fire'):
        return signals(Signal(cameraId='demo-'+name,demo=True,
            kind={'rescue':'collision','injured_fire':'fire'}.get(name,name),
            injured=name in ('rescue','injured_fire'),trapped=name=='rescue'))
    if name=='guard':
        return vitals(Vitals(guardId='demo-guard',heartRate=90,spo2=98,alarm=True,demo=True))
    if name=='speed':
        try:
            from speed_demo import measure
            frame,a,b,speed=measure(root/'examples/speed.mp4',95,300,4)
            shot=vision.snapshot(vision.Image.fromarray(frame[:,:,::-1]),[])
        except Exception:
            raise HTTPException(503,'测速脚本、视频或跟踪结果不可用')
        state['monitor']=dict(camera='demo-speed',count=1,at=iso(now()),demo=True,speedKmh=round(speed,1))
        return publish('demo-speed',True,('vehicle_speed',1,f'假设间距4米，估速 {speed:.1f} km/h，未标定',[]),
                       shot,speedKmh=float(speed),elapsedSeconds=float(b-a),distanceM=4,calibrated=False,limitKmh=15)
    sample={'offpeak':'dense','blocked':'dense','periph':'fire'}.get(name,name)
    path=root/'examples/campus'/(sample+'.png')
    if not path.exists():
        raise HTTPException(404,'缺少样图 '+path.name)
    return frames('auto',path.read_bytes(),'demo-'+name,None,True,
                  flow='blocked' if name=='blocked' else 'unknown',
                  demoAt=datetime.fromisoformat('2026-12-17T'+('11:00' if name=='offpeak' else '16:30')+':00+08:00'))

# ---- 连续行为识别（倒地 / 疑似冲突 / 车辆越界 / 逆行）----
_behavior=None
def behavior_pipeline():
    global _behavior
    if _behavior is None:
        import behavior
        _behavior=behavior.BehaviorPipeline(root)
    return _behavior

_BEHAVIOR_MAP={
    'fall':('fall',3,'图像检测到人员倒地，请立即核查',['120']),
    'conflict':('conflict',2,'图像检测到多人疑似冲突，请人工核验',[]),
    'intrusion':('vehicle_intrusion',2,'图像检测到车辆进入禁行区，核查通行权限',[]),
    'wrong_way':('vehicle_intrusion',2,'图像检测到车辆逆行，核查通行权限',[]),
}
@app.post(api+'/behaviors')
def behaviors(image:bytes=Body(media_type='image/jpeg'),cameraId:str='CAM-UNKNOWN',demo:bool=False):
    c=camera_info(cameraId)
    im=vision.decode(image)
    try:
        raw=vision.predict(root,im,fire=False)
    except HTTPException:
        raw=[]
    boxes=vision.select(raw,None)
    roi=c.get('roi') if c.get('restricted') else None
    allowed=tuple(c['allowedDir']) if isinstance(c.get('allowedDir'),list) and len(c.get('allowedDir'))==2 else None
    res=behavior_pipeline().process_frame(im,boxes,roi=roi,allowed_dir=allowed,t=time.monotonic())
    conf=round(float(max((s for _,s,_ in boxes),default=0)),3)
    rows=[]
    for ev in res['triggered']:
        mapped=_BEHAVIOR_MAP.get(ev['name'])
        if not mapped:
            continue
        kind,level,reason,phones=mapped
        shot=vision.snapshot(im,boxes)
        rows.append(publish(cameraId,demo,(kind,level,reason,phones),shot,confidence=conf))
    state['monitor']=dict(camera=cameraId,at=iso(now()),demo=demo,behavior=res['signals'])
    return dict(signals=res['signals'],events=rows)

# ---- 处置可达性：手环位置上报 + 到场时间与升级评估 ----
class GuardPos(BaseModel):
    id:str
    pos:list[float]=Field(min_length=3,max_length=3)
    name:str|None=None
    campusId:str|None=None

@app.post(api+'/guards/position')
def guard_position(g:GuardPos):
    try:
        return dispatch.update(g.id,g.pos,g.name,g.campusId)
    except ValueError as e:
        raise HTTPException(422,str(e))

@app.get(api+'/guards')
def guard_list():
    return dict(guards=dispatch.guards(),config=dispatch.config())

@app.get(api+'/dispatch')
def dispatch_status(eventId:str):
    with lock:
        row=db.execute('SELECT body FROM events WHERE id=?',(eventId,)).fetchone()
    if not row:
        raise HTTPException(404,'事件不存在')
    body=json.loads(row[0])
    cam=camera_info(body.get('cameraId'))
    target=cam.get('pos') or [0,0,1]
    created=None
    try:
        created=datetime.fromisoformat(body['createdAt'].replace('Z','+00:00'))
    except Exception:
        pass
    res=dispatch.assess(body.get('level','L1'),target,created,body.get('campusId'),
                        acknowledged=bool(body.get('action')))
    if res.get('best'):
        res['assignment']=dispatch.assign(eventId,res['best'],res.get('level'))
    res.update(eventId=eventId,areaName=body.get('areaName'),cameraId=body.get('cameraId'))
    return res

if __name__=='__main__':
    import uvicorn
    uvicorn.run(app,host='127.0.0.1',port=8003)