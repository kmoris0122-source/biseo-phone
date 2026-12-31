# 비서 (폰)

폰과 맥에서 보는 비서 대시보드예요. 오늘·달력·돈·건강·기록을 읽고, 할 일·약·피부·습관·물 체크와 할 일 한 줄 넣기만 해요. 나머지 입력과 대화·회고는 듀엣에서 해요. 900px보다 넓으면 왼쪽 메뉴, 좁으면 아래 탭이 나와요. 모양은 옅은 회색 바탕에 흰 면, Pretendard 글꼴, 코발트 한 색이에요(2026-12-31). 움직임은 `motion.js`(화면 전환, 체크, 자리 옮김, 펼치기)에만 두고, 동작 줄이기를 켜면 꺼져요. 그림자·그라데이션·유리는 쓰지 않고 글자 크기로만 순서를 만들어요. 오늘은 지금 → 브리핑 → 할 일 → 챙기기 → 돈·수면 순서예요.

화면 위쪽: `apple-mobile-web-app-status-bar-style`을 넣지 않아요. `black-translucent`면 iOS 26부터 위쪽 글자가 시스템 흐림에 덮여요. `#edge`는 그 자리를 바탕색으로 채우는 띠라 지우지 않아요.

- 화면: `index.html`(틀·오늘·체크) · `views.js`(달력·돈·건강·기록) · `util.js` · `app.css`(색 변수 맨 위) · `fonts/`(Pretendard, OFL) · `sw.js`(오프라인·푸시) · `skin.js`(피부·약 주기 규칙, 허브와 같음) · `manifest.webmanifest`
- 서버: `supabase/functions/biseo-phone` (Supabase Edge Function). 노션 토큰·캘린더 주소·푸시 열쇠는 서버의 잠긴 표에만 있어요. 이 저장소에는 비밀값을 넣지 않아요.
- 서버 파일: `index.ts`(주소·노션·장부·캘린더·푸시) · `logic.js`(달력·카드값·기록 칸 계산). 읽기 주소는 `/today /month /money /health /log`, 쓰기는 `/act`.
- 아이폰 위젯: 서버가 5분마다 `widget.js`의 규칙으로 다음 일정·할 일·남은 약과 습관을 노션 '위젯 자료' 표의 '내용' 칸에 적어요(바뀌었거나 한 시간이 지났을 때만). 노션이 기호를 서식으로 읽지 않게 글자를 %로 바꿔 적어요. 페이지 id는 `bp_state`의 `widget_page`, 없으면 아무것도 안 해요. 위젯은 여기 없고 Claude 앱의 위젯이에요.
- 서버 설정: 표 `bp_state`의 `cfg` 줄. 모양은 `{"work":{"요일(0~6)":["시작","끝"]},"wake":{"요일":기상 분},"miles":[["날짜","이름"]],"kcal":숫자}`. 실제 값은 여기 적지 않아요.
- 회고 '대화 원문'·'내일 준비'는 서버가 내보내지 않고, `/money`·`/log` 응답은 기기에 저장하지 않아요.
- 배포: GitHub Pages(이 브랜치, 루트). 서버는 Supabase에 따로 배포해요.
- 배포 순서: 서버 설정 넣기 → 함수 배포(`index.ts`·`logic.js`·`skin.js`·`widget.js`, verify_jwt 끔) → 이 브랜치에 병합. 화면을 고치면 `sw.js`의 캐시 이름을 올려요.

## 시험

가짜 노션·장부·캘린더에 진짜 서버 코드를 붙여 눌러 봐요. deno와 playwright가 필요해요.

```
node test/logic.test.mjs
DENO=deno SHOT=사진폴더 node test/run.js      # ONLY='390 light' 처럼 일부만
```
