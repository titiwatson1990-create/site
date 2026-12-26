-- QA 2026-12-26: both imported entries have the same direct source and
-- identical fields other than id and punctuation in name/name_fa.
-- Keep the original raw Scento record in data/scento and the canonical product.
-- Abort cleanup if any user references or factual differences exist.
delete from public.perfumes duplicate
using public.perfumes canonical
where duplicate.id='scento-afnan-supremacy-collectors-edition-2'
  and canonical.id='scento-afnan-supremacy-collectors-edition'
  and duplicate.source_url=canonical.source_url
  and (to_jsonb(duplicate)-'id'-'name'-'name_fa')=(to_jsonb(canonical)-'id'-'name'-'name_fa')
  and not exists(select 1 from public.favorites where perfume_id=duplicate.id)
  and not exists(select 1 from public.reviews where perfume_id=duplicate.id)
  and not exists(select 1 from public.recommendations where duplicate.id=any(perfume_ids))
returning duplicate.id;
