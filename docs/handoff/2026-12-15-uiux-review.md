# UI/UX 점검 (2026-12-15, 실서비스 294adc32, 앱 브라우저)

375px(모바일)·1280px(데스크톱)에서 직접 열어 본 결과. 판매는 꺼진 상태.

| # | 화면 | 발견 | 근거 | 심각도 | 조치 |
|---|---|---|---|---|---|
| 1 | /en (모바일·데스크톱) | 링크 4줄만 있는 첫 화면. 한국어 홈(질문형 헤드라인 + 큰 "한 장 뽑기" 버튼 + 고민 카드)에 비해 첫 행동 유도가 약함 | 스크린샷: 모바일 375, 데스크톱 1280 | 높음 | 영어 홈 첫 화면 개편(검토 통과한 landing-copy.md 문구 사용) |
| 2 | /en/saju/new | 출생 국가가 한국·싱가포르·말레이시아·일본·대만·홍콩 6개뿐. 영어권(미국·영국·캐나다·호주) 없음 | `packages/core/src/saju/abroadPlaces.ts:4` | 높음 | 사장님 승인(12-15) → 4개국 추가(US-007) |
| 3 | /en/birth-card, 결과 화면, /en/saju/new | 월 선택이 숫자 1~12 | read_page 옵션 목록 | 중간 | 영어는 월 이름으로 |
| 4 | /en/birth-card | 제출 버튼이 접근성 트리에서 이름 없음 | read_page `button [ref] type="submit"` | 중간 | 이름 "Find my card" 보장 |
| 5 | /en/birth-card/[card] 결과 | 공유·친구 생일 외 다음 단계 링크 없음 | get_page_text | 중간 | 사주 명식·한 장 뽑기 링크 추가 |
| 6 | /en/now 결과 | "Water card · leaning 'look at other paths too'", "The nickname comes from the card's element and which way it leans" 번역투 | get_page_text | 낮음 | 자연스러운 영어로 |
| 7 | /en (모바일) | 방문 통계 동의창이 화면 절반 이상을 가림 | 스크린샷 | 낮음 | 기록만(동의 문구·법무 영역이라 사장님 확인 후) |
| 8 | /en/saju/grade | 연도 표기 "Byeong-o year (丙午)": 해외 BaZi 사용자는 "Bing Wu"에 익숙 | get_page_text | 낮음 | 기록만(브랜드 표기 결정 필요) |

정상 확인: /en/now 카드 선택→결과, /en/birth-card 계산(1995-05-15 → 35 → 8 Strength 맞음), /en/saju/grade 예시·규칙 설명, 한국어 홈·가격 페이지, 영어 결제 페이지 404(판매 꺼짐).

## 2차 점검 (2026-12-17 0시대, 실서비스 9462c02ad950, 앱 브라우저 tab-10)

한국어 주요 화면을 375(모바일)·1280(데스크톱)에서 다시 열었어. 증거는 같은 시각 `javascript_tool` 측정값(가로 폭·제목·버튼)과 스크린샷(대화 기록).

| # | 화면 | 375 | 1280 | 발견 | 조치 |
|---|---|---|---|---|---|
| 9 | `/` | scrollWidth 375, 32px보다 낮은 버튼 0개 | scrollWidth 1265(스크롤바), 넘침 없음 | 고민 카드의 가격 칩 "사주 연애운 · 4,900원"이 두 줄로 꺾임(타로 칩은 한 줄) | 낮음. 기록만(칩 폭은 디자인 결정) |
| 10 | `/now` | scrollWidth 375 | — | 홈은 반말("한 장 뽑아 봐"), `/now` 안내는 존댓말("골라 주세요", "괜찮아요")로 섞임 | 낮음. 일부러인지 모름 → 사장님 확인 목록 |
| 11 | `/pricing` | scrollWidth 375 | scrollWidth 1265 | 세트 문구가 아직 옛 문장("두 풀이가 하나씩 열려요"). 고친 문장은 `a7be389b`에 있고 다음 배포에 들어감 | 배포 뒤 다시 확인 |

영어 화면(`/en`, `/en/now`, `/en/birth-card`, `/en/saju/new`, `/en/saju/grade`)은 새 영어 주소(`starlog.studioyeolmae.com`)로 배포한 뒤 같은 방식으로 다시 본다(12-16 실서비스 `/en/now` 1280 점검은 progress.txt 22:20 기록).

## 3차 점검 (2026-12-17 3시대, 실서비스 9d5fca037303, 영어 주소 첫 배포 직후)

| # | 화면 | 375 | 1280 | 발견 | 조치 |
|---|---|---|---|---|---|
| 12 | 영어 `/` (`starlog.studioyeolmae.com`) | scrollWidth 375, lang=en, 본문 한글 0 | scrollWidth 1265 | 1차 1번(링크 4줄 첫 화면)은 해결: 큰 "Pull one card, free" 버튼, 도구 카드 4개, 가격 6줄 | 없음 |
| 13 | 영어 `/pricing` | scrollWidth 375, 원화 6개(₩2,900~₩18,900) | scrollWidth 1265 | 글머리 기호 목록에 예시 풀이가 그대로 길게 이어져 밋밋하고 길다. 일반 방문자에겐 구매 버튼 없음(사장님 전용 설정과 맞음) | 중간. 카드형 배치는 다음 디자인 작업 |
| 14 | 영어 `/pay/checkout?product=tarot` | scrollWidth 375 | — | 일반 방문자: "English readings are not on sale yet." 표시(`/api/pay/intl/status` = `{"open":false}`) | 맞음. 사장님 로그인 상태는 사장님 확인 |
| 15 | 영어 `/now` `/birth-card` `/saju/new` `/saju/grade` `/refund` `/contact` `/login` | 200, lang=en (같은 창에서 fetch) | — | 없음 | — |
| 16 | 영어 전 화면 | 방문 통계 동의창이 화면 절반을 가림(1차 7번 그대로) | 오른쪽 아래 작은 창 | 동의 버튼은 사장님 대신 누르지 않음 | 사장님 확인 목록 |
| 17 | 한국어 `/pricing` | — | scrollWidth 1265 | 세트 문장이 새 문장으로 바뀜("한 번 결제로 신년운세와 궁합 풀이를 모두 볼 수 있어요") | 2차 11번 해결 |
