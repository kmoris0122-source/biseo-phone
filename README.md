# 비서 (폰)

휴대폰 홈 화면용 가벼운 비서 웹앱이에요. 아침 브리핑·알림을 받고, 할 일·약·피부·습관·물을 가볍게 체크해요. 기록 입력과 대화·회고는 비서 허브에서 해요.

- 화면: `index.html`(한 파일) · `sw.js`(오프라인·푸시) · `skin.js`(피부·약 주기 규칙, 허브와 같음) · `manifest.webmanifest`
- 서버: `supabase/functions/biseo-phone` (Supabase Edge Function). 노션 토큰·캘린더 주소·푸시 열쇠는 서버의 잠긴 표에만 있어요. 이 저장소에는 비밀값을 넣지 않아요.
- 배포: GitHub Pages(이 브랜치, 루트). 서버는 Supabase에 따로 배포해요.
