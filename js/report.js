/**
 * 🌱 2026학년도 1학년 학교생활 성장 및 성찰 보고서
 *  - 학생: 작성 → 입력하는 동안 자동 저장(구글 시트 '성찰보고서' 시트) → 제출
 *  - 담임: 학생별 제출 현황(작성 전 / 작성 중 / 제출 완료) 확인, 내용 보기·인쇄, 다시 작성 요청
 *
 * 문항 key 는 gas/Code.gs 의 REPORT_FIELDS 와 반드시 같아야 합니다.
 */

const REPORT_STATUS_NONE = "작성 전";
const REPORT_STATUS_DRAFT = "작성 중";
const REPORT_STATUS_DONE = "제출 완료";
const REPORT_AUTOSAVE_DELAY = 1500;
const REPORT_LOCAL_PREFIX = "cwgh_report_backup_";
const REPORT_DEADLINE = "12월 21일(월)";

const REPORT_COMPETENCIES = [
  ["자기관리 역량", "자신의 삶과 진로를 스스로 설계하고 목표를 세워 실천한 경험"],
  ["지식정보처리 역량", "다양한 지식과 정보를 수집·분석하고 비판적으로 활용하여 문제를 해결한 경험"],
  ["창의적 사고 역량", "다양한 지식과 경험을 융합하여 새로운 아이디어를 제안하거나 문제를 해결한 경험"],
  ["심미적 감성 역량", "타인의 감정과 입장을 공감하고 다양한 문화와 삶의 가치를 이해하고 존중한 경험"],
  ["협력적 소통 역량", "다른 사람의 의견을 경청하고 자신의 생각을 표현하며 협력적으로 문제를 해결한 경험"],
  ["공동체 역량", "공동체의 문제에 관심을 갖고 나눔과 배려, 책임 있는 참여를 실천한 경험"]
];

function buildReportSchema() {
  const autonomyQs = [
    ["① 활동에 참여하게 된 계기와 목적", "이 활동에 참여하게 된 이유는 무엇인가요? 활동을 통해 이루고 싶었던 목표나 관심을 가졌던 문제는 무엇인가요?"],
    ["② 활동 과정에서 자신이 실제로 수행한 행동", "자신의 역할은 무엇이었나요? 활동 과정에서 구체적으로 무엇을 제안하고 실천했나요? 다른 사람들과 의견을 나누거나 역할을 분담한 과정이 있다면 작성하세요."],
    ["③ 어려움이나 문제 상황 및 해결 과정", "활동 중 어려움이나 갈등, 해결해야 할 문제가 있었나요? 이를 해결하기 위해 자신이 어떤 생각을 하고 어떤 행동을 했나요?"],
    ["④ 활동 결과 및 공동체에 기여한 점", "자신의 활동으로 달라진 점이나 성과는 무엇인가요? 학급이나 학교, 다른 사람에게 어떤 도움이나 긍정적인 영향을 주었나요?"],
    ["⑤ 활동을 통해 배운 점과 자신의 변화", "활동을 통해 새롭게 알게 된 점은 무엇인가요? 자신의 생각이나 태도, 행동에서 달라진 점은 무엇인가요?"]
  ];
  const careerQs = [
    ["① 활동에 참여한 계기 및 탐색 목적", "이 활동을 선택한 이유는 무엇인가요? 활동을 통해 무엇을 알고 싶었나요?"],
    ["② 구체적인 탐색 및 참여 과정", "어떤 자료를 찾아보거나 어떤 체험을 했나요? 자료 조사, 독서, 논문 검색, 전문가와의 만남, 발표, 토론 등 구체적으로 수행한 활동을 작성하세요."],
    ["③ 새롭게 알게 된 점 및 심화 탐구", "활동을 통해 새롭게 알게 된 사실이나 기존에 알고 있던 것과 달랐던 점은 무엇인가요? 궁금증을 해결하기 위해 추가로 조사하거나 발전시킨 내용이 있다면 작성하세요."],
    ["④ 진로에 대한 생각의 변화", "활동 전후 자신의 진로에 대한 생각은 어떻게 달라졌나요? 해당 분야에 대한 관심이 깊어졌나요? 혹은 자신의 적성과 맞지 않는 점을 발견하거나 새로운 진로 분야에 관심을 갖게 되었나요?"],
    ["⑤ 앞으로의 진로 계획 및 실천 과제", "자신의 진로를 위해 앞으로 더 알아보고 싶은 내용이나 준비해야 할 역량은 무엇인가요? 2학년에서 실천하고 싶은 활동이나 학습 계획을 작성하세요."]
  ];

  const activityGroups = (prefix, qs, label) => [1, 2].map(n => ({
    title: `${label} 활동 ${n}`,
    fields: [
      { key: `${prefix}${n}_name`, label: "활동명", type: "text", placeholder: prefix === "a" ? "예) 학급 1인 1역할, 학급회의, 체육한마당 ..." : "예) 진로 특강, 학과 탐색 활동, 진로검사 ..." },
      ...qs.map((q, i) => ({ key: `${prefix}${n}_q${i + 1}`, label: q[0], hint: q[1], type: "textarea", rows: 3 }))
    ]
  }));

  return [
    {
      id: "a",
      step: 0,
      title: "Ⅰ. 자율·자치활동",
      intro: "자율·자치활동은 자신의 삶을 주도적으로 개척하고 공동체의 문제를 해결하는 경험을 통해 자기주도성과 민주시민성을 기르는 활동입니다. 위 '적을 수 있는 활동' 중 자신에게 의미 있었던 활동 2개를 골라 작성하세요. ①~⑤의 내용이 하나의 구체적인 사례로 이어지도록 써 주세요.",
      groups: [
        ...activityGroups("a", autonomyQs, "1. 활동 사례 기록 -"),
        {
          title: "2. 추가적인 활동 및 자발적인 실천",
          fields: [{
            key: "a_extra", label: "활동명 및 구체적인 실천 내용", type: "textarea", rows: 4,
            hint: "학교에서 정해 준 활동 외에 학교생활 속에서 관심을 가지고 추가로 실천한 활동 · 활동을 더 발전시키기 위해 스스로 찾아본 내용이나 추가로 수행한 활동 · 공동체의 문제를 해결하기 위해 자발적으로 제안하거나 실천한 일 · 교과에서 배운 지식이나 기술을 실제 생활에 적용한 경험 · 다른 사람에게 도움을 주거나 자신의 재능을 나눈 경험"
          }]
        }
      ]
    },
    {
      id: "c",
      step: 1,
      title: "Ⅱ. 진로활동",
      intro: "진로활동은 자신의 흥미, 적성, 소질과 가치관을 이해하고 다양한 진로 정보를 탐색하여 자신의 미래를 설계하고 실천하는 활동입니다.",
      groups: [
        {
          title: "1. 자신의 진로에 대한 이해",
          fields: [
            { key: "c_field", label: "① 현재 관심 있는 진로 분야 또는 직업", type: "text", hint: "희망하는 진로가 있다면 작성하고, 아직 정하지 못했다면 관심 있는 분야를 쓰거나 '진로탐색 중'이라고 써도 됩니다." },
            { key: "c_strength", label: "② 자신의 흥미, 적성, 강점 및 가치관", type: "textarea", rows: 4, hint: "자신이 좋아하거나 잘하는 것은 무엇인가요? 어떤 일을 할 때 흥미와 보람을 느끼나요? 진로검사나 진로상담을 통해 알게 된 점이 있다면 함께 쓰세요. 자신이 중요하게 생각하는 직업적 가치나 삶의 방향은 무엇인가요?" }
          ]
        },
        {
          title: "2. 진로 탐색 및 체험활동",
          note: "학급특색활동의 진로활동, 학교 진로 특강·진로체험, 과학중점행사, 진로독서 등 학교에서 한 진로 탐색 활동 중 의미 있었던 활동 2개를 골라 작성하세요.",
          fields: []
        },
        ...activityGroups("c", careerQs, "진로 탐색"),
        {
          title: "3. 진로 탐색 활동의 확장",
          fields: [{
            key: "c_extend", label: "스스로 더 탐구한 경험 (구체적인 활동 내용, 노력, 결과)", type: "textarea", rows: 4,
            hint: "진로 관련 도서를 읽고 더 탐구한 내용 · 뉴스나 공개 자료로 진로 정보를 찾아본 경험 · 관심 분야의 사회적 쟁점 조사·토론 · 교과 수업 내용과 진로 분야를 연결한 탐구. 학교 밖에서 한 활동이라면 그것이 수업이나 학교 활동으로 어떻게 이어졌는지를 중심으로 쓰세요. ※ 진로 시간에 한 활동 말고 따로 탐색한 활동이 없다면 마침표( . )만 찍어 두세요."
          }]
        }
      ]
    },
    {
      id: "b",
      step: 2,
      title: "Ⅲ. 행동발달특기사항을 위한 학교생활 돌아보기",
      intro: "특별한 행사뿐 아니라 평소 학교생활에서 나타나는 태도와 행동, 친구 및 교사와의 관계, 책임감, 자기관리, 배려와 협력, 자신의 변화와 성장을 돌아보는 항목입니다. 실제 경험(구체적인 상황과 행동)을 중심으로 작성하세요.",
      groups: [{
        title: "",
        fields: [
          { key: "b_resp", label: "1. 책임감과 자기관리", type: "textarea", rows: 4, hint: "주어진 역할이나 해야 할 일을 책임감 있게 수행한 사례 · 스스로 목표를 세우고 꾸준히 실천한 경험 · 부족한 점을 발견하고 개선하기 위해 노력한 경험 · 어려움이나 실패를 극복하기 위해 한 노력" },
          { key: "b_care", label: "2. 배려와 협력 및 공동체 생활", type: "textarea", rows: 4, hint: "친구가 어려움을 겪을 때 도움을 주거나 배려한 경험 · 학급이나 모둠에서 협력하여 공동의 목표를 달성한 경험 · 의견이 달랐을 때 상대를 이해하고 조율하려 한 노력 · 학급 운영이나 쾌적한 학교생활을 위해 꾸준히 실천한 일" },
          { key: "b_comm", label: "3. 의사소통과 갈등 해결", type: "textarea", rows: 4, hint: "자신과 다른 의견을 가진 친구와 소통했던 경험 · 갈등이나 오해가 생겼을 때 해결하기 위해 한 행동 · 경청하거나 의견을 전달하는 과정에서 배운 점" },
          { key: "b_creative", label: "4. 창의적인 문제 해결과 주도적 실천", type: "textarea", rows: 4, hint: "학교생활에서 불편하거나 개선이 필요하다고 생각한 문제 · 새로운 방법을 제안하거나 스스로 실천한 일 · 다양한 정보나 여러 사람의 의견을 모아 문제를 해결한 경험" },
          { key: "b_growth", label: "5. 자신의 성장과 변화 (구체적인 사례와 함께)", type: "textarea", rows: 4, hint: "1년 전과 비교해 가장 많이 성장한 부분 · 처음에는 어려웠지만 노력하여 극복한 일 · 친구·교사와의 관계, 학교생활 태도, 책임감 등에서 달라진 점 · 2학년에는 어떤 학생으로 성장하고 싶은지" }
        ]
      }]
    },
    {
      id: "k",
      step: 2,
      title: "Ⅳ. 2022 개정 교육과정 핵심역량과 자신의 학교생활",
      intro: "다음 6가지 핵심역량 중 자신의 학교생활에서 실제 행동으로 가장 잘 드러났다고 생각하는 역량을 2~3개 선택하고, 그 역량이 드러난 구체적인 경험과 행동을 작성하세요.",
      groups: [{
        title: "",
        fields: [
          { key: "k_choice", label: "선택한 역량 (2~3개)", type: "competency" },
          { key: "k_exp", label: "이를 보여 주는 구체적인 경험과 행동", type: "textarea", rows: 5 },
          { key: "k_learn", label: "그 경험을 통해 배우고 성장한 점", type: "textarea", rows: 4 }
        ]
      }]
    },
    {
      id: "r",
      step: 2,
      title: "Ⅴ. 1학년 학교생활 종합 성찰",
      groups: [{
        title: "",
        fields: [
          { key: "r_proud", label: "1. 1년 동안 학교생활에서 가장 보람을 느꼈던 일은 무엇인가요?", type: "textarea", rows: 4, hint: "단순히 결과가 좋았던 일보다는 자신이 노력하고 성장했다고 생각하는 경험을 작성하세요." },
          { key: "r_regret", label: "2. 1년 동안 아쉬웠던 점이나 개선하고 싶은 점은 무엇인가요?", type: "textarea", rows: 4, hint: "자신의 부족한 점을 구체적으로 돌아보고, 이를 개선하기 위해 어떤 노력이 필요한지 작성하세요." },
          { key: "r_goal", label: "3. 2학년에서 이루고 싶은 목표와 실천 계획은 무엇인가요?", type: "textarea", rows: 4, hint: "학습, 진로, 학교생활, 친구 관계, 공동체 참여 등 다양한 측면에서 구체적인 목표와 실천 방법을 작성하세요." }
        ]
      }]
    },
    {
      id: "f",
      step: 2,
      title: "Ⅵ. 친구 칭찬하기",
      intro: "1년 동안 함께 생활하면서 본받고 싶거나 고마웠던 친구를 2~3명 소개하세요. 친구의 구체적인 행동을 관찰한 사례를 중심으로 작성하세요.",
      groups: [1, 2, 3].map(n => ({
        title: `친구 ${n}${n === 3 ? " (선택)" : ""}`,
        fields: [
          { key: `f${n}_name`, label: "친구 이름", type: "text" },
          { key: `f${n}_text`, label: "칭찬하고 싶은 구체적인 행동과 그 이유", type: "textarea", rows: 3 }
        ]
      }))
    }
  ];
}

const REPORT_SCHEMA = buildReportSchema();

// 2026 학교생활기록부 기재요령(고) 18~19쪽(작성 시 유의사항), 79~85쪽(창의적 체험활동)을 바탕으로 정리
const REPORT_NOT_ALLOWED = [
  "학교 밖 대회 참가 사실과 수상, 교외 기관·단체에서 받은 상 (표창장·감사장 포함)",
  "공인어학시험(토익, HSK, 한자능력검정 등)·각종 인증시험 참여와 점수, 모의고사 성적",
  "논문 투고·학회 발표, 책 출간, 특허 등 지식재산권 출원",
  "어학연수·해외 봉사 등 해외 활동",
  "부모님·친척의 직업이나 직장",
  "장학생·장학금 관련 내용",
  "특정 대학 이름, 기관·단체 이름, 회사·상호 이름, 강사 이름",
  "자격증 이름과 취득 사실",
  "학원·과외 등 사교육으로 한 활동, 학교장 승인 없이 학교 밖 기관에서 한 체험활동"
];

const REPORT_STEPS = [
  {
    title: "자율·자치활동",
    short: "자율·자치",
    allowed: [
      "학급회의, 토의·토론, 관계 형성 및 소통 활동",
      "학급 특색활동, 주제 탐구 활동",
      "학급 임원, 학생자치회 활동, 1인 1역할 (맡은 역할과 기간을 정확히 쓰기)",
      "학교가 계획하고 연 행사와 교육: 체육한마당·스포츠리그, 학교축제, 현장체험학습, 학교폭력 예방·생명존중·장애인식 개선·다문화 이해·환경·민주시민·안전교육 등",
      "교육청 등 교육관련기관이 연 활동 중 학교장이 승인한 활동",
      "자율·자치활동과 연계해 학교에서 한 봉사활동",
      "학원·선생님 도움 없이 학교 안에서 스스로 주제를 정해 수행한 자율탐구활동 (소논문 제목·연구 주제·참여 인원 같은 실적은 학생부에 적을 수 없고, 탐구 과정에서 보여 준 노력과 성장 위주로 쓰기)"
    ]
  },
  {
    title: "진로활동",
    short: "진로",
    allowed: [
      "진로 희망 분야 (아직 정하지 못했다면 '진로탐색 중'도 괜찮음)",
      "진로검사·진로상담을 통해 알게 된 자신의 흥미와 적성",
      "학교의 진로 프로그램: 진로 특강, 직업·학과 탐색, 진로체험, 진로연계교육 등",
      "희망 진로와 관련해 학교 안에서 노력한 활동과 그 결과",
      "진로활동에 참여하며 달라진 태도와 생각",
      "진로 관련 독서·자료 탐색을 수업이나 학교 활동으로 이어 간 탐구"
    ]
  },
  {
    title: "행동특성 및 종합의견",
    short: "행동특성",
    allowed: [
      "평소 학교생활에서 보인 태도와 행동 (특별한 행사가 아니어도 됨)",
      "책임감, 자기관리, 배려와 협력, 의사소통, 문제 해결, 성장과 변화",
      "실제 있었던 구체적인 상황과 그때 한 행동 중심으로 쓰기"
    ]
  }
];
const REPORT_FIELD_LIST = REPORT_SCHEMA.flatMap(s => s.groups.flatMap(g => g.fields));
// 비어 있어도 제출 시 경고하지 않는 칸 (선택 항목)
const REPORT_OPTIONAL_KEYS = new Set(REPORT_FIELD_LIST.filter(f => /^f3_/.test(f.key)).map(f => f.key));

const reportState = {
  userId: null,
  mode: null,          // "student" | "teacher"
  status: REPORT_STATUS_NONE,
  dirty: false,
  saving: false,
  savingPromise: null,
  timer: null,
  lastSavedAt: "",
  teacherList: [],
  teacherFilter: "전체",
  step: 0,              // 학생 작성 화면의 현재 단계 (0 자율, 1 진로, 2 행동특성)
  pollTimer: null
};

// ───────────────────────── 진입 ─────────────────────────

function setupReportSystem() {
  const tabBtn = document.querySelector('.tab-btn[data-tab="report"]');
  if (tabBtn) {
    tabBtn.addEventListener("click", () => {
      if (reportState.mode === "teacher") loadTeacherReportList();
      if (reportState.mode === "student" && !reportState.dirty && !reportState.saving) loadStudentReport();
    });
  }

  document.getElementById("btn-report-view-close")?.addEventListener("click", () => {
    document.getElementById("report-view-modal").classList.add("hidden");
  });
  document.getElementById("btn-report-view-print")?.addEventListener("click", printReportView);

  window.addEventListener("beforeunload", (e) => {
    if (reportState.dirty || reportState.saving) {
      saveReportNow();
      e.preventDefault();
      e.returnValue = "";
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && reportState.dirty) saveReportNow();
  });
}

// app.js 의 sync 가 끝날 때마다 호출됩니다.
function onReportUserReady() {
  const user = state.currentUser;
  if (!user) return;
  if (reportState.userId === user.id && reportState.mode) return;
  reportState.userId = user.id;
  reportState.mode = isTeacherUser(user) ? "teacher" : "student";
  if (reportState.mode === "teacher") loadTeacherReportList();
  else loadStudentReport();
}

// 로그아웃할 때 호출 (app.js)
function clearReportLocalData() {
  clearTimeout(reportState.timer);
  clearInterval(reportState.pollTimer);
  Object.keys(localStorage).filter(k => k.startsWith(REPORT_LOCAL_PREFIX)).forEach(k => localStorage.removeItem(k));
  Object.assign(reportState, { userId: null, mode: null, status: REPORT_STATUS_NONE, dirty: false, saving: false, savingPromise: null, lastSavedAt: "", teacherList: [], step: 0 });
  const root = document.getElementById("report-root");
  if (root) root.innerHTML = "";
}

// ───────────────────────── 학생: 작성 화면 ─────────────────────────

async function loadStudentReport() {
  const root = document.getElementById("report-root");
  if (!root) return;
  if (!root.querySelector("#report-form")) {
    root.innerHTML = `<p class="text-xs text-gray-400 text-center p-6">⏳ 내 보고서를 불러오는 중...</p>`;
  }
  const res = await callBackend("report_load");
  if (res.result !== "success") {
    if (res.result !== "auth") root.innerHTML = `<p class="text-xs text-rose-500 text-center p-6">⚠️ ${escapeHtml(res.error || "불러오지 못했습니다.")} <button class="underline" onclick="loadStudentReport()">다시 시도</button></p>`;
    return;
  }

  const report = res.report || { status: REPORT_STATUS_NONE, answers: {} };
  let answers = report.answers || {};

  // 이 기기에 저장 못 한 내용이 남아 있으면 그걸 우선 사용 (인터넷이 끊겼던 경우)
  const backup = readReportBackup();
  let restored = false;
  if (backup && report.status !== REPORT_STATUS_DONE && JSON.stringify(backup.answers) !== JSON.stringify(answers)) {
    answers = backup.answers;
    restored = true;
  }

  reportState.status = report.status || REPORT_STATUS_NONE;
  reportState.lastSavedAt = report.savedAt || "";
  renderStudentReport(answers);

  if (restored) {
    reportState.dirty = true;
    setReportIndicator("pending", "이 기기에 남아 있던 작성 내용을 불러왔습니다. 저장하는 중...");
    saveReportNow();
  }
}

function renderStudentReport(answers) {
  const root = document.getElementById("report-root");
  const locked = reportState.status === REPORT_STATUS_DONE;

  root.innerHTML = `
    <div class="flex flex-col md:flex-row md:items-start justify-between gap-3 border-b border-pink-100 pb-4 mb-4">
      <div>
        <span class="text-xs font-bold text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full">2026학년도 1학년</span>
        <h3 class="font-jua text-2xl md:text-3xl text-gray-800 mt-1">🌱 학교생활 성장 및 성찰 보고서</h3>
        <p class="text-sm font-bold text-red-600 mt-1">⏰ 최종 제출 기한: ${REPORT_DEADLINE}까지</p>
        <p class="text-xs text-gray-500 mt-1">${escapeHtml(state.currentUser.id)} ${escapeHtml(state.currentUser.name)} · 쓰는 동안 자동으로 저장됩니다.</p>
      </div>
      <div class="flex flex-col items-start md:items-end gap-1">
        <span id="report-status-badge"></span>
        <span id="report-save-indicator" class="text-[11px] text-gray-500"></span>
      </div>
    </div>

    <details class="mb-4 bg-white/80 rounded-2xl border border-pink-100 p-4 text-xs text-gray-700 leading-relaxed" ${reportState.status === REPORT_STATUS_NONE ? "open" : ""}>
      <summary class="font-bold text-pink-700 cursor-pointer">📋 작성 목적 및 안내 (꼭 읽어 주세요)</summary>
      <p class="mt-2">이 보고서는 1년 동안의 학교생활을 돌아보며 자신이 어떤 경험을 했고, 그 과정에서 무엇을 생각하고 행동했으며, 어떻게 성장했는지를 정리하기 위한 자료입니다. 2022 개정 교육과정은 <b>포용성과 창의성을 갖춘 주도적인 사람</b>을 추구합니다.</p>
      <ol class="list-decimal pl-5 mt-2 space-y-0.5">
        <li>단순히 활동에 참여했다는 사실보다는 자신이 실제로 수행한 행동을 구체적으로 작성합니다.</li>
        <li>자신의 역할, 활동 과정에서의 고민, 어려움과 해결 방법, 다른 사람과의 협력 과정 등을 중심으로 작성합니다.</li>
        <li>새롭게 알게 된 점뿐만 아니라 자신의 생각이나 행동이 어떻게 변화했는지 기록합니다.</li>
        <li>특별한 행사뿐 아니라 평소 학교생활에서 꾸준히 실천한 행동도 작성할 수 있습니다.</li>
        <li>모든 항목을 억지로 채우기보다는 자신을 잘 보여 줄 수 있는 구체적인 사례를 중심으로 작성합니다.</li>
        <li>실제 경험하지 않은 내용을 과장하거나 다른 사람의 활동을 자신의 활동처럼 작성하지 않습니다.</li>
      </ol>
      <p class="mt-2 text-blue-600">파란색 글씨는 작성할 때 참고하는 질문입니다. 질문에 답하듯 자신의 경험을 써 주세요.</p>
    </details>

    <div id="report-locked-banner" class="${locked ? "" : "hidden"} mb-4 p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <p class="text-sm font-bold text-emerald-800">✅ 제출을 완료했습니다. 고치고 싶으면 [수정하기]를 누른 뒤 다시 제출해 주세요.</p>
      <button id="btn-report-unsubmit" class="px-4 py-2 rounded-xl bg-white border border-emerald-300 text-emerald-800 text-xs font-bold hover:bg-emerald-100">✏️ 수정하기</button>
    </div>

    <div id="report-stepper" class="grid grid-cols-3 gap-2 mb-4"></div>

    <form id="report-form" onsubmit="return false;">
      ${REPORT_STEPS.map((step, i) => `
        <div data-rstep="${i}" class="space-y-5 ${i === reportState.step ? "" : "hidden"}">
          ${renderStepGuide(step, i)}
          ${REPORT_SCHEMA.filter(s => s.step === i).map(renderReportSection).join("")}
        </div>
      `).join("")}
    </form>

    <div class="sticky bottom-2 mt-6 z-10">
      <div class="bg-white/95 backdrop-blur border-2 border-pink-200 rounded-2xl shadow-lg p-3 flex flex-col sm:flex-row items-center justify-between gap-2">
        <span id="report-progress" class="text-xs font-bold text-gray-600"></span>
        <div class="flex items-center gap-2">
          <button id="btn-report-prev" type="button" class="px-4 py-2 rounded-xl bg-white border border-pink-200 hover:bg-pink-50 text-xs font-bold">◀ 이전</button>
          <button id="btn-report-save" type="button" class="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-xs font-bold">💾 지금 저장</button>
          <button id="btn-report-next" type="button" class="px-5 py-2 rounded-xl btn-purple text-xs font-bold shadow-md">다음 ▶</button>
          <button id="btn-report-submit" type="button" class="px-5 py-2 rounded-xl btn-pink text-xs font-bold shadow-md">📮 최종 제출하기</button>
        </div>
      </div>
    </div>
  `;

  // 값은 HTML 문자열이 아니라 .value 로 넣습니다. (특수문자 안전)
  REPORT_FIELD_LIST.forEach(f => {
    if (f.type === "competency") {
      const chosen = String(answers[f.key] || "").split(",").map(s => s.trim()).filter(Boolean);
      root.querySelectorAll("[data-rcomp]").forEach(cb => { cb.checked = chosen.includes(cb.value); });
    } else {
      const el = root.querySelector(`[data-rkey="${f.key}"]`);
      if (el) el.value = answers[f.key] || "";
    }
  });

  root.querySelectorAll("[data-rkey]").forEach(el => {
    el.addEventListener("input", () => { updateFieldCounter(el); onReportChanged(); });
    el.addEventListener("blur", () => { if (reportState.dirty) saveReportNow(); });
    updateFieldCounter(el);
  });
  root.querySelectorAll("[data-rcomp]").forEach(cb => {
    cb.addEventListener("change", () => {
      const checked = root.querySelectorAll("[data-rcomp]:checked");
      if (checked.length > 3) {
        cb.checked = false;
        alert("핵심역량은 2~3개까지 선택할 수 있습니다.");
        return;
      }
      onReportChanged();
      saveReportNow();
    });
  });

  document.getElementById("btn-report-save").onclick = () => {
    reportState.dirty = true;
    saveReportNow();
  };
  document.getElementById("btn-report-submit").onclick = submitStudentReport;
  document.getElementById("btn-report-unsubmit").onclick = unsubmitStudentReport;
  document.getElementById("btn-report-prev").onclick = () => goReportStep(reportState.step - 1);
  document.getElementById("btn-report-next").onclick = () => goReportStep(reportState.step + 1);

  applyReportLock();
  goReportStep(reportState.step, { noScroll: true });
  updateReportProgress();
  setReportIndicator(reportState.lastSavedAt ? "saved" : "idle");
}

// ── 단계(자율 → 진로 → 행동특성) 이동 ──
function goReportStep(index, options = {}) {
  const root = document.getElementById("report-root");
  if (!root) return;
  const step = Math.max(0, Math.min(REPORT_STEPS.length - 1, index));
  reportState.step = step;
  if (reportState.dirty) saveReportNow();

  root.querySelectorAll("[data-rstep]").forEach(el => el.classList.toggle("hidden", Number(el.dataset.rstep) !== step));

  const locked = reportState.status === REPORT_STATUS_DONE;
  const last = step === REPORT_STEPS.length - 1;
  document.getElementById("btn-report-prev").classList.toggle("invisible", step === 0);
  document.getElementById("btn-report-next").classList.toggle("hidden", last);
  document.getElementById("btn-report-submit").classList.toggle("hidden", !last || locked);

  renderReportStepper();
  if (!options.noScroll) {
    const top = document.getElementById("report-stepper");
    if (top) window.scrollTo({ top: top.getBoundingClientRect().top + window.scrollY - 12, behavior: "smooth" });
  }
}

function renderReportStepper() {
  const el = document.getElementById("report-stepper");
  if (!el) return;
  const answers = collectReportAnswers();
  el.innerHTML = REPORT_STEPS.map((s, i) => {
    const fields = REPORT_SCHEMA.filter(sec => sec.step === i).flatMap(sec => sec.groups.flatMap(g => g.fields));
    const filled = fields.filter(f => String(answers[f.key] || "").trim()).length;
    const active = i === reportState.step;
    const done = filled === fields.length;
    return `
      <button type="button" data-rgo="${i}" class="p-2.5 rounded-2xl border-2 text-left transition ${active ? "border-pink-400 bg-pink-50 shadow-sm" : "border-gray-200 bg-white hover:bg-pink-50/50"}">
        <div class="flex items-center gap-1.5">
          <span class="w-5 h-5 shrink-0 rounded-full text-[11px] font-bold flex items-center justify-center ${active ? "bg-pink-500 text-white" : done ? "bg-emerald-500 text-white" : "bg-gray-200 text-gray-600"}">${done && !active ? "✓" : i + 1}</span>
          <span class="text-xs font-bold ${active ? "text-pink-700" : "text-gray-700"}"><span class="hidden sm:inline">${s.title}</span><span class="sm:hidden">${s.short}</span></span>
        </div>
        <div class="text-[10px] text-gray-500 mt-1 pl-6">${filled}/${fields.length}칸</div>
      </button>
    `;
  }).join("");
  el.querySelectorAll("[data-rgo]").forEach(b => { b.onclick = () => goReportStep(Number(b.dataset.rgo)); });
}

function renderStepGuide(step, index) {
  // 반장·부반장 등 임원 학생에게는 안내를 더 눈에 띄게
  const roleName = String((state.currentUser && state.currentUser.userRoleName) || "");
  const isOfficer = /반장|회장|임원/.test(roleName);
  const careerNotice = index !== 1 ? "" : `
      <div class="rounded-2xl border-2 border-sky-300 bg-sky-50 p-3">
        <p class="font-bold text-sky-800">📌 '3. 진로 탐색 활동의 확장'은 진로 시간에 한 활동 말고 따로 탐색한 활동이 없다면 마침표( . )만 찍어 두세요.</p>
      </div>`;
  const officerNotice = index !== 0 ? "" : `
      <div class="rounded-2xl border-2 ${isOfficer ? "border-amber-400 bg-amber-50" : "border-amber-200 bg-amber-50/60"} p-3">
        <p class="font-bold text-amber-800">👑 학급 반장·부반장이나 학생자치회 임원을 맡았던 학생은 활동 1 또는 활동 2 중 하나에 반드시 그 임원 활동을 적어 주세요.</p>
        ${isOfficer ? `<p class="mt-1 text-amber-900">현재 역할: <b>${escapeHtml(roleName)}</b> → 임원 활동을 꼭 하나 작성해 주세요.</p>` : ""}
      </div>`;
  return `
    <div class="rounded-3xl border border-blue-100 bg-blue-50/60 p-4 text-xs leading-relaxed space-y-3">
      <h4 class="font-jua text-lg text-gray-800">STEP ${index + 1}. ${step.title}</h4>
      ${officerNotice}
      ${careerNotice}
      <div>
        <p class="font-bold text-emerald-700 mb-1">✅ 이런 활동을 쓸 수 있어요</p>
        <ul class="list-disc pl-5 space-y-0.5 text-gray-700">${step.allowed.map(a => `<li>${a}</li>`).join("")}</ul>
      </div>
      <details>
        <summary class="font-bold text-rose-600 cursor-pointer">🚫 학생부에 적을 수 없는 내용 (눌러서 보기)</summary>
        <ul class="list-disc pl-5 mt-1 space-y-0.5 text-gray-600">${REPORT_NOT_ALLOWED.map(a => `<li>${a}</li>`).join("")}</ul>
        <p class="mt-1 text-[11px] text-gray-500">학교 이름이나 학교를 알 수 있는 내용(학교 축제 이름 등)도 쓰지 않습니다. 출처: 2026 학교생활기록부 기재요령(고)</p>
      </details>
    </div>
  `;
}

function renderReportSection(section) {
  return `
    <section class="bg-white/80 rounded-3xl border border-pink-100 shadow-sm p-4 md:p-5 space-y-4">
      <div>
        <h4 class="font-jua text-xl text-gray-800">${section.title}</h4>
        ${section.intro ? `<p class="text-xs text-gray-600 mt-1 leading-relaxed">${section.intro}</p>` : ""}
        ${section.list ? `<ul class="mt-2 text-[11px] text-gray-600 bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-0.5 list-disc pl-6">${section.list.map(i => `<li>${i}</li>`).join("")}</ul>` : ""}
      </div>
      ${section.groups.map(g => `
        <div class="${g.fields.length > 1 ? "border-l-4 border-pink-200 pl-3 md:pl-4" : ""} space-y-3">
          ${g.title ? `<h5 class="font-bold text-sm text-pink-700">${g.title}</h5>` : ""}
          ${g.note ? `<p class="text-xs text-gray-600">${g.note}</p>` : ""}
          ${g.fields.map(renderReportField).join("")}
        </div>
      `).join("")}
    </section>
  `;
}

function renderReportField(f) {
  const hint = f.hint ? `<p class="text-[11px] text-blue-600 leading-snug mb-1">${f.hint}</p>` : "";
  if (f.type === "competency") {
    return `
      <div>
        <label class="text-xs font-bold text-gray-800 block mb-1">${f.label}</label>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
          ${REPORT_COMPETENCIES.map(([name, desc]) => `
            <label class="flex items-start gap-2 p-2.5 rounded-xl border border-purple-100 bg-purple-50/50 cursor-pointer hover:bg-purple-50">
              <input type="checkbox" data-rcomp value="${name}" class="mt-0.5">
              <span class="text-xs"><b>${name}</b><br><span class="text-gray-500">${desc}</span></span>
            </label>
          `).join("")}
        </div>
      </div>
    `;
  }
  const input = f.type === "text"
    ? `<input type="text" data-rkey="${f.key}" maxlength="200" placeholder="${f.placeholder || ""}" class="w-full px-3 py-2 text-sm rounded-xl border border-pink-200 focus:ring-2 focus:ring-pink-300 focus:outline-none">`
    : `<textarea data-rkey="${f.key}" rows="${f.rows || 3}" maxlength="4000" class="w-full px-3 py-2 text-sm rounded-xl border border-pink-200 focus:ring-2 focus:ring-pink-300 focus:outline-none leading-relaxed"></textarea>
       <div class="text-right text-[10px] text-gray-400" data-rcount="${f.key}"></div>`;
  return `
    <div>
      <label class="text-xs font-bold text-gray-800 block mb-1">${f.label}</label>
      ${hint}
      ${input}
    </div>
  `;
}

function updateFieldCounter(el) {
  const counter = document.querySelector(`[data-rcount="${el.dataset.rkey}"]`);
  if (counter) counter.textContent = `${el.value.length}자`;
}

function collectReportAnswers() {
  const answers = {};
  const root = document.getElementById("report-root");
  REPORT_FIELD_LIST.forEach(f => {
    if (f.type === "competency") {
      answers[f.key] = Array.from(root.querySelectorAll("[data-rcomp]:checked")).map(cb => cb.value).join(", ");
    } else {
      const el = root.querySelector(`[data-rkey="${f.key}"]`);
      answers[f.key] = el ? el.value : "";
    }
  });
  return answers;
}

function applyReportLock() {
  const locked = reportState.status === REPORT_STATUS_DONE;
  const root = document.getElementById("report-root");
  root.querySelectorAll("[data-rkey], [data-rcomp]").forEach(el => {
    if (el.type === "checkbox") el.disabled = locked;
    else el.readOnly = locked;
    el.classList.toggle("bg-gray-50", locked);
  });
  document.getElementById("report-locked-banner")?.classList.toggle("hidden", !locked);
  document.getElementById("btn-report-save")?.classList.toggle("hidden", locked);
  document.getElementById("btn-report-submit")?.classList.toggle("hidden", locked || reportState.step !== REPORT_STEPS.length - 1);

  const badge = document.getElementById("report-status-badge");
  if (badge) badge.innerHTML = reportStatusBadge(reportState.status);
}

function updateReportProgress() {
  const answers = collectReportAnswers();
  const filled = REPORT_FIELD_LIST.filter(f => String(answers[f.key] || "").trim()).length;
  const chars = Object.values(answers).join("").replace(/\s/g, "").length;
  const el = document.getElementById("report-progress");
  if (el) el.textContent = `✍️ 전체 ${filled} / ${REPORT_FIELD_LIST.length}칸 · 총 ${chars.toLocaleString()}자`;
  renderReportStepper();
}

function onReportChanged() {
  if (reportState.status === REPORT_STATUS_DONE) return;
  reportState.dirty = true;
  writeReportBackup(collectReportAnswers());
  updateReportProgress();
  setReportIndicator("pending");
  clearTimeout(reportState.timer);
  reportState.timer = setTimeout(saveReportNow, REPORT_AUTOSAVE_DELAY);
}

// 저장은 한 번에 하나씩, 순서대로. 저장 중에 또 고치면 끝난 뒤 한 번 더 저장합니다.
function saveReportNow() {
  clearTimeout(reportState.timer);
  if (reportState.status === REPORT_STATUS_DONE) return Promise.resolve();
  if (reportState.saving) return reportState.savingPromise;
  if (!reportState.dirty) return Promise.resolve();

  reportState.saving = true;
  reportState.dirty = false;
  setReportIndicator("saving");
  const answers = collectReportAnswers();

  reportState.savingPromise = callBackend("report_save", { answers })
    .then(res => {
      if (res.result === "success") {
        reportState.lastSavedAt = res.savedAt;
        if (reportState.status === REPORT_STATUS_NONE) {
          reportState.status = res.status;
          applyReportLock();
        }
        if (!reportState.dirty) clearReportBackup();
        setReportIndicator("saved");
      } else if (res.result === "locked") {
        reportState.dirty = false;
        clearReportBackup();
        reportState.status = REPORT_STATUS_DONE;
        renderStudentReport((res.report && res.report.answers) || answers);
        alert("이미 다른 기기에서 제출된 보고서입니다. 고치려면 [수정하기]를 눌러 주세요.");
      } else if (res.result !== "auth") {
        reportState.dirty = true;
        setReportIndicator("error", res.error);
        clearTimeout(reportState.timer);
        reportState.timer = setTimeout(saveReportNow, 5000); // 5초 뒤 다시 시도
      }
    })
    .finally(() => {
      reportState.saving = false;
      if (reportState.dirty && reportState.status !== REPORT_STATUS_DONE) {
        clearTimeout(reportState.timer);
        reportState.timer = setTimeout(saveReportNow, 300);
      }
    });
  return reportState.savingPromise;
}

async function flushReportSave() {
  if (reportState.mode !== "student") return;
  if (reportState.saving) await reportState.savingPromise;
  if (reportState.dirty) await saveReportNow();
}

async function submitStudentReport() {
  const answers = collectReportAnswers();
  const comps = String(answers.k_choice || "").split(",").filter(s => s.trim());
  if (comps.length > 0 && comps.length < 2) {
    alert("Ⅳ. 핵심역량은 2~3개를 선택해 주세요.");
    return;
  }
  const empty = REPORT_FIELD_LIST.filter(f => !REPORT_OPTIONAL_KEYS.has(f.key) && !String(answers[f.key] || "").trim());
  let msg = "최종 제출할까요?\n제출한 뒤에도 [수정하기]로 고칠 수 있습니다.";
  if (empty.length) {
    msg = `아직 비어 있는 칸이 ${empty.length}개 있습니다.\n(예: ${empty.slice(0, 3).map(f => f.label.replace(/^[①-⑤]\s*/, "")).join(", ")}${empty.length > 3 ? " 등" : ""})\n\n그래도 제출할까요?`;
  }
  if (!confirm(msg)) return;

  const btn = document.getElementById("btn-report-submit");
  setButtonLoading(btn, true, "⏳ 제출 중...");
  try {
    if (reportState.saving) await reportState.savingPromise;
    clearTimeout(reportState.timer);
    const res = await callBackend("report_submit", { answers: collectReportAnswers() });
    if (res.result === "success") {
      reportState.dirty = false;
      reportState.status = REPORT_STATUS_DONE;
      reportState.lastSavedAt = res.savedAt;
      clearReportBackup();
      applyReportLock();
      setReportIndicator("saved");
      if (typeof confetti === "function") confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
      alert("📮 제출을 완료했습니다! 수고했어요 🌸");
      window.scrollTo({ top: document.getElementById("report-root").offsetTop - 20, behavior: "smooth" });
    } else if (res.result !== "auth") {
      alert("⚠️ " + (res.error || "제출하지 못했습니다. 잠시 후 다시 시도해 주세요."));
    }
  } finally {
    setButtonLoading(btn, false);
  }
}

async function unsubmitStudentReport() {
  if (!confirm("보고서를 다시 수정할까요?\n수정한 뒤에는 꼭 [최종 제출하기]를 다시 눌러 주세요.")) return;
  const res = await callBackend("report_unsubmit");
  if (res.result === "success") {
    reportState.status = REPORT_STATUS_DRAFT;
    applyReportLock();
  } else if (res.result !== "auth") {
    alert("⚠️ " + (res.error || "처리하지 못했습니다."));
  }
}

function setReportIndicator(kind, message) {
  const el = document.getElementById("report-save-indicator");
  if (!el) return;
  const when = reportState.lastSavedAt ? reportState.lastSavedAt.slice(5, 16) : "";
  const map = {
    idle: `<span class="text-gray-400">아직 저장된 내용이 없습니다</span>`,
    pending: `<span class="text-amber-600">✏️ ${escapeHtml(message || "입력 중... 잠시 후 자동 저장")}</span>`,
    saving: `<span class="text-blue-600 animate-pulse">⏳ 구글 시트에 저장 중...</span>`,
    saved: `<span class="text-emerald-600 font-bold">✅ 저장됨 ${escapeHtml(when)}</span>`,
    error: `<span class="text-rose-600 font-bold">⚠️ 저장 실패: ${escapeHtml(message || "인터넷 연결 확인")} (자동으로 다시 시도합니다)</span>`
  };
  el.innerHTML = map[kind] || "";
}

function reportBackupKey() {
  return REPORT_LOCAL_PREFIX + (state.currentUser ? state.currentUser.id : "");
}
function writeReportBackup(answers) {
  try { localStorage.setItem(reportBackupKey(), JSON.stringify({ answers, at: Date.now() })); } catch (e) { /* 저장 공간 부족 등은 무시 */ }
}
function readReportBackup() {
  try { return JSON.parse(localStorage.getItem(reportBackupKey()) || "null"); } catch (e) { return null; }
}
function clearReportBackup() {
  localStorage.removeItem(reportBackupKey());
}

function reportStatusBadge(status) {
  const cls = status === REPORT_STATUS_DONE ? "bg-emerald-100 text-emerald-800 border-emerald-300"
    : status === REPORT_STATUS_DRAFT ? "bg-amber-100 text-amber-800 border-amber-300"
    : "bg-gray-100 text-gray-500 border-gray-300";
  const icon = status === REPORT_STATUS_DONE ? "✅" : status === REPORT_STATUS_DRAFT ? "✏️" : "⏸️";
  return `<span class="inline-block text-xs font-bold px-2.5 py-1 rounded-full border ${cls}">${icon} ${escapeHtml(status)}</span>`;
}

// ───────────────────────── 담임: 제출 현황 ─────────────────────────

async function loadTeacherReportList() {
  const root = document.getElementById("report-root");
  if (!root) return;
  if (!root.querySelector("#report-teacher-table")) {
    root.innerHTML = `<p class="text-xs text-gray-400 text-center p-6">⏳ 제출 현황을 불러오는 중...</p>`;
  }
  const res = await callBackend("report_status");
  if (res.result !== "success") {
    if (res.result !== "auth") root.innerHTML = `<p class="text-xs text-rose-500 text-center p-6">⚠️ ${escapeHtml(res.error || "불러오지 못했습니다.")}</p>`;
    return;
  }
  reportState.teacherList = res.list || [];
  reportState.totalFields = res.totalFields || REPORT_FIELD_LIST.length;
  reportState.teacherLoadedAt = new Date();
  renderTeacherReportList();

  // 탭을 보고 있는 동안 30초마다 자동 새로고침
  clearInterval(reportState.pollTimer);
  reportState.pollTimer = setInterval(() => {
    const tab = document.getElementById("tab-report");
    const modalOpen = !document.getElementById("report-view-modal").classList.contains("hidden");
    if (tab && !tab.classList.contains("hidden") && document.visibilityState === "visible" && !modalOpen) loadTeacherReportList();
  }, 30000);
}

function renderTeacherReportList() {
  const root = document.getElementById("report-root");
  const list = reportState.teacherList;
  const count = s => list.filter(r => r.status === s).length;
  const filters = ["전체", REPORT_STATUS_DONE, REPORT_STATUS_DRAFT, REPORT_STATUS_NONE];
  const shown = reportState.teacherFilter === "전체" ? list : list.filter(r => r.status === reportState.teacherFilter);
  const t = reportState.teacherLoadedAt;
  const loadedAt = t ? `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}:${String(t.getSeconds()).padStart(2, "0")}` : "";

  root.innerHTML = `
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-pink-100 pb-4 mb-4">
      <div>
        <span class="text-xs font-bold text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full">담임선생님 전용</span>
        <h3 class="font-jua text-2xl md:text-3xl text-gray-800 mt-1">🌱 성찰보고서 제출 현황</h3>
        <p class="text-sm font-bold text-red-600 mt-1">⏰ 최종 제출 기한: ${REPORT_DEADLINE}까지</p>
        <p class="text-xs text-gray-500 mt-1">학생이 쓰는 내용은 구글 시트 '성찰보고서' 시트에 실시간으로 저장됩니다. · ${loadedAt} 기준 (30초마다 자동 새로고침)</p>
      </div>
      <button id="btn-report-refresh" class="px-4 py-2 rounded-xl bg-white border border-pink-200 hover:bg-pink-50 text-xs font-bold">🔄 새로고침</button>
    </div>

    <div class="grid grid-cols-3 gap-2 mb-4">
      <div class="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-center"><div class="text-2xl font-extrabold text-emerald-700">${count(REPORT_STATUS_DONE)}</div><div class="text-[11px] font-bold text-emerald-800">✅ 제출 완료</div></div>
      <div class="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-center"><div class="text-2xl font-extrabold text-amber-700">${count(REPORT_STATUS_DRAFT)}</div><div class="text-[11px] font-bold text-amber-800">✏️ 작성 중</div></div>
      <div class="p-3 rounded-2xl bg-gray-50 border border-gray-200 text-center"><div class="text-2xl font-extrabold text-gray-600">${count(REPORT_STATUS_NONE)}</div><div class="text-[11px] font-bold text-gray-600">⏸️ 작성 전</div></div>
    </div>

    <div class="flex flex-wrap gap-1.5 mb-3">
      ${filters.map(f => `<button data-rfilter="${f}" class="px-3 py-1 rounded-xl text-xs font-bold ${reportState.teacherFilter === f ? "bg-pink-500 text-white" : "bg-white border border-pink-100 text-gray-600 hover:bg-pink-50"}">${f}</button>`).join("")}
    </div>

    <div class="overflow-x-auto rounded-2xl border border-pink-100 bg-white">
      <table id="report-teacher-table" class="w-full text-xs">
        <thead class="bg-pink-50 text-gray-700">
          <tr>
            <th class="p-2.5 text-left">학번</th>
            <th class="p-2.5 text-left">이름</th>
            <th class="p-2.5 text-left">상태</th>
            <th class="p-2.5 text-right">작성 칸</th>
            <th class="p-2.5 text-right">글자수</th>
            <th class="p-2.5 text-left">최종 저장</th>
            <th class="p-2.5 text-left">제출</th>
            <th class="p-2.5"></th>
          </tr>
        </thead>
        <tbody>
          ${shown.map(r => `
            <tr class="border-t border-pink-50 hover:bg-pink-50/40">
              <td class="p-2.5 font-mono">${escapeHtml(r.id)}</td>
              <td class="p-2.5 font-bold">${escapeHtml(r.name)}</td>
              <td class="p-2.5">${reportStatusBadge(r.status)}</td>
              <td class="p-2.5 text-right">${r.status === REPORT_STATUS_NONE ? "-" : `${Number(r.filled) || 0}/${reportState.totalFields}`}</td>
              <td class="p-2.5 text-right">${r.status === REPORT_STATUS_NONE ? "-" : (Number(r.chars) || 0).toLocaleString()}</td>
              <td class="p-2.5 text-gray-500">${escapeHtml(String(r.savedAt || "").slice(5, 16))}</td>
              <td class="p-2.5 text-gray-500">${r.status === REPORT_STATUS_DONE ? escapeHtml(String(r.submittedAt || "").slice(5, 16)) : ""}</td>
              <td class="p-2.5 whitespace-nowrap text-right">
                ${r.status !== REPORT_STATUS_NONE ? `<button data-rview="${escapeHtml(r.id)}" class="px-2.5 py-1 rounded-lg bg-purple-100 hover:bg-purple-200 text-purple-800 font-bold">보기</button>` : ""}
                ${r.status === REPORT_STATUS_DONE ? `<button data-rreturn="${escapeHtml(r.id)}" class="ml-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 font-bold">다시 작성 요청</button>` : ""}
              </td>
            </tr>
          `).join("") || `<tr><td colspan="8" class="p-6 text-center text-gray-400">해당하는 학생이 없습니다.</td></tr>`}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById("btn-report-refresh").onclick = loadTeacherReportList;
  root.querySelectorAll("[data-rfilter]").forEach(b => {
    b.onclick = () => { reportState.teacherFilter = b.dataset.rfilter; renderTeacherReportList(); };
  });
  root.querySelectorAll("[data-rview]").forEach(b => { b.onclick = () => openTeacherReportView(b.dataset.rview); });
  root.querySelectorAll("[data-rreturn]").forEach(b => {
    b.onclick = async () => {
      const row = reportState.teacherList.find(r => r.id === b.dataset.rreturn);
      if (!confirm(`${row ? row.id + " " + row.name : ""} 학생의 보고서를 '작성 중'으로 되돌릴까요?\n학생이 고친 뒤 다시 제출해야 합니다.`)) return;
      const res = await callBackend("report_return", { studentId: b.dataset.rreturn });
      if (res.result === "success") loadTeacherReportList();
      else if (res.result !== "auth") alert("⚠️ " + (res.error || "처리하지 못했습니다."));
    };
  });
}

async function openTeacherReportView(studentId) {
  const modal = document.getElementById("report-view-modal");
  const body = document.getElementById("report-view-body");
  const title = document.getElementById("report-view-title");
  const row = reportState.teacherList.find(r => r.id === studentId);
  title.textContent = `${row ? row.id + " " + row.name : studentId} · 성찰 보고서`;
  body.innerHTML = `<p class="text-xs text-gray-400 text-center p-6">⏳ 불러오는 중...</p>`;
  modal.classList.remove("hidden");

  const res = await callBackend("report_get", { studentId });
  if (res.result !== "success") {
    body.innerHTML = `<p class="text-xs text-rose-500 text-center p-6">⚠️ ${escapeHtml(res.error || "불러오지 못했습니다.")}</p>`;
    return;
  }
  const report = res.report || { answers: {} };
  const a = report.answers || {};
  body.innerHTML = `
    <div class="flex flex-wrap items-center gap-2 text-xs text-gray-500">
      ${reportStatusBadge(report.status)}
      <span>최종 저장 ${escapeHtml(report.savedAt || "-")}</span>
      ${report.submittedAt ? `<span>· 제출 ${escapeHtml(report.submittedAt)}</span>` : ""}
    </div>
    ${REPORT_SCHEMA.map(section => `
      <section class="space-y-2">
        <h4 class="font-jua text-lg text-pink-700 border-b border-pink-100 pb-1">${section.title}</h4>
        ${section.groups.map(g => {
          const filled = g.fields.filter(f => String(a[f.key] || "").trim());
          if (!filled.length) return "";
          return `
            <div class="space-y-1.5">
              ${g.title ? `<h5 class="font-bold text-xs text-gray-700">${g.title}</h5>` : ""}
              ${filled.map(f => `
                <div>
                  <div class="text-[11px] font-bold text-gray-500">${f.label}</div>
                  <div class="whitespace-pre-wrap text-sm text-gray-800 bg-gray-50 rounded-xl p-2.5 border border-gray-100">${escapeHtml(a[f.key])}</div>
                </div>
              `).join("")}
            </div>
          `;
        }).join("") || `<p class="text-xs text-gray-400">작성한 내용이 없습니다.</p>`}
      </section>
    `).join("")}
  `;
}

function printReportView() {
  const title = document.getElementById("report-view-title").textContent;
  const body = document.getElementById("report-view-body").innerHTML;
  const w = window.open("", "_blank");
  if (!w) { alert("팝업이 막혀 있습니다. 팝업을 허용해 주세요."); return; }
  w.document.write(`<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><title>${escapeHtml(title)}</title>
    <style>
      body{font-family:"Malgun Gothic",sans-serif;padding:24px;color:#111;font-size:13px;line-height:1.6}
      h1{font-size:20px} h4{font-size:16px;border-bottom:1px solid #ccc;margin-top:20px} h5{font-size:13px;margin:10px 0 4px}
      .whitespace-pre-wrap{white-space:pre-wrap;border:1px solid #ddd;border-radius:6px;padding:6px 8px;margin-bottom:6px}
      .text-\\[11px\\]{font-size:11px;color:#555;font-weight:bold}
    </style></head><body><h1>${escapeHtml(title)}</h1>${body}</body></html>`);
  w.document.close();
  w.focus();
  w.print();
}
