# SCENTIFY verification — 2026-12-25

## Passed
- `npm test`: 28 tests, 28 passed, 0 failed. Includes isolated PostgreSQL/PGlite, synthetic 5,000-row QA capacity (not catalog data), imports, row-level authorization, recommendations, bilingual search, 1,684-record catalog, and real module DOM simulation.
- `npm run build`: TypeScript and Vite completed successfully, both entry pages and packaged Worker produced.
- `npm run test:worker`: original homepage, app entry, real catalog count, API configuration and secret isolation, AI disabled without configured credentials.
- Original reference HTML is byte-identical to the uploaded template; original inline CSS in the new real homepage is byte-identical to reference CSS. 50+ HTML IDs checked for duplicates.
- Existing Supabase was queried read-only: 1,684 records, 171 brands, 1,558 records with top/heart/base notes; public catalog SELECT grant exists. No live database changes.

## Not verified
- Chromium browser test could not start because the browser executable was missing in the execution environment. Optional `npm run test:browser` provided; simulated DOM is not a substitute for browser rendering or full user flow testing.
- New-host deploy, domain, actual email/signup, real AI requests, concurrency under real network load, and exhaustive security audit require appropriate hosting and credentials. Do not claim production guarantee or 5,000 real records.
