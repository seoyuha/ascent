// ===================================================================
// Firebase 설정 — 반 전체 기록·대전을 쓰려면 여기에 붙여 넣어요 (README 2번 참고)
// 지금처럼 null 이면 "체험 모드": 이 기기 브라우저에만 저장돼요.
//   (1인 도전·연습·로봇 대전은 그대로 되고, 같은 기기의 여러 창끼리는 대전도 시험해 볼 수 있어요)
// ===================================================================
window.FIREBASE_CONFIG = null;
/* 예시
window.FIREBASE_CONFIG = {
  apiKey: "AIza...",
  authDomain: "english-ascent.firebaseapp.com",
  databaseURL: "https://english-ascent-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "english-ascent",
  appId: "1:...:web:...",
};
*/
window.FIREBASE_ROOT = "ascent";   // 이 게임 데이터는 "ascent" 폴더 안에만 저장
