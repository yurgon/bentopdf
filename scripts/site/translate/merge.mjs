// node merge.mjs <lang>  (from repo root) merges tx/<lang>/out/*.json into src/site/i18n/pages/<lang>.json and ui into src/site/i18n/<lang>.json
import fs from 'fs';
import path from 'path';
const D = path.dirname(new URL(import.meta.url).pathname);
const lang = process.argv[2];
const base = path.join(D, lang);
const pf = path.join(process.cwd(), 'src/site/i18n/pages', `${lang}.json`);
const dict = JSON.parse(fs.readFileSync(pf, 'utf8'));
let g = 0,
  own = 0;
for (const f of fs
  .readdirSync(path.join(base, 'out'))
  .filter((x) => x.endsWith('.json') && x !== 'ui.json')) {
  const slug = f.replace(/\.json$/, '');
  const keys = JSON.parse(fs.readFileSync(path.join(base, 'pages', f), 'utf8'));
  const out = JSON.parse(fs.readFileSync(path.join(base, 'out', f), 'utf8'));
  for (const [i, k] of keys.entries()) {
    const v = out[k];
    if (typeof v !== 'string' || !v.trim()) continue;
    if (!(k in dict)) {
      dict[k] = v;
      g++;
    }
    // a repeated piece (tool card, FAQ) keeps one wording site-wide; only the page's own head (title, description, h1, promise, intro) may differ
    else if (dict[k] !== v && i < 5) {
      dict['@pages'] ??= {};
      dict['@pages'][slug] ??= {};
      dict['@pages'][slug][k] = v;
      own++;
    }
  }
}
fs.writeFileSync(pf, JSON.stringify(dict, null, 2) + '\n');
let u = 0;
const uo = path.join(base, 'out', 'ui.json');
if (fs.existsSync(uo)) {
  const uf = path.join(process.cwd(), 'src/site/i18n', `${lang}.json`);
  const ud = JSON.parse(fs.readFileSync(uf, 'utf8'));
  const keys = JSON.parse(fs.readFileSync(path.join(base, 'ui.json'), 'utf8'));
  const out = JSON.parse(fs.readFileSync(uo, 'utf8'));
  for (const k of keys)
    if (typeof out[k] === 'string' && out[k].trim() && !(k in ud)) {
      ud[k] = out[k];
      u++;
    }
  fs.writeFileSync(uf, JSON.stringify(ud, null, 2) + '\n');
}
console.log(
  `${lang}: ${g} page pieces, ${own} page-specific, ${u} interface strings`
);
