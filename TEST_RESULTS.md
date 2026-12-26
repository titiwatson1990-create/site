# SCENTIFY independent export verification
Date: 2026-12-26. Basis: published Sites release 8, commit 58bb98312ada82cd3de488ed0e554ec0f4f69c3e.

## Verified
- Latest saved Site version and local source commit were verified as matching.
- Read-only live Supabase query: 2,233 perfumes, 191 brands, 0 submitted product image URLs. Catalog identity/source MD5: e7fae4f4afda6882248c8035130dd818; full 22-field catalog checksum, comparing all rows in ID order with null/array normalization: 0efc0bce423b5b634060db03e300b904; source JSON and live query equal exactly. No live database writes were made during export.
- All existing user-interface source modules, stylesheet files, original Worker server code, reference design, datasets and SQL scripts retained. Main homepage inline design CSS is identical; only its external font link was replaced by the locally self-hosted same families/weights.
- Clean npm ci: succeeded (Node 24.24.0). npm reported an informational esbuild install-script notice; builds passed.
- npm test: 36 passed, 0 failed. Includes PGlite fresh schema + all 2233 rows, RLS permissions, isolated 5000-row scalability test (synthetic rows only in testing), CSV, real catalog adaptation, filters, site DOM simulation and advisor text rules.
- npm run build: TypeScript + Vite + Worker build succeeded.
- npm run test:worker: original homepage and app, catalog, server config, secret isolation, favicon, robots, sitemap, 404, HEAD, method handling, privileged-key safeguard succeeded.
- npm run build:vercel: standalone Vite build succeeded.
- npm run test:vercel: 4 passed, 0 failed. Vercel-compatible request adapter, public configuration, privilege guard, optional AI disabled when unconfigured, authentication/quota/grounded AI flow (mocked service boundaries only), production HTTP server pages, JS, local fonts, images, catalog, API, SEO, error route behavior all checked.
- The complete catalog CSV contains 2,233 IDs identical to the JSON. ZIP tested for integrity and source preservation.

## Not verified / external requirements
This export was not deployed to the user's Vercel account; actual remote build/hosting, live sign-up/email delivery, administrator's real account, production AI with a funded key, custom DNS/HTTPS, live multiuser load, and pixel-level browser regression on the new host remain untested. The original deployed code was verified on the existing public site before export. The source includes the original live backend, not a synthetic/demo implementation; mocked upstream requests are used only inside automated tests to validate behavior without paid calls. The user must configure SUPABASE_URL and SUPABASE_ANON_KEY (public key only) and optionally OPENAI_API_KEY on the new host. Existing Supabase is intentionally not migrated or modified; retaining it preserves real user data. No user passwords, private account data or API secrets in ZIP. Guest bookmarks/comparison are origin-local and do not migrate automatically. The live catalog has 2,233, not 5,000, entries; unknown product fields are intentionally empty. No product stock, price or authenticity guarantee from outbound retailer links.
