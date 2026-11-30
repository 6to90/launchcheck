import assert from "node:assert/strict";
import { scoreHtml, scoreHeaders, scoreCookies, internalLinks, toMarkdown } from "./launchcheck.mjs";

assert.equal(scoreHtml("<html></html>").length, 7, "empty page trips all html checks");
const good = `<html lang="en"><title>Hello world</title><h1>Hi</h1><meta name="viewport" content="x"><link rel="canonical" href="/">
<meta name="description" content="${"a".repeat(60)}"><meta property="og:image" content="/a.png"></html>`;
assert.equal(scoreHtml(good).length, 0);

assert.equal(scoreHeaders(new Headers()).length, 6, "no headers trips all header checks");
const h = new Headers({
  "strict-transport-security": "max-age=1", "content-security-policy": "frame-ancestors 'none'",
  "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "permissions-policy": "()",
});
assert.equal(scoreHeaders(h).length, 0);

assert.equal(scoreCookies(["sid=1; Secure; HttpOnly; SameSite=Lax"]).length, 0);
assert.equal(scoreCookies(["sid=1"]).length, 3, "bare cookie misses all 3 flags");

const base = new URL("https://a.com/");
assert.deepEqual(
  internalLinks(`<a href="/x">1</a><a href="https://b.com/y">2</a><a href="#top">3</a><a href="mailto:a@b.c">4</a><a href="/x">5</a>`, base),
  ["https://a.com/x"], "keeps same-origin only, dedupes, skips anchors and mailto");

const md = toMarkdown({ url: "https://a.com/", score: 90, ms: 100, tlsDaysLeft: 30, findings: [{ penalty: 10, issue: "x" }] });
assert.match(md, /Score: 90\/100/);
assert.match(md, /\| -10 \| x \|/);
assert.equal(scoreHtml(good.replace("</html>", '<img src="http://cdn.example.com/a.png"></html>')).length, 1, "mixed content flagged");
assert.equal(scoreHtml(good.replace("</html>", '<script src="http://localhost:3000/x.js"></script></html>')).length, 0, "localhost http ok");
assert.ok(scoreHeaders(new Headers({ server: "nginx/1.2.3\x1b[2J" })).every(([, m]) => !m.includes("\x1b")), "server header sanitized");
assert.match(toMarkdown({ url: "u", score: 1, ms: 1, tlsDaysLeft: 1, findings: [{ penalty: 1, issue: "a|b" }] }), /a\\\|b/, "pipes escaped in markdown table");
console.log("ok");
