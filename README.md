# launchcheck

Pre-launch website audit in one command. Zero dependencies, Node 18+.

```bash
npx github:6to90/launchcheck yoursite.com
npx github:6to90/launchcheck yoursite.com --json   # for CI
npx github:6to90/launchcheck yoursite.com --md     # paste into an issue / PR / report
```

Checks: security headers (HSTS, CSP, clickjacking, referrer, permissions), TLS expiry,
http→https redirect, title / meta description / og:image / viewport / lang,
canonical tag, cookie flags (Secure/HttpOnly/SameSite), broken internal links (first 20 on the homepage),
robots.txt, sitemap.xml, first-response time. Exits 1 if score < 70 (CI-friendly).

Example output:

```
https://example.com/  score 75/100  (2066ms, TLS 60d left)
 -15  CSP missing: XSS has no second line of defense
 -5   Slow first response: 2066ms
```

CI example: `examples/launchcheck.yml` (weekly scheduled audit that fails under 70).

## Paid: detailed launch-readiness report

Want a human-reviewed report with prioritized fixes (headers/CSP config you can paste, SEO tags, speed notes)?

1. Open an issue on this repo with your URL. We reply with the price and the network to pay on.
2. Pay in USDT to `0x0bffbe1961ef6c1d22c14fa222e7849cfc515cd1` **only on the network confirmed in the issue** (the same 0x address exists on several chains; a wrong network can lose funds).
3. Report delivered after payment is confirmed.

## Limits
Checks the homepage only; it is not a penetration test. Scores are heuristic.

## License
MIT
