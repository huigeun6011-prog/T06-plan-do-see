import argparse
from pathlib import Path

from PIL import Image
import numpy as np
from numpy.lib.stride_tricks import sliding_window_view

parser = argparse.ArgumentParser(description="Rank buff references for an annotated FHD sequence capture.")
parser.add_argument("image", type=Path)
parser.add_argument("--capture", choices=["first", "second"], default="second")
args = parser.parse_args()
image = Image.open(args.image).convert("RGB")
if image.size != (1920, 1080):
    parser.error("the prototype expects a 1920 x 1080 screenshot")
a = np.array(image, dtype=np.float32)
asset_folder = Path(__file__).resolve().parents[2] / "public/maple/doping-icons"
if args.capture == "first":
    counts = [13, 11, 13, 5, 3]
    gray_slots = {(1, c) for c in (6, 8, 10, 11, 12, 13)} | {(2, 6), (3, 6), (5, 3)}
else:
    counts = [13, 11, 14, 5, 3]
    gray_slots = {(1, c) for c in (6, 10, 11, 12, 13)} | {(2, c) for c in range(8, 12)} | {(3, c) for c in range(9, 15)}
slots=[]
for i,y in enumerate([176,301,426,551,676],1):
    for c in range(1, counts[i - 1] + 1):
        x=round(630+(c-1)*54.88)
        slots.append(((i,c),a[y-24:y+24,x-24:x+24]))
results={k:{} for k,_ in slots}
for p in asset_folder.glob("*.png"):
    if p.name.startswith("_"): continue
    im=Image.open(p).convert("RGBA")
    im=im.crop(im.getbbox())
    name=p.stem.split("_")[:2]
    name="_".join(name if name[0] in ["extreme","shining"] else name[:1])
    for factor in [1,1.125,1.25,1.375,1.5,1.625]:
        w,h=[round(d*factor) for d in im.size]
        if max(w,h)>45: continue
        tpl=np.asarray(im.resize((w,h),Image.Resampling.BILINEAR),dtype=np.float32)
        ys,xs=np.where(tpl[:,:,3]>210)
        if len(ys)<40: continue
        target=tpl[ys,xs,:3]
        for k,slot in slots:
            views=sliding_window_view(slot,(h,w),axis=(0,1))
            y0,x0=views.shape[0]//2,views.shape[1]//2
            views=views[max(0,y0-6):y0+7,max(0,x0-6):x0+7]
            sample=views[:,:,:,ys,xs].transpose(0,1,3,2)
            if k in gray_slots:
                weight=np.array([.299,.587,.114],dtype=np.float32)
                t=target@weight
                t=t-t.mean()
                q=sample@weight
                q=q-q.mean(axis=-1,keepdims=True)
                score=(q@t)/(np.linalg.norm(q,axis=-1)*np.linalg.norm(t)+1e-6)
            else:
                score=1-np.mean((sample-target)**2,axis=(-1,-2))**.5/255
            results[k][name]=max(results[k].get(name,0),float(score.max()))
for k, scores in results.items():
    vals=sorted(scores.items(),key=lambda pair: pair[1],reverse=True)[:3]
    print(k,"gray" if k in gray_slots else "    ", [(n,round(v,2)) for n,v in vals])
