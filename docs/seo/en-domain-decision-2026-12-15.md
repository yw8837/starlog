# 영어판 주소 결정 (2026-12-15)

## 결정
- 영어판 앱과 영어 가이드: `https://starlog.studioyeolmae.com` (사장님 결정 12-15, 가이드 위치 "새 주소에 두고 심사")
- 한국어판: `starlog.yeolmaeapps.kr`, 한국어 가이드 `yeolmaeapps.kr` 그대로
- `studioyeolmae.com` 본 주소는 열매스튜디오 사이트라 건드리지 않음 (2026-12-15 응답 확인: `WebSite` 이름 "열매스튜디오")

## 근거
| 사실 | 출처 (2026-12-15 열람) |
|---|---|
| 구글이 일반 도메인처럼 취급하는 국가 도메인 20개: .ad .ai .as .bz .cc .cd .co .dj .fm .io .la .me .ms .nu .sc .sr .su .tv .tk .ws. **.kr 없음** | developers.google.com/search/docs/specialty/international/managing-multi-regional-sites (한국어판에서 직접 확인) |
| 국가 도메인은 해당 국가를 노리는 강한 신호로 봄 | 같은 페이지 |
| 다른 도메인끼리도 hreflang 가능, 양쪽이 서로 가리켜야 함 | developers.google.com/search/docs/specialty/international/localized-versions |
| 결제사(Dodo) 심사는 라이브 사이트 기준, 신청서와 사이트가 일치해야 함. 승인 후 도메인 변경 규정은 문서에 없음 | docs.dodopayments.com/miscellaneous/verification-process |
| 애드센스는 사이트를 추가하면 소유 확인과 정책 검토를 거침(며칠~4주). 본 도메인을 승인하면 하위 도메인에 광고 게재(기존 결정 근거) | support.google.com/adsense/answer/12169212, `docs/seo/guide-domain.md` |
| `studioyeolmae.com`, `yeolmaeapps.kr` 모두 같은 클라우드플레어 네임서버(arvind/violet) | nslookup 1.1.1.1 |

## 구현 방식
설계 검토(2026-12-15) 결과를 따름: 내부 경로는 `app/(intl)/en` 유지, 새 주소에서만 `/`→`/en` rewrite, 옛 주소 `/en/*`는 새 주소로 307(색인 공개 때 308). 전부 `NEXT_PUBLIC_EN_HOST`와 `NEXT_PUBLIC_SPLIT_HOSTS=1`이 함께 있을 때만 켜짐.

## 사장님이 직접 할 일
1. 구글 클라우드 OAuth: 리다이렉트 URI `https://starlog.studioyeolmae.com/api/auth/google/callback`, JS origin, 동의 화면 승인 도메인 `studioyeolmae.com`
2. 서치콘솔에 `studioyeolmae.com` 도메인 속성 추가(studioyeolmae.com@gmail.com 계정)
3. 애드센스에 `studioyeolmae.com` 사이트 추가 → 심사 요청. `ads.txt`는 스튜디오 사이트 루트(`https://studioyeolmae.com/ads.txt`)에 올려야 함
4. Turnstile 위젯 호스트명에 새 주소 추가, 새 존에서 웹 분석·WAF 설정 확인
5. Dodo 신청서 웹사이트 칸은 새 주소로. 신청 전 support@dodopayments.com에 "승인 후 도메인 변경, 타로 상품 허용 여부" 문의(초안: `docs/ops/dodo-support-question-draft.md`)

## 남는 위험
- 영어권 검색에서 1976~2009 미국 SF 잡지 "Starlog"(2026 복간 예정, 2차 출처)와 이름이 겹침. 상표 조회는 안 함.
- 빙의 국가 도메인 처리는 공식 문서를 못 찾음.
