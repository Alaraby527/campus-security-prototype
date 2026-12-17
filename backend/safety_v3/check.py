import tempfile, os, unittest
from unittest.mock import patch
from io import BytesIO
from PIL import Image,ImageDraw
from fastapi.testclient import TestClient
tmp=tempfile.TemporaryDirectory()
os.environ['SAFETY_DATA']=tmp.name
os.environ['PC_DEMO_ASSETS']=tmp.name
import server as s
import crowd
if crowd._baseline is not None:
    crowd._baseline.close()
    crowd.set_baseline(None)
client=TestClient(s.app)
api='/api/security/'
def post(path,**obj):
    return client.post(api+path,json=obj)
def frame(cam,raw,mode='auto',x=5):
    im=Image.new('RGB',(100,100))
    ImageDraw.Draw(im).rectangle((x,10,50,50),fill='white')
    buf=BytesIO()
    im.save(buf,'JPEG')
    def predict(root,im,fire):
        return [(n,v,b) for n,v,b in raw if (n in ('smoke','fire'))==fire]
    with patch.object(s.vision,'predict',predict):
        return client.post(api+'frames',params=dict(cameraId=cam,mode=mode),
               content=buf.getvalue(),headers={'Content-Type':'image/jpeg'}).raise_for_status().json()
box=[.1,.1,.4,.5]
class Checks(unittest.TestCase):
    def test_multi(self):
        rows=frame('a',[('fire',.65,box),('smoke',.6,box)]+
                   [('person',.8,[i/5,0,i/5+.1,.8]) for i in range(4)])
        self.assertEqual([r['type'] for r in rows['events']],['fire','crowd'])
        self.assertEqual(rows['emergencyNumbers'],['119'])
        self.assertEqual(client.get(rows['evidence']['snapshotUrl']).headers['content-type'],'image/jpeg')
    def test_replay(self):
        boxes=[('fire',.55,box)]
        a=frame('b',boxes)
        self.assertEqual(a['level'],'L2')
        self.assertEqual(frame('b',boxes)['id'],a['id'])
        b=frame('b',boxes,x=8)
        self.assertEqual(b['level'],'L3')
        self.assertEqual(b['supersedes'],a['id'])
        self.assertEqual(client.get(api+'events',params={'since':a['createdAt']}).json()[0]['id'],b['id'])
    def test_zone(self):
        cars=[('car',.8,box),('truck',.6,box)]
        self.assertEqual(frame('street',cars)['events'],[])
        s.cfg['zone']=dict(campusId='c_east',areaName='A',scene='gate',restricted=True,roi=[0,0,.5,1])
        row=frame('zone',cars+[('bus',.9,[.6,0,.9,1])])
        self.assertEqual(row['vehicles'],['汽车'])
        self.assertEqual(row['level'],'L2')
    def test_numbers(self):
        for k,p in [('violence',['110','120']),('fire',['119','120']),('fall',['120'])]:
            r=post('signals',cameraId=k,kind=k,injured=True).json()
            self.assertEqual(r['emergencyNumbers'],p)
            self.assertFalse(r['autoDial'])
            d=post('signals',cameraId=k,kind=k,injured=True,demo=True).json()
            self.assertEqual(d['emergencyNumbers'],[])
    def test_escalation(self):
        r=post('signals',cameraId='E',kind='conflict').json()
        self.assertEqual(r['emergencyDecision'],'VERIFY')
        r=post('signals',cameraId='E',kind='conflict',activeThreat=True).json()
        self.assertTrue(r['directReportRequired'])
        self.assertEqual(r['emergencyNumbers'],['110'])
        r=post('signals',cameraId='E',kind='violence',injured=True,trapped=True).json()
        self.assertEqual(set(r['emergencyNumbers']),{'110','119','120'})
        self.assertEqual(r['deliveryStatus'],'NOT_SENT')
    def test_drill(self):
        r=client.post(api+'examples/rescue').json()
        self.assertEqual(r['previewDecision'],'CALL_NOW')
        self.assertFalse(r['directReportRequired'])
        self.assertFalse(r['contacts'])
        self.assertEqual(len(r['previewNumbers']),3)
    def test_guard(self):
        for t in range(0,1201,60):
            event=s.policy.signal('g','guard_absent',False,t)
            self.assertEqual(event[1],1+t//600)
        self.assertEqual(post('vitals',guardId='test',heartRate=80,spo2=98,alarm=True).json()['level'],'L3')
    def test_invalid(self):
        for raw,code in [(b'broken',422),(s.vision.snapshot(Image.linear_gradient('L').convert('RGB'),[]),503)]:
            self.assertEqual(client.post(api+'frames',content=raw,headers={'Content-Type':'image/jpeg'}).status_code,code)
    def test_speed(self):
        p=dict(cameraId='road',seconds=1,trackId='car1')
        self.assertEqual(post('passage',**p).status_code,422)
        s.cfg['road']=dict(campusId='c_east',areaName='b',scene='gate',calibrated=True,distanceM=10,limitKmh=20)
        self.assertEqual(post('passage',**p).json()['speedKmh'],36)
    def test_clear(self):
        a=post('signals',cameraId='d',kind='collision').json()
        post('events/'+a['id']+'/actions',action='clear',operatorId='1',operatorName='test').raise_for_status()
        self.assertNotEqual(post('signals',cameraId='d',kind='collision').json()['id'],a['id'])
from datetime import datetime
import crowd
class CrowdTests(unittest.TestCase):
    def setUp(self):
        crowd.streams.clear()
        crowd.set_baseline(None)
        self.cfg=dict(s.cfg['demo-dense'])
    def infer(self,t,n,at='2026-12-17T16:30',flow='unknown',digest=None,offset=0):
        boxes=[(i/100,offset,i/100+.008,offset+.1) for i in range(n)]
        return crowd.assess('gate',self.cfg,datetime.fromisoformat(at+'+08:00'),t,
            str(t) if digest is None else digest,boxes,flow=flow)[0]['level']
    def test_peak_boundary(self):
        self.assertEqual(self.infer(0,50),'L1')
        self.assertEqual(self.infer(1,50,'2026-12-17T17:30'),'L2')
        self.assertEqual(self.infer(2,50,'2026-12-17T07:15'),'L1')
    def test_weekend_and_exception(self):
        self.assertEqual(self.infer(0,50,'2026-12-19T16:30'),'L2')
        self.cfg['calendar']={'2026-12-19':True}
        self.assertEqual(self.infer(1,50,'2026-12-19T16:30'),'L1')
    def test_blocked(self):
        self.assertEqual(self.infer(0,5,flow='blocked'),'L3')
    def test_surge(self):
        self.infer(0,12)
        self.assertEqual(self.infer(4,50),'L2')
    def test_moving(self):
        for t in range(5):
            self.assertEqual(self.infer(t,50,offset=t*.12),'L1')
    def test_repeated_photo(self):
        for t in range(15):
            self.assertEqual(self.infer(t,50,digest='same'),'L1')
    def test_stalled(self):
        for t in range(11):
            level=self.infer(t,95)
        self.assertEqual(level,'L3')
        self.assertEqual(self.infer(21,50),'L1')
    def test_camera_limit(self):
        self.cfg['hardLimit']=40
        self.assertEqual(self.infer(0,50),'L3')
    def test_real_clock(self):
        r=client.post(api+'frames',params={'demoAt':'2026-12-17T16:30:00Z'},content=b'abc',headers={'Content-Type':'image/jpeg'})
        self.assertEqual(r.status_code,422)
        self.assertIn('演示',r.json()['detail'])

import baseline as flowbase
import tempfile
from pathlib import Path
AT=datetime.fromisoformat('2026-12-17T16:30:00+08:00')
class BaselineTests(unittest.TestCase):
    def setUp(self):
        crowd.streams.clear()
        self.tmp=Path(tempfile.mkdtemp())/'flow.db'
        self.bl=flowbase.FlowBaseline(self.tmp,min_samples=3)
        crowd.set_baseline(self.bl)
    def tearDown(self):
        crowd.set_baseline(None)
        self.tmp.unlink(missing_ok=True)
    def tearDown(self):
        crowd.set_baseline(None)
        self.bl.close()
    def at_day(self,day):
        return datetime.fromisoformat(f'2026-12-{day:02d}T16:30:00+08:00')
    def test_warming_up(self):
        self.assertIsNone(self.bl.stats('c',AT)['p90'])
        self.assertEqual(self.bl.stats('c',AT)['scope'],'warming')
    def test_quantile(self):
        for day,n in ((3,10),(10,20),(17,30)):
            self.bl.record('c',self.at_day(day),n)
        st=self.bl.stats('c',AT)
        self.assertEqual(st['samples'],3)
        self.assertEqual(st['p50'],20)
        self.assertEqual(st['p90'],30)
        self.assertEqual(st['scope'],'weekday')
    def test_peak_per_slot(self):
        for day in (3,10):
            self.bl.record('c',self.at_day(day),5)
        self.assertTrue(self.bl.record('c',AT,5))
        self.assertFalse(self.bl.record('c',AT,8))
        st=self.bl.stats('c',AT)
        self.assertEqual(st['samples'],3)
        self.assertEqual(st['p90'],8)
    def test_camera_isolated(self):
        self.bl.record('a',AT,5)
        self.assertIsNone(self.bl.stats('b',AT)['p90'])
    def test_slope(self):
        fc=flowbase.forecast([(0,10),(2,14),(4,18)])
        self.assertAlmostEqual(fc['slope'],2.0,places=2)
        self.assertTrue(fc['rising'])
        self.assertEqual(flowbase.eta_to_line(fc,18,28),5)
        self.assertIsNone(flowbase.eta_to_line(fc,18,400))
    def test_flat_not_rising(self):
        fc=flowbase.forecast([(0,10),(2,10),(4,10)])
        self.assertFalse(fc['rising'])
        self.assertIsNone(flowbase.eta_to_line(fc,10,20))
    def test_deviation_raises_l2(self):
        for day in (3,10,17):
            self.bl.record('gate|0',self.at_day(day),5)
        boxes=[(i/100,0,i/100+.008,.1) for i in range(50)]
        info,alert=crowd.assess(('gate',False),dict(s.cfg['demo-dense']),AT,0,'d1',boxes)
        self.assertEqual(info['level'],'L2')
        self.assertIn('历史同时段',info['reason'])
    def test_forecast_marks_early(self):
        cfg=dict(s.cfg['demo-dense'])
        levels=[]
        for t in range(6):
            n=20+t*4
            boxes=[(i/100,t*.12,i/100+.008,t*.12+.1) for i in range(n)]
            levels.append(crowd.assess(('gate',False),cfg,AT,t,str(t),boxes)[0])
        self.assertTrue(any(r.get('forecast') for r in levels))

if __name__=='__main__':
    try:
        unittest.main()
    finally:
        s.db.close()
        tmp.cleanup()
