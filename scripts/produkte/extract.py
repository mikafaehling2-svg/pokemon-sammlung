import json,re,sys,html
NUM={'ein':1,'einen':1,'eine':1,'zwei':2,'drei':3,'vier':4,'fünf':5,'sechs':6,'sieben':7,'acht':8,'neun':9,'zehn':10,'elf':11,'zwölf':12}
MON={m:i+1 for i,m in enumerate(['januar','februar','märz','april','mai','juni','juli','august','september','oktober','november','dezember'])}
def extract(path,setname,lvl=None):
  d=json.load(open(path))[0]; c=d['content']['rendered']
  c=re.sub(r'<script.*?</script>','',c,flags=re.S)
  toks=re.findall(r'<h([1-6])[^>]*>(.*?)</h\1>|<img[^>]*?data-src="([^"]+)"|<a[^>]*href="([^"]+)"[^>]*>(.*?)</a>|<(p|li)[^>]*>(.*?)</\6>',c,flags=re.S)
  strip=lambda s:html.unescape(re.sub(r'<[^>]+>','',s)).strip()
  prods=[];cur=None
  lvl=lvl or ('3' if any(t[0]=='3' for t in toks) else '2')
  for t in toks:
    if t[0] in ('2','3'):
      h=strip(t[1])
      if t[0]==lvl and not (lvl=='2' and re.search(r'Produktübersicht|Überblick|kaufen\s*-|Karmesin & Purpur\s*-|Mega-Entwicklung -',h)):
        cur={'h':h,'img':None,'p':[],'li':[],'links':[]};prods.append(cur)
      else: cur=None
    elif cur is None: continue
    elif t[2]:
      if not cur['img']: cur['img']=t[2]
    elif t[3]: cur['links'].append(html.unescape(t[3]))
    elif t[5]=='li': cur['li'].append(strip(t[6]))
    elif t[5]=='p':
      s=strip(t[6])
      if s and 'Provision' not in s and not s.startswith('Erscheinungsdatum') and not s.startswith('Beschreibung') and not s.endswith(':'): cur['p'].append(s)
  out=[]
  for p in prods:
    name=re.sub(r'^(?:Pokémon\s+)?[„"]?'+setname+r'[“"]?\s*[-–:]?\s*','',p['h']).strip()
    text=' '.join(p['p']+p['li'])
    m=re.search(r'(\d+|'+'|'.join(NUM)+r')\s+(?:\w+\s+)?Booster(?:packs?|-Packs?)?',text,flags=re.I)
    b=None
    if m:
      v=m.group(1).lower(); b=int(v) if v.isdigit() else NUM.get(v)
    codes=[];amazon=[l for l in p['links'] if 'amzn.to' in l or 'amazon.de' in l]
    for s in p['links']+[text]:
      for mm in re.finditer(r'\b(MEP|SVP)[-_ ]?(?:DE[-_ ])?(\d{2,3})\b',s,flags=re.I):
        cid='%s-%03d'%(mm.group(1).lower(),int(mm.group(2)))
        if cid not in codes: codes.append(cid)
      mm2=re.search(r'-(\d{3})-(\d{3})-([A-Z]{2,4})-',s)
      if mm2 and 'uploads' in s: 
        k=('card',mm2.group(3),int(mm2.group(1)))
        if k not in codes: codes.append(k)
    dm=re.search(r'(\d{1,2})\.\s*('+'|'.join(MON)+r')\s+(20\d\d)',text,flags=re.I)
    date='%s-%02d-%02d'%(dm.group(3),MON[dm.group(2).lower()],int(dm.group(1))) if dm else None
    img=p['img'] or next((l for l in p['links'] if 'wp-content/uploads' in l and re.search(r'\.(jpe?g|png|webp)$',l,re.I) and not re.search(r'-\d{3}-\d{3}-|MEP|SVP|Promo',l,re.I)),None)
    contents='; '.join(p['li']) if p['li'] else (p['p'][0] if p['p'] else '')
    out.append(dict(name=name,boosters=b,promos=codes,date=date,img=img,contents=contents if len(contents)<700 else contents[:contents.rfind(' ',0,690)]+' …',src=d['link'],amazon=amazon))
  return out
if __name__=='__main__':
  print(json.dumps(extract(sys.argv[1],sys.argv[2]),ensure_ascii=False,indent=1))
