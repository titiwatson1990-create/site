// Deterministic, transparent text search. This is intentionally not an AI model.
import {normalize,type Perfume} from './catalog.ts';
type Rule={label:string;aliases:string[];field:'scent'|'season'|'occasion'|'gender'|'longevity'|'sillage';values:string[]};
const rules:Rule[]=[
 {label:'نزدیک به رایحه خنک و تازه',aliases:['خنک','تازه','fresh','cool'],field:'scent',values:['خنک','تازه','مرکباتی','دریایی و معدنی','fresh','citrus','aquatic']},
 {label:'نزدیک به رایحه تمیز',aliases:['تمیز','پاکیزه','clean'],field:'scent',values:['تمیز','پاکیزه','تازه','مشکی','clean','fresh']},
 {label:'شیرین',aliases:['شیرین','sweet'],field:'scent',values:['شیرین','وانیلی','گورماند','وانیل','کارامل','عسل','sweet','vanilla','gourmand','caramel','honey']},
 ...([['چوبی','woody'],['گلی','floral'],['مرکباتی','citrus'],['عنبری','amber'],['میوه‌ای','fruity'],['ادویه‌ای','spicy'],['عودی','oud'],['آروماتیک','aromatic'],['مشکی','musky'],['پودری','powdery'],['چرمی','leather'],['دودی','smoky'],['سبز','green'],['وانیل','vanilla'],['رز','rose'],['سدر','cedar'],['ترنج','bergamot'],['یاس','jasmine'],['اسطوخودوس','lavender'],['قهوه','coffee'],['چرم','leather'],['عود','oud']] as const).map(([fa,en]):Rule=>({label:fa,aliases:[fa,en],field:'scent',values:[fa,en]})),
 ...([['بهار','spring'],['تابستان','تابستون','summer'],['پاییز','autumn','fall'],['زمستان','زمستون','winter']] as string[][]).map(([fa,...aliases]):Rule=>({label:fa,aliases:[fa,...aliases],field:'season',values:[fa]})),
 ...([['محیط کار','اداری','دفتر','office'],['روزانه','روزمره','daily'],['شب','شبانه','evening'],['عصر','evening'],['موقعیت ویژه','مهمانی','مهمونی','رسمی','party']] as string[][]).map(([fa,...aliases]):Rule=>({label:fa,aliases:[fa,...aliases],field:'occasion',values:[fa]})),
 ...([['زنانه','خانم','women','female'],['مردانه','آقا','men','male'],['مشترک','یونیسکس','unisex']] as string[][]).map(([fa,...aliases]):Rule=>({label:fa,aliases:[fa,...aliases],field:'gender',values:[fa]})),
 {label:'ماندگاری بالا',aliases:['ماندگاری','ماندگار','دوام','long lasting'],field:'longevity',values:['بالا','زیاد','خیلی زیاد','طولانی','long','high','strong']},
 {label:'پخش بوی بالا',aliases:['پخش بو','پخش بوی','پخش قوی','sillage'],field:'sillage',values:['بالا','زیاد','خیلی زیاد','قوی','high','strong']},
];
const contains=(text:string,word:string)=>(' '+normalize(text)+' ').includes(' '+normalize(word)+' ');
function detect(q:string,r:Rule){const text=' '+normalize(q)+' ';for(const alias of r.aliases){const word=normalize(alias),index=text.indexOf(' '+word+' ');if(index<0)continue;const before=text.slice(Math.max(0,index-24),index+1),after=text.slice(index+word.length+1,index+word.length+27);const negative=/(?:بدون|نه|نباشد|نمی خوام|نمی خواهم)\s*$/.test(before)||/^\s*(?:نباشه|نباشد|نمی خوام|نمی خواهم|نمیخوام|نداشته باشه|نداشته باشد|نمی پسندم|نمیپسندم|no\b)/.test(after);return negative?'exclude':'include'}return null}
function attrs(p:Perfume,r:Rule){switch(r.field){case 'scent':return [...p.family,...p.accords,...p.notes];case 'season':return p.seasons;case 'occasion':return p.occasions;case 'gender':return p.gender?[p.gender]:[];case 'longevity':return p.longevity?[p.longevity]:[];case 'sillage':return p.sillage?[p.sillage]:[]}}
export function textGuide(question:string,data:Perfume[]){
 const included:Rule[]=[],excluded:Rule[]=[];
 for(const r of rules){const d=detect(question,r);if(d==='include')included.push(r);if(d==='exclude')excluded.push(r)}
 if(!included.length&&!excluded.length)return {ids:[],summary:'درخواست قابل تطبیق پیدا نشد. مثلاً فصل، خانواده بویایی، نام نت یا موقعیت استفاده را بنویسید.',matches:[] as {id:string,reasons:string[]}[]};
 const known= (p:Perfume,r:Rule)=>attrs(p,r).some(v=>r.values.some(word=>contains(v,word)));
 // Exclude explicit conflicts; require evidence for at least one requested positive criterion.
 // Unknown values never count as a match, and unknown sweetness never means non-sweet.
 const results=data.filter(p=>!excluded.some(r=>known(p,r))).map(p=>{const reasons=included.filter(r=>known(p,r)).map(r=>r.label);return {p,reasons}}).filter(x=>x.reasons.length>0).sort((a,b)=>b.reasons.length-a.reasons.length||a.p.name.localeCompare(b.p.name)).slice(0,8);
 const unavailable=included.filter(r=>!data.some(p=>known(p,r))).map(r=>r.label);
 const unknown=unavailable.length?' داده کافی برای تأیید '+unavailable.join('، ')+' وجود ندارد.':'';
 const exclusions=excluded.length?' موارد دارای برچسب '+excluded.map(r=>r.label).join('، ')+' حذف شده‌اند؛ نبود برچسب، نبود آن ویژگی را تضمین نمی‌کند.':'';
 return {ids:results.map(x=>x.p.id),summary:(results.length?'پیشنهادهای زیر با ویژگی‌های ثبت‌شده در کاتالوگ تطبیق دارند؛ شباهت بویایی قطعی یا ماندگاری تضمین نمی‌شود.':'عطر دارای شواهد کافی برای این درخواست پیدا نشد. بازه جست‌وجو را تغییر دهید.')+unknown+exclusions,matches:results.map(x=>({id:x.p.id,reasons:x.reasons}))};
}
