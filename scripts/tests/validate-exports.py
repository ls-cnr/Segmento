# Copyright (C) 2026 Luca Sabatucci
# SPDX-License-Identifier: GPL-3.0-or-later
#
# This file is part of Segmento.
# Segmento is free software: you can redistribute it and/or modify it under the
# terms of the GNU General Public License as published by the Free Software
# Foundation, either version 3 of the License, or (at your option) any later version.
# Segmento is distributed WITHOUT ANY WARRANTY; without even the implied warranty
# of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See LICENSE for details.

from pathlib import Path
import json,base64,io,zipfile,xml.etree.ElementTree as ET
from PIL import Image,ImageChops
from pypdf import PdfReader
import pypdfium2 as pdfium

import sys,os,shutil,subprocess
root=Path(sys.argv[1]);dest=root/'decoded';dest.mkdir(exist_ok=True)
checks=[]
def check(case,variant,fn):
 if not (root/'exports/rich-png.json').exists() and not case.startswith('P1-'):return
 try: checks.append(dict(id=case,variant=variant,status='PASS',detail=fn()))
 except Exception as e: checks.append(dict(id=case,variant=variant,status='FAIL',error=str(e)))
def file(key):
 d=json.loads((root/'exports'/(key+'.json')).read_text());b=base64.b64decode(d['base64']);ext=d['name'].rsplit('.',1)[-1];p=dest/(key+'.'+ext);p.write_bytes(b);return p,d
for src in (root/'exports').glob('*.json'):
 file(src.stem)
for ext in ['png','jpg','gif','bmp','tiff','psd']:
 def read(ext=ext):
  p,d=file('rich-'+ext);im=Image.open(p);im.load();assert im.size==(d['w'],d['h'])
  return dict(size=im.size,mode=im.mode,bytes=p.stat().st_size)
 check('EXP-01','decode-'+ext,read)
def svg():
 p,_=file('rich-svg');r=ET.parse(p).getroot();assert r.tag.endswith('svg');assert 'Audit è Ω Ж 😀' in ''.join(r.itertext());return 'XML valido e testo internazionale conservato'
check('EXP-01','decode-svg',svg)
def pdf():
 p,_=file('rich-pdf');r=PdfReader(p,strict=True);assert len(r.pages)==1;return dict(pages=1,text=r.pages[0].extract_text())
check('EXP-01','decode-pdf',pdf)
def international():
 p,_=file('text-pdf');r=PdfReader(p,strict=True);s=r.pages[0].extract_text();assert 'Ω' in s and 'Ж' in s and '😀' in s,f'Testo estratto: {s!r}'
check('EXP-11','unicode-pdf',international)
def eps_text():
 p,_=file('text-eps');s=p.read_text('latin1');assert '(? ? ?)' not in s and '\\350 ? ? ?' not in s,'EPS sostituisce simboli ed emoji con ?';return 'Ispezione stream EPS, rendering indipendente non disponibile'
check('EXP-11','unicode-eps-stream',eps_text)
for ext in ['bmp','tiff','psd']:
 def match(ext=ext):
  a=Image.open(file('rich-png')[0]).convert('RGB');b=Image.open(file('rich-'+ext)[0]).convert('RGB');assert ImageChops.difference(a,b).getbbox() is None;return 'Pixel RGB identici al PNG di riferimento'
 check('EXP-12','raster-match-'+ext,match)
for ext in ['png','tiff','gif','psd']:
 def alpha(ext=ext):
  on=Image.open(file('alpha-'+ext+'-True'.lower())[0]) if False else Image.open(file('alpha-'+ext+'-true')[0])
  off=Image.open(file('alpha-'+ext+'-false')[0]);on.load();off.load();assert on.convert('RGBA').getpixel((0,0))[3]==0;assert off.convert('RGBA').getpixel((0,0))[3]==255
  return 'Angolo trasparente con opzione attiva; opaco con opzione disattiva'
 check('EXP-05','alpha-'+ext,alpha)
def dpi():
 im72=Image.open(file('dpi72')[0]);im144=Image.open(file('dpi144')[0]);assert im144.width==im72.width*2 and im144.height==im72.height*2
 assert abs(im72.info['dpi'][0]-72)<1 and abs(im144.info['dpi'][0]-144)<1
 return dict(size72=im72.size,size144=im144.size,dpi72=im72.info['dpi'],dpi144=im144.info['dpi'])
check('EXP-06','dpi-metadata-e-dimensioni',dpi)
def pages():
 r=PdfReader(file('three-canvases-pdf')[0],strict=True);assert len(r.pages)==3;return dict(pages=3)
check('EXP-08','tre-pagine-pdf',pages)
def notes():
 a=PdfReader(file('notes-pdf-true')[0],strict=True);b=PdfReader(file('notes-pdf-false')[0],strict=True)
 anns=[x.get_object() for x in a.pages[0].get('/Annots',[])];assert any(x.get('/Contents')=='Nota è' for x in anns);assert not b.pages[0].get('/Annots');return 'Annotazione presente solo quando richiesta'
check('EXP-13','annotazioni-pdf',notes)
def psd_layers():
 im=Image.open(file('layers-psd')[0]);im.load();layers=getattr(im,'layers',[]);assert len(layers)==2,f'Layer attesi: 2; layer PSD: {len(layers)}';return dict(layers=len(layers))
check('EXP-13','PSD-conserva-due-layer',psd_layers)
def zip_check():
 z=zipfile.ZipFile(file('multi-zip')[0]);assert z.testzip() is None;assert len(z.namelist())==3
 for n in z.namelist():ET.fromstring(z.read(n))
 return dict(names=z.namelist(),CRC='valid')
check('EXP-14','zip-tre-file',zip_check)
for key in ['rich-pdf','styles-pdf','text-pdf']:
 if not (root/('exports/'+key+'.json')).exists():continue
 try:
  p,_=file(key);d=pdfium.PdfDocument(p);d[0].render(scale=1.5).to_pil().save(dest/(key+'-preview.png'))
 except Exception as e:print('Render failed',key,e)

def p1_pdf():
 p,_=file('p1-unicode-pdf');r=PdfReader(p,strict=True);text=r.pages[0].extract_text()
 assert 'Latino è Ω Ж 😀 € ™' in text,repr(text)
 fonts=[f.get_object() for f in r.pages[0]['/Resources']['/Font'].values()]
 assert any(f.get('/Subtype')=='/Type3' and f.get('/ToUnicode') for f in fonts)
 pdfium.PdfDocument(p)[0].render(scale=2).to_pil().save(dest/'p1-unicode-pdf-preview.png')
 return text
check('P1-F15','Unicode PDF: testo estratto e rendering PDFium',p1_pdf)
def p1_zip():
 z=zipfile.ZipFile(file('p1-unique-zip')[0]);assert z.testzip() is None
 names=z.namelist();assert len(names)==10 and len(set(n.lower() for n in names))==10
 for n in names:ET.fromstring(z.read(n))
 return names
check('P1-F14','ZIP: dieci nomi univoci e CRC validi',p1_zip)
if (root/'exports/p1-unicode-multipage-pdf.json').exists():
 def multipage():
  p,_=file('p1-unicode-multipage-pdf');r=PdfReader(p,strict=True);assert len(r.pages)==2
  texts=[page.extract_text() for page in r.pages];assert '漢 Ω Ж 😀' in texts[0] and 'Seconda Ω Ж 😀' in texts[1],repr(texts)
  for i in range(2):pdfium.PdfDocument(p)[i].render(scale=2).to_pil().save(dest/f'p1-unicode-multipage-{i}.png')
  return texts
 check('P1-F15','PDF multipagina e glifo di sistema',multipage)
gs=os.environ.get('GS') or shutil.which('gs')
for key in ['p1-unicode-eps','p1-unicode-fallback-eps']:
 if gs and (root/('exports/'+key+'.json')).exists():
  def eps(key=key):
   p,_=file(key);image=dest/(key+'-preview.png')
   result=subprocess.run([gs,'-dBATCH','-dNOPAUSE','-dSAFER','-dEPSCrop','-sDEVICE=png16m','-r144','-sOutputFile='+str(image),str(p)],capture_output=True,text=True,timeout=60)
   assert result.returncode==0,result.stderr
   im=Image.open(image);im.load();assert im.size==(1152,1466)
   return dict(interpreter=result.stdout.splitlines()[0],size=im.size)
  check('P1-F15','Rendering Ghostscript: '+key,eps)

if (root/'exports/p2-effects-pdf.json').exists():
 from PIL import ImageStat
 def render_pdf(key):
  p,_=file(key+'-pdf');im=pdfium.PdfDocument(p)[0].render(scale=2).to_pil().convert('RGB');im.save(dest/(key+'-pdf-preview.png'));return im
 def render_eps(key):
  assert gs,'Ghostscript richiesto per la verifica P2 EPS'
  p,_=file(key+'-eps');path=dest/(key+'-eps-preview.png')
  r=subprocess.run([gs,'-dBATCH','-dNOPAUSE','-dSAFER','-dEPSCrop','-sDEVICE=png16m','-r144','-sOutputFile='+str(path),str(p)],capture_output=True,text=True,timeout=60)
  assert r.returncode==0,r.stderr
  return Image.open(path).convert('RGB')
 def compare(key,format,box,tolerance=6):
  ref=Image.open(file(key+'-png')[0]).convert('RGB');actual=render_pdf(key) if format=='pdf' else render_eps(key)
  assert actual.size==ref.size
  mean=ImageStat.Stat(ImageChops.difference(actual,ref).crop(box)).mean
  assert max(mean)<tolerance,dict(meanRGB=mean,tolerance=tolerance)
  return dict(meanAbsoluteRGB=mean,tolerance=tolerance)
 for fmt in ['pdf','eps']:
  check('P2-F17','pattern, blur e sottolineatura: '+fmt,lambda fmt=fmt:compare('p2-effects',fmt,(100,100,620,430)))
  check('P2-F16','ritaglio del testo: '+fmt,lambda fmt=fmt:compare('p2-clip',fmt,(50,50,360,240),8 if fmt=='eps' else 6))
 if (root/'exports/p2-label-pdf.json').exists():check('P2-F18','label linea con stili e sottolineatura',lambda:compare('p2-label','pdf',(200,120,800,540)))
 def shadow_order():
  a=Image.open(file('p2-shadow-drop-png')[0]).convert('RGB');b=Image.open(file('p2-shadow-front-png')[0]).convert('RGB')
  mean=ImageStat.Stat(ImageChops.difference(a,b).crop((160,180,480,330))).mean
  assert max(mean)>20,mean
  return dict(meanDifferenceRGB=mean)
 check('P2-F23','Shadow In Front cambia i pixel della forma',shadow_order)
 for type in ['drop','front']:check('P2-F23','fedeltà PDF ombra '+type,lambda type=type:compare('p2-shadow-'+type,'pdf',(100,100,570,400)))
 def layers(include):
  key='p2-layers-'+str(include).lower();p,_=file(key+'-psd');im=Image.open(p)
  assert len(im.layers)==(3 if include else 2),len(im.layers)
  ref=Image.open(file(key+'-png')[0]).convert('RGBA')
  assert not any(hi for lo,hi in ImageChops.difference(im.convert('RGBA'),ref).getextrema())
  frames=[]
  for n in range(1,len(im.layers)+1):
   im.seek(len(im.layers));im.seek(n);frames.append(im.convert('RGBA').copy())
  names=[x[0]for x in im.layers];blue=frames[names.index('Sopra ?')];red=frames[names.index('Base')]
  assert blue.getpixel((40,50))[3]==0
  assert blue.getpixel((100,100))==(0,0,255,255)
  assert red.getpixel((40,50))==(255,0,0,255)
  assert red.getpixel((100,100))==(255,0,0,255)
  composed=Image.new('RGBA',im.size)
  for frame in reversed(frames):composed=Image.alpha_composite(composed,frame)
  recomposedError=max(hi for lo,hi in ImageChops.difference(composed,ref).getextrema())
  assert recomposedError<=1,dict(recomposedMaxError=recomposedError)
  assert 'Sopra Ω'.encode('utf-16-be') in p.read_bytes()
  for i,frame in enumerate(frames):frame.save(dest/(key+'-layer-'+str(i)+'.png'))
  composed.save(dest/(key+'-recomposed.png'))
  return dict(layers=len(frames),asciiNames=names,unicodeName='Sopra Ω',composite='pixel identical',recomposedMaxError=recomposedError,independentPlanes=True)
 for include in [False,True]:check('P2-F20','piani RGBA, composito, ordine e nomi Unicode: '+str(include),lambda include=include:layers(include))
 def hidden():
  p,_=file('p2-layers-hidden-psd');im=Image.open(p);assert len(im.layers)==2;assert not any(x[0]=='Non stampabile' for x in im.layers);return len(im.layers)
 check('P2-F20','layer nascosti esclusi anche includendo non stampabili',hidden)


if (root/'exports/user-image-svg.json').exists():
 def user_image():
  p,_=file('user-image-svg');svg=ET.parse(p).getroot();ns={'s':'http://www.w3.org/2000/svg'}
  image=svg.find('.//s:image',ns);assert image is not None
  assert [float(image.get(k))for k in ['width','height']]==[85,145]
  im=Image.open(file('user-image-png')[0]).convert('RGB');im.load()
  assert im.getpixel((100,100))==(255,51,0)
  assert im.getpixel((150,100))==(255,255,255)
  assert im.getpixel((150,200))==(0,170,238)
  return dict(box=[85,145],imageIntrinsic=[240,60],pixels='image stretched within original box; transparent quadrant preserved')
 check('USR-F24','dimensioni SVG e pixel PNG dopo Set Image',user_image)
 def user_label_svg():
  p,_=file('user-line-label-svg');svg=ET.parse(p).getroot();ns={'s':'http://www.w3.org/2000/svg'}
  lines=[g for g in svg.findall('.//s:g',ns)if g.get('class')=='obj line'];assert len(lines)==1
  label=lines[0].find('s:g[@class="line-label"]',ns);assert label is not None
  assert [t.text for t in label.findall('.//s:tspan',ns)]==['Freccia','Ancorata']
  return 'Etichetta multilinea contenuta nel gruppo SVG della linea'
 check('USR-F25','ancoraggio strutturale e testo nell’export SVG',user_label_svg)
 def user_label_pdf():
  p,_=file('user-line-label-pdf');pdf=PdfReader(p,strict=True);text=pdf.pages[0].extract_text()
  assert 'Freccia' in text and 'Ancorata' in text,repr(text)
  im=pdfium.PdfDocument(p)[0].render(scale=1).to_pil().convert('RGB');im.save(dest/'user-line-label-pdf-preview.png')
  ref=Image.open(file('user-line-label-png')[0]).convert('RGB')
  assert im.size==ref.size
  from PIL import ImageStat
  mean=ImageStat.Stat(ImageChops.difference(im,ref).crop((40,40,550,350))).mean
  assert max(mean)<6,mean
  return dict(text=text,meanAbsoluteRGB=mean,tolerance=6)
 check('USR-F25','testo PDF e confronto rendering con PNG',user_label_pdf)

if (root/'exports/redesign-hops-leading-svg.json').exists():
 def redesign_svg():
  svg=ET.parse(file('redesign-hops-leading-svg')[0]).getroot();ns={'s':'http://www.w3.org/2000/svg'}
  paths=svg.findall('.//s:path',ns);assert any('Q240.000 170.000 245.000 180.000' in p.get('d','') for p in paths)
  spans=svg.findall('.//s:tspan',ns);assert [s.text for s in spans]==['Interlinea','Doppia']
  assert float(spans[1].get('y'))-float(spans[0].get('y'))==40
  return 'Arco presente e distanza fra baseline 40 pt con font 20 pt'
 check('RD-EXPORT','struttura SVG salti e interlinea',redesign_svg)
 for fmt in ['pdf','eps']:
  def redesign_render(fmt=fmt):
   if fmt=='pdf':
    pdf=PdfReader(file('redesign-hops-leading-pdf')[0],strict=True)
    assert 'Interlinea' in pdf.pages[0].extract_text() and 'Doppia' in pdf.pages[0].extract_text()
   return compare('redesign-hops-leading',fmt,(100,100,1000,1000),6)
  check('RD-EXPORT','render indipendente salti e interlinea '+fmt,redesign_render)

if (root/'exports/self-loop-svg.json').exists():
 def self_loop_svg():
  svg=ET.parse(file('self-loop-svg')[0]).getroot();ns={'s':'http://www.w3.org/2000/svg'}
  line=svg.find('.//s:g[@class="obj line"]',ns);assert line is not None
  path=line.find('.//s:path',ns).get('d');assert 'C' in path and 'NaN' not in path
  return 'Percorso Bézier esterno presente nell’SVG'
 check('RD-SELF-LOOP','struttura SVG collegamento allo stesso componente',self_loop_svg)
 def self_loop_pdf():
  ref=Image.open(file('self-loop-png')[0]).convert('RGB');p,_=file('self-loop-pdf');pdf=PdfReader(p,strict=True)
  assert len(pdf.pages)==1
  im=pdfium.PdfDocument(p)[0].render(scale=ref.width/float(pdf.pages[0].mediabox.width)).to_pil().convert('RGB')
  assert im.size==ref.size
  from PIL import ImageStat
  mean=ImageStat.Stat(ImageChops.difference(im,ref)).mean;assert max(mean)<6,mean
  im.save(dest/'self-loop-pdf-preview.png');return dict(meanAbsoluteRGB=mean,tolerance=6)
 check('RD-SELF-LOOP','render PDF confrontato con PNG',self_loop_pdf)

if (root/'exports/moved-line-label-svg.json').exists():
 def moved_label_svg():
  svg=ET.parse(file('moved-line-label-svg')[0]).getroot();ns={'s':'http://www.w3.org/2000/svg'}
  label=svg.find('.//s:g[@class="obj line"]/s:g[@class="line-label"]',ns);assert label is not None
  assert 'Etichetta spostata' in ''.join(label.itertext());assert label.get('transform','').startswith('translate(')
  return label.get('transform')
 check('RD-LABEL-DRAG','etichetta riposizionata nel gruppo SVG della linea',moved_label_svg)
 def moved_label_pdf():
  ref=Image.open(file('moved-line-label-png')[0]).convert('RGB');p,_=file('moved-line-label-pdf');pdf=PdfReader(p,strict=True)
  assert 'Etichetta spostata' in pdf.pages[0].extract_text()
  im=pdfium.PdfDocument(p)[0].render(scale=ref.width/float(pdf.pages[0].mediabox.width)).to_pil().convert('RGB');assert im.size==ref.size
  from PIL import ImageStat
  mean=ImageStat.Stat(ImageChops.difference(im,ref)).mean;assert max(mean)<6,mean
  im.save(dest/'moved-line-label-pdf-preview.png');return dict(meanAbsoluteRGB=mean,tolerance=6)
 check('RD-LABEL-DRAG','testo PDF e rendering confrontato con PNG',moved_label_pdf)

(root/'decoder-results.json').write_text(json.dumps(checks,indent=2,ensure_ascii=False))
print(json.dumps(checks,indent=2,ensure_ascii=False))
if any(c['status']=='FAIL' for c in checks):sys.exit(1)
