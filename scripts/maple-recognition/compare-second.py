import argparse
from pathlib import Path

from PIL import Image
import numpy as np
from scipy.ndimage import sobel, gaussian_filter

parser = argparse.ArgumentParser(description="Compare slot shapes from the two original FHD sequence captures.")
parser.add_argument("first_image", type=Path)
parser.add_argument("second_image", type=Path)
args = parser.parse_args()
weights=np.array([.299,.587,.114])

def read(path):
    image = Image.open(path).convert("RGB")
    if image.size != (1920, 1080):
        parser.error("both images must be 1920 x 1080 screenshots")
    pixels = np.array(image, dtype=np.float32)
    slots={}
    for row,y in enumerate([177,302,427,552,677],1):
        for subrow in [0,1]:
            cy=y+55*subrow
            for col in range(1,16):
                x=round(630+(col-1)*54.88)
                crop=pixels[cy-22:cy+22,x-22:x+22]
                inner=crop[5:-5,5:-5]
                gray=inner@weights
                strength=np.sqrt(np.mean(sobel(gray,axis=0)**2+sobel(gray,axis=1)**2)/2)
                color=np.mean(np.ptp(inner,axis=2))
                slots[row,subrow,col]=(crop,strength,color)
    return slots
old=read(args.first_image)
new=read(args.second_image)
labels={(1,7):"previous blue hunting bottle",(1,9):"EXP badge",(2,7):"shining_red",(2,8):"union",(2,9):"extreme_blue",(2,10):"sayram",(2,11):"honor",(3,8):"legend",(3,13):"collector",(5,1):"bungeoppang",(5,2):"mashur"}
for c in range(1,6): labels[(1,c)]=f"previous shared #{c}"
known_old={label: old[(row,0,col)][0] for (row,col),label in labels.items()}
known_old.update({"VIP (current red)":new[(2,0,6)][0],"MVP (current pink)":new[(5,0,1)][0]})
def normalize(p):
    v=p.ravel()
    v=v-v.mean()
    return v/max(np.linalg.norm(v),1e-6)
def signature(crop,edge):
    gray=gaussian_filter(crop@weights,.75)
    if not edge:
        return gray
    return np.stack([sobel(gray,axis=0),sobel(gray,axis=1)],axis=2)
def compare(crop):
    rank={}
    for edge in [False,True]:
        q=normalize(signature(crop,edge)[4:40,4:40])
        for label,reference in known_old.items():
            ref=signature(reference,edge)
            score=max(q@normalize(ref[4+dy:40+dy,4+dx:40+dx]) for dx in range(-3,4) for dy in range(-3,4))
            rank[label]=rank.get(label,0)+float(score)/2
    return [(label,round(score,2)) for label,score in sorted(rank.items(),key=lambda pair:pair[1],reverse=True)[:3]]
present=[(k,s,c) for k,(_,s,c) in new.items() if s>15]
print("present",len(present),"empty",len(new)-len(present))
for k,s,c in present:
    print(k,round(s,1),round(c,1),compare(new[k][0]) if c<28 and k[1]==0 and s<120 else "")
