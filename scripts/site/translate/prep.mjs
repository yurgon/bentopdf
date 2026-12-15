// node prep.mjs  (run from repo root) -> tx/<lang>/pages/<slug>.json (missing page pieces), tx/<lang>/ui.json
import fs from 'fs';
import path from 'path';
const { JSDOM } = await import(
  process.cwd() + '/node_modules/jsdom/lib/api.js'
);
const ROOT = process.cwd();
const m = await import(path.join(ROOT, 'scripts/site/i18n-ui.mjs'));
const OUT = path.dirname(new URL(import.meta.url).pathname);
const pagesDir = path.join(ROOT, 'site-pages');
const docs = fs
  .readdirSync(pagesDir)
  .filter((x) => x.endsWith('.html'))
  .map((f) => [
    f.replace(/\.html$/, ''),
    new JSDOM(fs.readFileSync(path.join(pagesDir, f), 'utf8')).window.document,
  ]);
const ui = new Set(['Languages']);
for (const [, d] of docs) for (const k of m.walkInterface(d)) ui.add(k);
for (const f of fs.readdirSync(path.join(ROOT, 'src/site/partials/work'))) {
  const d = new JSDOM(
    fs.readFileSync(path.join(ROOT, 'src/site/partials/work', f), 'utf8')
  ).window.document;
  for (const k of m.walkInterface(d)) ui.add(k);
}
for (const k of m.scriptKeys()) ui.add(k);
const only = process.argv[2];
for (const lang of m.OPEN_LANGS) {
  if (only && lang !== only) continue;
  const dir = path.join(OUT, lang, 'pages');
  fs.mkdirSync(dir, { recursive: true });
  let pieces = 0,
    words = 0,
    slugs = 0;
  for (const [slug, d] of docs) {
    const miss = m.missingPageKeys(d, lang, slug);
    if (!miss.length) continue;
    slugs++;
    pieces += miss.length;
    words += miss.join(' ').split(/\s+/).length;
    fs.writeFileSync(
      path.join(dir, `${slug}.json`),
      JSON.stringify(miss, null, 1) + '\n'
    );
  }
  const dict = m.loadDict(lang) || {};
  const uiMiss = [...ui].filter((k) => !(k in dict)).sort();
  fs.writeFileSync(
    path.join(OUT, lang, 'ui.json'),
    JSON.stringify(uiMiss, null, 1) + '\n'
  );
  console.log(
    lang,
    slugs,
    'pages',
    pieces,
    'pieces',
    words,
    'words; ui',
    uiMiss.length
  );
}
