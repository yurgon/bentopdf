#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import path from 'node:path';
import * as ops from './ops.js';

const server = new McpServer({ name: 'plyleaf', version: '0.1.0' });

const abs = (p: string) => path.resolve(p);
const json = (v: unknown) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(v, null, 2) }],
});
const text = (s: string) => ({ content: [{ type: 'text' as const, text: s }] });

/** Wrap a handler so failures come back as tool errors the model can read. */
function run<A>(
  fn: (a: A) => Promise<{ content: { type: 'text'; text: string }[] }>
) {
  return async (a: A) => {
    try {
      return await fn(a);
    } catch (e) {
      return {
        isError: true,
        content: [
          {
            type: 'text' as const,
            text: e instanceof Error ? e.message : String(e),
          },
        ],
      };
    }
  };
}

const file = z.string().describe('Path to a PDF on this computer');
const out = z.string().describe('Path for the resulting file');
const pages = z.string().describe('1-based pages, e.g. "1-3,5,8-"');
const pw = z
  .string()
  .optional()
  .describe('Password, if the input PDF is encrypted');

server.registerTool(
  'plyleaf_info',
  {
    description:
      'Read a PDF: page count, page size, title, author, dates, encryption. Runs locally.',
    inputSchema: { file, password: pw },
  },
  run(async (a) => json(await ops.info(abs(a.file), a.password)))
);

server.registerTool(
  'plyleaf_merge',
  {
    description: 'Merge several PDFs into one, in the order given.',
    inputSchema: { files: z.array(file).min(2), output: out },
  },
  run(async (a) => json(await ops.merge(a.files.map(abs), abs(a.output))))
);

server.registerTool(
  'plyleaf_split',
  {
    description:
      'Split a PDF. With "ranges" (e.g. "1-3,4-6") makes one file per range; without, one file per page. Files are named <name>_<range>.pdf in output_dir.',
    inputSchema: {
      file,
      output_dir: z.string(),
      ranges: z.string().optional(),
      password: pw,
    },
  },
  run(async (a) =>
    json(await ops.split(abs(a.file), abs(a.output_dir), a.ranges, a.password))
  )
);

server.registerTool(
  'plyleaf_extract_pages',
  {
    description: 'Copy selected pages into a new PDF.',
    inputSchema: { file, pages, output: out, password: pw },
  },
  run(async (a) =>
    json(
      await ops.extractPages(abs(a.file), a.pages, abs(a.output), a.password)
    )
  )
);

server.registerTool(
  'plyleaf_delete_pages',
  {
    description: 'Remove selected pages and save the rest as a new PDF.',
    inputSchema: { file, pages, output: out, password: pw },
  },
  run(async (a) =>
    json(await ops.deletePages(abs(a.file), a.pages, abs(a.output), a.password))
  )
);

server.registerTool(
  'plyleaf_rotate',
  {
    description:
      'Rotate pages (all by default) by 90, 180 or 270 degrees clockwise.',
    inputSchema: {
      file,
      angle: z
        .number()
        .describe('Multiple of 90; negative = counter-clockwise'),
      output: out,
      pages: pages.optional(),
      password: pw,
    },
  },
  run(async (a) =>
    json(
      await ops.rotate(abs(a.file), a.angle, abs(a.output), a.pages, a.password)
    )
  )
);

server.registerTool(
  'plyleaf_compress',
  {
    description:
      'Shrink a PDF losslessly (recompress streams, object streams, drop unused resources). Does not downsample images; never returns a larger file.',
    inputSchema: { file, output: out, password: pw },
  },
  run(async (a) =>
    json(await ops.compress(abs(a.file), abs(a.output), a.password))
  )
);

server.registerTool(
  'plyleaf_add_page_numbers',
  {
    description:
      'Stamp page numbers. format may use {n} and {total}, e.g. "Page {n} of {total}".',
    inputSchema: {
      file,
      output: out,
      password: pw,
      position: z
        .enum([
          'bottom-center',
          'bottom-right',
          'bottom-left',
          'top-center',
          'top-right',
          'top-left',
        ])
        .optional(),
      start: z.number().int().optional(),
      format: z.string().optional(),
      font_size: z.number().optional(),
    },
  },
  run(async (a) =>
    json(
      await ops.addPageNumbers(abs(a.file), abs(a.output), {
        position: a.position,
        start: a.start,
        format: a.format,
        fontSize: a.font_size,
        password: a.password,
      })
    )
  )
);

server.registerTool(
  'plyleaf_add_watermark',
  {
    description: 'Add a diagonal text watermark (Latin characters only).',
    inputSchema: {
      file,
      text: z.string(),
      output: out,
      password: pw,
      pages: pages.optional(),
      opacity: z.number().min(0).max(1).optional(),
      font_size: z.number().optional(),
      angle: z.number().optional(),
    },
  },
  run(async (a) =>
    json(
      await ops.addWatermark(abs(a.file), a.text, abs(a.output), {
        opacity: a.opacity,
        fontSize: a.font_size,
        angle: a.angle,
        pages: a.pages,
        password: a.password,
      })
    )
  )
);

server.registerTool(
  'plyleaf_protect',
  {
    description: 'Encrypt a PDF with a password (AES-256).',
    inputSchema: {
      file,
      output: out,
      password: z.string().min(1).describe('Password needed to open the file'),
      owner_password: z.string().optional(),
    },
  },
  run(async (a) =>
    json(
      await ops.protect(
        abs(a.file),
        abs(a.output),
        a.password,
        a.owner_password
      )
    )
  )
);

server.registerTool(
  'plyleaf_unlock',
  {
    description:
      'Remove password protection from a PDF you have the password for.',
    inputSchema: { file, output: out, password: z.string() },
  },
  run(async (a) =>
    json(await ops.unlock(abs(a.file), abs(a.output), a.password))
  )
);

server.registerTool(
  'plyleaf_images_to_pdf',
  {
    description:
      'Combine images (JPG, PNG, WebP, GIF, BMP) into one PDF, one image per page.',
    inputSchema: {
      files: z.array(z.string()).min(1),
      output: out,
      page_size: z
        .enum(['fit', 'a4'])
        .optional()
        .describe('"fit" (default) sizes each page to its image'),
    },
  },
  run(async (a) =>
    json(await ops.imagesToPdf(a.files.map(abs), abs(a.output), a.page_size))
  )
);

server.registerTool(
  'plyleaf_pdf_to_images',
  {
    description: 'Render PDF pages to PNG or JPEG files in output_dir.',
    inputSchema: {
      file,
      output_dir: z.string(),
      pages: pages.optional(),
      scale: z
        .number()
        .min(0.25)
        .max(6)
        .optional()
        .describe('1 = 72 dpi; default 2'),
      format: z.enum(['png', 'jpeg']).optional(),
      password: pw,
    },
  },
  run(async (a) =>
    json(
      await ops.pdfToImages(abs(a.file), abs(a.output_dir), {
        pages: a.pages,
        scale: a.scale,
        format: a.format,
        password: a.password,
      })
    )
  )
);

server.registerTool(
  'plyleaf_pdf_to_text',
  {
    description:
      'Extract the text layer of a PDF (no OCR; scanned pages give nothing). Returns text, and also writes it to "output" if given.',
    inputSchema: {
      file,
      pages: pages.optional(),
      output: z.string().optional(),
      password: pw,
    },
  },
  run(async (a) => {
    const t = await ops.pdfToText(abs(a.file), a.pages, a.password);
    if (a.output) {
      const { writeFile } = await import('node:fs/promises');
      await writeFile(abs(a.output), t);
    }
    return text(t);
  })
);

server.registerTool(
  'plyleaf_pdf_to_markdown',
  {
    description:
      'Convert PDF text to Markdown: headings guessed from font size, bullet and numbered lists, paragraphs. No OCR. Tables and images are not reconstructed.',
    inputSchema: {
      file,
      pages: pages.optional(),
      output: z.string().optional(),
      password: pw,
    },
  },
  run(async (a) => {
    const t = await ops.pdfToMarkdown(abs(a.file), a.pages, a.password);
    if (a.output) {
      const { writeFile } = await import('node:fs/promises');
      await writeFile(abs(a.output), t);
    }
    return text(t);
  })
);

await server.connect(new StdioServerTransport());
