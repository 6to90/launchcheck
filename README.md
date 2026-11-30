# launchcheck

Pre-launch website audit in one command. Zero dependencies, Node 18+.

```bash
npx github:6to90/launchcheck yoursite.com
npx github:6to90/launchcheck yoursite.com --json   # for CI
```

Checks: security headers (HSTS, CSP, clickjacking, referrer, permissions), TLS expiry,
http→https redirect, title / meta description / og:image / viewport / lang,
robots.txt, sitemap.xml, first-response time. Exits 1 if score < 70 (CI-friendly).

Example output:

```
https://example.com/  score 75/100  (2066ms, TLS 60d left)
 -15  CSP missing: XSS has no second line of defense
 -5   Slow first response: 2066ms
```

## Limits
Checks the homepage only; it is not a penetration test. Scores are heuristic.

## License
MIT
