import json,re,sys,html
c=json.load(open(sys.argv[1]))[0]['content']['rendered']
c=re.sub(r'<script.*?</script>','',c,flags=re.S)
toks=re.findall(r'<h([1-6])[^>]*>(.*?)</h\1>|<img[^>]*?data-src="([^"]+)"|<a[^>]*href="([^"]+)"[^>]*>(.*?)</a>|<(p|li)[^>]*>(.*?)</\6>',c,flags=re.S)
strip=lambda s:html.unescape(re.sub(r'<[^>]+>','',s)).strip()
for t in toks:
  if t[0]: print('H'+t[0],strip(t[1]))
  elif t[2]: print('IMG',t[2])
  elif t[3]: print('A',t[3][:120],'|',strip(t[4])[:60])
  elif t[5]: 
    s=strip(t[6])
    if s: print(t[5].upper(),s[:300])
