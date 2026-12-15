// node check.mjs <lang> [slug ...|ui]   checks tx/<lang>/out/<slug>.json against tx/<lang>/pages/<slug>.json
import fs from 'fs';
import path from 'path';
const D = path.dirname(new URL(import.meta.url).pathname);
const [lang, ...want] = process.argv.slice(2);
const base = path.join(D, lang);
const tags = (s) =>
  (s.match(/<\/?[a-zA-Z][^>]*>|\{[a-zA-Z0-9_]+\}|&[a-z]+;/g) || [])
    .sort()
    .join(' ');
let bad = 0,
  done = 0;
const jobs = want.length
  ? want
  : fs
      .readdirSync(path.join(base, 'pages'))
      .map((f) => f.replace(/\.json$/, ''));
for (const slug of jobs) {
  const src =
    slug === 'ui'
      ? path.join(base, 'ui.json')
      : path.join(base, 'pages', `${slug}.json`);
  const outF = path.join(base, 'out', `${slug}.json`);
  if (!fs.existsSync(outF)) {
    if (want.length) {
      console.log(`${slug}: NO OUTPUT FILE`);
      bad++;
    }
    continue;
  }
  let out;
  try {
    out = JSON.parse(fs.readFileSync(outF, 'utf8'));
  } catch (e) {
    console.log(`${slug}: INVALID JSON ${e.message}`);
    bad++;
    continue;
  }
  const keys = JSON.parse(fs.readFileSync(src, 'utf8'));
  const probs = [];
  let same = 0;
  for (const k of keys) {
    const v = out[k];
    if (typeof v !== 'string' || !v.trim()) {
      probs.push(`missing: ${JSON.stringify(k).slice(0, 90)}`);
      continue;
    }
    if (tags(k) !== tags(v))
      probs.push(
        `markup/placeholder differs: ${JSON.stringify(k).slice(0, 90)}`
      );
    if (/[—–]/.test(v) && !/[—–]/.test(k))
      probs.push(`em/en dash: ${JSON.stringify(v).slice(0, 90)}`);
    if (
      /machine|automatic(ally)? translat|переведено|übersetzt von/i.test(v) &&
      !/machine/i.test(k)
    )
      probs.push(`mentions translation?: ${v.slice(0, 80)}`);
    if (v === k && /[a-z]{4,} [a-z]{4,} [a-z]{4,}/i.test(k)) same++;
  }
  for (const k of Object.keys(out))
    if (!keys.includes(k))
      probs.push(
        `extra key (not in source, will be ignored): ${JSON.stringify(k).slice(0, 90)}`
      );
  if (slug !== 'ui') {
    if (out[keys[0]] && [...out[keys[0]]].length > 70)
      probs.push(
        `title long (${[...out[keys[0]]].length} chars, aim <= 60): ${out[keys[0]]}`
      );
    if (out[keys[1]] && [...out[keys[1]]].length > 165)
      probs.push(
        `description long (${[...out[keys[1]]].length} chars, aim <= 155)`
      );
  }
  if (same > 3) probs.push(`${same} sentences left in English`);
  if (probs.length) {
    bad++;
    console.log(`${slug}: ${probs.length} problem(s)`);
    probs.slice(0, 15).forEach((p) => console.log('   ' + p));
  } else done++;
}
console.log(`${lang}: ${done} ok, ${bad} with problems`);
process.exit(bad ? 1 : 0);
