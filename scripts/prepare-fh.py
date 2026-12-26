"""Reproducibly adapt licensed Fragrance Hunter canonical rows; never guess missing facts."""
import csv, json, re, unicodedata, difflib
from pathlib import Path
from urllib.parse import urlparse
from collections import Counter, defaultdict
root=Path(__file__).resolve().parents[1]
def norm(s): return ''.join(c for c in unicodedata.normalize('NFKD',s.casefold()) if c.isalnum())
def ntext(s): return re.sub(r'[^\w]+',' ',unicodedata.normalize('NFKD',s.casefold())).strip()
def namekey(s,brand=''):
    # Normalize retail-style titles (e.g. 'Afnan Rare Carbon Perfume for Unisex by Afnan').
    b=re.escape(brand)
    if brand:
        s=re.sub(r'^'+b+r'\s+', '',s,flags=re.I)
        s=re.sub(r'\s+by\s+'+b+r'\b','',s,flags=re.I)
    s=re.sub(r'\b(perfume|cologne|fragrance)\s+for\s+(men|women|unisex|him|her)\b','',s,flags=re.I)
    s=re.sub(r'\b(concentrated perfume oil|pure perfume|perfume oil|for men|for women|for unisex)\b','',s,flags=re.I)
    s=re.sub(r'\b(eau de parfum|eau de toilette|eau de cologne|extrait de parfum|edp|edt|edc|parfum spray|perfume spray)\b','',s,flags=re.I)
    return norm(s)
def uniq(seq): return list(dict.fromkeys(x for x in seq if x))
catalog=json.loads((root/'public/catalog-data.json').read_text())
base=[p for p in catalog if not p['id'].startswith('fh-')]
brandnames={norm(p['brand']):(p['brand'],p['brand_fa']) for p in base}
brand_alias={'paco rabanne':'Rabanne','thierry mugler':'Mugler','kilian':'Kilian Paris','jo malone':'Jo Malone London','lattafa pride':'Lattafa'}
brand_alias={norm(k):norm(v) for k,v in brand_alias.items()}
aliases={'Argos':'آرگوس','Bharara':'بهارارا','Carven':'کارون','D.S. & Durga':'دی اس اند دورگا','Demeter':'دمتر','Diesel':'دیزل','Donna Karan':'دونا کاران','Giorgio Beverly Hills':'جورجیو بورلی هیلز','Guy Laroche':'گای لاروش','Hanae Mori':'هانائه موری','John Varvatos':'جان وارواتوس','Kate Spade':'کیت اسپید',"L'Artisan Parfumeur":'لارتیزان پرفیومر','Liquides Imaginaires':'لیکید ایمجینر','Maison Alhambra':'میزون الحمبرا','Michel Germain':'میشل ژرمن','Perry Ellis':'پری الیس','Sora Dora':'سورا دورا','State of Mind':'استیت آو مایند','Tumi':'تومی','Vera Wang':'ورا وانگ','Vince Camuto':'وینس کاموتو'}
# Avoid an ambiguous translation if there is another brand with a similar Persian spelling.
aliases.pop('Carven',None)
notes={norm(n.split(' | ')[0]):n.split(' | ')[1] for p in base for n in p['notes'] if ' | ' in n}
notes.update({norm(k):v for k,v in {'cedar':'سدر','rose':'رز','jasmine':'یاس','musk':'مشک','amber':'عنبر','vanilla':'وانیل','oud':'عود','bergamot':'ترنج','lemon':'لیمو','grapefruit':'گریپ‌فروت','pink pepper':'فلفل صورتی','tonka bean':'دانه تونکا','patchouli':'نعناع هندی','sandalwood':'چوب صندل','vetiver':'خس‌خس','lavender':'اسطوخودوس','iris':'زنبق','orange blossom':'شکوفه پرتقال','black pepper':'فلفل سیاه','cinnamon':'دارچین','incense':'بخور','cardamom':'هل','benzoin':'بنزوئین','oakmoss':'خزه بلوط','leather':'چرم','sea notes':'نت‌های دریایی'}.items()})
def label(slug):
    en=slug.replace('-',' ').strip().title()
    return en+' | '+notes[norm(en)] if norm(en) in notes else en
def tier(v): return uniq(label(n.split(':',1)[0]) for n in v.split('|') if n)
accords={'woody':'چوبی','floral':'گلی','citrus':'مرکباتی','sweet':'شیرین','spicy':'ادویه‌ای','amber':'عنبری','fruity':'میوه‌ای','musky':'مشکی','aromatic':'آروماتیک','green':'سبز','smoky':'دودی','powdery':'پودری','leather':'چرمی','fresh':'تازه'}
sex={'women':'زنانه','men':'مردانه','unisex':'مشترک'}
conc={'edp':'Eau de Parfum','edt':'Eau de Toilette','extrait':'Extrait de Parfum'}
seen=defaultdict(list)
for p in base: seen[brand_alias.get(norm(p['brand']),norm(p['brand']))].append((namekey(p['name'],p['brand']),p['name']))
raw=list(csv.DictReader((root/'data/fh/fragrance-notes-dataset.csv').open(encoding='utf-8-sig')))
added=[]; skipped=[]
for r in sorted(raw,key=lambda r:(r['sourceType']!='house-official',len(r['name']))):
    if r['canonicalRow']!='yes': continue
    # Exclude uncertain retail listings, packs, sample cards, body products, etc.
    if re.search(r'\b(spray|refill|bath|body lotion|gift set|tester|vial|shower gel|sample)\b|\b(perfume|cologne|fragrance)\s+for\s+(men|women|unisex)\b|\bby\s+(ysl|christian dior|paco rabanne)\b',r['name'],re.I):
        skipped.append({'brand':r['brand'],'name':r['name'],'reason':'retail listing or format ambiguity'});continue
    bk=brand_alias.get(norm(r['brand']),norm(r['brand']))
    brand,brandfa=brandnames.get(bk,(r['brand'],aliases.get(r['brand'],r['brand'])))
    nk=namekey(r['name'],r['brand'])
    # Conservative: punctuation/diacritics/concentration and near spellings. Do not treat
    # a line-level FH record as a separate concentration variant of an existing name.
    same=next((other for key,other in seen[bk] if nk==key or (min(len(nk),len(key))>=6 and difflib.SequenceMatcher(None,nk,key).ratio()>=.88)),None)
    if same:
        skipped.append({'brand':r['brand'],'name':r['name'],'reason':'exact or potentially overlapping name','matched':same});continue
    u=urlparse(r['sourceUrl'])
    if u.scheme!='https' or not u.hostname or u.username or any(c.isspace() for c in r['sourceUrl']):
        skipped.append({'brand':r['brand'],'name':r['name'],'reason':'invalid source URL'});continue
    top,heart,base_notes=(tier(r[k]) for k in ('topNotes','heartNotes','baseNotes'))
    p={'id':'fh-'+r['productId'].replace('_','-'),'name':r['name'],'name_fa':r['name'],'brand':brand,'brand_fa':brandfa,'concentration':conc.get(r['noteListConcentration'],''),'family':[],'notes':uniq(top+heart+base_notes+tier(r['unplacedNotes'])+[label(s) for s in r['normalizedNotes'].split('|') if s]),'description':None,'source_url':r['sourceUrl'],'gender':sex.get(r['fragranceGender']),'year':None,'perfumer':None,'top':top,'heart':heart,'base':base_notes,'accords':uniq(accords.get(a) for a in r['accords'].split('|')),'seasons':[],'occasions':[],'longevity':None,'sillage':None,'image_url':None}
    assert p['notes'] and re.fullmatch(r'[a-z0-9-]+',p['id'])
    added.append(p);seen[bk].append((nk,r['name']))
combined=base+added
keys=list(base[0])
assert len({p['id'] for p in combined})==len(combined)
(root/'public/catalog-data.json').write_text(json.dumps(combined,ensure_ascii=False,separators=(',',':')),encoding='utf8')
with (root/'data/scentify-fh-import.csv').open('w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f);w.writerow(keys);w.writerows([[';'.join(p[k]) if isinstance(p[k],list) else p[k] for k in keys] for p in added])
def q(v):
    if v is None:return 'null'
    if isinstance(v,list):return 'ARRAY['+','.join(q(x) for x in v)+']::text[]'
    if isinstance(v,int):return str(v)
    return "'"+v.replace("'","''")+"'"
sql='-- Fragrance Hunter CC BY 4.0, canonical note dataset, see data/ATTRIBUTION.md.\nbegin;\n'
for i in range(0,len(added),100):
    sql+='insert into public.perfumes('+','.join(keys)+') values\n'+',\n'.join('('+','.join(q(p[k]) for k in keys)+')' for p in added[i:i+100])+'\non conflict(id) do nothing;\n'
(root/'supabase/fh_seed.sql').write_text(sql+'commit;\n',encoding='utf8')
report={'sourceRecords':len(raw),'canonicalRecords':sum(r['canonicalRow']=='yes' for r in raw),'addedRecords':len(added),'skippedRecords':len(skipped),'baseCatalog':len(base),'totalCatalog':len(combined),'brands':len({p['brand'] for p in combined}),'pyramids':sum(bool(p['top'] or p['heart'] or p['base']) for p in combined),'skipped':skipped}
(root/'data/fh-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print({k:v for k,v in report.items() if k!='skipped'})
