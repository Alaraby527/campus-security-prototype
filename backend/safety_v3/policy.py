from collections import defaultdict, deque
from vision import vehicles

history=defaultdict(lambda:deque(maxlen=32))
duty={}
def visual(key,mode,boxes,t,digest,limit,restricted,smoke=False,heat=False):
    q=history[key,mode]
    while q and t-q[0][0]>15:
        q.popleft()
    scores={n:max(s for k,s,b in boxes if k==n) for n,_,_ in boxes}
    people=sum(n=='person' for n,s,b in boxes)
    cars=[vehicles[n] for n,s,b in boxes if n in vehicles]
    if not any(row[1]==digest for row in q):
        q.append((t,digest,people,len(cars),scores.get('fire',0)))
    out=[]
    if mode in ('auto','fire'):
        f=scores.get('fire',0)
        s=scores.get('smoke',0)
        repeated=sum(row[4]>=.5 for row in list(q)[-3:])>=2 and f>=.5
        if f or s or smoke or heat:
            urgent=f>=.75 or repeated or (f>=.45 and (s>=.4 or smoke or heat)) or (smoke and heat)
            if s and s<.35:
                smoke_label='弱烟雾线索（仅辅助）'
            else:
                smoke_label='疑似烟雾'
            reason='、'.join(k for k,v in [('疑似明火',f),(smoke_label,s),('烟感报警',smoke),
                    ('温感报警',heat),('多帧出现明火',repeated)] if v)
            out.append(('fire' if f else 'smoke',3 if urgent else 2,reason,['119'] if urgent else []))
    if mode in ('auto','vehicle') and cars and restricted:
        out.append(('vehicle_intrusion',2,'禁行区出现'+ '、'.join(cars)+'，核查通行权限',[]))
    return out,people,cars,scores

def signal(key,kind,injury,t):
    if kind.startswith('guard_'):
        start,last=duty.get((key,kind),(t,t))
        if t-last>90:
            start=t
        duty[key,kind]=(start,t)
        age=int(t-start)
        level=3 if age>=1200 else 2 if age>=600 else 1
        name={'guard_absent':'疑似脱岗','guard_phone':'疑似使用手机','guard_sleep':'疑似睡岗'}[kind]
        return kind,level,f'{name}持续 {age} 秒，请核实排班与现场',[]
    name,level,reason,phones={
        'conflict':('conflict',2,'疑似冲突，立即核查',[]),
        'violence':('conflict',3,'现场报告暴力威胁',['110']),
        'collision':('vehicle_intrusion',3,'现场报告车辆冲撞',['110']),
        'fire':('fire',3,'现场报告火情',['119']),
        'crush':('crowd',3,'现场报告人群挤压险情',['110','120']),
        'fall':('fall',3,'现场报告有人倒地',['120']),
        'sos':('health_risk',3,'手环紧急报警',['110','120'])
    }[kind]
    if injury:
        level=3
        reason+='，有人受伤'
        if kind=='conflict':
            phones.append('110')
        if '120' not in phones:
            phones.append('120')
    return name,level,reason,phones

def route(kind,level,phones,demo):
    guards=kind.startswith('guard_')
    roles=['当班保安'] if guards else []
    if level>=2:
        roles+=['学校安全负责人']
    if level==3:
        roles+=['区域安全负责人']
        if not guards:
            roles+=['校方值班领导']
    if '120' in phones:
        roles+=['校医']
    prompt='立即人工联系 '+'、'.join(phones) if phones else ['','记录观察','立即核查','立即处置'][level]
    decision='CALL_NOW' if phones else 'VERIFY' if level==2 else 'INTERNAL_URGENT' if level==3 else 'LOG'
    services={'110':'公安','119':'消防救援','120':'医疗急救'}
    targets=[dict(number=n,service=services[n]) for n in phones]
    preview='演示 · '+('建议立即联系 '+'、'.join(phones)+'，请勿拨号' if phones else prompt)
    return dict(emergencyDecision='SIMULATION' if demo else decision,
                previewDecision=decision if demo else None,
                directReportRequired=bool(phones) and not demo,
                bypassInternalApproval=bool(phones) and not demo,
                contacts=[dict(t,simulated=demo) for t in targets],deliveryStatus='SIMULATED' if demo else 'NOT_SENT',
                reportTo=roles,emergencyNumbers=[] if demo else phones,
                previewNumbers=phones if demo else [],autoDial=False,
                prompt=preview if demo else prompt)
