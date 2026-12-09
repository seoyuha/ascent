/* =========================================================
   영어 점프왕 (ENGLISH ASCENT) — 기본 설정값
   숫자를 바꾸면 게임 전체에 바로 반영돼요. (설계서의 "제안" 값 = 플레이 테스트로 조정)
   ========================================================= */
"use strict";
const CFG = {
  VERSION: "1.6.0",
  SOUND_FILES: [],          // assets/sound/ 에 mp3를 넣었으면 이름을 적기 (예: ["jump", "win"]) — 비워 두면 내장 효과음
  MAP_VERSION: "map-16-connected-caves",      // 맵 배치를 바꾸면 올려 주세요 (랭킹은 같은 맵 버전끼리만 비교)

  // 화면 (설계서 13쪽: 960×540 논리 캔버스, 18px 타일을 2배로)
  W: 960, H: 540,
  PIXEL: 2,                  // 18px 도트 → 화면 36px
  TILE: 36,

  // 세계 (설계서 6쪽: 총 높이 800m, 8개 지역)
  PX_PER_M: 27,              // 1m = 27px  → 800m = 21,600px (화면 40장 정도)
  WORLD_M: 800,

  // 물리 (설계서 3쪽: 60Hz 고정, 충전 0.15~0.85초)
  FPS: 60,
  G: 0.55,                   // 중력 (px/프레임²)
  MAX_FALL: 15,
  WALK: 2.4,
  CHARGE_MIN: 0.15,          // 초
  CHARGE_MAX: 0.85,          // 초 — 다 차도 자동으로 뛰지 않고 기다려요 (학생 접근성)
  JV_MIN: 5.6, JV_MAX: 15.2, // 점프 세로 속도 (최소~최대 충전)
  JH_MIN: 2.4, JH_MAX: 5.2,  // 점프 가로 속도 (방향키를 누르고 있을 때)
  WALL_BOUNCE: 0.5,          // 벽에 부딪히면 반대로 튕기는 비율
  PLAYER_W: 22, PLAYER_H: 30,
  FALL_EVENT_PX: 160,        // 마지막 안정 착지보다 이만큼 아래에 떨어지면 "추락 1회" (설계서 10쪽 1.5 발판 높이)

  // 영어 문제 (설계서 4·9쪽) — 교사 화면 설정이 있으면 그 값을 써요
  QUIZ_TIME: 20,             // 초 (0 = 시간 제한 없음)
  EXPLAIN_MS: 2000,          // 해설 보여 주는 시간
  PENALTY_CAP: 5,
  STREAK_BONUS: true,        // 정답 3연속이면 벌칙 1개 더 해제
  TIMEOUT_PENALTY: true,     // 시간 초과도 벌칙 +1

  // 대전 (설계서 5쪽)
  ATTACK_WARN_MS: 1000,
  HIT_PROTECT_MS: 10000,
  MAX_PLAYERS: 4,
  STUDENT_DEFAULT_PW: "0000",   // 학생 처음 비밀번호
  TROUBLE_INTERVAL: 45, TROUBLE_CAP: 2, TROUBLE_QUIZ_DELAY: 12, TROUBLE_HIT_COOLDOWN: 5,
  TROUBLE_FIRST: 8,                                         // 시작하고 첫 방해물까지 (초)
  TROUBLE_REGION_SPEED: [0.7, 0.65, 0.6, 0.55, 0.5, 0.45, 0.4, 0.35], // 지역별 등장 간격 배율 (뒤로 갈수록 자주)
  TROUBLE_REGION_CAP: [0, 0, 1, 1, 1, 2, 2, 2],             // 지역별 동시 등장 상한 추가
  TROUBLE_HP: [1, 1, 2, 2, 2, 3, 3, 3],                     // 지역별 방해물 체력 (정답 1번 = 체력 1 감소)
  TROUBLE_DROP: 0.35,
  TROUBLE_HIT_GAP: [5, 5, 4.5, 4.5, 4, 4, 3.5, 3.5],        // 지역별: 한 번 닿은 뒤 다시 닿을 수 있기까지 (초)
  TROUBLE_EFFECT_SEC: 6,                                    // 닿았을 때 효과 시간 (무게의 돌은 1.5배)
  TROUBLE_WEAK: 0.7,                                        // 약해진 방해물의 속도·효과 배율
  TROUBLE_Q_COOLDOWN: 10,                                   // 정화 문제(Q)를 다시 부를 수 있기까지 (초)                                       // 방해물을 없앴을 때 아이템이 나올 확률
  BAG_MAX: 3, COINS_PER_ITEM: 5,

  // 교사 비밀번호 (소금 + SHA-256). 다른 게임과 같은 비밀번호.
  TEACHER_SALT: "ascent-2026:",
  TEACHER_HASH: "fed10b746d3e2e2163b291fa93a9daa137cb20c0cdfa58e846d1e53d66dc1188",

  CLASSES: ["6-8", "6-9", "6-10"],
  STUDENTS_PER_CLASS: 30,
};
CFG.WORLD_H = CFG.WORLD_M * CFG.PX_PER_M;

// 교사 화면에서 바꾸지 않았을 때의 수업 설정
const DEFAULT_SETTINGS = {
  units: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], quizTime: CFG.QUIZ_TIME, penaltyCap: CFG.PENALTY_CAP,
  streakBonus: CFG.STREAK_BONUS, timeoutPenalty: CFG.TIMEOUT_PENALTY, multi: true, regionTypes: "auto", sessionMin: 0, practiceQuiz: false, troubleInterval:45, troubleCap:2,
  classes: CFG.CLASSES,
};








