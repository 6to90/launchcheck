# launchcheck

**What would a stranger's browser say about your site on launch day?** One command grades security headers, TLS, SEO tags, broken links and speed out of 100 — with the fix hint on each deduction.
*(한국어: 출시 전 웹사이트 점검 CLI. 보안 헤더·TLS·SEO·깨진 링크·속도를 100점 만점으로 채점합니다.)*

![CI](https://github.com/6to90/launchcheck/actions/workflows/ci.yml/badge.svg) ![license](https://img.shields.io/badge/license-MIT-blue) ![deps](https://img.shields.io/badge/dependencies-0-brightgreen) ![node](https://img.shields.io/badge/node-%E2%89%A518-339933)

```bash
npx github:6to90/launchcheck yoursite.com
```

Real run against a production Next.js app:

```
https://studyos-teal-eta.vercel.app/  score 80/100  (286ms, TLS 60d left)
 -15  CSP missing: XSS has no second line of defense
 -5   og:image missing: link previews will be blank
```

## Use in CI

```yaml
# .github/workflows/launchcheck.yml — weekly, fails if the live site drops below 80
on: { schedule: [{ cron: "0 3 * * 1" }], workflow_dispatch: }
jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: npx github:6to90/launchcheck https://yoursite.com --min-score 80
```

`--md` prints a markdown table you can paste into an issue or a client report; `--json` is for scripts.

## What it checks

- **Security headers**: HSTS, CSP, clickjacking protection, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, server version leaks
- **TLS and redirects**: certificate expiry, http→https redirect, mixed content
- **Cookies**: Secure / HttpOnly / SameSite
- **SEO**: title, meta description, og:image, viewport, lang, canonical, h1, robots.txt, sitemap.xml
- **Health**: HTTP status, first-response time, broken internal links (first 20)

## Exit codes

`0` score ≥ `--min-score` (default 70) · `1` below it · `2` error.

## Limits

Looks at one page (the homepage) with plain HTTP requests — no JavaScript rendering, so client-rendered tags can be reported as missing. Scores are heuristics, not a penetration test. It identifies itself with a `launchcheck` User-Agent; only audit sites you are allowed to test.

## Need a human-reviewed report?

Want prioritized fixes (copy-paste header/CSP config, SEO tags, speed notes) for your site instead of a raw score?

1. Open an issue on this repo with your URL. I reply with the price and the network to pay on.
2. Pay in USDT to `0x0bffbe1961ef6c1d22c14fa222e7849cfc515cd1` **only on the network confirmed in the issue** (the same 0x address exists on several chains; a wrong network can lose funds).
3. The report is delivered after payment is confirmed.

## More pre-launch checks

| Tool | Catches |
|---|---|
| [launchcheck](https://github.com/6to90/launchcheck) | missing security headers, SEO tags, expiring TLS, broken links |
| [secretscan](https://github.com/6to90/secretscan) | API keys and private keys about to be committed |
| [envcheck](https://github.com/6to90/envcheck) | env vars your code needs that `.env.example` forgot |
| [licensecheck](https://github.com/6to90/licensecheck) | GPL/AGPL and unknown licenses hiding in `node_modules` |

Zero dependencies, MIT, one command each. Issues and PRs welcome — see the repo issues for ideas.
