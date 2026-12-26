import json,re,glob,sys,urllib.request,subprocess
sys.path.insert(0,'/tmp/pzs'); from extract import extract
R='/home/user/pokemon-sammlung/public/data/'
sets={s['id']:s for s in json.load(open(R+'sets.json'))}
abbr2set={}
for s in sets.values():
  if s.get('abbr'): abbr2set.setdefault(s['abbr'].upper(),s['id'])
de2en={}
for f in glob.glob(R+'cards/*.json'):
  for c in json.load(open(f)):
    if c.get('en'): de2en.setdefault(c['name'].lower(),c['en'])
def norm(s): return re.sub(r'[^a-z0-9]','',s.lower().replace('é','e'))
PS={k:json.load(open(R+'cards/%s.json'%k)) for k in ('mep','svp')}
ARTS0={'me01':('pokemon-mega-entwicklung-alle-boxen-und-kollektionen-enthuellt','Mega-Entwicklung','mep'),
 'me02':('pokemon-fatale-flammen-kaufen-alle-boxen-und-kollektionen','Fatale Flammen','mep'),
 'me02.5':('pokemon-erhabene-helden-kaufen-alle-boxen-und-kollektionen','Erhabene Helden','mep'),
 'me03':('pokemon-optimale-ordnung-kaufen-alle-boxen-und-kollektionen','Optimale Ordnung','mep'),
 'me04':('pokemon-wachsendes-chaos-kaufen-alle-boxen-und-kollektionen','Wachsendes Chaos','mep'),
 'me05':('pokemon-dunkelnacht-kaufen-alle-boxen-und-kollektionen','Dunkelnacht','mep'),
 'me06':('pokemon-delta-herrschaft-kaufen-alle-boxen-und-kollektionen','Delta-Herrschaft','mep'),
 'sv10':('pokemon-ewige-rivalen-kaufen-alle-produkte-in-der-uebersicht','"Ewige Rivalen"','svp')}
import re as _re
ARTS={k:(v[0],_re.escape(v[1].strip('"')),v[2],None) for k,v in ARTS0.items()}
ARTS.update({
 'sv01':('alle-karmesin-purpur-produkte-in-der-uebersicht','Karmesin & Purpur','svp',None),
 'sv03':('pokemon-obsidianflammen-vorbestellen-produktuebersicht','Obsidianflammen','svp',None),
 'sv03.5':('pokemon-karmesin-purpur-151-vorbestellen-produktuebersicht','151','svp',None),
 'sv04':('pokemon-paradoxrift-paradox-rift-kaufen-produktuebersicht','Paradoxrift','svp',None),
 'sv04.5':('pokemon-paldeas-schicksale-kaufen-produktuebersicht','Paldeas Schicksale','svp','2'),
 'sv06':('pokemon-maskerade-im-zwielicht-kaufen-produktuebersicht','Maskerade im Zwielicht','svp',None),
 'sv06.5':('pokemon-nebel-der-sagen-kaufen-produktubersicht','Nebel der Sagen','svp',None),
 'sv07':('pokemon-stellarkrone-kaufen-produktubersicht','Stellarkrone','svp',None),
 'sv08':('pokemon-sturmische-funken-kaufen-produktubersicht','Stürmische Funken','svp',None),
 'sv09':('pokemon-reisegefaehrten-kaufen-produktuebersicht','Reisegefährten','svp',None),
 'sv08.5':('pokemon-prismatische-entwicklungen-kaufen-produktubersicht','Prismatische Entwicklungen','svp',None)})
SKIP=re.compile(r'Sammelalbum|Portfolio|Hüllen|Spielmatte|Deckbox',re.I)
def en_of(de):
  base=re.sub(r'(?i)^mega-','',de); base=re.sub(r'(?i)-ex$','',base).strip()
  pre='Mega ' if de.lower().startswith('mega-') else ''
  ex=' ex' if de.lower().endswith('-ex') else ''
  return pre+de2en.get(base.lower(),base)+ex
def num(c): return int(re.sub(r'\D','',c['n']) or 0)
amz_cache={}
def amazon(u):
  if u in amz_cache: return amz_cache[u]
  r=u
  if 'amzn.to' in u:
    r=subprocess.run(['curl','-s','-o','/dev/null','-w','%{redirect_url}',u],capture_output=True,text=True).stdout
  m=re.search(r'/dp/([A-Z0-9]{10})',r)
  amz_cache[u]='https://www.amazon.de/dp/'+m.group(1) if m else None
  return amz_cache[u]
TYPES=[('Top-Trainer-Box','Top-Trainer-Box'),('Display','Display'),('Boosterbundle','Boosterbundle'),('Booster-Bundle','Boosterbundle'),('Blister','Blister'),('Mini-Tin','Mini-Tin'),('Tin','Tin'),('Build & Battle','Build & Battle-Box'),('Ultra-Premium','Ultra-Premium-Kollektion'),('Kampfdeck','Kampfdeck'),('Booster-Pack','Booster'),('Booster-Packs','Booster'),('Boosterpacks','Booster'),('Boosterpack','Booster'),('Kollektion','Kollektion')]
out={}
for sid,(slug,name,ps,lv) in ARTS.items():
  prods=extract('/tmp/pz/a_%s.json'%slug,name,lv)
  sdate=sets[sid]['date']
  res=[]
  allc=[int(x.split('-')[1]) for p in prods for x in p['promos'] if isinstance(x,str)]
  setref={sid:sum(allc)/len(allc)} if allc else {}
  for p in prods:
    if SKIP.search(p['name']): continue
    nm=re.sub(r'^Pokémon\s+','',p['name']).strip(' -')
    nm=re.sub(r'^Booster-?[Pp]acks?$','Booster-Pack',nm)
    typ=next((t for k,t in TYPES if k.lower() in nm.lower()),'Kollektion')
    b=p['boosters']
    if typ=='Booster': b=1
    if typ=='Display': b=36
    if typ=='Ultra-Premium-Kollektion' and (b or 0)<5: b=0
    promos=[];cards=[]
    for c in p['promos']:
      if isinstance(c,tuple):
        s2=abbr2set.get(c[1])
        if s2: cards.append('%s-%03d'%(s2,c[2]))
      elif c.split('-')[0]==ps: promos.append(c)
    if promos: cards=[]
    if not promos and not cards:
      for g in re.findall(r'Promo(?:karte|karten)?\s+(?:mit|von)\s+([^;.]+)',p['contents']):
        for part in re.split(r',\s*|\s+oder\s+|\s+und\s+',g):
          part=re.sub(r'^(?:dem|der|den)\s+','',part.strip())
          en=norm(en_of(part))
          cands=[c for c in PS[ps] if norm(c.get('en') or c['name'])==en or norm(c['name'])==norm(part)]
          if cands:
            ref=setref.get(sid)
            c=cands[0] if len(cands)==1 else (min(cands,key=lambda c:abs(num(c)-ref)) if ref else None)
            if c and c['id'] not in promos: promos.append(c['id'])
    item=dict(name=nm,type=typ,date=p['date'] or sdate,boosters=b or 0,contents=p['contents'],promos=promos,img=p['img'],src=p['src'])
    if cards: item['cards']=cards
    az=[a for a in (amazon(u) for u in p['amazon']) if a]
    if az: item['amazon']=az[0]
    res.append(item)
  out[sid]=res
# Aufräumen: Amazon-Links, die mehrfach vorkommen, sind unsicher
from collections import Counter
cnt=Counter(p.get('amazon') for ps_ in out.values() for p in ps_ if p.get('amazon'))
for ps_ in out.values():
  ttb=set(x for p in ps_ if p['type']=='Top-Trainer-Box' for x in p['promos'])
  for p in ps_:
    if p.get('amazon') and cnt[p['amazon']]>1: p.pop('amazon')
    if p['type']!='Top-Trainer-Box': p['promos']=[x for x in p['promos'] if x not in ttb]
    if p['boosters']>36: p['boosters']=0
json.dump(out,open('/tmp/pz/draft2.json','w'),ensure_ascii=False,indent=1)
for sid,ps_ in out.items():
  print('==',sid)
  for p in ps_: print('  ',p['name'],'|',p['type'],'|B',p['boosters'],'|',p['date'],'|',p['promos'],p.get('cards',''),'|',p.get('amazon',''),'' if p['img'] else 'NOIMG')
