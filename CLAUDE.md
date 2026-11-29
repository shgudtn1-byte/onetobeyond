# One to Beyond — 작업 메모 (Claude용)

코트디부아르 아비장에서 보내는 기도편지 사이트 https://onetobeyond.org .
처음 만든 사람은 손원규이고, 2026-11-21에 인계받았어요. 전체 설명은 `HANDOVER.md`와 `README.md`를 먼저 읽으세요.

- 사용자에게는 항상 한국어로 답합니다.
- 정적 사이트(빌드 없음): `site/`가 배포 단위.
- 배포: `main`에 push하면 형수님 Netlify 프로젝트 `onetobeyond`(https://onetobeyond.netlify.app, 팀 hyeongsu-roh)에 자동 배포됩니다. Publish directory = `site`, 빌드 명령 없음.
- 2026-11-29 기준 onetobeyond.org 도메인은 아직 원규 님의 옛 Netlify 프로젝트 `moonlit-fox-8252c4`에 붙어 있습니다. 도메인을 새 프로젝트로 옮기기 전까지는 push해도 onetobeyond.org는 바뀌지 않습니다.
- 데이터: Supabase `tmsvplpommtdxvhyqusw` (스키마 `supabase/schema.sql`, RLS로 권한 검사).
- 디자인: 2026-11-29부터 **라군(Lagune)** 테마. `site/theme.css`가 원래 `style.css` 위에 덮어씁니다 (깊은 청록, 표지 사진 전면, 오렌지·초록 로고). 글꼴은 프리텐다드(`site/assets/fonts/pretendard`, 자체 호스팅)이고 한국어는 `word-break: keep-all`. `design-package/DESIGN-SYSTEM.md`의 오프화이트 규칙은 예전 디자인 기준이라 색·글꼴은 theme.css가 우선입니다. 후원·결제 기능은 여전히 넣지 않습니다.
- 로컬 확인: `cd site && python3 -m http.server 8000`
- 글·사진·주소록 수정은 관리자 화면(/admin)에서 합니다. 코드는 디자인이나 기능을 바꿀 때만 고칩니다.
- 비밀값(접속 코드, service_role 키, Resend 키, Google client secret)은 절대 커밋하지 않습니다. `config.js`의 publishable key는 공개용이라 괜찮습니다.
- 인계 시점의 zip은 사이트에 올라간 버전보다 조금 더 새로웠습니다 (`render.js`의 data:image 허용, `community.js`의 Google 로그인 준비 확인). 다음 배포 때 이 변경도 함께 올라갑니다.
