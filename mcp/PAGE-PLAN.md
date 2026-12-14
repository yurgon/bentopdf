# Plyleaf MCP: page plan for plyleaf.com (proposal only)

Owned by the site-pages session; nothing here is built.

**URL:** `/mcp` (English first; other languages only after a keyword check per country).

**Keyword check first:** "pdf mcp server", "mcp pdf tools", "local pdf mcp", "claude pdf tools". Confirm volume before writing text.

**Page outline**

1. H1: PDF tools for your AI assistant. Private, on your computer.
2. One-line promise: your files never leave your machine, same as the site.
3. What you can ask: 4 example prompts (merge + number, split by chapters, unlock a file you own, scan to Markdown).
4. Tool list (table from the README, 15 tools).
5. Install in 1 minute: tabs for Claude Code, Claude Desktop, Cursor, each a copy button with the config.
6. Privacy: local stdio, no network calls, open source.
7. Limits (honest): no OCR, lossless compression only.
8. FAQ with FAQPage schema (needs Node? is it free? does it upload? which clients?).

**Links in:** footer "Developers", the Chrome-extension pages, the tools index. **Links out:** GitHub folder, npm page (after publishing).

**Before it goes live:** publish to npm (needs the owner's yes), then replace local paths with `npx -y plyleaf-mcp`; check every link in the browser.
