import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

export const BLOG_INDEX_URL = "https://timothyjordan.com/blog.md";
export const SITE_ORIGIN = "https://timothyjordan.com";
export const START_MARKER = "<!-- RECENT_POSTS:START -->";
export const END_MARKER = "<!-- RECENT_POSTS:END -->";

const README_PATH = new URL("../README.md", import.meta.url);
const POST_LIMIT = Number.parseInt(process.env.POST_LIMIT ?? "5", 10);

function findMatchingOpenParen(text, closeIdx) {
  let depth = 0;
  for (let i = closeIdx; i >= 0; i -= 1) {
    const ch = text[i];
    if (ch === ")") {
      depth += 1;
    } else if (ch === "(") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function stripTrailingMirrorLink(text) {
  if (!text.endsWith(")")) return text;
  const openIdx = findMatchingOpenParen(text, text.length - 1);
  if (openIdx <= 0) return text;
  const inner = text.slice(openIdx + 1, -1);
  if (inner.startsWith("[md](") && inner.endsWith(")")) {
    return text.slice(0, openIdx).trimEnd();
  }
  return text;
}

export function parseMarkdownLink(text) {
  const cleaned = stripTrailingMirrorLink(text.trim());
  if (!cleaned.startsWith("[") || !cleaned.endsWith(")")) return null;

  const urlOpenIdx = findMatchingOpenParen(cleaned, cleaned.length - 1);
  if (urlOpenIdx <= 1 || cleaned[urlOpenIdx - 1] !== "]") return null;

  const title = cleaned.slice(1, urlOpenIdx - 1);
  const url = cleaned.slice(urlOpenIdx + 1, -1);
  if (!title || !url) return null;

  return { title, url };
}

export function parseBlogIndex(markdown, limit = 5) {
  const posts = [];
  let currentYear = "";

  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();

    const yearMatch = /^##\s+(\d{4})$/.exec(line);
    if (yearMatch) {
      currentYear = yearMatch[1];
      continue;
    }

    // Matches: - **Jul 1** — [Title](/blog/2026/07/01/slug) ([md](...))
    const prefixMatch = /^-\s+\*\*([^*]+)\*\*\s+[—–-]\s+(.+)$/.exec(line);
    if (!prefixMatch) continue;

    const [, datePart, linkPart] = prefixMatch;
    const link = parseMarkdownLink(linkPart);
    if (!link) continue;

    const url = /^https?:\/\//.test(link.url)
      ? link.url
      : `${SITE_ORIGIN}${link.url.startsWith("/") ? "" : "/"}${link.url}`;
    const dateLabel = currentYear ? `${datePart}, ${currentYear}` : datePart;
    posts.push({ title: link.title, url, dateLabel });
    if (posts.length >= limit) break;
  }

  return posts;
}

export function escapeMarkdownLinkText(text) {
  return text.replace(/\\?([[\]])/g, "\\$1");
}

export function renderPosts(posts) {
  return posts
    .map((post) => `- [${escapeMarkdownLinkText(post.title)}](${post.url}) (*${post.dateLabel}*)`)
    .join("\n");
}

export function replaceSection(readme, rendered) {
  const startIdx = readme.indexOf(START_MARKER);
  const endIdx = readme.indexOf(END_MARKER);

  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(`Could not find ${START_MARKER} ... ${END_MARKER} in README.md`);
  }

  return (
    readme.slice(0, startIdx + START_MARKER.length) +
    "\n" +
    rendered +
    "\n" +
    readme.slice(endIdx)
  );
}

async function main() {
  const response = await fetch(BLOG_INDEX_URL, {
    headers: { "User-Agent": "timothyjordan-profile-readme-updater" },
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${BLOG_INDEX_URL}: ${response.status} ${response.statusText}`);
  }

  const blogMarkdown = await response.text();
  const posts = parseBlogIndex(blogMarkdown, POST_LIMIT);
  if (posts.length === 0) {
    throw new Error(`No posts parsed from ${BLOG_INDEX_URL}; leaving README.md unchanged.`);
  }

  const rendered = renderPosts(posts);
  const readme = await readFile(README_PATH, "utf8");
  const updated = replaceSection(readme, rendered);

  if (updated === readme) {
    console.log("README.md is already up to date.");
    return;
  }

  await writeFile(README_PATH, updated, "utf8");
  console.log(`Updated README.md with ${posts.length} recent posts.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
