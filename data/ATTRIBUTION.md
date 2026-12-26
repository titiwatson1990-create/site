# Scento dataset attribution

Scento — https://www.scento.com/perfume-database

Source: Scento Perfume Database snapshot, 2026-10-29, https://github.com/Scento-com/perfume-dataset

License: Creative Commons Attribution 4.0 International (CC BY 4.0), https://creativecommons.org/licenses/by/4.0/.
Source file `perfumes.jsonl`, Git blob `a5a95549617631cb6163b27cd9aa23e943342228`, 1,479 records. Retrieved with GitHub file reads. The split JSONL files retain the factual fields; Scento prose descriptions and popularity rank are deliberately omitted.

SCENTIFY adaptations: translated common note names and family/character/season labels into Persian, preserved original names and URLs, assigned SCENTIFY-prefixed IDs, removed exact/ambiguous variant duplicates against the starter catalog, and kept unsupported fields empty. The original publisher's family/character/season designations are editorial classifications, not measured performance or brand-certified ratings. Unknown concentration stays blank. Unsupported product translations remain in original language; no image, rating, longevity or sillage was inferred. The source publisher describes its own checking process; SCENTIFY has not independently authenticated every record against a manufacturer's page.

No affiliation or endorsement by Scento is claimed.

## 10ML Fragrance Index — pilot snapshot, 2026-12-25
Data: [10ML Fragrance Index](https://10ml.com/perfume-api). Terms: https://mcp.10ml.com/terms. Factual fields only retrieved from the documented API. Ten houses, up to 20 records per house, deduplicated against the catalog. Original name and direct source URL retained; translations of known notes, family and categorical data; no inferred performance scores, no images or editorial descriptions. The source asks for advance contact before a high-volume import, so the pilot does not attempt to import thousands of records. Classification is supplied by the source, not independent testing.

## Iranian retailer directory
Official public sites checked on 2026-12-25: https://www.atrafshan.ir/, https://www.safirstores.com/, https://rojashop.com/, https://liliome.com/shop/. External links only, no commercial relationship, price, inventory or authenticity guarantee. The buyer completes purchases directly with the retailer.

## Fragrance Hunter — canonical fragrance notes dataset, 2026-12-01
Data: Fragrance Hunter, fragrance-notes study, https://fragrancehunter.ai/studies/ and https://fragrancehunter.ai/studies/data/fragrance-notes-dataset.csv. License: CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. Original snapshot preserved in data/fh/. SCENTIFY selects canonical rows, excludes uncertain retail titles and likely name overlaps, translates known notes and accord labels, retains each original cited source URL and original product name. Accord labels are the publisher's classification, not a measured sensory profile. Concentration stays blank for line-level note lists; family, year, season, perfumer, image and measured performance stay empty when unsupported. No endorsement or independent verification of every original source is implied.
