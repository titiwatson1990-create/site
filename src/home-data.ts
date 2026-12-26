import {type Perfume, type Filters, matches, normalize} from './catalog.ts';

export const missing = 'ثبت نشده';
const list = (v: unknown): string[] => Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()) : [];
export const safeHttps = (value: unknown) => {try {const u = new URL(String(value));return u.protocol === 'https:' && !u.username && !u.password ? u.href : '';} catch {return '';}};
export function isCatalogRow(v: unknown): v is Perfume {
  if (!v || typeof v !== 'object') return false;
  const p = v as Record<string, unknown>;
  return typeof p.id === 'string' && !!p.id && typeof p.name === 'string' && !!p.name && typeof p.brand === 'string' && !!p.brand && !!safeHttps(p.source_url) && ['family','notes','top','heart','base','accords','seasons','occasions'].every(k => Array.isArray(p[k]) && (p[k] as unknown[]).every(x=>typeof x==='string'));
}
export function adaptRow(p: Perfume) {
  return {id:p.id, name:p.name, faName:p.name_fa||p.name, brandEn:p.brand, brandFa:p.brand_fa||p.brand,
    conc:p.concentration||missing, year:p.year??missing, gender:p.gender||missing, perfumer:p.perfumer||missing,
    occasion:list(p.occasions).join('، ')||missing, longevity:p.longevity||missing, sillage:p.sillage||missing,
    families:list(p.family), seasons:list(p.seasons), accords:list(p.accords), top:list(p.top), mid:list(p.heart), base:list(p.base),
    allNotes:[...new Set([...list(p.notes),...list(p.top),...list(p.heart),...list(p.base)])], description:p.description||'',source:safeHttps(p.source_url), raw:p};
}
export type HomePerfume = ReturnType<typeof adaptRow>;
export function filterHome(data:HomePerfume[], f:Filters, savedOnly:boolean, savedIds:string[]) {
  const saved = new Set(savedIds);
  return data.filter(p=>(!savedOnly||saved.has(p.id)) && matches({...p.raw,notes:p.allNotes},f));
}
export function paginate<T>(items:T[], requested:number, size=12) {
  const pageSize=Math.max(1,Math.floor(size)); const pages=Math.max(1, Math.ceil(items.length/pageSize)); const page=Math.min(pages,Math.max(1,Number.isFinite(requested)?Math.floor(requested):1));
  return {page,pages,items:items.slice((page-1)*pageSize,page*pageSize)};
}
export function mostCommonNotes(rows:HomePerfume[], n=14) {
  const count = new Map<string,number>();
  for(const p of rows)for(const note of p.allNotes) count.set(note,(count.get(note)||0)+1);
  return [...count].sort((a,b)=>b[1]-a[1]||normalize(a[0]).localeCompare(normalize(b[0]))).slice(0,n).map(x=>x[0]);
}
