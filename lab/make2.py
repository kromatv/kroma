import json,os,shutil,subprocess
from PIL import Image
L='lab/v'; shutil.rmtree(L,True); src=Image.open('/tmp/ic/m/full/joy-ios-all.png').convert('RGB'); gray=src.convert('L').convert('RGB')
def make(v,entries,looks=('any','dark','tinted'),quant=True):
    d=f'{L}/{v}/hello.appiconset'; os.makedirs(d); I=[]
    for idiom,size,scale in entries:
        px=round(float(size)*int(scale[0]))
        for look in looks:
            f=f'{px}{"-tinted" if look=="tinted" else ""}.png'
            if not os.path.exists(f'{d}/{f}'): (gray if look=='tinted' else src).resize((px,px),Image.LANCZOS).save(f'{d}/{f}')
            e=dict(filename=f,idiom=idiom,size=f'{size}x{size}',scale=scale)
            if idiom=='universal': e['platform']='ios'
            if look!='any': e['appearances']=[dict(appearance='luminosity',value=look)]
            I.append(e)
    json.dump(dict(images=I,info=dict(author='xcode',version=1)),open(f'{d}/Contents.json','w'),indent=1)
    if quant: subprocess.run(['node','/tmp/ic/m/quant.mjs',d],check=True)
old=[('iphone','60','2x'),('iphone','60','3x'),('ipad','76','2x'),('ipad','83.5','2x')]
make('old',old); make('old-plain',old,quant=False); make('old-any',old,('any',))
make('uni64',[('universal','64','2x'),('universal','64','3x'),('universal','76','2x'),('universal','83.5','2x')])
for s in('68','72','76','80','83.5','90'): make(f'uni{s}at3',[('universal',s,'3x')])
make('phone68at3',[('iphone','68','3x'),('ipad','83.5','2x')])
make('mix',[('iphone','60','2x'),('iphone','60','3x'),('universal','64','3x'),('universal','68','2x'),('ipad','83.5','2x')])
