import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const base = "https://lovedolove.hidns.co/";
const dist = new URL("../dist/", import.meta.url);
const read = (path) => readFileSync(new URL(path, dist), "utf8");
const attr = (tag, key) => {
  const match = tag.match(new RegExp(`\\b${key}=["']([^"']+)["']`, "i"));
  return match?.[1];
};
const meta = (html, key, value) => {
  const tag = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0])
    .find((m) => attr(m, key) === value);
  return tag && attr(tag, "content");
};
const canonical = (html) => [...html.matchAll(/<link\b[^>]*>/gi)]
  .map((m) => m[0]).filter((tag) => attr(tag, "rel") === "canonical")
  .map((tag) => attr(tag, "href"));
const structuredData = (html) => [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter((m) => attr(m[1], "type") === "application/ld+json")
  .flatMap((m) => {
    const data = JSON.parse(m[2]);
    return data["@graph"] ?? [data];
  });

const walk = (dir, relative = "") => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const path = relative ? join(relative, e.name) : e.name;
  return e.isDirectory() ? walk(new URL(e.name + "/", dir), path) : [path];
});
const htmlFiles = walk(dist).filter((p) => p.endsWith("index.html"));
const paths = htmlFiles.map((p) => "/" + p.replace(/index\.html$/, "")).sort();
assert.ok(paths.includes("/") && paths.some((p) => p.startsWith("/projects/")), "Expected home and case studies");

const sitemap = read("sitemap.xml");
assert.match(sitemap, /<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort();
assert.deepEqual(locations, paths.map((p) => new URL(p, base).href).sort(), "Sitemap lists every and only canonical HTML route");
assert.match(read("robots.txt"), /^User-agent: \*\nAllow: \/\nSitemap: https:\/\/lovedolove\.hidns\.co\/sitemap\.xml\n$/);

const titles = new Set(), descriptions = new Set();
const homepage = read("index.html");
for (const path of paths) {
  const url = new URL(path, base).href;
  const html = read(path.replace(/^\//, "") + "index.html");
  assert.deepEqual(canonical(html), [url], `${path} unique canonical URL`);
  assert.equal(meta(html, "property", "og:url"), url);
  const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
  const description = meta(html, "name", "description");
  assert.ok(title && description, `${path} title and description`);
  assert.ok(!titles.has(title) && !descriptions.has(description), "Metadata must be unique");
  titles.add(title); descriptions.add(description);
  assert.ok(meta(html, "name", "robots")?.includes("index"));
  assert.equal(meta(html, "name", "twitter:card"), "summary_large_image");
  const image = meta(html, "property", "og:image");
  assert.ok(image?.startsWith(base), "Social image hosted on canonical site");
  assert.equal(meta(html, "name", "twitter:image"), image);
  assert.ok(meta(html, "property", "og:image:alt"));
  assert.equal(meta(html, "property", "og:image:width"), "1200");
  assert.equal(meta(html, "property", "og:image:height"), "630");
  const imageFile = new URL(new URL(image).pathname.slice(1), dist);
  assert.ok(existsSync(imageFile), "Social image exists in build");
  const jpeg = readFileSync(imageFile);
  assert.deepEqual([...jpeg.subarray(0, 2)], [255, 216], "Social image is a JPEG");
  assert.equal([...html.matchAll(/<h1\b/gi)].length, 1, "One main page heading");
  const graph = structuredData(html);
  if (path === "/") {
    assert.ok(graph.some((n) => n["@type"] === "WebSite" && n.url === base));
    const profile = graph.find((n) => n["@type"] === "ProfilePage");
    assert.equal(profile.mainEntity["@type"], "Person");
    assert.equal(profile.mainEntity["@id"], base + "#person");
  } else {
    const article = graph.find((n) => n["@type"] === "Article");
    const crumbs = graph.find((n) => n["@type"] === "BreadcrumbList");
    assert.equal(article.author["@id"], base + "#person");
    assert.equal(crumbs.itemListElement.at(-1).item, url);
    assert.ok(homepage.includes('href="' + path + '"'), `${path} discoverable from home`);
  }
}
console.log(`Verified ${paths.length} crawlable canonical portfolio pages, sitemap, robots, local social images, schema and internal links.`);
