<div align="center">

**English** · [한국어](docs/readme/README_ko.md)

# launchcheck: Grade Your Site Before Launch

### One command for security headers, TLS, SEO tags, broken links, and speed.

**Find out what a stranger's browser says about your site, before launch day.**

[![CI](https://github.com/6to90/launchcheck/actions/workflows/ci.yml/badge.svg)](https://github.com/6to90/launchcheck/actions/workflows/ci.yml)
[![GitHub stars](https://img.shields.io/github/stars/6to90/launchcheck?style=flat-square&logo=github)](https://github.com/6to90/launchcheck/stargazers)
[![MIT license](https://img.shields.io/badge/license-MIT-f4c430?style=flat-square)](LICENSE)
![dependencies: 0](https://img.shields.io/badge/dependencies-0-brightgreen?style=flat-square)
![node 18+](https://img.shields.io/badge/node-%E2%89%A518-339933?style=flat-square)

**[Source](https://github.com/6to90/launchcheck) · [Issues](https://github.com/6to90/launchcheck/issues) · [LLM Community](https://www.llm-community.com/board/showcase)**

[Quick start](#quick-start) · [Real runs](#real-runs) · [How it works](#how-it-works) · [What it checks](#what-it-checks) · [FAQ](#faq) · [Documentation](#documentation)

<code>npx github:6to90/launchcheck yoursite.com</code>

</div>

> [!IMPORTANT]
> Get launchcheck only from [6to90/launchcheck](https://github.com/6to90/launchcheck). Run it with `npx github:6to90/launchcheck`; it has zero dependencies and does not install anything else. A similarly named package or a copied README does not make a download official.

<div align="center">

<br />

<img src="docs/assets/demo.svg" alt="launchcheck terminal output from a real run" width="900" />

<br /><br />

</div>

---

You deployed. Did you forget the CSP header? Is the link preview blank because `og:image` is missing? Does the TLS certificate expire next week? launchcheck grades the homepage out of 100 and puts the reason and fix hint on every deduction.

It makes plain HTTP requests, needs no account and no API key, and has zero dependencies.

## Quick start

Needs [Node.js 18+](https://nodejs.org/). Nothing to install: `npx` fetches it from GitHub and runs it.

```bash
npx github:6to90/launchcheck yoursite.com           # grade a site
npx github:6to90/launchcheck yoursite.com --md      # markdown report for an issue or client
npx github:6to90/launchcheck yoursite.com --json    # for scripts
```

### Fail CI when the live site drops

```yaml
# .github/workflows/launchcheck.yml
on: { schedule: [{ cron: "0 3 * * 1" }], workflow_dispatch: }
jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: npx github:6to90/launchcheck https://yoursite.com --min-score 80
```

## Real runs

<table>
<tbody>
<tr>
<td>
<h3>Grade a production Next.js app</h3>
<p>A real run against a deployed app: 80/100, with a CSP gap and a missing `og:image` called out and explained.</p>
</td>
</tr>
<tr>
<td>
<h3>Weekly check in CI</h3>
<p>A scheduled workflow fails the build when the score drops below your threshold (`--min-score`).</p>
</td>
</tr>
<tr>
<td>
<h3>A report you can paste</h3>
<p>`--md` prints a markdown table: paste it into an issue, a PR or a client report.</p>
</td>
</tr>
</tbody>
</table>

## How it works

launchcheck fetches your homepage once (body capped at 1 MB), reads the response headers and cookies, opens a TLS connection to read the certificate, checks the http→https redirect, `robots.txt` and `sitemap.xml`, and HEADs up to 20 internal links. Each finding subtracts points from 100.

## What it checks

- **Security headers**: HSTS, CSP, clickjacking protection, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, server version leaks
- **TLS and redirects**: certificate expiry, http→https redirect, mixed content
- **Cookies**: `Secure`, `HttpOnly`, `SameSite`
- **SEO**: title, meta description, `og:image`, viewport, `lang`, canonical, `h1`, `robots.txt`, `sitemap.xml`
- **Health**: HTTP status, first-response time, broken internal links (first 20)

### Exit codes

`0` score ≥ `--min-score` (default 70) · `1` below it · `2` error.

### Limits

One page (the homepage), no JavaScript rendering, heuristic scoring.

## FAQ

<details>
<summary><strong>Does it run a real browser?</strong></summary>

No. It uses plain HTTP requests, so tags injected by client-side JavaScript can be reported as missing. Treat those as hints and verify in a browser.

</details>

<details>
<summary><strong>Can I audit any site?</strong></summary>

Only audit sites you are allowed to test. The tool identifies itself with a `launchcheck` User-Agent and sends a handful of requests.

</details>

<details>
<summary><strong>Is the score a security audit?</strong></summary>

No. The score is a heuristic checklist, not a penetration test.

</details>

## Documentation

- [Source](launchcheck.mjs): a single file, no build step.
- [Tests](launchcheck.test.mjs): `npm test` (Node 18, 20 and 22 in CI).
- [CI workflow](.github/workflows/ci.yml)
- [Security policy](SECURITY.md)

## Community & Support

- **Bugs, false positives, ideas**: [Open a GitHub issue](https://github.com/6to90/launchcheck/issues)
- **Discussion**: the project posts on [LLM Community](https://www.llm-community.com/board/showcase)
- **Star the repo if it saved you a deploy.**

## Need a human-reviewed report?

Want prioritized fixes (copy-paste header/CSP config, SEO tags, speed notes) for your site instead of a raw score?

1. Open an issue on this repo with your URL. I reply with the price and the network to pay on.
2. Pay in USDT to `0x0bffbe1961ef6c1d22c14fa222e7849cfc515cd1` **only on the network confirmed in the issue** (the same 0x address exists on several chains; a wrong network can lose funds).
3. The report is delivered after payment is confirmed.

## More pre-launch checks

| Tool | Catches |
|---|---|
| [secretscan](https://github.com/6to90/secretscan) | API keys and private keys about to be committed |
| [envcheck](https://github.com/6to90/envcheck) | env vars your code needs that `.env.example` forgot |
| [licensecheck](https://github.com/6to90/licensecheck) | GPL/AGPL and unknown licenses hiding in `node_modules` |

## Contributing

Found a false positive or a missing pattern? [Open an issue](https://github.com/6to90/launchcheck/issues) with the smallest example you can share, or [send a pull request](https://github.com/6to90/launchcheck/pulls).

See [CONTRIBUTING.md](CONTRIBUTING.md) for the dev setup. Tests run with `npm test`.

## Disclaimer

Use launchcheck only on projects and sites you own or are authorized to examine. Results are heuristic; they are not a security audit or legal advice and come with no warranty.

## License

[MIT](LICENSE)

launchcheck has zero dependencies, so there is no third-party code to attribute.
