import test from "node:test";
import assert from "node:assert/strict";
import {
  END_MARKER,
  START_MARKER,
  escapeMarkdownLinkText,
  parseBlogIndex,
  parseMarkdownLink,
  renderPosts,
  replaceSection,
} from "./update-recent-posts.mjs";

const SAMPLE_BLOG_MD = `---
title: "Blog | Timothy Jordan"
---
# Blog | Timothy Jordan

## 2026

- **Jul 1** — [llms.txt saves tokens](/blog/2026/07/01/llms-txt) ([md](/blog/2026/07/01/llms-txt.md))
- **Jun 25** – [Why [a14y] scores matter](/blog/2026/06/25/a14y_(v2)) ([md](/blog/2026/06/25/a14y_(v2).md))
- **May 16** - [External post](https://example.com/posts/hello)

## 2025

- **Nov 3** — [Hello, Vercel.](/blog/2025/11/03/hello-vercel) ([md](/blog/2025/11/03/hello-vercel.md))
- **Oct 25** — [Unbalanced ] bracket](/blog/2025/10/25/brackets) ([md](/blog/2025/10/25/brackets.md))
`;

test("parseBlogIndex parses year headings, all dash separators, relative and absolute URLs", () => {
  const posts = parseBlogIndex(SAMPLE_BLOG_MD, 10);

  assert.deepEqual(posts, [
    {
      title: "llms.txt saves tokens",
      url: "https://timothyjordan.com/blog/2026/07/01/llms-txt",
      dateLabel: "Jul 1, 2026",
    },
    {
      title: "Why [a14y] scores matter",
      url: "https://timothyjordan.com/blog/2026/06/25/a14y_(v2)",
      dateLabel: "Jun 25, 2026",
    },
    {
      title: "External post",
      url: "https://example.com/posts/hello",
      dateLabel: "May 16, 2026",
    },
    {
      title: "Hello, Vercel.",
      url: "https://timothyjordan.com/blog/2025/11/03/hello-vercel",
      dateLabel: "Nov 3, 2025",
    },
    {
      title: "Unbalanced ] bracket",
      url: "https://timothyjordan.com/blog/2025/10/25/brackets",
      dateLabel: "Oct 25, 2025",
    },
  ]);
});

test("parseBlogIndex enforces limit", () => {
  const posts = parseBlogIndex(SAMPLE_BLOG_MD, 2);
  assert.equal(posts.length, 2);
  assert.equal(posts[0].title, "llms.txt saves tokens");
  assert.equal(posts[1].title, "Why [a14y] scores matter");
});

test("parseBlogIndex handles CRLF line endings", () => {
  const crlf = SAMPLE_BLOG_MD.replace(/\n/g, "\r\n");
  const posts = parseBlogIndex(crlf, 3);
  assert.equal(posts.length, 3);
  assert.equal(posts[1].title, "Why [a14y] scores matter");
  assert.equal(posts[1].url, "https://timothyjordan.com/blog/2026/06/25/a14y_(v2)");
});

test("parseMarkdownLink returns null on malformed links", () => {
  assert.equal(parseMarkdownLink("not a link"), null);
  assert.equal(parseMarkdownLink("[missing url]()"), null);
  assert.equal(parseMarkdownLink("[](/empty-title)"), null);
});

test("renderPosts escapes brackets and uses no em-dashes", () => {
  const posts = parseBlogIndex(SAMPLE_BLOG_MD, 2);
  const rendered = renderPosts(posts);

  assert.equal(
    rendered,
    [
      "- [llms.txt saves tokens](https://timothyjordan.com/blog/2026/07/01/llms-txt) (*Jul 1, 2026*)",
      "- [Why \\[a14y\\] scores matter](https://timothyjordan.com/blog/2026/06/25/a14y_(v2)) (*Jun 25, 2026*)",
    ].join("\n"),
  );
  assert.ok(!rendered.includes("—"));
});

test("escapeMarkdownLinkText does not double-escape already escaped brackets", () => {
  assert.equal(escapeMarkdownLinkText("Why \\[a14y\\] works"), "Why \\[a14y\\] works");
});

test("replaceSection replaces content and is idempotent", () => {
  const initial = `# Header\n${START_MARKER}\nold\n${END_MARKER}\nFooter\n`;
  const rendered = renderPosts(parseBlogIndex(SAMPLE_BLOG_MD, 2));

  const once = replaceSection(initial, rendered);
  const twice = replaceSection(once, rendered);

  assert.equal(once, `# Header\n${START_MARKER}\n${rendered}\n${END_MARKER}\nFooter\n`);
  assert.equal(twice, once);
});

test("replaceSection throws on missing or reversed markers", () => {
  assert.throws(() => replaceSection("no markers here", "x"), /Could not find/);
  assert.throws(() => replaceSection(`${START_MARKER}\nonly start`, "x"), /Could not find/);
  assert.throws(() => replaceSection(`${END_MARKER}\n${START_MARKER}`, "x"), /Could not find/);
});
