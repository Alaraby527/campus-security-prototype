from pathlib import Path
import os,json
from PIL import Image,ImageEnhance
from io import BytesIO
import vision
here=Path(__file__).resolve().parent
root=Path(os.getenv('PC_DEMO_ASSETS',here.parent))
records=[]
for name,target in dict(fire=0,crowd=6,entrance=4,vehicle=6).items():
    im=Image.open(root/'examples/campus'/(name+'.png')).convert('RGB')
    buf=BytesIO()
    im.save(buf,'JPEG',quality=45)
    for case,pic in [('original',im),('jpeg45',Image.open(buf)),('dark',ImageEnhance.Brightness(im).enhance(.65)),('half',im.resize((im.width//2,im.height//2)))]:
        labels=vision.select(vision.predict(root,pic,True),None)+vision.select(vision.predict(root,pic,False),None)
        count=sum(k=='person' for k,s,b in labels)
        fire=any(k=='fire' for k,s,b in labels)
        cars=sum(k in vision.vehicles for k,s,b in labels)
        records.append(dict(name=name,case=case,people=count,exact=count==target,fire=fire,fireOK=fire==(name in ('fire','crowd')),vehicles=cars,vehicleOK=bool(cars)==(name=='vehicle'),smoke=any(k=='smoke' for k,s,b in labels)))
        print(name,case,count,fire,cars,records[-1]['smoke'],flush=True)
(here/'review').mkdir(exist_ok=True)
(here/'review'/'benchmark.json').write_text(json.dumps(records,indent=2))
