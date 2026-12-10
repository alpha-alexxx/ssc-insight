import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Test the installed parser rather than mirroring its escaping implementation.
const parser = import(
  pathToFileURL(resolve("node_modules/overtype/src/parser.js")).href
) as Promise<{
  MarkdownParser: { parse: (source: string) => string };
}>;

test("journal Markdown displays HTML as text and does not create remote media", async () => {
  const { MarkdownParser } = await parser;
  const source =
    '<script>alert("private")</script>\n<img src="https://example.test/pixel" onerror="alert(1)">\n![image](https://example.test/image.png)';
  const html = MarkdownParser.parse(source);
  assert.doesNotMatch(html, /<(?:script|img|iframe|video|audio|object|embed)\b/i);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /&lt;img/);
});

test("journal Markdown rejects executable link destinations", async () => {
  const { MarkdownParser } = await parser;
  for (const destination of [
    "javascript:alert(1)",
    "JAVASCRIPT:alert(1)",
    "data:text/html,private",
    "vbscript:private",
  ]) {
    const html = MarkdownParser.parse(`[link](${destination})`);
    assert.doesNotMatch(html, /href=["'](?:javascript|data|vbscript):/i);
  }
});

test("journal Markdown leaves source text portable while rendering formatting", async () => {
  const { MarkdownParser } = await parser;
  const source =
    "## A quiet moment\n\n**Grateful** for a pause.\n\n- Walk outside\n- Call a friend\n\n> One day at a time.";
  const html = MarkdownParser.parse(source);
  assert.match(html, /<h2>/);
  assert.match(html, /<strong>/);
  assert.match(html, /bullet-list/);
  assert.match(html, /blockquote/);
  assert.equal(source.includes("**Grateful**"), true);
});
