/**
 * 1학년 3반 알림판 데이터 모델
 * - 학생 명단, 역할, 계정 정보는 코드에 넣지 않습니다. 로그인한 사용자에게만 서버(Apps Script)가 내려줍니다.
 */

const GAS_WEBAPP_URL = "https://script.google.com/macros/s/AKfycbwIqm6tah1I593hm9u1qG-3GKg-7zQf61DSCTLig2PSun19kIDT4jZme9TnMG8XlVjw/exec";

const INITIAL_DATA = {
  classInfo: {
    grade: 1,
    classNum: 3,
    motto: ""
  },

  currentUser: null,

  quote: null,
  monthlyPoem: null,
  compliments: [],
  notices: [],
  birthdays: [],
  evaluations: [],
  calendar: [],
  examScopes: [],
  roles: [],

  // 🏫 교실 게시판 사진 기반 실물 100% 정확 시간표
  timetable: {
    periodTimes: [
      { period: 1, start: "08:40", end: "09:30" },
      { period: 2, start: "09:40", end: "10:30" },
      { period: 3, start: "10:40", end: "11:30" },
      { period: 4, start: "11:40", end: "12:30" },
      { period: "점심", start: "12:30", end: "13:30" },
      { period: 5, start: "13:30", end: "14:20" },
      { period: 6, start: "14:30", end: "15:20" },
      { period: "청소", start: "15:20", end: "15:40" },
      { period: 7, start: "15:40", end: "16:30" }
    ],
    schedule: {
      mon: [
        { subject: "창체", teacher: "" },
        { subject: "한국사", teacher: "우민주" },
        { subject: "체육", teacher: "나강원" },
        { subject: "사회", teacher: "박병준" },
        { subject: "과학", teacher: "조호준" },
        { subject: "인공지능", teacher: "안정선" },
        { subject: "★", teacher: "" }
      ],
      tue: [
        { subject: "영어", teacher: "김보람" },
        { subject: "한국사", teacher: "문승욱" },
        { subject: "과탐실", teacher: "민운기" },
        { subject: "인공지능", teacher: "안정선" },
        { subject: "국어", teacher: "유옥경" },
        { subject: "과학", teacher: "남형우" },
        { subject: "수학", teacher: "김대희" }
      ],
      wed: [
        { subject: "사회", teacher: "강수정" },
        { subject: "수학", teacher: "이수진" },
        { subject: "미술", teacher: "강선자" },
        { subject: "국어", teacher: "김현승" },
        { subject: "동아리", teacher: "" },
        { subject: "★", teacher: "" },
        { subject: "★", teacher: "" }
      ],
      thu: [
        { subject: "국어", teacher: "유옥경" },
        { subject: "진로", teacher: "황은주" },
        { subject: "사회", teacher: "장봉선" },
        { subject: "영어", teacher: "이혜준" },
        { subject: "수학", teacher: "이수진" },
        { subject: "과학", teacher: "제선영" },
        { subject: "미술", teacher: "강선자" }
      ],
      fri: [
        { subject: "인공지능", teacher: "안정선" },
        { subject: "한국사", teacher: "우민주" },
        { subject: "미술", teacher: "강선자" },
        { subject: "체육", teacher: "나강원" },
        { subject: "과학", teacher: "김미랑" },
        { subject: "영어", teacher: "김보람" },
        { subject: "사회", teacher: "박병준" }
      ]
    }
  }
};

/**
 * 서버(Apps Script) 호출. Content-Type을 지정하지 않아 text/plain 단순 요청으로 전송 → CORS 사전요청 없이 응답을 읽을 수 있습니다.
 * 로그인 토큰은 자동으로 붙습니다. 응답이 "auth"면 로그인이 만료된 것이므로 로그아웃 처리합니다.
 */
async function callBackend(action, payload = {}) {
  const token = (typeof state !== "undefined" && state && state.authToken) || "";
  let res;
  try {
    res = await fetch(GAS_WEBAPP_URL, {
      method: "POST",
      body: JSON.stringify({ ...payload, action, token })
    });
  } catch (e) {
    return { result: "error", error: "인터넷 연결을 확인해 주세요." };
  }
  let data;
  try {
    data = await res.json();
  } catch (e) {
    return { result: "error", error: "서버 응답을 읽지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
  if (data && data.result === "auth" && typeof handleSessionExpired === "function") {
    handleSessionExpired(data.error);
  }
  if (data && data.result === "must_change" && typeof showForcedPasswordChange === "function") {
    showForcedPasswordChange();
  }
  return data || { result: "error", error: "알 수 없는 오류" };
}
