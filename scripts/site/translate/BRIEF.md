# Brief: localize Plyleaf tool pages into one language

Plyleaf (https://plyleaf.com) is a free site of PDF tools that run in the browser: nothing is uploaded, no account, no watermark, no limits. Each tool has an English SEO page. You localize part of these pages into ONE language, so that the language copy opens to Google in that country. Write like a native copywriter of that country, not a literal translator: short clear sentences, the words people of that country really use for PDF tasks.

Work folder: `<work dir>/` (below: `TX`). Repo (read only for you): `/Users/yurgon/projects/pdf_converter`.

Your prompt gives you: LANG (site language code), COUNTRY (seodata country code, or "none"), CHUNK (file with your page slugs, one per line), and maybe UI=yes.

Do NOT edit any file in the repo. Write only inside `TX/<LANG>/`. Do not run git. Do not run builds.

## Input

- `TX/<LANG>/pages/<slug>.json`: a JSON array of English pieces of that page, in page order. Piece 0 is the page title (browser tab and Google), piece 1 the meta description. Then come the h1, the promise line, the first paragraph, steps, sections, FAQ questions and answers, related-tool cards, and structured-data strings.
- `/Users/yurgon/projects/pdf_converter/docs/seo/<slug>.md` (Russian): the English keyword map of the page: its main US query and the SERP analysis. Read its top ("Главный запрос страницы") to know what the page is about.
- `/Users/yurgon/projects/pdf_converter/src/site/i18n/pages/<LANG>.json`: the existing page dictionary of your language (English → translation). Use it as a glossary: grep it for terms (e.g. `grep -i '"Merge PDF"'`, `grep -i 'nothing is uploaded'`) and keep the established wording for tool names, the privacy promise ("nothing is uploaded"), "Plyleaf", etc. Do not change it.
- `/Users/yurgon/projects/pdf_converter/docs/seo/intl/<LANG>-batch3.md` (if it exists): how keyword research was done for this language before; it shows typical local search forms (for example English tool names typed by locals, Cyrillic "пдф", converter verbs).

## Step 1: keyword check (skip only if COUNTRY is "none")

Before writing any title, check real search demand in COUNTRY for each of your pages. Load the tool with ToolSearch query `select:mcp__seodata__lookup_keywords` (if it is not found, try `seodata lookup_keywords` and use the `lookup_keywords` tool you find). Call it with up to 25 keywords per call and `country` = COUNTRY.

For each page, try 3 to 6 candidate phrases a person in that country would type for this task: the natural local phrase(s), the local phrase with "online"/"free" equivalents if natural, and the English form (e.g. "pdf to bmp", "compress pdf to 100kb") because many markets type English tool names. Pick as the page's MAIN QUERY the highest-volume phrase that truly matches the tool's intent. If nothing has data, choose the most natural local phrase. Never guess volumes; report what the tool returned (0 or no data is fine).

Write `TX/<LANG>/kw-<CHUNKNAME>.md` (in Russian, like batch3 files): a short header with the country code, then a table: `| страница | главный запрос | объём | близкие варианты с объёмами | заметка |`, one row per page.

Never put any API key anywhere.

## Step 2: localize each page

For each slug in CHUNK, write `TX/<LANG>/out/<slug>.json`: a JSON object whose keys are EXACTLY the English pieces from `TX/<LANG>/pages/<slug>.json` (copy each key byte for byte, every key, none extra) and whose values are your localized text.

Rules:

- Title (piece 0): contains the MAIN QUERY near the start, aim for at most 60 characters, keep the "Plyleaf"-free style of the English (copy its structure: "<Main query>: <benefit>, Free" style, natural in the language).
- Meta description (piece 1): at most 155 characters, contains the main query, says free / no upload / no account if the English does.
- h1, the promise line and the first paragraph: use the main query naturally (exact phrase or its natural inflection). FAQ and body: use the close variants where natural. No keyword stuffing.
- Keep exactly the same HTML tags, attributes, entities (`&amp;` etc.), placeholders (`{n}`, `{a}`), numbers, units, file extensions, sample code and markup samples. If a piece is code, a file name, a format list or a brand only, keep it unchanged.
- Keep brand and product names as is: Plyleaf, Adobe Acrobat, Word, Excel, Chrome, Windows, macOS, iPhone, Android, Gmail, Outlook, etc.
- Never use the em dash (—) or en dash (–). Use a comma, colon, parentheses or a new sentence instead. Use the punctuation and quote marks normal for the language.
- Never write that the text is translated, machine translated or unchecked.
- Do not invent facts: say only what the English says (sizes, limits, formats, steps).
- Address the reader the way the existing dictionary does (formal/informal), and keep it consistent.
- Repeated pieces across pages (FAQ "Is it free?", the related-tool cards, tool names, structured-data strings like "Any (runs in a web browser)") must get the same translation on every page. Two other workers localize the other pages of your language in parallel and write into the same `TX/<LANG>/out/` folder: before translating a short repeated piece, grep `TX/<LANG>/out/*.json` for that exact English key and reuse the wording already there. Keep your own helper files in `TX/<LANG>/<CHUNKNAME>/`, never in the shared folder root.
- If the English form of the query (e.g. "cbz to pdf") has clearly more searches in the country than the local form, put the English form in the title and h1, as the earlier batches did.

After each page run: `node TX/check.mjs <LANG> <slug>` and fix every problem it lists (missing keys, markup differences, dashes, long title/description, English left untranslated). The check only flags; you decide wording.

## Step 3 (only if UI=yes): interface strings

`TX/<LANG>/ui.json` is an array of English interface strings of the working tools (buttons, labels, options, short messages). Write `TX/<LANG>/out/ui.json` with every string as key and its translation as value. Look at `/Users/yurgon/projects/pdf_converter/src/site/i18n/<LANG>.json` for the established interface wording. Keep markup like `<span id="total-pages">0</span>` exactly, keep `{x}` placeholders, keep font names (Times New Roman, Helvetica, Courier), units and format names (WebP, PNG). Run `node TX/check.mjs <LANG> ui`.

## Finish

Run `node TX/check.mjs <LANG> $(cat CHUNK)` (plus `ui` if UI=yes) and make sure every page passes. Reply with: pages done, any page you could not finish, and 3 to 5 notable keyword findings (one line each). Keep the reply short.
