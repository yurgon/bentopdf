# Audit: crawlers and accessibility (14 Dec 2026)

Method: a script fetched the live site (plyleaf.com) and read every English URL in the sitemap (142 pages) plus a sample of the 1,219 open language pages; axe-core 4 ran in headless Chrome (light and dark scheme, 1280 px) on 10 pages: home, For printing, Pdf booklet, Graph paper, Annotate PDF, Merge PDF, Compress PDF, Privacy, /ar/, /ar/pdf-booklet. Reflow was measured at 640 px (200%) and 320 px (400%) widths; Tab order was walked on four pages. Lighthouse was not run (axe covers the same rules).

## 1. Robots (search engines and AI crawlers)

### Found good

- `robots.txt` allows everything except `/api/` and `*.wasm`, names the AI crawlers, points to the sitemap; `llms.txt` lists every English tool page with title and description.
- Sitemap: 1,361 URLs, all 200, none noindex, English pages carry hreflang for their open copies, x-default is English.
- Every English page: status 200, self canonical equal to the sitemap URL, one H1, `lang="en"`, JSON-LD parses (WebApplication or SoftwareApplication, BreadcrumbList, FAQPage, HowTo; home has WebSite and Organization), no image without `alt`, no duplicate title or description, no orphan (each page is linked from another).
- Text is in the HTML, not built by script: the thinnest page has 1,258 characters of text, tool pages several thousand. Only the work area needs JavaScript.
- Redirects: http to https, www to apex, `/x/`, `/x.html`, `/index.html` all 301/308 to the clean URL; unknown paths return a real 404 with `noindex, nofollow`. Untranslated language copies stay `noindex, follow` (policy untouched).

### Fixed (generators and sources)

- 9 BentoPDF tool pages had titles over 60 characters (up to 85) and 3 had descriptions over 160 or a double period: annotate-pdf, digital-sign-pdf, font-to-outline, odp-to-pdf, ods-to-pdf, pdf-to-cbz, remove-restrictions, timestamp-pdf, validate-signature-pdf (+ image-to-pdf, pdf-multi-tool descriptions). Sources in `src/pages/` rewritten.

### Left

- BentoPDF tool pages share generic HowTo steps ("Upload File / Process / Download"). They match the visible text, so harmless, but they add nothing; replace per tool when those pages get their own copy (like `src/site/content/tools`).
- Home hreflang and sitemap use `https://plyleaf.com` while the canonical is `https://plyleaf.com/`. Search engines treat both as the same URL.
- `/cdn-cgi/l/email-protection` (added by Cloudflare's email obfuscation) answers 404 to crawlers; switch that setting off in Cloudflare if the Contact page should show a plain address.
- `scripts/seo-audit.mjs` (the last build step) needs `SITE_URL=https://plyleaf.com`; without it a build looks failed after producing dist. Build with the command in `docs/hosting.md`.

## 2. Accessibility

### Found good

- Contrast: no axe contrast violation in light or dark on any sampled page.
- Focus is visible on every control; `lang` and `dir` are correct (`ar` is rtl); reduced motion is honored (`prefers-reduced-motion` in the site CSS and BentoPDF's CSS); every image has alt text; our own pages have one `main`, a labelled `nav`, and breadcrumbs.

### Fixed

| Problem                                                                          | Where                         | Fix                                                                                                                                             |
| -------------------------------------------------------------------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Skip link never became visible when focused (WCAG 2.4.7, 2.4.1)                  | `templates.mjs`, `chrome.css` | `.skip-link` shows on focus at the top corner                                                                                                   |
| BentoPDF tool pages had no main landmark; skip link target `#main` did not exist | `enhance-seo-pages.mjs`       | content between header and footer wrapped in `role="main" id="main"` (a div, so the language-copy builder keeps treating `<main>` as page text) |
| File upload input had no name (critical)                                         | `enhance-seo-pages.mjs`       | `aria-labelledby` points at the visible "Click to select a file" text, which the page already translates                                        |
| Link inside a paragraph told apart only by colour (1.17:1)                       | `plyleaf-legacy.css`          | links in running text are underlined                                                                                                            |
| Footer headings were h3 right after the h1 (heading order)                       | `templates.mjs`, `chrome.css` | footer headings are h2                                                                                                                          |
| 400% zoom: horizontal page scroll on pages with a wide table (graph paper)       | `plyleaf.css`                 | content grid column is `minmax(0, 1fr)`, steps use `min(170px, 100%)`, tables scroll inside themselves below 560 px                             |

After the fixes axe reports no violation on the same 8 pages tested on a local build, and no page scrolls sideways at 320 px.

### Left

- BentoPDF tool pages still jump from h1 to h3 inside their upload dialogs and use Tailwind markup throughout; a full rewrite is outside this pass.
- Screen-reader reading order of the work areas was not tested with VoiceOver or NVDA; only automated checks and Tab order were.
- Language copies translate aria-labels only where the page translates the text they point at.
