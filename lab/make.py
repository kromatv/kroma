import json,os,shutil,sys
from PIL import Image
ID={'hello':'joy','plush':'plush','stage':'stage'}; A='packages/app-icons/art'; L='lab'
SIZES=[('iphone','60x60','2x',120),('iphone','60x60','3x',180),('ipad','76x76','2x',152),('ipad','83.5x83.5','2x',167)]
for n,s in ID.items():
    d=f'{L}/flat/{n}.appiconset'; os.makedirs(d,exist_ok=True); im=Image.open(f'/tmp/ic/m/full/{s}-ios-all.png').convert('RGB'); I=[]
    for idiom,size,scale,px in SIZES:
        im.resize((px,px),Image.LANCZOS).save(f'{d}/{px}.png',optimize=True); I.append(dict(filename=f'{px}.png',idiom=idiom,size=size,scale=scale))
    json.dump(dict(images=I,info=dict(author='xcode',version=1)),open(f'{d}/Contents.json','w'))
    t=f'{L}/half/{n}.icon'; shutil.rmtree(t,True); shutil.copytree(f'{A}/{n}/{n}.icon',t); j=json.load(open(t+'/icon.json'))
    for g in j['groups']:
        for y in g['layers']:
            if y['image-name'].endswith('.png'):
                p=f"{t}/Assets/{y['image-name']}"; i=Image.open(p).convert('RGBA'); i.resize((512,512),Image.LANCZOS).save(p,optimize=True); y['position']={'scale':2,'translation-in-points':[0,0]}
    json.dump(j,open(t+'/icon.json','w'),indent=2)
