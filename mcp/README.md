# Plyleaf MCP server

PDF tools for AI assistants (Claude Desktop, Claude Code, Cursor, ChatGPT desktop and any other MCP client), running **on your own computer**. The assistant passes file paths; the server reads and writes those files locally. Nothing is uploaded anywhere, the same promise as [plyleaf.com](https://plyleaf.com).

It uses the same engines as the site: `pdf-lib`, `pdf.js` and the qpdf WebAssembly build.

## Tools

| Tool                       | What it does                                                              |
| -------------------------- | ------------------------------------------------------------------------- |
| `plyleaf_info`             | Page count, page size, title, author, dates, encryption                   |
| `plyleaf_merge`            | Merge several PDFs                                                        |
| `plyleaf_split`            | Split by ranges (`1-3,4-6`) or one file per page                          |
| `plyleaf_extract_pages`    | Copy chosen pages into a new PDF                                          |
| `plyleaf_delete_pages`     | Remove chosen pages                                                       |
| `plyleaf_rotate`           | Rotate all or chosen pages by 90/180/270                                  |
| `plyleaf_compress`         | Lossless shrink (does not downsample images; never returns a bigger file) |
| `plyleaf_add_page_numbers` | Stamp numbers, format like `Page {n} of {total}`                          |
| `plyleaf_add_watermark`    | Diagonal text watermark (Latin characters)                                |
| `plyleaf_protect`          | Password-protect, AES-256                                                 |
| `plyleaf_unlock`           | Remove a password you know                                                |
| `plyleaf_images_to_pdf`    | JPG, PNG, WebP, GIF, BMP to PDF                                           |
| `plyleaf_pdf_to_images`    | Pages to PNG or JPEG                                                      |
| `plyleaf_pdf_to_text`      | Text layer (no OCR)                                                       |
| `plyleaf_pdf_to_markdown`  | Text with headings and lists guessed from font size (no OCR, no tables)   |

Page lists are 1-based: `"1-3,5,8-"`. Tools that read a PDF accept `password` for encrypted files. Relative paths are resolved from the client's working directory; absolute paths are safest.

## Install

Requires Node 18+. Until the package is published, run it from this folder:

```bash
cd mcp && npm install     # also builds dist/ via the "prepare" script
```

Then point your client at it. Replace `/ABS/PATH/TO` with the path of this repo.

### Claude Code

```bash
claude mcp add plyleaf -- npx -y /ABS/PATH/TO/pdf_converter/mcp
```

### Claude Desktop

`~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "plyleaf": {
      "command": "npx",
      "args": ["-y", "/ABS/PATH/TO/pdf_converter/mcp"]
    }
  }
}
```

### Cursor

`~/.cursor/mcp.json` (or `.cursor/mcp.json` in a project):

```json
{
  "mcpServers": {
    "plyleaf": {
      "command": "npx",
      "args": ["-y", "/ABS/PATH/TO/pdf_converter/mcp"]
    }
  }
}
```

ChatGPT desktop and other clients that accept a local stdio command use the same `command` and `args`.

Once published to npm the path becomes the package name, `npx -y plyleaf-mcp`. It is **not published yet**.

## Try it

> Merge `~/Documents/a.pdf` and `~/Documents/b.pdf` into `~/Documents/ab.pdf`, then add page numbers.

## Development

```bash
npm test      # builds, then runs tests on real generated PDFs, including an end-to-end MCP client over stdio
```

## Limits

- Compression is lossless only; scanned files with huge images will not shrink much.
- Text and Markdown need a text layer; scans need OCR, which is not included.
- Watermark text is Latin only (standard PDF font).
- Output files are overwritten without asking; the assistant should pick new names.
