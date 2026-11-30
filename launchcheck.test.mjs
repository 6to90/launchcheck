import assert from "node:assert/strict";
import { scoreHtml, scoreHeaders } from "./launchcheck.mjs";

assert.equal(scoreHtml("<html></html>").length, 5, "empty page trips all 5 html checks");
const good = `<html lang="en"><title>Hello world</title><meta name="viewport" content="x">
<meta name="description" content="${"a".repeat(60)}"><meta property="og:image" content="/a.png"></html>`;
assert.equal(scoreHtml(good).length, 0);

assert.equal(scoreHeaders(new Headers()).length, 6, "no headers trips all header checks");
const h = new Headers({
  "strict-transport-security": "max-age=1", "content-security-policy": "frame-ancestors 'none'",
  "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "permissions-policy": "()",
});
assert.equal(scoreHeaders(h).length, 0);
console.log("ok");
