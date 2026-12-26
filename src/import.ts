import {normalize,type Perfume} from './catalog.ts';
export const arrayFields=['family','top','heart','base','notes','accords','seasons','occasions'] as const;
export const optionalFields=['gender','perfumer','longevity','sillage','description','image_url'] as const;
export const requiredFields=['id','name','name_fa','brand','brand_fa','concentration','source_url'] as const;
export const MAX_IMPORT_RECORDS=5000;
export const MAX_IMPORT_BYTES=8_000_000;
export const createEmpty=():Perfume=>({id:'',name:'',name_fa:'',brand:'',brand_fa:'',concentration:'',family:[],gender:null,year:null,perfumer:null,top:[],heart:[],base:[],notes:[],accords:[],seasons:[],occasions:[],longevity:null,sillage:null,description:null,image_url:null,source_url:''});
export function validHttps(value:string){try{const u=new URL(value);return u.protocol==='https:'&&u.hostname.includes('.')&&!u.username&&!u.password&&value.length<=2048&&!/\s/.test(value)}catch{return false}}
export function validatePerfume(p:Perfume):Perfume{
  if(!/^[a-z0-9][a-z0-9-]{1,149}$/.test(p.id))throw Error('شناسه باید ۲ تا ۱۵۰ نویسه انگلیسی کوچک، عدد یا خط تیره باشد.');
  for(const key of ['name','name_fa','brand','brand_fa'] as const)if(!p[key].trim()||p[key].length>200)throw Error('نام و برند فارسی و انگلیسی الزامی و حداکثر ۲۰۰ نویسه هستند.');
  if(p.concentration.length>80)throw Error('غلظت حداکثر ۸۰ نویسه باشد؛ مقدار نامعلوم خالی می‌ماند.');
  if(!validHttps(p.source_url))throw Error('لینک مستقیم منبع باید HTTPS و معتبر باشد.');
  if(p.image_url&&!validHttps(p.image_url))throw Error('لینک تصویر باید HTTPS و معتبر باشد.');
  if(p.year!==null&&(!Number.isInteger(p.year)||p.year<1700||p.year>new Date().getFullYear()))throw Error('سال نامعتبر است.');
  if((p.description?.length??0)>5000||(p.perfumer?.length??0)>200)throw Error('توضیح یا نام عطار بیش از حد طولانی است.');
  for(const f of arrayFields){p[f]=[...new Set(p[f].map(s=>s.trim()).filter(Boolean))];if(p[f].length>100||p[f].some(s=>s.length>300))throw Error('تعداد یا طول مقادیر '+f+' بیش از حد مجاز است.');}
  return p;
}
export function parseCSV(input:string):string[][]{
 const s=input.replace(/^\uFEFF/,'');let rows:string[][]=[],row:string[]=[],field='',state:'plain'|'quoted'|'closed'='plain';
 const cell=()=>{row.push(field);field='';state='plain'};const line=()=>{cell();if(row.some(v=>v.trim()))rows.push(row);row=[]};
 for(let i=0;i<s.length;i++){const c=s[i];if(c==='\0')throw Error('فایل CSV دارای نویسه نامعتبر است.');
  if(state==='quoted'){if(c==='"'){if(s[i+1]==='"'){field+='"';i++}else state='closed'}else field+=c;continue;}
  if(c===','){cell();continue;}if(c==='\r'||c==='\n'){if(c==='\r'&&s[i+1]==='\n')i++;line();continue;}
  if(state==='closed')throw Error('پس از نقل قول بسته فقط ویرگول یا پایان ردیف مجاز است.');
  if(c==='"'){if(field.length)throw Error('نقل قول در وسط فیلد CSV نامعتبر است.');state='quoted';continue;}field+=c;
 }
 if(state==='quoted')throw Error('نقل قول CSV بسته نشده است.');line();return rows;
}
export type ImportPreview={records:Perfume[];errors:string[];rowCount:number;newCount:number;existingCount:number};
const identity=(p:Perfume)=>[p.brand,p.name,p.concentration].map(normalize).join('|');
export function prepareImport(input:string,existing:Perfume[]=[]):ImportPreview{
 if(new TextEncoder().encode(input).length>MAX_IMPORT_BYTES)throw Error('حجم CSV بیش از ۸ مگابایت است.');
 const [head,...rows]=parseCSV(input);if(!head||!rows.length)throw Error('CSV خالی است.');if(rows.length>MAX_IMPORT_RECORDS)throw Error('هر فایل حداکثر ۵۰۰۰ رکورد داشته باشد.');
 const headers=head.map(k=>k.trim().toLowerCase());const known=new Set(Object.keys(createEmpty()));
 if(new Set(headers).size!==headers.length)throw Error('نام ستون تکراری در ردیف اول.');
 if(headers.some(k=>!known.has(k)))throw Error('ستون ناشناخته: '+headers.filter(k=>!known.has(k)).join('، '));
 const missing=requiredFields.filter(k=>!headers.includes(k));if(missing.length)throw Error('ستون الزامی وجود ندارد: '+missing.join('، '));
 const ids=new Map<string,number>(),keys=new Map<string,number>(),byId=new Map(existing.map(p=>[p.id,p])),byKey=new Map(existing.map(p=>[identity(p),p]));
 const errors:string[]=[],records:Perfume[]=[];let newCount=0,existingCount=0;
 rows.forEach((row,i)=>{const n=i+2;try{
  if(row.length!==headers.length)throw Error('تعداد ستون‌ها نادرست است.');const obj=Object.fromEntries(headers.map((k,j)=>[k,row[j].trim()]));const p=createEmpty();for(const k of requiredFields)p[k]=obj[k]??'';for(const k of optionalFields)p[k]=obj[k]||null;for(const k of arrayFields)p[k]=obj[k]?obj[k].split(';'):[];
  if(obj.year&&!/^[0-9]{4}$/.test(obj.year.replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))))throw Error('سال باید چهار رقم باشد.');
  p.year=obj.year?Number(obj.year.replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))):null;
  validatePerfume(p);const key=identity(p);if(ids.has(p.id))throw Error('شناسه تکراری با ردیف '+ids.get(p.id));if(keys.has(key))throw Error('نسخه عطر تکراری با ردیف '+keys.get(key));
  if(byId.has(p.id)&&identity(byId.get(p.id)!)!==key)throw Error('شناسه قبلاً برای عطر دیگری ثبت شده است.');if(byKey.has(key)&&byKey.get(key)!.id!==p.id)throw Error('همین عطر با شناسه '+byKey.get(key)!.id+' موجود است.');
  ids.set(p.id,n);keys.set(key,n);records.push(p);if(byId.has(p.id))existingCount++;else newCount++;
 }catch(e){if(errors.length<150)errors.push('ردیف '+n+': '+(e instanceof Error?e.message:'ردیف نامعتبر'));}});
 return{records,errors,rowCount:rows.length,newCount,existingCount};
}
export function csvTemplate():string{return '\uFEFF'+Object.keys(createEmpty()).join(',')+'\r\n'}
