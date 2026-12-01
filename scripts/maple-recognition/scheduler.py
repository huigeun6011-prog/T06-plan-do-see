from pathlib import Path
import argparse
import csv

from PIL import Image
import numpy as np

from badge_match import load_badges, rank_badge

parser = argparse.ArgumentParser(description="Replay the 12-row FHD scheduler experiment.")
parser.add_argument("image", type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parents[2]
image = Image.open(args.image).convert("RGB")
if image.size != (1920, 1080):
    parser.error("the prototype expects a 1920 x 1080 screenshot")

def signature(im):
    return np.asarray(im.resize((18,18),Image.Resampling.BILINEAR),dtype=np.float32)
samples=[]
with (root/"public/maple/boss-icons/index.csv").open(encoding="utf-8-sig") as f:
    for row in csv.DictReader(f):
        im=Image.open(root/"public/maple/boss-icons"/row["file"]).convert("RGBA")
        rgb=Image.new("RGBA",im.size,(195,200,204,255))
        rgb.alpha_composite(im)
        for border in [0,1,2,3,4]:
            w,h=im.size
            samples.append((row["name"],signature(rgb.convert("RGB").crop((border,border,w-border,h-border)))))
matrix=np.array([entry[1] for entry in samples])
badges = load_badges(root/"public/maple/difficulty-badges")
actual = []
for i in range(12):
    y=round(290+i*53.45)
    acc={}
    for size in [32,34,36,38]:
        for dx in [-1,0,1]:
            for dy in [-2,0,2]:
                x=1014+dx; cy=y+dy
                pixels=signature(image.crop((x-size//2,cy-size//2,x+size//2,cy+size//2)))
                dist=np.mean((matrix-pixels)**2,axis=(1,2,3))**.5
                for (name,_),score in zip(samples,dist): acc[name]=min(score,acc.get(name,float("inf")))
    ranked=sorted(acc,key=acc.get)
    difficulty=rank_badge(image,1089,y,badges)
    actual.append((ranked[0],difficulty[0][0]))
    print(i+1,*actual[-1],[(level,round(score,1)) for level,score in difficulty[:2]])
print("pairs:",actual)
