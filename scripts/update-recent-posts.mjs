import { readFile, writeFile } from "node:fs/promises";

const BLOG_INDEX_URL = "https://timothyjordan.com/blog.md";
const SITE_ORIGIN = "https://timothyjordan.com";
const README_PATH = new URL("../README.md", import.meta.url);
const START_MARKER = "<!-- RECENT_POSTS:START -->";
const END_MARKER = "<!-- RECENT_POSTS:END -->";
const POST_LIMIT = Number.parseInt(process.env.POST_LIMIT ?? "5", 10);

function parseBlogIndex(markdown, limit) {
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
    const postMatch = /^-\s+\*\*([^*]+)\*\*\s+[—–-]\s+\[([^\]]+)\]\(([^)]+)\)/.exec(line);
    if (postMatch) {
      const [, datePart, title, rawUrl] = postMatch;
      const url = rawUrl.startsWith("http")
        ? rawUrl
        : `${SITE_ORIGIN}${rawUrl.startsWith("/") ? "" : "/"}${rawUrl}`;
      const dateLabel = currentYear ? `${datePart}, ${currentYear}` : datePart;
      posts.push({ title, url, dateLabel });
      if (posts.length >= limit) break;
    }
  }

  return posts;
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

  const rendered = posts
    .map((post) => `- [${post.title}](${post.url}) — *${post.dateLabel}*`)
    .join("\n");

  const readme = await readFile(README_PATH, "utf8");
  const startIdx = readme.indexOf(START_MARKER);
  const endIdx = readme.indexOf(END_MARKER);

  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(`Could not find ${START_MARKER} ... ${END_MARKER} in README.md`);
  }

  const updated =
    readme.slice(0, startIdx + START_MARKER.length) +
    "\n" +
    rendered +
    "\n" +
    readme.slice(endIdx);

  if (updated === readme) {
    console.log("README.md is already up to date.");
    return;
  }

  await writeFile(README_PATH, updated, "utf8");
  console.log(`Updated README.md with ${posts.length} recent posts.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
