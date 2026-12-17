from io import BytesIO
from threading import Lock
from PIL import Image, ImageOps, ImageStat, ImageDraw
from fastapi import HTTPException
import numpy as np
import os

models = {}
lock = Lock()
vehicles = {'car':'汽车','truck':'货车','bus':'客车','motorcycle':'摩托车'}

def decode(raw):
    if not 0 < len(raw) <= 8000000:
        raise HTTPException(413,'图片为空或超过 8 MB')
    try:
        with Image.open(BytesIO(raw), formats=['JPEG','PNG']) as im:
            if im.width*im.height > 16000000 or min(im.size)<64:
                raise ValueError()
            rgb = ImageOps.exif_transpose(im).convert('RGB')
    except (OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(422,'图片损坏或尺寸不支持')
    if ImageStat.Stat(rgb.convert('L')).stddev[0] < 4:
        raise HTTPException(422,'画面近乎空白，请检查摄像头')
    return rgb

def predict(root, im, fire):
    path = root/'models'/('best.pt' if fire else 'yolo11s.pt')
    if not path.is_file():
        raise HTTPException(503,'缺少本地权重 '+path.name)
    with lock:
        try:
            if path not in models:
                from ultralytics import YOLO
                models[path] = YOLO(str(path))
            model = models[path]
            names = {i:str(n).lower() for i,n in model.names.items()}
            required = {'fire','smoke'} if fire else {'person',*vehicles}
            if not required.issubset(names.values()):
                raise ValueError('label mismatch')
            r = model.predict(np.asarray(im)[:,:,::-1].copy(), imgsz=960 if fire else 1280,
                              classes=[i for i,n in names.items() if n in required],
                              conf=.25, iou=.55, agnostic_nms=False,
                              device=os.getenv('YOLO_DEVICE','cpu'),verbose=False)[0]
            # A weak small flame can disappear at the base resolution.
            if fire and len(r.boxes) and float(r.boxes.conf.max()) < .45:
                fine = model.predict(np.asarray(im)[:,:,::-1].copy(), imgsz=1280,
                                     conf=.25, iou=.55, device=os.getenv('YOLO_DEVICE','cpu'),
                                     verbose=False)[0]
                if len(fine.boxes) and float(fine.boxes.conf.max()) > float(r.boxes.conf.max()):
                    r = fine
            if not fire and im.width>=1000 and any(int(c)==0 and .25<=float(s)<.45 for c,s in zip(r.boxes.cls,r.boxes.conf)):
                small=im.resize((im.width//2,im.height//2))
                check=model.predict(small,imgsz=1280,classes=[0],conf=.45,
                                    device=os.getenv('YOLO_DEVICE','cpu'),verbose=False)[0]
                extra=[('person',float(s),b) for s,b in zip(check.boxes.conf.tolist(),check.boxes.xyxyn.tolist())
                       if any(int(c)==0 and float(v)<.45 and overlap(b,a)>.5
                              for c,v,a in zip(r.boxes.cls.tolist(),r.boxes.conf.tolist(),r.boxes.xyxyn.tolist()))]
            else:
                extra=[]
            if not fire and sum(int(c)==0 for c in r.boxes.cls)>=10:
                # Cross-check weak person candidates at two full-frame resolutions.
                def people_at(size):
                    det=model.predict(im,imgsz=size,classes=[0],conf=.25,iou=.65,
                                      device=os.getenv('YOLO_DEVICE','cpu'),verbose=False)[0]
                    return list(zip(det.boxes.conf.tolist(),det.boxes.xyxyn.tolist()))
                support=people_at(1664)
                extra=[]
                for score,b in people_at(1920):
                    if score>=.45 or any(overlap(a,b)>.5 for _,a in support):
                        extra.append(('person',score,b))
                return extra+[(names[int(c)],float(s),b) for c,s,b in
                    zip(r.boxes.cls.tolist(), r.boxes.conf.tolist(), r.boxes.xyxyn.tolist()) if int(c)!=0]
            return extra+[(names[int(c)],float(s),b) for c,s,b in
                    zip(r.boxes.cls.tolist(),r.boxes.conf.tolist(),r.boxes.xyxyn.tolist())]
        except Exception as e:
            raise HTTPException(503,'模型加载或推理失败，请检查依赖、设备和类别 '+path.name+' '+type(e).__name__)

def overlap(a,b):
    x,y,r,d=a
    l,t,u,v=b
    inter=max(0,min(r,u)-max(x,l))*max(0,min(d,v)-max(y,t))
    return inter/max(1e-9,(r-x)*(d-y)+(u-l)*(v-t)-inter)

def select(raw,roi):
    dense=sum(n=="person" and s>=.45 for n,s,_ in raw)>=10
    out=[]
    for label,score,box in sorted(raw,key=lambda x:-x[1]):
        # Keep weak smoke only as supporting evidence directly above a strong flame.
        supported = label=='smoke' and any(k=='fire' and v>=.55 and
            box[0]<= (a[0]+a[2])/2 <= box[2] and box[1]<a[1]<=box[3] for k,v,a in raw)
        if score < ((.25 if dense else .45) if label=='person' else .25 if supported else .35):
            continue
        x,y,r,d=box
        if roi:
            l,t,u,v=roi
            if not (l<=(x+r)/2<=u and t<=d<=v):
                continue
        if any((label==n or label in vehicles and n in vehicles) and
               overlap(box,b)>.65 for n,s,b in out):
            continue
        out.append((label,score,box))
    return out

def snapshot(im,boxes):
    image=im.copy()
    draw=ImageDraw.Draw(image)
    from PIL import ImageFont
    font=ImageFont.load_default(size=max(14,im.width//90))
    for i,(label,s,(x,y,r,d)) in enumerate(boxes,1):
        rect=(x*im.width,y*im.height,r*im.width,d*im.height)
        color={'fire':'#ff4938','smoke':'#ffbe38','person':'#2cedaa'}.get(label,'#3fbaff')
        if label=='person' and len(boxes)>=20:
            cx,cy=(rect[0]+rect[2])/2,rect[1]+min(18,(rect[3]-rect[1])*.12)
            draw.ellipse((cx-6,cy-6,cx+6,cy+6),fill=color,outline='black',width=2)
            continue
        draw.rectangle(rect,outline=color,width=3)
        draw.text((rect[0],max(0,rect[1]-23)),font=font,text=f'{i} {label} {s:.0%}',fill='white',stroke_width=1,stroke_fill='black')
    buf=BytesIO()
    image.save(buf,'JPEG',quality=88)
    return buf.getvalue()
