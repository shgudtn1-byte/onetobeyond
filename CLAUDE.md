# One to Beyond — 작업 메모 (Claude용)

코트디부아르 아비장에서 보내는 기도편지 사이트 https://onetobeyond.org .
처음 만든 사람은 손원규이고, 2026-11-21에 인계받았어요. 전체 설명은 `HANDOVER.md`와 `README.md`를 먼저 읽으세요.

- 사용자에게는 항상 한국어로 답합니다.
- 정적 사이트(빌드 없음): `site/`가 배포 단위.
- 배포: `main`에 push하면 형수님 Netlify 프로젝트 `onetobeyond`(https://onetobeyond.netlify.app, 팀 hyeongsu-roh)에 자동 배포됩니다. Publish directory = `site`, 빌드 명령 없음.
- onetobeyond.org는 2026-12-09부터 이 프로젝트(onetobeyond)에 붙어 있고 공개 상태예요. push하면 바로 onetobeyond.org가 바뀝니다.
- 데이터: Supabase `tmsvplpommtdxvhyqusw` (스키마 `supabase/schema.sql`, RLS로 권한 검사).
- 디자인은 **편지마다** 고릅니다 (편지 data의 `theme`). `lagune`(라군, 깊은 청록·큰 표지 사진, 기본값)과 `bonjour`(봉주르, 연두색·손글씨 로고, 첫 편지). 규칙은 `site/render.js`의 `THEMES`/`themeOf` — `theme`이 없으면 `LEGACY_THEMES`(first-letter → bonjour), 그다음 라군. CSS는 `site/theme.css`에서 `[data-theme="…"]`로 나뉘고, 공개 화면은 `<body>`, 관리자 미리보기는 `.preview-shell`에 붙습니다. 관리자 편집 화면 맨 위 ‘디자인’에서 고릅니다. 새 디자인을 추가하면 THEMES와 theme.css 둘 다에 넣으세요.
- 글꼴은 프리텐다드(`site/assets/fonts/pretendard`, 자체 호스팅), 봉주르 로고만 Kaushan Script. 한국어는 `word-break: keep-all`. `design-package/DESIGN-SYSTEM.md`의 오프화이트 규칙은 예전 기준이라 theme.css가 우선입니다. 후원·결제 기능은 넣지 않습니다.
- 지난 기도편지: 공개 화면 아래 ‘지난 기도편지’ 카드 목록(지금 보는 편지 제외)과 위쪽 ‘기도편지 모아보기’ 선택 상자. 순서는 관리자에서 정한 site_settings.order.
- 로컬 확인: `cd site && python3 -m http.server 8000`
- 글·사진·주소록 수정은 관리자 화면(/admin)에서 합니다. 코드는 디자인이나 기능을 바꿀 때만 고칩니다.
- 비밀값(접속 코드, service_role 키, Resend 키, Google client secret)은 절대 커밋하지 않습니다. `config.js`의 publishable key는 공개용이라 괜찮습니다.
- 인계 시점의 zip은 사이트에 올라간 버전보다 조금 더 새로웠습니다 (`render.js`의 data:image 허용, `community.js`의 Google 로그인 준비 확인). 다음 배포 때 이 변경도 함께 올라갑니다.
- 한 줄 마음 (2026-12): 편지 아래 방문자가 로그인 없이 이름+글(2026-12-09부터 500자·여러 줄, supabase/2026-12-notes-500.sql)을 남기고 모두가 읽음. 표 `letter_notes`, 방문자는 `add_letter_note()` RPC로만 씀(길이 검사·도배 방지). 공개 화면 `site/notes.js`(표가 없거나 실패하면 조용히 숨김), 관리자 탭 ‘한 줄 마음’에서 답글·하트·숨기기·삭제. SQL은 `supabase/2026-12-letter-notes.sql`(schema.sql에도 포함) — Supabase SQL Editor에서 실행해야 켜짐.
- 마음 나눔(Google 로그인, community.js)은 2026-12-06 사용자 요청으로 꺼짐: 공개 화면 섹션·메뉴·관리자 탭 제거, index.html에서 스크립트 빼기. 파일과 DB의 posts 표는 그대로 남겨 둠. 방문자 글은 ‘한 줄 마음’ 하나로 통일.
- ‘새 소식 받아보기’(이메일 구독) 섹션은 2026-12-07 사용자 요청으로 공개 화면에서 뺌. app.js의 subscribeHTML과 DB의 subscribe() 함수는 남겨 둠.
- 짧은 영상 (2026-12): 관리자 ‘영상’ 칸의 ‘＋ 휴대폰 영상 올리기’(편지 data.videos → ‘일상에 스며든 은혜’에 표시)와, 이야기 사진 칸·갤러리의 같은 버튼. 항목은 {url, caption, kind:'video'}이고 render.js의 videoTag로 <video> 표시(#t=0.1로 첫 장면). 저장소 media 버킷은 50MB·video/mp4·quicktime·webm 허용 — `supabase/2026-12-videos.sql`. CSP에 media-src 추가. 아이폰 HEVC(.mov)는 일부 안드로이드/윈도 크롬에서 안 나올 수 있음.
- 관리자 메뉴는 소식지 · 마음 남기기(구 한 줄 마음) · 설정만 (2026-12-07). 주소록·알림 발송 탭은 숨김, 페이지(#contacts, #send)와 데이터는 남겨 둠.
- 줄 간격 (2026-12-07): 편지마다 data.spacing = 숫자 문자열 '1.2'~'2.2'(기본 '1.75', 예전 값 tight/normal/loose는 1.6/1.75/1.95로 읽음). 문단(엔터) 사이 = (줄간격-1)×18px. render.js의 SPACING/spacingStyle이 #letter에 --lh(줄 사이)·--pgap(엔터 문단 사이) 변수를 붙이고, theme.css 맨 아래 규칙이 적용. 관리자 ‘디자인’ 아래 ‘줄 간격’에서 고름(편집 칸에도 바로 반영). 예전 기본(1.9 / 22px)보다 조금 좁힘.
- 캐시: index.html·admin/index.html의 css/js 주소에 ?v=날짜 를 붙임. 화면 코드를 바꾸면 이 값을 새 날짜로 올리세요 (안 그러면 휴대폰·홈 화면 앱이 옛 파일을 씀). 줄 간격은 글쓰기 칸 도구 막대에도 ‘줄 간격’ 선택 상자가 있고 맨 위 것과 함께 맞춰짐.
- 글쓰기 칸 도구 막대: B · U · I(기울임, <em>) · 크기(숫자 px 12~36 → <span style="font-size:Npx">, sanitize는 10~48px만 허용) · 색 · 줄 간격 · 정렬(선택 상자 하나에 왼쪽·가운데·오른쪽). 들여쓰기 버튼은 2026-12-07 요청으로 뺌.
- 글쓰기 칸에서 Tab = 커서 자리에 빈칸 4개(&nbsp;) 넣기(한글 프로그램식 들여쓰기), Shift+Tab = 바로 앞 빈칸 지우기. 공개 화면은 pre-line이라 &nbsp;가 그대로 보임.
- 배경음악 (2026-12-07): 편지 data.bgm = {url, title}. 공개 화면 site/bgm.js — 브라우저 자동재생 제한 때문에 방문자가 화면을 처음 누를 때 시작(pointerup/touchend/keydown), 오른쪽 아래 ‘음악 끄기/켜기’ 버튼, 끈 선택은 localStorage 'onetobeyond-bgm-off'에 기억, 영상 재생 시 멈춤, 탭을 떠나면 멈췄다 돌아오면 이어서. 관리자 ‘줄 간격’ 아래 ‘배경음악 (BGM)’에서 mp3/m4a(20MB) 올리기. media 버킷 audio 허용 SQL: supabase/2026-12-bgm.sql.
- Word로 받기 (2026-12-09): 공개 화면 ‘기도편지 모아보기’ 옆 버튼 → site/docx.js가 브라우저에서 .docx(zip, 라이브러리 없음)를 만들어 내려받게 함. 글·서식(굵게/기울임/색/크기/정렬)·사진(최대 1600px JPEG로 다시 저장)·기도제목·갤러리, A4. 영상은 ‘사이트에서 볼 수 있어요’ 문구만. 프린트해서 나눠 주려는 분들 요청.
- 하트·아멘 갯수 (2026-12-09): 모든 방문자가 함께 보는 숫자. 표 `reactions`(key, letter_id, count), 방문자는 `react(p_letter,p_key,±1)` RPC로만 바꿈. 누가 눌렀는지는 각자 브라우저(localStorage)만 기억. 30초마다/탭으로 돌아올 때 새로 불러옴. 표가 없으면 예전처럼 내 것(0/1)만 보임. SQL: supabase/2026-12-reactions.sql (schema.sql에도 포함). 하트 버튼은 2026-12-09 요청으로 크게(theme.css 맨 아래).
- 메뉴 이동은 app.js goTo(): 부드러운 스크롤 대신 바로 이동 + 사진 로딩으로 밀리면 2.5초간 자리 맞춤.
- 카톡 미리보기: index.html og:* + site/assets/share.jpg(1200×630). 제목·설명은 2편 기준으로 직접 써 둠 → 새 편지 내면 바꾸기. 카톡 캐시는 developers.kakao.com/tool/debugger/sharing 에서 초기화.
- 2026-12-09 onetobeyond.org를 이 프로젝트로 옮기고 공개(Public)로 바꿈 (원규 님이 옛 프로젝트에서 빼고 www CNAME을 onetobeyond.netlify.app로 바꿈).
- 기도제목 배경화면 (2026-12-09): 기도제목 아래 ‘📱 핸드폰 배경화면으로 저장하기’ → site/wallpaper.js가 1170×2532 JPEG을 브라우저에서 그림. 디자인은 ① minimal(제목만 크게 — 사용자 선택, 기본값; highlight/sketchStar 함수는 남아 있지만 안 씀). postcard·glass 시안도 코드에 남아 있음(build의 style 인자). 사진 순서는 data.wallpaper(관리자 기도제목 칸 아래 ‘기도제목 배경화면 사진’) → 대표 → 본문 옆 → 이야기 → 갤러리, 방문자가 ◀ ▶로 바꿈. 휴대폰은 공유 창(이미지 저장), 컴퓨터는 내려받기.
- 보류 아이디어 (2026-12-09, 사용자가 "저장해놓고 보류"): 매일 기도를 돕는 기능 후보. ① "오늘 기도했어요 🙏" 하루 한 번 버튼 → 오늘 함께 기도한 사람 수 + 내 연속 기도 일수(localStorage), reactions 같은 표·RPC 필요(SQL 실행) ② 매일 기도 알림: .ics(매일 반복 일정) 받기 ③ 요일마다 다른 기도제목 배경화면(한 제목씩 크게) ④ 다음 편지에서 응답된 기도제목에 "✓ 응답되었어요" 표시. 추천은 ①+②. 사용자가 다시 꺼내면 여기서 시작.
- 마음 남기기 페이지 (2026-12-09): 공개 화면 목록은 7개씩 페이지로 나눔(notes.js PER=7, 아래 ‹ 1 2 3 › 버튼, 위에 '모두 N개의 마음'). 최신 1000개까지 불러옴. 새 글을 남기면 1페이지로.
- 기도의 등불 (2026-12-09): 기도제목 아래 아비장 밤하늘(site/lights.js, SVG). ‘🕯 기도했어요 · 등불 켜기’ 하루 한 번(localStorage) → 표 prayer_lights(letter_id, day UTC, count), RPC light_prayer(p_letter). 오늘 N명·지금까지 M개 표시, 나의 일주일(7일) 기도 여정 점. 문구 ‘딱 일주일, 함께 기도해 주시고 아비장에 기도의 등불을 같이 밝혀 주세요’(사용자 문구). SQL: supabase/2026-12-prayer-lights.sql(schema.sql에도). 표가 없으면 숨김.
- 기도제목 강조 (2026-12-09): 공개 화면 기도제목 카드에 형광펜(.hl)+손그림 별(render.js HAND_STAR). 관리자 기도제목마다 ‘강조’ 선택(p.star='1'). 강조를 고르기 전 2편은 LEGACY_STARS로 1번(기도의 무릎) 강조. 등불 SQL은 2026-12-09 Claude가 Supabase SQL Editor에서 실행함(사용자 로그인).
- 2026-12-09 변경: 기도제목 카드의 ‘아멘’ 버튼 → ‘🕯 함께 기도했어요’(app.js prayBtn/pray). 기도제목마다 하루 한 번(localStorage 'onetobeyond-prayed'), 누르면 등불 하나(light_prayer) + 그 기도제목 숫자 +1(reactions의 예전 amens 키를 이어 씀). 밤하늘(lights.js)은 기도제목 카드 위(ctx.prayersTop)로 옮기고 자체 버튼은 뺌. ‘오늘 N개의 등불’. 휴대폰 배경화면 버튼은 사용자 요청으로 뺌(index.html에서 wallpaper.js 빠짐, 파일·app.js 코드는 남김).
- 2026-12-09 사용자 요청: ‘일주일 기도 여정’(점 7개)과 ‘딱 일주일…’ 문구를 뺌. 밤하늘 아래 문구는 ‘코트디부아르에 기도의 등불을 같이 밝혀 주세요.’ 한 줄만. (lights.js의 journeyHTML 함수는 남아 있지만 안 씀)
- 등불 숫자 (2026-12-09): 등불 기능 전 아멘 92개를 Claude가 SQL로 2026-12-09 행에 더해 ‘오늘 96개’로 맞춤(사용자 요청). 밤하늘 글: ‘오늘 N개의 등불이 켜졌어요’ + (지난날 등불이 있으면) ‘지금까지 M개’. 아래 설명 한 줄(.lights-how).
- 2026-12-09 사용자 요청: 본문 끝 강조 문장 아래 ‘좋아요·공유’ 버튼(reading-end)을 render.js에서 뺌.
- 마음 남기기 입력 안정화 (2026-12-09): 이름 칸 엔터는 글 칸으로 이동만(전송 안 함), 두 번 눌러도 한 번만 전송, 목록이 다시 그려져도 글 상자(.notes-form)는 그대로 두고 .notes-body만 바꿈(쓰다가 키보드 닫히던 문제).
- 기도의 등불 v2 (2026-12-09): ‘기도의 등불·오늘 N개’ 글은 하늘 밖 위(.lights-head)로, 하늘은 넓게(1000×520, 작은 별 140개, 달), 등불은 하늘 전체에 퍼짐. 아래는 실제 아비장 동네 사진을 밤처럼 어둡게 만든 site/assets/photos/abidjan-night.jpg(2편 갤러리 사진, PIL로 어둡게·푸르게; CSS mask로 위쪽이 하늘에 스며듦).
- 2026-12-09: 오늘 이미 누른 ‘함께 기도했어요’를 또 누르면 버튼 아래 ‘오늘의 등불은 이미 켜 주셨어요 🕯 내일 또 와서 기도의 등불을 켜 주세요!’ (app.js againNote, 4.5초).
