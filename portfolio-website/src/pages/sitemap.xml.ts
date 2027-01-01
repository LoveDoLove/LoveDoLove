import type { APIRoute } from "astro";

// Discover static page routes at build time. Dynamic route templates require
// explicitly enumerated concrete URLs before they can appear in this sitemap.
const pages = Object.keys(import.meta.glob("./**/*.astro"));
const paths = [...new Set(pages.map((file) => file
  .replace(/^\.\//, "")
  .replace(/\.astro$/, "")
  .replace(/(^|\/)index$/, "$1")
  .replace(/\/$/, ""))
  .filter((path) => !path.split("/").some((part) => part.includes("[") || part === "404" || part === "500"))
  .map((path) => path ? `/${path}/` : "/"))].sort();

const escapeXml = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export const GET: APIRoute = ({ site }) => {
  if (!site) throw new Error("Configure the canonical Astro site URL before building.");
  const urls = paths.map((path) => `  <url><loc>${escapeXml(new URL(path, site).href)}</loc></url>`).join("\n");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
