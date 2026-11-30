// ---------------------------------------------------------------------------
// The shop's Terms & Conditions page, shop.wilsonappliance.com/terms
// (Andrew 11/27, for the return policy Google asks a shop to state: "we have
// our terms and conditions that are public which contains the return policy").
//
// The words are not kept here. They are read from terms-sign.html, the page a
// client signs, so there is one copy of the terms: change them there and this
// page follows. Only the terms themselves are taken (the headings and
// paragraphs inside its "termsBody"); the signature form is not.
// ---------------------------------------------------------------------------
import { promises as fs } from "fs";
import path from "path";
import { SHOP_SITE_NAME, previewTags } from "./shop-seo.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const KEEP = new Set(["h2", "h3", "p", "ul", "ol", "li", "strong", "em", "b", "i", "br"]);
const slug = (text) => String(text).toLowerCase().replace(/&amp;|&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

// The terms out of terms-sign.html: { html, sections: [{ id, title }] }, or
// null when they can't be found. Every tag but plain text structure is
// dropped, and what is kept loses its attributes.
export function extractTerms(signPageHtml) {
  const text = String(signPageHtml || "");
  const open = /<div[^>]*\bid="termsBody"[^>]*>/.exec(text);
  if (!open) return null;
  const from = open.index + open[0].length;
  const to = text.indexOf("<form", from);
  if (to < 0) return null;
  // the terms end at the last </div> before the signature form
  const body = text.slice(from, text.lastIndexOf("</div>", to));
  let html = body.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)(?:\s[^>]*)?>/g, (m, tag) => (KEEP.has(tag.toLowerCase()) ? (m.startsWith("</") ? `</${tag.toLowerCase()}>` : `<${tag.toLowerCase()}>`) : ""))
    .replace(/[ \t]+\n/g, "\n").trim();
  const sections = [];
  html = html.replace(/<h2>([^<]+)<\/h2>/g, (m, title) => {
    let id = slug(title) || `part-${sections.length + 1}`;
    if (sections.some((s) => s.id === id)) id = `${id}-${sections.length + 1}`;
    sections.push({ id, title: title.trim() });
    return `<h2 id="${id}">${title.trim()}</h2>`;
  });
  if (!sections.length || !/<p>/.test(html)) return null;
  return { html, sections };
}

let memo = { at: 0, file: "", value: null };
export async function loadTerms(repoDir) {
  const file = path.join(repoDir, "terms-sign.html");
  if (memo.file === file && Date.now() - memo.at < 60 * 1000) return memo.value;
  let value = null;
  try { value = extractTerms(await fs.readFile(file, "utf8")); }
  catch (err) { if (err.code !== "ENOENT") console.error("Terms page: terms-sign.html unreadable:", err.message); }
  memo = { at: Date.now(), file, value };
  return value;
}

const telOf = (phone) => "tel:" + String(phone || "").replace(/\D/g, "").replace(/^1?(\d{10})$/, "$1");

// The whole page. `terms` is extractTerms' result, `about` loadAboutWilson's
// (for the phone and address), `origin` the shop's https address.
export function renderTermsPage({ terms, about, origin = "" }) {
  const v = about?.visit || {};
  const phone = v.phone || "512-894-0907";
  const canonical = `${origin}/terms`;
  const title = "Terms & Conditions";
  const description = `The terms and conditions for appliance sales and returns, installation and service at ${SHOP_SITE_NAME} in Dripping Springs, Texas.`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
  <!-- The shop's terms page (11/27). The terms themselves are read from terms-sign.html, the page a client signs. -->
  <title>${esc(title)} | ${esc(SHOP_SITE_NAME)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${esc(canonical)}">
  ${previewTags({ title, description, url: canonical }).join("\n  ")}
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="preload" as="font" type="font/woff2" href="/fonts/familjen-grotesk-latin-wght-normal.woff2" crossorigin>
  <style>
    @font-face { font-family: "Familjen Grotesk"; font-style: normal; font-weight: 400 700; font-display: swap; src: url("/fonts/familjen-grotesk-latin-wght-normal.woff2") format("woff2-variations"); }
    @font-face { font-family: "Public Sans"; font-style: normal; font-weight: 100 900; font-display: swap; src: url("/fonts/public-sans-latin-wght-normal.woff2") format("woff2-variations"); }
    :root { --ink: #24211E; --ink-2: #3a3530; --ivory: #F2F1EE; --paper: #FFFFFF; --brass: #9A6427; --accent: #67533E; --muted: #655E56; --line: #DDD8D0; --r: 6px;
      --display: "Familjen Grotesk", "Public Sans", system-ui, sans-serif; --sans: "Public Sans", system-ui, -apple-system, "Segoe UI", sans-serif; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html { -webkit-text-size-adjust: 100%; scroll-behavior: smooth; }
    body { font-family: var(--sans); color: var(--ink); background: var(--ivory); -webkit-font-smoothing: antialiased; line-height: 1.6; font-size: 16px; }
    a { color: inherit; }
    a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .wrap { width: min(860px, 100% - 40px); margin: 0 auto; }
    .top { background: var(--paper); border-bottom: 1px solid var(--line); }
    .top .wrap { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 0; width: min(1120px, 100% - 40px); }
    .top img { display: block; height: 44px; width: auto; }
    .top nav { display: flex; gap: 22px; font-size: 14.5px; font-weight: 600; }
    .top nav a { text-decoration: none; white-space: nowrap; } .top nav a:hover { text-decoration: underline; }
    main { padding: 44px 0 64px; }
    .eyebrow { font-size: 12px; letter-spacing: .1em; text-transform: uppercase; color: var(--brass); font-weight: 700; }
    h1 { font-family: var(--display); font-weight: 600; letter-spacing: -.015em; font-size: clamp(32px, 4.4vw, 44px); line-height: 1.05; margin-top: 10px; }
    .lede { margin-top: 14px; color: var(--ink-2); max-width: 62ch; }
    .jump { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 22px; }
    .jump a { text-decoration: none; font-size: 14px; font-weight: 600; padding: 8px 14px; border: 1px solid #B9B2A7; border-radius: 999px; background: var(--paper); }
    .jump a:hover { border-color: var(--accent); }
    .terms { margin-top: 30px; background: var(--paper); border: 1px solid var(--line); border-radius: var(--r); padding: 6px 30px 26px; }
    .terms h2 { font-family: var(--display); font-weight: 600; font-size: 22px; margin-top: 26px; padding-top: 4px; scroll-margin-top: 16px; }
    .terms h3 { font-size: 16px; margin-top: 18px; }
    .terms p, .terms ul, .terms ol { margin-top: 12px; color: var(--ink-2); font-size: 15.5px; }
    .terms ul, .terms ol { padding-left: 22px; } .terms li { margin-top: 6px; }
    footer { border-top: 1px solid var(--line); padding: 22px 0 34px; font-size: 13px; color: var(--muted); }
    footer .wrap { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 20px; width: min(1120px, 100% - 40px); }
    footer a { text-decoration: none; } footer a:hover { text-decoration: underline; }
    @media (max-width: 560px) { .wrap, .top .wrap, footer .wrap { width: calc(100% - 32px); } .terms { padding: 2px 18px 20px; } .top img { height: 36px; } .top nav { gap: 16px; font-size: 14px; } main { padding: 30px 0 48px; } }
    @media print { .top nav, .jump, footer { display: none; } body { background: #fff; } .terms { border: 0; padding: 0; } }
  </style>
</head>
<body>
  <header class="top">
    <div class="wrap">
      <a href="/" aria-label="${esc(SHOP_SITE_NAME)}: shop home"><img src="/logo-black.png" alt="${esc(SHOP_SITE_NAME)}" width="133" height="44"></a>
      <nav aria-label="Shop"><a href="/shop.html">Shop</a><a href="/about">About</a><a href="${esc(telOf(phone))}">${esc(phone)}</a></nav>
    </div>
  </header>
  <main>
    <div class="wrap">
      <p class="eyebrow">${esc(SHOP_SITE_NAME)}</p>
      <h1>Terms &amp; Conditions</h1>
      <p class="lede">The terms for appliance sales and returns, installation and service. Questions about an order? Call <a href="${esc(telOf(phone))}">${esc(phone)}</a>.</p>
      <nav class="jump" aria-label="On this page">${terms.sections.map((s) => `<a href="#${s.id}">${s.title}</a>`).join("")}</nav>
      <div class="terms">
${terms.html}
      </div>
    </div>
  </main>
  <footer>
    <div class="wrap">
      <div>${esc(SHOP_SITE_NAME)}${v.address ? " · " + esc(v.address) : ""}</div>
      <div><a href="${esc(telOf(phone))}">${esc(phone)}</a> · <a href="/shop.html">Shop</a> · <a href="/about">About</a></div>
    </div>
  </footer>
</body>
</html>
`;
}
