# Starlog · 스타로그

타로·사주를 소재로 한 웹앱입니다. 질문을 고르고 카드를 뽑으면 지식베이스와 LLM을 근거로 리딩을 생성합니다.

- 서비스: <https://starlog.yeolmaeapps.kr>
- Android 앱: `apps/android` (`kr.yeolmaeapps.starlog`) — 웹을 WebView로 띄우고 Play 결제·Google 로그인·AdMob를 붙인 셸

## 구성

| 경로 | 역할 |
| --- | --- |
| `apps/web` | Next.js 16 App Router 웹앱 — OpenNext로 Cloudflare Workers에 배포 |
| `packages/core` | 사주·타로 계산, 리딩 조립 등 공용 로직 |
| `content/kb` | RWS 78장 타로 지식베이스(JSON). 카드별 검수 상태는 `content/kb/README.md`에 표기 |
| `apps/android` | Android 셸 — WebView 브리지, Play Billing, Google 로그인, AdMob 배너 |
| `docs` | 리서치·QA·운영 문서 (만세력 대조, 리딩 품질 평가, QA 기록 등) |

생성 요청은 앱이 Anthropic API를 직접 부르지 않고 별도 Worker(`apps/web/ai-proxy`)를 거칩니다. 데이터는 Cloudflare D1을 씁니다.

## 실행

Node 22.13 이상, pnpm 12.6을 씁니다.

```sh
pnpm install
pnpm dev        # http://localhost:3100
pnpm test
pnpm typecheck
pnpm cf:build   # OpenNext 빌드
```

로컬 미리보기에는 AI 프록시 Worker가 없어 실제 리딩 생성이 실패합니다. 그때는 `STARLOG_AI=mock`으로 띄웁니다. 운영 배포는 `pnpm deploy`이며, 프록시 Worker(`apps/web/ai-proxy`)를 먼저 배포해야 합니다.
