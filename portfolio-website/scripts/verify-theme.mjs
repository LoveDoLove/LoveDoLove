import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const dist = new URL("../dist/", import.meta.url);
const read = (path) => readFileSync(new URL(path, dist), "utf8");
const pageFiles = (dir, relative = "") => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const path = relative ? join(relative, e.name) : e.name;
  return e.isDirectory() ? pageFiles(new URL(e.name + "/", dir), path) : [path];
}).filter((p) => p.endsWith("index.html"));
const key = "lovedolove.portfolio.theme";
const paths = pageFiles(dist);
assert.ok(paths.length >= 4, "Expected homepage and all project case studies");
function script(html, marker) {
  return [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map((m) => m[1]).find((s) => s.includes(key) && s.includes(marker));
}

function simulate(head, toggle, osDark, stored, denyStorage = false) {
  const root = { dataset: {} };
  const metas = [{}, {}].map((m) => Object.assign(m, { setAttribute(k, v) { this[k] = v; } }));
  const button = { hidden: true, title: "", setAttribute(k, v) { this[k] = v; }, addEventListener(k, f) { this[k] = f; } };
  let state = stored, mediaChange, storageChange;
  const mq = { matches: osDark, addEventListener(k, cb) { mediaChange = cb; } };
  const document = { documentElement: root, querySelector() { return button; }, querySelectorAll() { return metas; } };
  const window = { matchMedia() { return mq; }, addEventListener(k, cb) { if (k === "storage") storageChange = cb; } };
  const localStorage = { getItem() { if (denyStorage) throw Error("blocked"); return state; }, setItem(k, v) { if (denyStorage) throw Error("blocked"); state = v; } };
  const scope = { document, window, localStorage };
  vm.runInNewContext(head, scope);
  assert.equal(root.dataset.theme, stored === "light" || stored === "dark" ? stored : osDark ? "dark" : "light", "Theme resolved in the head before body paint");
  assert.equal(metas[0].content, root.dataset.theme === "dark" ? "#101a18" : "#f6f7f4");
  vm.runInNewContext(toggle, scope);
  assert.equal(button.hidden, false);
  const check = (theme, preference) => {
    assert.equal(root.dataset.theme, theme);
    assert.equal(root.dataset.themePreference, preference);
    assert.equal(button["aria-pressed"], String(theme === "dark"));
    assert.equal(metas[0].content, theme === "dark" ? "#101a18" : "#f6f7f4");
    assert.equal(metas[0].content, metas[1].content);
  };
  return { check, click: () => button.click(), media: (value) => { mq.matches = value; mediaChange(); }, storage: (value) => storageChange({ key, newValue: value }), get: () => state };
}

for (const path of paths) {
  const html = read(path);
  const headPart = html.slice(0, html.indexOf("</head>"));
  const bodyPart = html.slice(html.indexOf("<body"));
  const head = script(headPart, "systemDark");
  const toggle = script(bodyPart, "systemChange");
  assert.ok(head && toggle, `${path}: early initializer and interactive theme control`);
  const button = html.match(/<button\b[^>]*data-theme-toggle[^>]*>/i)?.[0];
  assert.ok(button?.includes('type="button"') && button.includes('aria-label="Dark theme"') && button.includes('aria-pressed="false"') && button.includes("hidden"), "Native accessible toggle with hidden no-JS state");
  // Astro may inline the small shared theme stylesheet per route.
  const inlineCSS = [...html.matchAll(/<style\\b[^>]*>([\\s\\S]*?)<\\/style>/gi)].map((m) => m[1]);
  const externalCSS = [...html.matchAll(/<link\\b[^>]*>/gi)].map((m) => m[0]).filter((t) => t.includes('rel="stylesheet"')).map((t) => read(t.match(/href="([^"]+)"/)[1].replace(/^\\//, "")));
  const css = inlineCSS.concat(externalCSS).join("\\n");
  assert.match(css, /prefers-color-scheme:\s*dark/);
  assert.match(css, /data-theme=["']?dark["']?/);
  assert.match(css, /theme-toggle/);
  let x = simulate(head, toggle, true, null);
  x.check("dark", "system");
  x.media(false); x.check("light", "system");
  x.click(); x.check("dark", "dark");
  assert.equal(x.get(), "dark");
  x.media(false); x.check("dark", "dark");
  x.storage("light"); x.check("light", "light");
  x.storage(null); x.check("light", "system");
  x = simulate(head, toggle, true, "light"); x.check("light", "light"); x.media(true); x.check("light", "light"); x.click(); x.check("dark", "dark");
  x = simulate(head, toggle, false, "dark"); x.check("dark", "dark"); x.click(); x.check("light", "light");
  x = simulate(head, toggle, true, "invalid"); x.check("dark", "system");
  x = simulate(head, toggle, true, null, true); x.check("dark", "system"); x.click(); x.check("light", "light");
}

const source = readFileSync(new URL("../src/styles/theme.css", import.meta.url), "utf8");
const palettes = [source.match(/:root\s*\{([^}]+)\}/)?.[1], source.match(/:root\[data-theme="dark"\]\s*\{([^}]+)\}/)?.[1]]
  .map((s) => Object.fromEntries([...s.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1], m[2]])));
const luminance = (hex) => hex.slice(1).match(/.{2}/g).map((n) => parseInt(n, 16) / 255).map((v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
const ratio = (a, b) => (Math.max(luminance(a), luminance(b)) + .05) / (Math.min(luminance(a), luminance(b)) + .05);
const pairs = [["ink","bg",4.5],["muted","bg",4.5],["muted","paper",4.5],["accent","bg",4.5],["accent","paper",4.5],["accent","accent-soft",4.5],["primary-ink","primary-bg",4.5],["primary-ink","primary-hover",4.5],["chip-ink","chip-bg",4.5],["ink","contact-bg",4.5],["muted","contact-bg",4.5],["brand-ink","brand-bg",4.5],["focus","bg",3],["focus","paper",3],["field-line","paper",3],["field-line","bg",3]];
for (const palette of palettes) for (const [a,b,minimum] of pairs) assert.ok(ratio(palette[a], palette[b]) >= minimum, `Theme contrast: ${a}/${b}`);
console.log(`Verified theme initialization, persistence, OS/cross-tab updates, unavailable storage, keyboard-native control and contrast pairs on ${paths.length} built pages.`);
