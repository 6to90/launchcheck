#!/usr/bin/env node
// launchcheck <url> [--json|--md] : pre-launch website audit (security headers, TLS, SEO, speed). Zero dependencies.
import { readFileSync, realpathSync } from "node:fs";
import tls from "node:tls";
import { fileURLToPath } from "node:url";

const VERSION = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version;
const UA = `launchcheck/${VERSION} (+https://github.com/6to90/launchcheck)`;
const clean = (v) => String(v).replace(/[\x00-\x1f\x7f-\x9f]/g, "?"); // page and header content is untrusted: no terminal escapes

const HEADERS = [
  ["strict-transport-security", 15, "HSTS missing: browsers may use http"],
  ["content-security-policy", 15, "CSP missing: XSS has no second line of defense"],
  ["x-content-type-options", 5, "X-Content-Type-Options: nosniff missing"],
  ["referrer-policy", 5, "Referrer-Policy missing: full URLs leak to other sites"],
  ["permissions-policy", 5, "Permissions-Policy missing"],
];

export function scoreHtml(html) {
  const f = [];
  const has = (re) => re.test(html);
  if (!has(/<title>[^<]{5,}/i)) f.push([10, "No <title> or too short"]);
  if (!has(/<meta[^>]+name=["']description["'][^>]+content=["'][^"']{50,}/i)) f.push([10, "meta description missing or under 50 chars"]);
  if (!has(/<meta[^>]+property=["']og:image["']/i)) f.push([5, "og:image missing: link previews will be blank"]);
  if (!has(/<meta[^>]+name=["']viewport["']/i)) f.push([5, "viewport meta missing: broken on mobile"]);
  if (!has(/<html[^>]+lang=/i)) f.push([3, "<html lang> missing"]);
  if (!has(/<link[^>]+rel=["']canonical["']/i)) f.push([3, "canonical link missing: duplicate-URL SEO risk"]);
  if (!has(/<h1[\s>]/i)) f.push([2, "No <h1> on the page"]);
  if (has(/\b(?:src|href)=["']http:\/\/(?!localhost)/i)) f.push([5, "Mixed content: http:// resources on an https page"]);
  return f;
}

export function scoreHeaders(h) {
  const f = [];
  for (const [name, pts, msg] of HEADERS) if (!h.get(name)) f.push([pts, msg]);
  if (!h.get("x-frame-options") && !/frame-ancestors/.test(h.get("content-security-policy") || ""))
    f.push([5, "Clickjacking protection missing (X-Frame-Options / frame-ancestors)"]);
  if (h.get("server") && /\d/.test(h.get("server"))) f.push([2, `Server header leaks version: ${clean(h.get("server"))}`]);
  return f;
}

export function scoreCookies(setCookies) {
  const f = [];
  for (const c of setCookies) {
    const name = clean(c.split("=")[0]);
    for (const [flag, msg] of [["secure", "Secure"], ["httponly", "HttpOnly"], ["samesite", "SameSite"]])
      if (!c.toLowerCase().includes(flag)) f.push([3, `Cookie "${name}" missing ${msg}`]);
  }
  return f.slice(0, 3); // shortcut: cap noise at 3 findings, raise if reports need per-cookie detail
}

export function internalLinks(html, base) {
  const out = new Set();
  for (const m of html.matchAll(/<a[^>]+href=["']([^"'#]+)["']/gi)) {
    try {
      const u = new URL(m[1], base);
      if (u.origin === base.origin && /^https?:$/.test(u.protocol)) out.add(u.href);
    } catch { /* ignore malformed href */ }
  }
  return [...out].slice(0, 20); // shortcut: first 20 links only, raise for full crawl
}

export function toMarkdown(r) {
  const rows = [...r.findings].sort((a, b) => b.penalty - a.penalty).map((f) => `| -${f.penalty} | ${f.issue.replace(/\|/g, "\\|")} |`);
  return `# Launch audit: ${r.url}\n\n**Score: ${r.score}/100** · first response ${r.ms}ms · TLS ${r.tlsDaysLeft ?? "?"} days left\n\n` +
    (rows.length ? `| Penalty | Issue |\n|---|---|\n${rows.join("\n")}\n` : "No issues found.\n");
}

// Read at most `max` bytes so a hostile or huge page cannot exhaust memory.
async function readCapped(res, max = 1_000_000) {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const dec = new TextDecoder();
  let out = "", n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length; out += dec.decode(value, { stream: true });
    if (n >= max) { await reader.cancel(); break; }
  }
  return out;
}

function tlsDaysLeft(host, port = 443) {
  return new Promise((res) => {
    const s = tls.connect(port, host, { servername: host }, () => {
      const c = s.getPeerCertificate();
      s.end();
      res(Math.floor((new Date(c.valid_to) - Date.now()) / 864e5));
    });
    s.setTimeout(8000, () => { s.destroy(); res(null); });
    s.on("error", () => res(null));
  });
}

export async function audit(input) {
  const url = new URL(/^https?:/.test(input) ? input : `https://${input}`);
  const opts = (ms, extra = {}) => ({ signal: AbortSignal.timeout(ms), headers: { "user-agent": UA }, ...extra });
  const findings = [];
  const t0 = Date.now();
  const r = await fetch(url, opts(15000, { redirect: "follow" }));
  const ms = Date.now() - t0;
  const html = await readCapped(r);
  const finalUrl = new URL(r.url);
  if (r.status >= 400) findings.push([40, `Page returns HTTP ${r.status}`]);
  if (ms > 1500) findings.push([ms > 3000 ? 10 : 5, `Slow first response: ${ms}ms`]);
  findings.push(...scoreHeaders(r.headers), ...scoreHtml(html), ...scoreCookies(r.headers.getSetCookie()));
  if (finalUrl.protocol === "http:") findings.push([20, "Site is served over plain http://"]);

  const broken = [];
  await Promise.all(internalLinks(html, finalUrl).map(async (l) => {
    const x = await fetch(l, opts(8000, { method: "HEAD" })).catch(() => null);
    if (!x || x.status === 404 || x.status === 410) broken.push(l);
  }));
  if (broken.length) findings.push([Math.min(10, broken.length * 2), `${broken.length} broken internal link(s), e.g. ${clean(broken[0])}`]);

  const days = finalUrl.protocol === "https:" ? await tlsDaysLeft(finalUrl.hostname, Number(finalUrl.port) || 443) : null;
  if (finalUrl.protocol === "https:") {
    if (days === null) findings.push([20, "TLS handshake failed"]);
    else if (days < 14) findings.push([15, `TLS certificate expires in ${days} days`]);
  }

  const http = await fetch(`http://${finalUrl.host}`, opts(8000, { redirect: "manual" })).catch(() => null);
  if (finalUrl.protocol === "https:" && http && !String(http.headers.get("location") || "").startsWith("https://"))
    findings.push([10, "http:// does not redirect to https://"]);

  for (const p of ["/robots.txt", "/sitemap.xml"]) {
    const x = await fetch(new URL(p, finalUrl), opts(8000)).catch(() => null);
    if (!x || !x.ok) findings.push([3, `${p} not found`]);
  }
  const score = Math.max(0, 100 - findings.reduce((a, [p]) => a + p, 0));
  return { url: finalUrl.href, score, ms, tlsDaysLeft: days, findings: findings.map(([p, m]) => ({ penalty: p, issue: m })) };
}

const HELP = `launchcheck <url> [--json|--md] [--min-score N]
  Checks security headers, TLS expiry, SEO tags, broken links and first-response speed.
  --json / --md   machine-readable / markdown report
  --min-score N   exit 1 if the score is below N (default 70)
Exit: 0 ok, 1 below min score, 2 error.`;

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) { // realpath: npx runs us via a symlink
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) { console.log(HELP); process.exit(0); }
  if (args.includes("--version")) { console.log(VERSION); process.exit(0); }
  const mi = args.indexOf("--min-score");
  const minScore = mi >= 0 ? Number(args[mi + 1]) : 70;
  const target = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--min-score");
  if (!target || Number.isNaN(minScore)) { console.error(HELP); process.exit(2); }
  audit(target).then((r) => {
    if (args.includes("--json")) console.log(JSON.stringify(r, null, 2));
    else if (args.includes("--md")) console.log(toMarkdown(r));
    else {
      console.log(`\n${clean(r.url)}  score ${r.score}/100  (${r.ms}ms, TLS ${r.tlsDaysLeft ?? "?"}d left)\n`);
      for (const f of [...r.findings].sort((a, b) => b.penalty - a.penalty)) console.log(` -${String(f.penalty).padEnd(3)} ${clean(f.issue)}`);
      if (!r.findings.length) console.log(" No issues found.");
    }
    process.exit(r.score < minScore ? 1 : 0);
  }).catch((e) => { console.error("audit failed:", clean(e.cause?.code ?? e.message)); process.exit(2); });
}
