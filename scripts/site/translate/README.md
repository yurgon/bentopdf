# Translating page text in batches

How the 87 newer tool pages were put into 23 languages on 2026-12-15. The scripts write into the folder they sit in, so copy this folder to a scratch work dir first.

1. `node <work dir>/prep.mjs [lang]` (from the repo root, after a build so `site-pages/` is current): writes `<lang>/pages/<slug>.json` with the page pieces each language still lacks, and `<lang>/ui.json` with missing interface strings.
2. Split the slugs into chunks of about 29 and give each chunk to one agent with `BRIEF.md` (LANG, COUNTRY for seodata, CHUNK, UI=yes for one chunk per language). Country codes and quirks: `docs/seo/intl/README.md`.
3. `node <work dir>/check.mjs <lang> <slugs...> ui` flags missing keys, changed markup, dashes and long titles.
4. `node <work dir>/merge.mjs <lang>` (from the repo root) adds the translations to `src/site/i18n/pages/<lang>.json` and `src/site/i18n/<lang>.json`. A repeated piece keeps one wording site-wide; only a page's own head may differ (`@pages`).
5. `node scripts/site/i18n-ui.mjs --pages` should show 140/140 for every language, then build with `SITE_URL=https://plyleaf.com`.
