<div align="center">

[English](../../README.md) · **한국어**

# launchcheck: 출시 전에 내 사이트 채점하기

### 보안 헤더, TLS, SEO 태그, 깨진 링크, 속도를 한 줄로 점검합니다.

**출시 날이 오기 전에, 낯선 사람의 브라우저가 내 사이트를 어떻게 보는지 확인하세요.**

[![CI](https://github.com/6to90/launchcheck/actions/workflows/ci.yml/badge.svg)](https://github.com/6to90/launchcheck/actions/workflows/ci.yml)
[![GitHub stars](https://img.shields.io/github/stars/6to90/launchcheck?style=flat-square&logo=github)](https://github.com/6to90/launchcheck/stargazers)
[![MIT license](https://img.shields.io/badge/license-MIT-f4c430?style=flat-square)](LICENSE)
![dependencies: 0](https://img.shields.io/badge/dependencies-0-brightgreen?style=flat-square)
![node 18+](https://img.shields.io/badge/node-%E2%89%A518-339933?style=flat-square)

**[Source](https://github.com/6to90/launchcheck) · [Issues](https://github.com/6to90/launchcheck/issues) · [LLM Community](https://www.llm-community.com/board/showcase)**

[빠른 시작](#빠른-시작) · [실제 실행 결과](#실제-실행-결과) · [동작 방식](#동작-방식) · [무엇을 점검하나요](#무엇을-점검하나요) · [자주 묻는 질문](#자주-묻는-질문) · [문서](#문서)

<code>npx github:6to90/launchcheck yoursite.com</code>

</div>

> [!IMPORTANT]
> launchcheck은(는) [6to90/launchcheck](https://github.com/6to90/launchcheck)에서만 받으세요. `npx github:6to90/launchcheck`로 실행하며, 의존성이 0이라 다른 것을 설치하지 않습니다. 이름이 비슷한 패키지나 복사된 README는 공식 배포를 뜻하지 않습니다.

<div align="center">

<br />

<img src="../assets/demo.svg" alt="launchcheck terminal output from a real run" width="900" />

<br /><br />

</div>

---

배포했는데 CSP 헤더를 빠뜨리진 않았나요? `og:image`가 없어서 링크 미리보기가 빈 카드로 뜨진 않나요? TLS 인증서가 다음 주에 만료되진 않나요? launchcheck는 홈페이지를 100점 만점으로 채점하고, 감점마다 이유와 수정 힌트를 붙입니다.

단순 HTTP 요청만 사용하고, 계정이나 API 키가 필요 없으며, 의존성이 0입니다.

## 빠른 시작

Needs [Node.js 18+](https://nodejs.org/). Nothing to install: `npx` fetches it from GitHub and runs it.

```bash
npx github:6to90/launchcheck yoursite.com           # grade a site
npx github:6to90/launchcheck yoursite.com --md      # markdown report for an issue or client
npx github:6to90/launchcheck yoursite.com --json    # for scripts
```

### 라이브 사이트 점수가 떨어지면 CI 실패시키기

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

## 실제 실행 결과

<table>
<tbody>
<tr>
<td>
<h3>실제 배포된 Next.js 앱 채점</h3>
<p>배포된 앱을 실제로 돌린 결과입니다. 80/100이고, CSP 누락과 `og:image` 누락이 이유와 함께 표시됩니다.</p>
</td>
</tr>
<tr>
<td>
<h3>CI에서 매주 점검</h3>
<p>예약된 워크플로가 점수가 기준(`--min-score`) 아래로 떨어지면 빌드를 실패시킵니다.</p>
</td>
</tr>
<tr>
<td>
<h3>그대로 붙여넣는 리포트</h3>
<p>`--md`는 마크다운 표를 출력합니다. 이슈, PR, 클라이언트 리포트에 그대로 붙여넣으세요.</p>
</td>
</tr>
</tbody>
</table>

## 동작 방식

launchcheck는 홈페이지를 한 번 가져와(본문은 1MB까지만 읽음) 응답 헤더와 쿠키를 읽고, TLS 연결로 인증서를 확인하고, http→https 리다이렉트, `robots.txt`, `sitemap.xml`을 점검하고, 내부 링크 최대 20개를 HEAD로 확인합니다. 발견된 항목마다 100점에서 감점됩니다.

## 무엇을 점검하나요

- **보안 헤더**: HSTS, CSP, 클릭재킹 방어, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, 서버 버전 노출
- **TLS와 리다이렉트**: 인증서 만료일, http→https 리다이렉트, mixed content
- **쿠키**: `Secure`, `HttpOnly`, `SameSite`
- **SEO**: title, meta description, `og:image`, viewport, `lang`, canonical, `h1`, `robots.txt`, `sitemap.xml`
- **상태**: HTTP 상태 코드, 첫 응답 시간, 깨진 내부 링크(처음 20개)

### 종료 코드

`0` 점수가 `--min-score`(기본 70) 이상 · `1` 미만 · `2` 오류.

### 한계

페이지 하나(홈페이지)만 보고, JavaScript를 렌더링하지 않으며, 점수는 휴리스틱입니다.

## 자주 묻는 질문

<details>
<summary><strong>실제 브라우저를 쓰나요?</strong></summary>

아니요. 단순 HTTP 요청만 사용하므로, 클라이언트 JavaScript가 넣는 태그는 없다고 나올 수 있습니다. 힌트로 보고 브라우저에서 확인하세요.

</details>

<details>
<summary><strong>아무 사이트나 점검해도 되나요?</strong></summary>

테스트할 권한이 있는 사이트만 점검하세요. 이 도구는 `launchcheck` User-Agent로 자신을 밝히고 몇 개의 요청만 보냅니다.

</details>

<details>
<summary><strong>점수가 보안 감사인가요?</strong></summary>

아니요. 점수는 휴리스틱 체크리스트이며 모의해킹이 아닙니다.

</details>

## 문서

- [소스](../../launchcheck.mjs): 빌드 단계 없는 단일 파일.
- [테스트](../../launchcheck.test.mjs): `npm test` (CI에서 Node 18, 20, 22).
- [CI 워크플로](../../.github/workflows/ci.yml)
- [보안 정책](../../SECURITY.md)

## 커뮤니티 & 지원

- **버그, 오탐, 아이디어**: [GitHub 이슈 열기](https://github.com/6to90/launchcheck/issues)
- **토론**: [LLM 커뮤니티](https://www.llm-community.com/board/showcase)에도 글을 올립니다
- **배포 사고를 막아 줬다면 저장소에 스타를 눌러 주세요.**

## 사람이 검토한 리포트가 필요하신가요?

점수만이 아니라 우선순위별 수정안(복붙 가능한 헤더/CSP 설정, SEO 태그, 속도 메모)이 필요하신가요?

1. 이 저장소에 URL과 함께 이슈를 열어 주세요. 가격과 결제할 네트워크를 답해 드립니다.
2. `0x0bffbe1961ef6c1d22c14fa222e7849cfc515cd1` 주소로 USDT를 보내되, **이슈에서 확인된 네트워크로만** 보내세요(같은 0x 주소가 여러 체인에 존재하므로 네트워크를 잘못 고르면 자금을 잃을 수 있습니다).
3. 입금 확인 후 리포트를 전달합니다.

## 출시 전 점검 도구 모음

| 도구 | 잡아내는 것 |
|---|---|
| [secretscan](https://github.com/6to90/secretscan) | 커밋 직전의 API 키·개인키 |
| [envcheck](https://github.com/6to90/envcheck) | `.env.example`에 빠진, 코드가 쓰는 환경변수 |
| [licensecheck](https://github.com/6to90/licensecheck) | `node_modules`에 숨은 GPL/AGPL·불명 라이선스 |

## 기여하기

오탐이나 빠진 패턴을 찾으셨나요? 공유할 수 있는 가장 작은 예시와 함께 [이슈를 열어](https://github.com/6to90/launchcheck/issues) 주시거나 [풀 리퀘스트](https://github.com/6to90/launchcheck/pulls)를 보내 주세요.

개발 환경은 [CONTRIBUTING.md](../../CONTRIBUTING.md)를 보세요. 테스트는 `npm test`로 실행합니다.

## 면책

launchcheck은(는) 직접 소유했거나 점검 권한이 있는 프로젝트와 사이트에만 사용하세요. 결과는 휴리스틱이며 보안 감사나 법률 자문이 아니고, 어떠한 보증도 제공하지 않습니다.

## 라이선스

[MIT](../../LICENSE)

launchcheck은(는) 의존성이 0이라 별도로 표기할 서드파티 코드가 없습니다.
