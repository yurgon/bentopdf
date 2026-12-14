import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';

const require = createRequire(import.meta.url);

/* ---------- helpers ---------- */

export async function loadPdf(file: string, password?: string) {
  const bytes = await readFile(file);
  if (password)
    return PDFDocument.load(
      await qpdf(bytes, [`--password=${password}`, '--decrypt'])
    );
  try {
    return await PDFDocument.load(bytes);
  } catch (e) {
    if (/encrypted/i.test(String(e))) {
      throw new Error(
        `${file} is password protected. Pass the "password" argument or use plyleaf_unlock first.`,
        { cause: e }
      );
    }
    throw e;
  }
}

export async function saveTo(doc: PDFDocument, out: string) {
  await mkdir(path.dirname(path.resolve(out)), { recursive: true });
  await writeFile(out, await doc.save());
  return out;
}

/** "1-3,5,8-" -> zero-based indices. Pages are 1-based for the user. */
export function parsePages(spec: string, total: number): number[] {
  const out: number[] = [];
  for (const part of spec
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)) {
    const m = /^(\d+)?\s*-\s*(\d+)?$/.exec(part);
    let a: number, b: number;
    if (m) {
      a = m[1] ? +m[1] : 1;
      b = m[2] ? +m[2] : total;
    } else if (/^\d+$/.test(part)) {
      a = b = +part;
    } else throw new Error(`Bad page range "${part}". Use e.g. "1-3,5,8-".`);
    if (a < 1 || b > total || a > b)
      throw new Error(`Range "${part}" is outside 1-${total}.`);
    for (let i = a; i <= b; i++) out.push(i - 1);
  }
  if (!out.length) throw new Error('No pages selected.');
  return out;
}

async function size(f: string) {
  return (await stat(f)).size;
}

/* ---------- qpdf (same wasm build the site uses) ---------- */

async function qpdf(
  input: Uint8Array,
  args: string[],
  outName = 'out.pdf'
): Promise<Uint8Array> {
  const dist = path.dirname(
    require.resolve('@neslinesli93/qpdf-wasm/dist/qpdf.js')
  );
  const { default: createModule } = await import(
    pathToFileURL(path.join(dist, 'qpdf.js')).href
  );
  const logs: string[] = [];
  const m = await createModule({
    locateFile: () => path.join(dist, 'qpdf.wasm'),
    print: (s: string) => logs.push(s),
    printErr: (s: string) => logs.push(s),
  });
  m.FS.writeFile('/in.pdf', input);
  let code: number;
  try {
    code = m.callMain(['/in.pdf', ...args, '/' + outName]);
  } catch (e: any) {
    code = typeof e?.status === 'number' ? e.status : 2;
  }
  // qpdf returns 3 for "succeeded with warnings"
  if (code !== 0 && code !== 3) {
    const msg = logs.join(' ').trim();
    if (
      /invalid password/i.test(msg) ||
      (!msg && args.some((a) => a.startsWith('--password=')))
    ) {
      throw new Error('Wrong password (or the file is damaged).');
    }
    throw new Error(`qpdf failed: ${msg || 'exit ' + code}`);
  }
  return m.FS.readFile('/' + outName);
}

/* ---------- operations ---------- */

export async function info(file: string, password?: string) {
  const raw = await readFile(file);
  const encrypted =
    /\/Encrypt\b/.test(
      Buffer.from(raw.subarray(Math.max(0, raw.length - 4096))).toString(
        'latin1'
      )
    ) || /\/Encrypt\b/.test(Buffer.from(raw).toString('latin1'));
  if (encrypted && !password) {
    return {
      file,
      bytes: raw.length,
      encrypted: true,
      note: 'Password needed to read pages and metadata.',
    };
  }
  const doc = await loadPdf(file, password);
  const pages = doc.getPages();
  return {
    file,
    bytes: raw.length,
    encrypted,
    pages: pages.length,
    pageSizePt: pages
      .slice(0, 5)
      .map((p) => ({
        w: Math.round(p.getWidth()),
        h: Math.round(p.getHeight()),
      })),
    title: doc.getTitle() ?? null,
    author: doc.getAuthor() ?? null,
    subject: doc.getSubject() ?? null,
    keywords: doc.getKeywords() ?? null,
    creator: doc.getCreator() ?? null,
    producer: doc.getProducer() ?? null,
    created: doc.getCreationDate()?.toISOString() ?? null,
    modified: doc.getModificationDate()?.toISOString() ?? null,
  };
}

export async function merge(files: string[], output: string) {
  if (files.length < 2) throw new Error('Give at least two files.');
  const out = await PDFDocument.create();
  for (const f of files) {
    const d = await loadPdf(f);
    (await out.copyPages(d, d.getPageIndices())).forEach((p) => out.addPage(p));
  }
  await saveTo(out, output);
  return { output, pages: out.getPageCount() };
}

async function pick(
  file: string,
  indices: number[],
  output: string,
  password?: string
) {
  const src = await loadPdf(file, password);
  const out = await PDFDocument.create();
  (await out.copyPages(src, indices)).forEach((p) => out.addPage(p));
  await saveTo(out, output);
  return { output, pages: indices.length };
}

export async function extractPages(
  file: string,
  pages: string,
  output: string,
  password?: string
) {
  const src = await loadPdf(file, password);
  return pick(file, parsePages(pages, src.getPageCount()), output, password);
}

export async function deletePages(
  file: string,
  pages: string,
  output: string,
  password?: string
) {
  const src = await loadPdf(file, password);
  const drop = new Set(parsePages(pages, src.getPageCount()));
  const keep = src.getPageIndices().filter((i) => !drop.has(i));
  if (!keep.length) throw new Error('That would delete every page.');
  return pick(file, keep, output, password);
}

/** mode "each": one file per page; otherwise ranges like "1-3,4-6" -> one file per range. */
export async function split(
  file: string,
  outputDir: string,
  ranges?: string,
  password?: string
) {
  const src = await loadPdf(file, password);
  const total = src.getPageCount();
  const base = path.basename(file, path.extname(file));
  const groups = ranges
    ? ranges
        .split(',')
        .map((r) => ({ label: r.trim(), idx: parsePages(r, total) }))
    : src.getPageIndices().map((i) => ({ label: String(i + 1), idx: [i] }));
  const outputs: string[] = [];
  for (const g of groups) {
    const o = path.join(outputDir, `${base}_${g.label}.pdf`);
    await pick(file, g.idx, o, password);
    outputs.push(o);
  }
  return { outputs };
}

export async function rotate(
  file: string,
  angle: number,
  output: string,
  pages?: string,
  password?: string
) {
  if (angle % 90 !== 0) throw new Error('Angle must be a multiple of 90.');
  const doc = await loadPdf(file, password);
  const idx = pages
    ? parsePages(pages, doc.getPageCount())
    : doc.getPageIndices();
  for (const i of idx) {
    const p = doc.getPage(i);
    p.setRotation(
      degrees((((p.getRotation().angle + angle) % 360) + 360) % 360)
    );
  }
  await saveTo(doc, output);
  return { output, rotated: idx.length };
}

export async function compress(
  file: string,
  output: string,
  password?: string
) {
  const bytes = await readFile(file);
  const args = [
    '--object-streams=generate',
    '--compress-streams=y',
    '--recompress-flate',
    '--compression-level=9',
    '--remove-unreferenced-resources=yes',
  ];
  if (password) args.unshift(`--password=${password}`, '--decrypt');
  const res = await qpdf(bytes, args);
  await mkdir(path.dirname(path.resolve(output)), { recursive: true });
  // never hand back something bigger than the original
  const smaller = res.length < bytes.length;
  await writeFile(output, smaller ? res : bytes);
  return {
    output,
    before: bytes.length,
    after: smaller ? res.length : bytes.length,
    note: smaller ? undefined : 'Already optimal; copied unchanged.',
  };
}

export async function addPageNumbers(
  file: string,
  output: string,
  opts: {
    position?:
      | 'bottom-center'
      | 'bottom-right'
      | 'bottom-left'
      | 'top-center'
      | 'top-right'
      | 'top-left';
    start?: number;
    format?: string;
    fontSize?: number;
    password?: string;
  }
) {
  const doc = await loadPdf(file, opts.password);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const size = opts.fontSize ?? 11,
    pos = opts.position ?? 'bottom-center',
    start = opts.start ?? 1;
  const fmt = opts.format ?? '{n}';
  const total = doc.getPageCount();
  doc.getPages().forEach((p, i) => {
    const text = fmt
      .replace('{n}', String(start + i))
      .replace('{total}', String(total + start - 1));
    const w = font.widthOfTextAtSize(text, size),
      { width, height } = p.getSize(),
      m = 28;
    const x = pos.endsWith('left')
      ? m
      : pos.endsWith('right')
        ? width - m - w
        : (width - w) / 2;
    const y = pos.startsWith('top') ? height - m : m - 6;
    p.drawText(text, { x, y, size, font, color: rgb(0.2, 0.2, 0.2) });
  });
  await saveTo(doc, output);
  return { output, pages: total };
}

export async function addWatermark(
  file: string,
  text: string,
  output: string,
  opts: {
    opacity?: number;
    fontSize?: number;
    angle?: number;
    pages?: string;
    password?: string;
  }
) {
  const doc = await loadPdf(file, opts.password);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  try {
    font.widthOfTextAtSize(text, 10);
  } catch {
    throw new Error(
      'Watermark text supports Latin characters only (standard PDF font).'
    );
  }
  const idx = opts.pages
    ? parsePages(opts.pages, doc.getPageCount())
    : doc.getPageIndices();
  const angle = opts.angle ?? 45;
  for (const i of idx) {
    const p = doc.getPage(i),
      { width, height } = p.getSize();
    const fs = opts.fontSize ?? Math.min(width, height) / 8;
    const w = font.widthOfTextAtSize(text, fs),
      r = (angle * Math.PI) / 180;
    // centre the text box on the page after rotating around its start point
    const x = width / 2 - (w / 2) * Math.cos(r) + (fs / 3) * Math.sin(r);
    const y = height / 2 - (w / 2) * Math.sin(r) - (fs / 3) * Math.cos(r);
    p.drawText(text, {
      x,
      y,
      size: fs,
      font,
      rotate: degrees(angle),
      color: rgb(0.5, 0.5, 0.5),
      opacity: opts.opacity ?? 0.3,
    });
  }
  await saveTo(doc, output);
  return { output, pages: idx.length };
}

export async function protect(
  file: string,
  output: string,
  userPassword: string,
  ownerPassword?: string
) {
  if (!userPassword) throw new Error('Password must not be empty.');
  const res = await qpdf(await readFile(file), [
    '--encrypt',
    userPassword,
    ownerPassword || userPassword,
    '256',
    '--',
  ]);
  await mkdir(path.dirname(path.resolve(output)), { recursive: true });
  await writeFile(output, res);
  return { output, encryption: 'AES-256' };
}

export async function unlock(file: string, output: string, password: string) {
  const res = await qpdf(await readFile(file), [
    `--password=${password}`,
    '--decrypt',
  ]);
  await mkdir(path.dirname(path.resolve(output)), { recursive: true });
  await writeFile(output, res);
  return { output };
}

export async function imagesToPdf(
  files: string[],
  output: string,
  pageSize: 'fit' | 'a4' = 'fit'
) {
  const doc = await PDFDocument.create();
  for (const f of files) {
    const bytes = await readFile(f);
    const ext = path.extname(f).toLowerCase();
    let img;
    if (ext === '.jpg' || ext === '.jpeg') img = await doc.embedJpg(bytes);
    else if (ext === '.png') img = await doc.embedPng(bytes);
    else if (ext === '.webp' || ext === '.gif' || ext === '.bmp') {
      const { createCanvas, loadImage } = await import('@napi-rs/canvas');
      const im = await loadImage(bytes);
      const c = createCanvas(im.width, im.height);
      c.getContext('2d').drawImage(im, 0, 0);
      img = await doc.embedPng(c.toBuffer('image/png'));
    } else
      throw new Error(
        `Unsupported image type: ${f} (use JPG, PNG, WebP, GIF or BMP).`
      );
    if (pageSize === 'a4') {
      const [W, H] = [595.28, 841.89],
        s = Math.min((W - 40) / img.width, (H - 40) / img.height, 1);
      const p = doc.addPage([W, H]);
      p.drawImage(img, {
        x: (W - img.width * s) / 2,
        y: (H - img.height * s) / 2,
        width: img.width * s,
        height: img.height * s,
      });
    } else {
      doc
        .addPage([img.width, img.height])
        .drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
    }
  }
  await saveTo(doc, output);
  return { output, pages: files.length };
}

/* ---------- pdf.js based: text, markdown, images ---------- */

async function openPdfJs(file: string, password?: string) {
  const pdfjs: any = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const root = path.dirname(require.resolve('pdfjs-dist/package.json'));
  const task = pdfjs.getDocument({
    data: new Uint8Array(await readFile(file)),
    password,
    standardFontDataUrl: pathToFileURL(
      path.join(root, 'standard_fonts') + path.sep
    ).href,
    cMapUrl: pathToFileURL(path.join(root, 'cmaps') + path.sep).href,
    cMapPacked: true,
    isEvalSupported: false,
    useSystemFonts: true,
    verbosity: 0,
  });
  try {
    return await task.promise;
  } catch (e: any) {
    if (e?.name === 'PasswordException')
      throw new Error('PDF is password protected: pass "password".', {
        cause: e,
      });
    throw e;
  }
}

type Line = { text: string; size: number; y: number };

async function pageLines(page: any): Promise<Line[]> {
  const content = await page.getTextContent();
  const rows: { y: number; size: number; parts: { x: number; s: string }[] }[] =
    [];
  for (const it of content.items as any[]) {
    if (typeof it.str !== 'string' || !it.str) continue;
    const y = it.transform[5],
      size = Math.abs(it.transform[3]) || it.height;
    const row = rows.find((r) => Math.abs(r.y - y) < Math.max(2, size * 0.4));
    if (row) {
      row.parts.push({ x: it.transform[4], s: it.str });
      row.size = Math.max(row.size, size);
    } else rows.push({ y, size, parts: [{ x: it.transform[4], s: it.str }] });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows
    .map((r) => ({
      y: r.y,
      size: r.size,
      text: r.parts
        .sort((a, b) => a.x - b.x)
        .map((p) => p.s)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
    }))
    .filter((l) => l.text);
}

export async function pdfToText(
  file: string,
  pages?: string,
  password?: string
) {
  const pdf = await openPdfJs(file, password);
  const idx = pages
    ? parsePages(pages, pdf.numPages)
    : [...Array(pdf.numPages).keys()];
  const out: string[] = [];
  for (const i of idx) {
    const lines = await pageLines(await pdf.getPage(i + 1));
    out.push(`--- Page ${i + 1} ---\n` + lines.map((l) => l.text).join('\n'));
  }
  return out.join('\n\n');
}

export async function pdfToMarkdown(
  file: string,
  pages?: string,
  password?: string
) {
  const pdf = await openPdfJs(file, password);
  const idx = pages
    ? parsePages(pages, pdf.numPages)
    : [...Array(pdf.numPages).keys()];
  const all: Line[][] = [];
  const freq = new Map<number, number>();
  for (const i of idx) {
    const lines = await pageLines(await pdf.getPage(i + 1));
    all.push(lines);
    for (const l of lines)
      freq.set(
        Math.round(l.size),
        (freq.get(Math.round(l.size)) ?? 0) + l.text.length
      );
  }
  const body = [...freq.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 12;
  const md: string[] = [];
  for (const lines of all) {
    let prevY: number | null = null,
      para: string[] = [];
    const flush = () => {
      if (para.length) md.push(para.join(' '));
      para = [];
    };
    for (const l of lines) {
      const ratio = l.size / body;
      const bullet = /^([•●▪◦\-–*]|\d+[.)])\s+/.exec(l.text);
      if (ratio >= 1.15 && l.text.length < 120) {
        flush();
        md.push(
          `${ratio >= 1.8 ? '#' : ratio >= 1.4 ? '##' : '###'} ${l.text}`
        );
      } else if (bullet) {
        flush();
        md.push(
          /^\d/.test(bullet[1]) ? l.text : `- ${l.text.slice(bullet[0].length)}`
        );
      } else {
        if (prevY !== null && prevY - l.y > l.size * 1.9) flush();
        para.push(l.text);
      }
      prevY = l.y;
    }
    flush();
  }
  return md.join('\n\n');
}

export async function pdfToImages(
  file: string,
  outputDir: string,
  opts: {
    pages?: string;
    scale?: number;
    format?: 'png' | 'jpeg';
    password?: string;
  }
) {
  const { createCanvas } = await import('@napi-rs/canvas');
  const pdf = await openPdfJs(file, opts.password);
  const idx = opts.pages
    ? parsePages(opts.pages, pdf.numPages)
    : [...Array(pdf.numPages).keys()];
  const fmt = opts.format ?? 'png',
    base = path.basename(file, path.extname(file));
  await mkdir(outputDir, { recursive: true });
  const outputs: string[] = [];
  for (const i of idx) {
    const page = await pdf.getPage(i + 1);
    const vp = page.getViewport({ scale: opts.scale ?? 2 });
    const canvas = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({
      canvasContext: ctx as any,
      canvas: canvas as any,
      viewport: vp,
    }).promise;
    const o = path.join(
      outputDir,
      `${base}_p${i + 1}.${fmt === 'jpeg' ? 'jpg' : 'png'}`
    );
    await writeFile(
      o,
      fmt === 'jpeg'
        ? canvas.toBuffer('image/jpeg', 90)
        : canvas.toBuffer('image/png')
    );
    outputs.push(o);
  }
  return { outputs };
}

export { size };
