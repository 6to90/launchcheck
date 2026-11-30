#!/usr/bin/env node
// launchcheck <url> [--json] : pre-launch website audit (headers, TLS, SEO, speed). Zero dependencies.
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import tls from "node:tls";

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
  return f;
}

export function scoreCookies(setCookies) {
  const f = [];
  for (const c of setCookies) {
    const name = c.split("=")[0];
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
  const rows = r.findings.sort((a, b) => b.penalty - a.penalty).map((f) => `| -${f.penalty} | ${f.issue} |`);
  return `# Launch audit: ${r.url}\n\n**Score: ${r.score}/100** · first response ${r.ms}ms · TLS ${r.tlsDaysLeft ?? "?"} days left\n\n` +
    (rows.length ? `| Penalty | Issue |\n|---|---|\n${rows.join("\n")}\n` : "No issues found.\n");
}

export function scoreHeaders(h) {
  const f = [];
  for (const [name, pts, msg] of HEADERS) if (!h.get(name)) f.push([pts, msg]);
  if (!h.get("x-frame-options") && !/frame-ancestors/.test(h.get("content-security-policy") || ""))
    f.push([5, "Clickjacking protection missing (X-Frame-Options / frame-ancestors)"]);
  if (h.get("server") && /\d/.test(h.get("server"))) f.push([2, `Server header leaks version: ${h.get("server")}`]);
  return f;
}

function tlsDaysLeft(host) {
  return new Promise((res) => {
    const s = tls.connect(443, host, { servername: host }, () => {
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
  const findings = [];
  const t0 = Date.now();
  const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(15000) });
  const ms = Date.now() - t0;
  const html = await r.text();
  if (r.status >= 400) findings.push([40, `Page returns HTTP ${r.status}`]);
  if (ms > 1500) findings.push([ms > 3000 ? 10 : 5, `Slow first response: ${ms}ms`]);
  findings.push(...scoreHeaders(r.headers), ...scoreHtml(html), ...scoreCookies(r.headers.getSetCookie()));

  const broken = [];
  await Promise.all(internalLinks(html, new URL(r.url)).map(async (l) => {
    const x = await fetch(l, { method: "HEAD", signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (!x || x.status === 404 || x.status === 410) broken.push(l);
  }));
  if (broken.length) findings.push([Math.min(10, broken.length * 2), `${broken.length} broken internal link(s), e.g. ${broken[0]}`]);

  const days = await tlsDaysLeft(url.hostname);
  if (days === null) findings.push([20, "TLS handshake failed"]);
  else if (days < 14) findings.push([15, `TLS certificate expires in ${days} days`]);

  const http = await fetch(`http://${url.hostname}`, { redirect: "manual", signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (http && !String(http.headers.get("location") || "").startsWith("https://"))
    findings.push([10, "http:// does not redirect to https://"]);

  for (const p of ["/robots.txt", "/sitemap.xml"]) {
    const x = await fetch(new URL(p, url), { signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (!x || !x.ok) findings.push([3, `${p} not found`]);
  }
  const score = Math.max(0, 100 - findings.reduce((a, [p]) => a + p, 0));
  return { url: url.href, score, ms, tlsDaysLeft: days, findings: findings.map(([p, m]) => ({ penalty: p, issue: m })) };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) { // realpath: npx runs us through a symlink
  const [target, flag] = process.argv.slice(2);
  if (!target) { console.error("usage: launchcheck <url> [--json|--md]"); process.exit(2); }
  audit(target).then((r) => {
    if (flag === "--json") return console.log(JSON.stringify(r, null, 2));
    if (flag === "--md") return console.log(toMarkdown(r));
    console.log(`\n${r.url}  score ${r.score}/100  (${r.ms}ms, TLS ${r.tlsDaysLeft ?? "?"}d left)\n`);
    for (const f of r.findings.sort((a, b) => b.penalty - a.penalty)) console.log(` -${String(f.penalty).padEnd(3)} ${f.issue}`);
    process.exit(r.score < 70 ? 1 : 0);
  }).catch((e) => { console.error("audit failed:", e.message); process.exit(2); });
}
