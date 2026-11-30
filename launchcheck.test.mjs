import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { audit, internalLinks, scoreCookies, scoreHeaders, scoreHtml, toMarkdown } from "./launchcheck.mjs";

const goodHtml = `<html lang="en"><title>Hello world</title><h1>Hi</h1><meta name="viewport" content="x"><link rel="canonical" href="/">
<meta name="description" content="${"a".repeat(60)}"><meta property="og:image" content="/a.png"></html>`;
assert.equal(scoreHtml("<html></html>").length, 7);
assert.equal(scoreHtml(goodHtml).length, 0);
assert.equal(scoreHtml(goodHtml.replace("</html>", '<img src="http://cdn.example.com/a.png"></html>')).length, 1);
assert.equal(scoreHtml(goodHtml.replace("</html>", '<script src="http://localhost:3000/x.js"></script></html>')).length, 0);

assert.equal(scoreHeaders(new Headers()).length, 6);
const secureHeaders = new Headers({
  "strict-transport-security": "max-age=1",
  "content-security-policy": "frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "permissions-policy": "()",
});
assert.equal(scoreHeaders(secureHeaders).length, 0);
assert.ok(scoreHeaders(new Headers({ server: "nginx/1.2.3" })).some(([, m]) => m.includes("nginx/1.2.3")));
assert.ok(scoreHeaders(new Headers({ server: "nginx/1.2.3\x1b[2J" })).every(([, m]) => !m.includes("\x1b")));

assert.equal(scoreCookies(["sid=1; Secure; HttpOnly; SameSite=Lax"]).length, 0);
assert.equal(scoreCookies(["sid=1"]).length, 3);
assert.equal(scoreCookies(["a=1", "b=2", "c=3"]).length, 3);

const base = new URL("https://a.com/");
assert.deepEqual(
  internalLinks(`<a href="/x">1</a><a href="https://b.com/y">2</a><a href="#top">3</a><a href="mailto:a@b.c">4</a><a href="/x">5</a>`, base),
  ["https://a.com/x"],
);
const many = Array.from({ length: 30 }, (_, i) => `<a href="/p${i}">x</a>`).join("");
assert.equal(internalLinks(many, base).length, 20);

const md = toMarkdown({ url: "https://a.com/", score: 90, ms: 100, tlsDaysLeft: 30, findings: [{ penalty: 10, issue: "x" }] });
assert.match(md, /Score: 90\/100/);
assert.match(md, /\| -10 \| x \|/);
assert.match(toMarkdown({ url: "u", score: 1, ms: 1, tlsDaysLeft: 1, findings: [{ penalty: 1, issue: "a|b" }] }), /a\\\|b/);
assert.match(toMarkdown({ url: "u", score: 100, ms: 1, tlsDaysLeft: null, findings: [] }), /No issues found/);

const server = createServer((req, res) => {
  if (req.url === "/") {
    res.setHeader("set-cookie", "sid=1");
    res.setHeader("server", "demo/9.9");
    res.end(`<html><title>Hello world</title><a href="/ok">ok</a><a href="/gone">gone</a></html>`);
  } else if (req.url === "/ok") {
    res.end("ok");
  } else {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const report = await audit(`http://127.0.0.1:${server.address().port}`);
server.close();
const issues = report.findings.map((f) => f.issue).join("\n");
assert.match(issues, /plain http/);
assert.match(issues, /1 broken internal link/);
assert.match(issues, /\/robots\.txt not found/);
assert.match(issues, /Cookie "sid" missing Secure/);
assert.match(issues, /Server header leaks version: demo\/9\.9/);
assert.ok(report.score < 50);
assert.equal(report.tlsDaysLeft, null);

const script = fileURLToPath(new URL("./launchcheck.mjs", import.meta.url));
const link = join(mkdtempSync(join(tmpdir(), "lchk-")), "launchcheck");
symlinkSync(script, link);
const cli = (...args) => spawnSync(process.execPath, [link, ...args], { encoding: "utf8" });
assert.equal(cli("--help").status, 0);
assert.match(cli("--help").stdout, /--min-score/);
assert.match(cli("--version").stdout, /^\d+\.\d+\.\d+/);
assert.equal(cli().status, 2);
assert.equal(cli("--min-score").status, 2);
assert.equal(cli("http://127.0.0.1:1").status, 2);
console.log("ok");
