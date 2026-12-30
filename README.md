# 비서 (폰)

폰과 맥에서 보는 비서 대시보드예요. 오늘·달력·돈·건강·기록을 읽고, 할 일·약·피부·습관·물 체크와 할 일 한 줄 넣기만 해요. 나머지 입력과 대화·회고는 듀엣에서 해요. 900px보다 넓으면 왼쪽 메뉴, 좁으면 아래 탭이 나와요. 모양은 비서 허브의 하늘·종이 카드·유리에 아이폰 위젯 배치를 더한 것이에요(2026-12-30). 유리는 메뉴와 단추에만 써요.

- 화면: `index.html`(틀·오늘·체크) · `views.js`(달력·돈·건강·기록) · `util.js` · `dash.css` · `sw.js`(오프라인·푸시) · `skin.js`(피부·약 주기 규칙, 허브와 같음) · `manifest.webmanifest`
- 서버: `supabase/functions/biseo-phone` (Supabase Edge Function). 노션 토큰·캘린더 주소·푸시 열쇠는 서버의 잠긴 표에만 있어요. 이 저장소에는 비밀값을 넣지 않아요.
- 서버 파일: `index.ts`(주소·노션·장부·캘린더·푸시) · `logic.js`(달력·카드값·기록 칸 계산). 읽기 주소는 `/today /month /money /health /log`, 쓰기는 `/act`.
- 서버 설정: 표 `bp_state`의 `cfg` 줄. 모양은 `{"work":{"요일(0~6)":["시작","끝"]},"wake":{"요일":기상 분},"miles":[["날짜","이름"]],"kcal":숫자}`. 실제 값은 여기 적지 않아요.
- 회고 '대화 원문'·'내일 준비'는 서버가 내보내지 않고, `/money`·`/log` 응답은 기기에 저장하지 않아요.
- 배포: GitHub Pages(이 브랜치, 루트). 서버는 Supabase에 따로 배포해요.
- 배포 순서: 서버 설정 넣기 → 함수 배포(`index.ts`·`logic.js`·`skin.js`, verify_jwt 끔) → 이 브랜치에 병합. 화면을 고치면 `sw.js`의 캐시 이름을 올려요.

## 시험

가짜 노션·장부·캘린더에 진짜 서버 코드를 붙여 눌러 봐요. deno와 playwright가 필요해요.

```
node test/logic.test.mjs
DENO=deno SHOT=사진폴더 node test/run.js      # ONLY='390 light' 처럼 일부만
```
