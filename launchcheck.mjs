#!/usr/bin/env node
import { readFileSync, realpathSync } from "node:fs";
import tls from "node:tls";
import { fileURLToPath } from "node:url";

const VERSION = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version;
const USER_AGENT = `launchcheck/${VERSION} (+https://github.com/6to90/launchcheck)`;
const MAX_BODY_BYTES = 1_000_000;
const MAX_LINKS = 20;
const MAX_COOKIE_FINDINGS = 3;
const DEFAULT_MIN_SCORE = 70;

const clean = (v) => String(v).replace(/[\x00-\x1f\x7f-\x9f]/g, "?");

const REQUIRED_HEADERS = [
  ["strict-transport-security", 15, "HSTS missing: browsers may use http"],
  ["content-security-policy", 15, "CSP missing: XSS has no second line of defense"],
  ["x-content-type-options", 5, "X-Content-Type-Options: nosniff missing"],
  ["referrer-policy", 5, "Referrer-Policy missing: full URLs leak to other sites"],
  ["permissions-policy", 5, "Permissions-Policy missing"],
];

export function scoreHtml(html) {
  const findings = [];
  const has = (re) => re.test(html);
  if (!has(/<title>[^<]{5,}/i)) findings.push([10, "No <title> or too short"]);
  if (!has(/<meta[^>]+name=["']description["'][^>]+content=["'][^"']{50,}/i)) findings.push([10, "meta description missing or under 50 chars"]);
  if (!has(/<meta[^>]+property=["']og:image["']/i)) findings.push([5, "og:image missing: link previews will be blank"]);
  if (!has(/<meta[^>]+name=["']viewport["']/i)) findings.push([5, "viewport meta missing: broken on mobile"]);
  if (!has(/<html[^>]+lang=/i)) findings.push([3, "<html lang> missing"]);
  if (!has(/<link[^>]+rel=["']canonical["']/i)) findings.push([3, "canonical link missing: duplicate-URL SEO risk"]);
  if (!has(/<h1[\s>]/i)) findings.push([2, "No <h1> on the page"]);
  if (has(/\b(?:src|href)=["']http:\/\/(?!localhost)/i)) findings.push([5, "Mixed content: http:// resources on an https page"]);
  return findings;
}

export function scoreHeaders(headers) {
  const findings = [];
  for (const [name, points, message] of REQUIRED_HEADERS) {
    if (!headers.get(name)) findings.push([points, message]);
  }
  const framed = headers.get("x-frame-options") || /frame-ancestors/.test(headers.get("content-security-policy") || "");
  if (!framed) findings.push([5, "Clickjacking protection missing (X-Frame-Options / frame-ancestors)"]);
  const server = headers.get("server");
  if (server && /\d/.test(server)) findings.push([2, `Server header leaks version: ${clean(server)}`]);
  return findings;
}

export function scoreCookies(setCookies) {
  const findings = [];
  for (const cookie of setCookies) {
    const name = clean(cookie.split("=")[0]);
    for (const flag of ["Secure", "HttpOnly", "SameSite"]) {
      if (!cookie.toLowerCase().includes(flag.toLowerCase())) findings.push([3, `Cookie "${name}" missing ${flag}`]);
    }
  }
  return findings.slice(0, MAX_COOKIE_FINDINGS);
}

export function internalLinks(html, base) {
  const links = new Set();
  for (const m of html.matchAll(/<a[^>]+href=["']([^"'#]+)["']/gi)) {
    try {
      const url = new URL(m[1], base);
      if (url.origin === base.origin && /^https?:$/.test(url.protocol)) links.add(url.href);
    } catch {
      continue;
    }
  }
  return [...links].slice(0, MAX_LINKS);
}

export function toMarkdown(report) {
  const rows = [...report.findings]
    .sort((a, b) => b.penalty - a.penalty)
    .map((f) => `| -${f.penalty} | ${f.issue.replace(/\|/g, "\\|")} |`);
  const head = `# Launch audit: ${report.url}\n\n**Score: ${report.score}/100** · first response ${report.ms}ms · TLS ${report.tlsDaysLeft ?? "?"} days left\n\n`;
  return head + (rows.length ? `| Penalty | Issue |\n|---|---|\n${rows.join("\n")}\n` : "No issues found.\n");
}

async function readCapped(res) {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.length;
    text += decoder.decode(value, { stream: true });
    if (bytes >= MAX_BODY_BYTES) {
      await reader.cancel();
      break;
    }
  }
  return text;
}

function tlsDaysLeft(host, port) {
  return new Promise((resolve) => {
    const socket = tls.connect(port, host, { servername: host }, () => {
      const cert = socket.getPeerCertificate();
      socket.end();
      resolve(Math.floor((new Date(cert.valid_to) - Date.now()) / 864e5));
    });
    socket.setTimeout(8000, () => {
      socket.destroy();
      resolve(null);
    });
    socket.on("error", () => resolve(null));
  });
}

export async function audit(input) {
  const url = new URL(/^https?:/.test(input) ? input : `https://${input}`);
  const request = (ms, init = {}) => ({ signal: AbortSignal.timeout(ms), headers: { "user-agent": USER_AGENT }, ...init });
  const findings = [];

  const started = Date.now();
  const res = await fetch(url, request(15000, { redirect: "follow" }));
  const ms = Date.now() - started;
  const html = await readCapped(res);
  const finalUrl = new URL(res.url);
  const secure = finalUrl.protocol === "https:";

  if (res.status >= 400) findings.push([40, `Page returns HTTP ${res.status}`]);
  if (ms > 1500) findings.push([ms > 3000 ? 10 : 5, `Slow first response: ${ms}ms`]);
  findings.push(...scoreHeaders(res.headers), ...scoreHtml(html), ...scoreCookies(res.headers.getSetCookie()));
  if (!secure) findings.push([20, "Site is served over plain http://"]);

  const broken = [];
  await Promise.all(internalLinks(html, finalUrl).map(async (link) => {
    const head = await fetch(link, request(8000, { method: "HEAD" })).catch(() => null);
    if (!head || head.status === 404 || head.status === 410) broken.push(link);
  }));
  if (broken.length) findings.push([Math.min(10, broken.length * 2), `${broken.length} broken internal link(s), e.g. ${clean(broken[0])}`]);

  let tlsDays = null;
  if (secure) {
    tlsDays = await tlsDaysLeft(finalUrl.hostname, Number(finalUrl.port) || 443);
    if (tlsDays === null) findings.push([20, "TLS handshake failed"]);
    else if (tlsDays < 14) findings.push([15, `TLS certificate expires in ${tlsDays} days`]);

    const plain = await fetch(`http://${finalUrl.host}`, request(8000, { redirect: "manual" })).catch(() => null);
    if (plain && !String(plain.headers.get("location") || "").startsWith("https://")) findings.push([10, "http:// does not redirect to https://"]);
  }

  for (const path of ["/robots.txt", "/sitemap.xml"]) {
    const file = await fetch(new URL(path, finalUrl), request(8000)).catch(() => null);
    if (!file || !file.ok) findings.push([3, `${path} not found`]);
  }

  const score = Math.max(0, 100 - findings.reduce((sum, [points]) => sum + points, 0));
  return { url: finalUrl.href, score, ms, tlsDaysLeft: tlsDays, findings: findings.map(([penalty, issue]) => ({ penalty, issue })) };
}

const HELP = `launchcheck <url> [--json|--md] [--min-score N]
  Checks security headers, TLS expiry, SEO tags, broken links and first-response speed.
  --json / --md   machine-readable / markdown report
  --min-score N   exit 1 if the score is below N (default ${DEFAULT_MIN_SCORE})
Exit: 0 ok, 1 below min score, 2 error.`;

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log(HELP);
    process.exit(0);
  }
  if (args.includes("--version") || args.includes("-v")) {
    console.log(VERSION);
    process.exit(0);
  }
  const minIndex = args.indexOf("--min-score");
  const minScore = minIndex >= 0 ? Number(args[minIndex + 1]) : DEFAULT_MIN_SCORE;
  const target = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--min-score");
  if (!target || Number.isNaN(minScore)) {
    console.error(HELP);
    process.exit(2);
  }
  audit(target)
    .then((report) => {
      if (args.includes("--json")) {
        console.log(JSON.stringify(report, null, 2));
      } else if (args.includes("--md")) {
        console.log(toMarkdown(report));
      } else {
        console.log(`\n${clean(report.url)}  score ${report.score}/100  (${report.ms}ms, TLS ${report.tlsDaysLeft ?? "?"}d left)\n`);
        for (const f of [...report.findings].sort((a, b) => b.penalty - a.penalty)) console.log(` -${String(f.penalty).padEnd(3)} ${clean(f.issue)}`);
        if (!report.findings.length) console.log(" No issues found.");
      }
      process.exit(report.score < minScore ? 1 : 0);
    })
    .catch((e) => {
      console.error("audit failed:", clean(e.cause?.code ?? e.message));
      process.exit(2);
    });
}
