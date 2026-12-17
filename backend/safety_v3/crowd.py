from datetime import timezone,timedelta
from collections import deque
from vision import overlap
import baseline as flowbase
import atexit

streams={}
_baseline=None

def init_baseline(path,**kw):
    global _baseline
    _baseline=flowbase.FlowBaseline(path,**kw)
    atexit.register(_baseline.close)
    return _baseline

def set_baseline(obj):
    global _baseline
    _baseline=obj
def period(config,at):
    local=at.astimezone(timezone(timedelta(hours=8)))
    day=local.date().isoformat()
    regular=local.weekday() in config.get('schoolDays',[0,1,2,3,4])
    active=config.get('calendar',{}).get(day,regular)
    if active:
        for item in config.get('peaks',[]):
            if item['start']<=local.strftime('%H:%M')<item['end']:
                return item['name'],item['limit']
    return '常规时段',None

def stationary(previous,current):
    # Unique high-overlap matches across spaced samples, not tracking identities.
    if not previous or not current:
        return False
    remaining=list(previous)
    for box in current:
        if not remaining:
            break
        best=max(remaining,key=lambda b:overlap(box,b))
        if overlap(box,best)>=.70:
            remaining.remove(best)
    return len(previous)-len(remaining)>=.75*max(len(previous),len(current))

def assess(key,c,at,t,digest,boxes,override=None,flow='unknown'):
    phase,peak=period(c,at)
    base=c.get('limit',4)
    limit=override or peak or base
    n=len(boxes)
    context=(phase,limit)
    q=streams.setdefault(key,deque(maxlen=40))
    if q and (t-q[-1][0]>5 or t<q[-1][0] or q[-1][1]!=context):
        q.clear()
    while q and t-q[0][0]>20:
        q.popleft()
    if not any(r[2]==digest for r in q) and (not q or t-q[-1][0]>=.5):
        q.append((t,context,digest,boxes))
    recent=[r for r in q if 3<=t-r[0]<=10]
    growth=n-len(recent[0][3]) if recent else None
    surge=growth is not None and growth>=max(4,.4*limit) and n>=.8*limit
    dense=n>=base
    slow=bool(dense and recent and len(q)>=3 and stationary(recent[0][3],boxes)
              and stationary(q[-2][3],boxes))
    duration=0
    for stamp,_,_,b in reversed(q):
        if len(b)<limit or n<limit:
            break
        duration=q[-1][0]-stamp
    hist=[(r[0],len(r[3])) for r in q if t-r[0]<=12]
    fc=flowbase.forecast(hist)
    if fc:
        fc['eta_s']=flowbase.eta_to_line(fc,n,limit)
    base=None
    if _baseline is not None:
        cam=f'{key[0]}|{int(bool(key[1]))}'
        base=_baseline.stats(cam,at)
        _baseline.record(cam,at,n,digest)
    if flow=='blocked':
        level,why=3,'现场报告通道堵塞，立即组织分流'
    elif n>=c.get('hardLimit',float('inf')):
        level,why=3,'达到现场设置的紧急人数线，立即分流'
    elif duration>=10 and n>=1.5*limit and slow:
        level,why=3,'持续超限且人群移动较少，立即组织分流'
    elif slow or (dense and flow=='slow'):
        level,why=2,'人员移动较少，请核查是否滞留'
    elif surge:
        level,why=2,'短时间人数明显增加，核查通道'
    elif base and base.get('p90') is not None and n>=1.3*base['p90'] and n-base['p90']>=4:
        level,why=2,f'明显高于该点位历史同时段 P90 {base["p90"]} 人，核实是否异常聚集'
    elif fc and fc.get('eta_s') is not None and n<limit:
        level,why=2,f'预计 {int(fc["eta_s"])} 秒后达到提醒线，提前核查通道'
    elif n>=limit:
        level,why=2,'达到当前时段提醒线，请核查'
    elif dense and peak:
        level,why=1,'处于预计高峰，记录观察，持续关注通行'
    else:
        level,why=0,'未触发人群预警'
    info=dict(period=phase,localTime=at.astimezone(timezone(timedelta(hours=8))).isoformat(),
              limit=limit,count=n,growth=growth,lowMotion=slow,flowSignal=flow,
              overLimitSeconds=round(duration,1),samples=len(q),reason=why,
              baseline=base,forecast=fc,
              level=f'L{level}' if level else None)
    return info,('crowd',level,f'{phase}，约 {n} 人，提醒线 {limit} 人，{why}',[]) if level else None
