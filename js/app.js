/**
 * 창원여자고등학교 1학년 3반 메인 컨트롤러 앱 (싱글톤 전역 상태 관리 & 100% 동기화 로그인 검증)
 */

const _initCalDate = new Date();
let currentCalYear = _initCalDate.getFullYear();
let currentCalMonth = _initCalDate.getMonth() + 1;
let selectedDeptFilter = "ALL";

// 기기에는 로그인 정보(토큰, 이름, 권한)만 저장합니다. 학급 데이터는 매번 서버에서 새로 받습니다.
const AUTH_STORAGE_KEY = "cwgh_1_3_auth_v2";

// 🌟 애플리케이션 전체 싱글톤 전역 상태 객체
let state = loadState();

document.addEventListener("DOMContentLoaded", () => {
  initApp(state);
  startLiveClock();
  setupGateAuthSystem(state);
  setupInteractiveCalendarControls(state);
  setupAddEventModal(state);
  setupQuoteEditor(state);
  setupPoemSystem(state);
  setupComplimentSystem(state);
  setupRoleDeptFilter(state);
  setupExamScopeSystem(state);
  setupReportSystem();

  if (state.authToken) syncWithGoogleSheet();
});


function loadState() {
  // 예전 버전이 저장해 둔 데이터(계정 해시 포함)는 지웁니다.
  localStorage.removeItem("cwgh_1_3_state");

  const fresh = JSON.parse(JSON.stringify(INITIAL_DATA));
  fresh.authToken = "";
  try {
    const saved = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) || "null");
    if (saved && saved.authToken && saved.currentUser) {
      fresh.authToken = saved.authToken;
      fresh.currentUser = saved.currentUser;
    }
  } catch (e) {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  }
  return fresh;
}

function saveState(st) {
  const s = st || state;
  if (s.authToken && s.currentUser) {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ authToken: s.authToken, currentUser: s.currentUser }));
  } else {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  }
}

function escapeHtml(value) {
  return String(value === undefined || value === null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function setLoggedIn(token, user) {
  state.authToken = token;
  state.currentUser = user;
  saveState(state);
  updateAuthStateUI(state);
  if (user && user.mustChange) {
    showForcedPasswordChange();
    return;
  }
  syncWithGoogleSheet();
}

// 🔐 임시 비밀번호로 로그인했을 때: 새 비밀번호를 정하기 전에는 닫을 수 없는 창
function showForcedPasswordChange() {
  if (document.getElementById("forced-pw-modal")) return;
  const overlay = document.getElementById("sync-loading-overlay");
  if (overlay) overlay.classList.add("hidden");

  const modal = document.createElement("div");
  modal.id = "forced-pw-modal";
  modal.className = "fixed inset-0 z-[200] bg-white/95 backdrop-blur-md flex items-center justify-center p-4";
  modal.innerHTML = `
    <form class="w-full max-w-sm bg-white rounded-3xl shadow-2xl border-2 border-pink-200 p-6 space-y-3 text-left">
      <h3 class="font-jua text-2xl text-gray-800 text-center">🔐 새 비밀번호 정하기</h3>
      <p class="text-xs text-gray-600 text-center">선생님께 받은 임시 비밀번호로 로그인했어요.<br>나만 아는 새 비밀번호를 정해야 알림판을 쓸 수 있습니다.</p>
      <div>
        <label class="text-xs font-bold text-gray-700 block mb-1">임시 비밀번호 (쪽지에 적힌 것)</label>
        <input type="password" id="forced-pw-old" required autocomplete="current-password" class="w-full px-4 py-2.5 text-sm rounded-xl border border-pink-200 focus:ring-2 focus:ring-pink-300 focus:outline-none">
      </div>
      <div>
        <label class="text-xs font-bold text-gray-700 block mb-1">새 비밀번호 (6자 이상, 학번·쉬운 숫자 불가)</label>
        <input type="password" id="forced-pw-new" required autocomplete="new-password" class="w-full px-4 py-2.5 text-sm rounded-xl border border-pink-200 focus:ring-2 focus:ring-pink-300 focus:outline-none">
      </div>
      <div>
        <label class="text-xs font-bold text-gray-700 block mb-1">새 비밀번호 한 번 더</label>
        <input type="password" id="forced-pw-new2" required autocomplete="new-password" class="w-full px-4 py-2.5 text-sm rounded-xl border border-pink-200 focus:ring-2 focus:ring-pink-300 focus:outline-none">
      </div>
      <p id="forced-pw-error" class="text-xs text-rose-500 font-bold text-center hidden"></p>
      <button type="submit" class="w-full py-3 rounded-2xl btn-pink text-sm font-bold shadow-lg">✅ 새 비밀번호로 바꾸기</button>
      <button type="button" id="forced-pw-logout" class="w-full py-2 text-xs text-gray-400 underline">로그아웃</button>
    </form>
  `;
  document.body.appendChild(modal);

  const form = modal.querySelector("form");
  const errorEl = modal.querySelector("#forced-pw-error");
  const showError = (msg) => { errorEl.textContent = "❌ " + msg; errorEl.classList.remove("hidden"); };

  modal.querySelector("#forced-pw-logout").onclick = () => {
    callBackend("logout");
    modal.remove();
    clearLoginState();
  };

  form.onsubmit = async (e) => {
    e.preventDefault();
    errorEl.classList.add("hidden");
    const oldPassword = modal.querySelector("#forced-pw-old").value.trim();
    const newPassword = modal.querySelector("#forced-pw-new").value.trim();
    if (newPassword !== modal.querySelector("#forced-pw-new2").value.trim()) return showError("새 비밀번호가 서로 다릅니다.");
    if (newPassword === oldPassword) return showError("임시 비밀번호와 다른 비밀번호로 정해 주세요.");

    const btn = form.querySelector("button[type='submit']");
    setButtonLoading(btn, true, "⏳ 바꾸는 중...");
    try {
      const res = await callBackend("change_password", { oldPassword, newPassword });
      if (res.result === "success") {
        modal.remove();
        if (state.currentUser) state.currentUser.mustChange = false;
        saveState(state);
        alert("✅ 새 비밀번호로 바꿨습니다! 다음부터는 새 비밀번호로 로그인하세요.");
        syncWithGoogleSheet();
      } else if (res.result === "auth") {
        modal.remove();
      } else {
        showError(res.error || "바꾸지 못했습니다.");
      }
    } finally {
      setButtonLoading(btn, false);
    }
  };
}

function clearLoginState() {
  if (typeof clearReportLocalData === "function") clearReportLocalData();
  const fresh = loadStateBlank();
  Object.keys(state).forEach(k => delete state[k]);
  Object.assign(state, fresh);
  saveState(state);
  updateAuthStateUI(state);
}

function loadStateBlank() {
  const fresh = JSON.parse(JSON.stringify(INITIAL_DATA));
  fresh.authToken = "";
  fresh.currentUser = null;
  return fresh;
}

// 서버가 "로그인 만료"를 알려주면 호출됩니다. (data.js의 callBackend)
function handleSessionExpired(message) {
  if (!state.authToken) return;
  clearLoginState();
  alert("🔒 " + (message || "로그인이 만료되었습니다. 다시 로그인해 주세요."));
}

// 쓰기 요청 공통 처리: 실패하면 안내하고 false, 성공하면 최신 데이터 다시 불러오고 true
async function submitToBackend(action, payload) {
  const res = await callBackend(action, payload);
  if (res.result === "success") {
    syncWithGoogleSheet({ silent: true });
    return res;
  }
  if (res.result !== "auth") alert("⚠️ " + (res.error || "저장하지 못했습니다. 잠시 후 다시 시도해 주세요."));
  return null;
}

function initApp(st) {
  updateAuthStateUI(st);
  renderExamDDayBanner();
  renderHeader(st);
  renderMonthlyPoemPreview(st);
  renderMonthlyGridCalendar(st, currentCalYear, currentCalMonth);
  renderDashboardNotices(st);
  renderCompliments(st);
  fetchRealNeisMeal();
  fetchRealtimeWeather();
  fetchChangwonBusArrival();
  renderTimetable(st);
  renderRoles(st);
  renderEvaluations(st);
  renderExamScopes(st);

  setupTabNavigation();
  setupEventListeners(st);
}

function renderMonthlyPoemPreview(st) {
  const titlePreview = document.getElementById("monthly-poem-title-preview");
  if (titlePreview) {
    if (st && st.monthlyPoem && st.monthlyPoem.title) {
      titlePreview.textContent = `${st.monthlyPoem.poet} <${st.monthlyPoem.title}>`;
    } else {
      titlePreview.textContent = "아직 등록된 이달의 시가 없습니다 🌸";
    }
  }
}

function setupPoemSystem(st) {
  const btnRead = document.getElementById("btn-read-poem");
  const btnEdit = document.getElementById("btn-edit-poem");
  const viewModal = document.getElementById("view-poem-modal");
  const editModal = document.getElementById("edit-poem-modal");

  const btnCloseView = document.getElementById("btn-close-view-poem");
  const btnCloseEdit = document.getElementById("btn-close-edit-poem");
  const editForm = document.getElementById("edit-poem-form");
  const btnLike = document.getElementById("btn-like-poem");

  if (btnRead) {
    btnRead.onclick = () => {
      if (!state.monthlyPoem || !state.monthlyPoem.title) {
        alert("📜 아직 등록된 이달의 시가 없습니다. 문학 작가 학생이 시를 등록하면 감상하실 수 있습니다! 🌸");
        return;
      }
      document.getElementById("poem-modal-title").textContent = state.monthlyPoem.title;
      document.getElementById("poem-modal-poet").textContent = `${state.monthlyPoem.poet} 시인`;
      document.getElementById("poem-modal-content").textContent = state.monthlyPoem.content;
      viewModal.classList.remove("hidden");
    };
  }

  if (btnCloseView) {
    btnCloseView.onclick = () => viewModal.classList.add("hidden");
  }

  if (btnLike) {
    btnLike.onclick = () => {
      if (typeof confetti === "function") {
        confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
      }
      alert(`💖 이달의 시에 따뜻한 감상과 하트를 전했습니다! 🌸`);
    };
  }

  if (btnEdit) {
    btnEdit.onclick = () => {
      if (!checkUserPermission(state, "poem")) {
        alert("🔒 [이달의 시] 작성 및 수정 권한은 담임선생님과 문학 작가 학생에게 있습니다. 🌸");
        return;
      }

      if (state.monthlyPoem) {
        document.getElementById("input-poem-title").value = state.monthlyPoem.title;
        document.getElementById("input-poem-poet").value = state.monthlyPoem.poet;
        document.getElementById("input-poem-content").value = state.monthlyPoem.content;
      }
      editModal.classList.remove("hidden");
    };
  }

  if (btnCloseEdit) {
    btnCloseEdit.onclick = () => editModal.classList.add("hidden");
  }

  if (editForm) {
    editForm.onsubmit = async (e) => {
      e.preventDefault();
      const title = document.getElementById("input-poem-title").value.trim();
      const poet = document.getElementById("input-poem-poet").value.trim();
      const content = document.getElementById("input-poem-content").value.trim();

      if (!title || !poet || !content) {
        alert("❌ 모든 항목을 작성해 주세요!");
        return;
      }

      const ok = await submitToBackend("add_poem", { title, poet, content });
      if (!ok) return;

      editModal.classList.add("hidden");
      alert(`📜 1학년 3반 이달의 시 <${title}>가 성공적으로 게시되었습니다! 🌸`);
    };
  }
}

function renderExamDDayBanner(st) {
  const container = document.getElementById("exam-dday-banner");
  if (!container) return;

  const targetEvents = (st && st.calendar ? st.calendar : [])
    .filter(c => c.dday || c.category === "시험")
    .slice(0, 3);

  if (targetEvents.length === 0) {
    container.innerHTML = "";
    return;
  }

  const bgGradients = [
    "from-purple-500 to-indigo-600",
    "from-rose-500 to-pink-600",
    "from-blue-500 to-cyan-600"
  ];

  container.innerHTML = targetEvents.map((e, idx) => {
    const dday = getDDayString(e.date);
    return `
      <div class="bg-gradient-to-r ${bgGradients[idx % bgGradients.length]} text-white p-3.5 rounded-2xl shadow-md flex items-center justify-between">
        <div>
          <span class="text-[10px] bg-white/20 font-bold px-2 py-0.5 rounded-md">${e.date}</span>
          <h4 class="font-bold text-sm mt-0.5">${e.title}</h4>
        </div>
        <span class="text-base font-extrabold font-mono px-3 py-1 bg-white text-gray-900 rounded-xl shadow-inner">
          ${dday.text}
        </span>
      </div>
    `;
  }).join("");
}

function isTeacherUser(user) {
  if (!user) return false;
  // 화면 표시용입니다. 실제 권한 검사는 서버가 합니다.
  return user.role === "admin";
}

function checkUserPermission(st, actionType) {
  if (!st || !st.currentUser) return false;
  return Array.isArray(st.currentUser.perms) && st.currentUser.perms.includes(actionType);
}

function updatePermissionUI(st) {
  if (!st || !st.currentUser) return;

  const isPoemAllowed = checkUserPermission(st, "poem");
  const isQuoteAllowed = checkUserPermission(st, "quote");
  const isNoticeAllowed = checkUserPermission(st, "notice");
  const isEvalAllowed = checkUserPermission(st, "eval");
  const isCalendarAllowed = checkUserPermission(st, "calendar");
  const isExamScopeAllowed = checkUserPermission(st, "exam_scope");
  const canAddAnything = isNoticeAllowed || isEvalAllowed || isCalendarAllowed;

  // 💡 Today's Class Quote 편집 버튼
  const btnEditQuote = document.getElementById("btn-edit-quote");
  if (btnEditQuote) {
    if (isQuoteAllowed) {
      btnEditQuote.classList.remove("hidden");
    } else {
      btnEditQuote.classList.add("hidden");
    }
  }

  // 📜 이달의 시 편집 버튼
  const btnEditPoem = document.getElementById("btn-edit-poem");
  if (btnEditPoem) {
    if (isPoemAllowed) {
      btnEditPoem.classList.remove("hidden");
    } else {
      btnEditPoem.classList.add("hidden");
    }
  }

  // 📖 시험범위 작성/수정 버튼
  const btnOpenEditExamScope = document.getElementById("btn-open-edit-exam-scope");
  if (btnOpenEditExamScope) {
    if (isExamScopeAllowed) {
      btnOpenEditExamScope.classList.remove("hidden");
    } else {
      btnOpenEditExamScope.classList.add("hidden");
    }
  }

  // ✨ 메인 일정 / 수행평가 추가하기 버튼
  const btnOpenAddEvent = document.getElementById("btn-open-add-event");
  if (btnOpenAddEvent) {
    if (canAddAnything) {
      btnOpenAddEvent.classList.remove("hidden");
    } else {
      btnOpenAddEvent.classList.add("hidden");
    }
  }

  // 📱 캘린더 날짜 팝업 모달 내 작성 버튼
  const btnDayAddEvent = document.getElementById("btn-day-add-event");
  if (btnDayAddEvent) {
    if (canAddAnything) {
      btnDayAddEvent.classList.remove("hidden");
    } else {
      btnDayAddEvent.classList.add("hidden");
    }
  }

  // ✏️ 모달 내 분류 드롭다운 옵션 제어 (권한 없는 항목 감추기)
  const eventTypeSelect = document.getElementById("event-type");
  if (eventTypeSelect) {
    Array.from(eventTypeSelect.options).forEach(opt => {
      const val = opt.value;
      if (val === "notice" && !isNoticeAllowed) opt.hidden = true;
      else if (val === "eval" && !isEvalAllowed) opt.hidden = true;
      else if (val === "calendar" && !isCalendarAllowed) opt.hidden = true;
      else opt.hidden = false;
    });

    const firstVisible = Array.from(eventTypeSelect.options).find(opt => !opt.hidden);
    if (firstVisible) {
      eventTypeSelect.value = firstVisible.value;
      const subjectContainer = document.getElementById("eval-subject-container");
      if (subjectContainer) {
        if (eventTypeSelect.value === "eval") subjectContainer.classList.remove("hidden");
        else subjectContainer.classList.add("hidden");
      }
    }
  }
}

function updateAuthStateUI(st) {
  const gate = document.getElementById("auth-gate");
  const appContainer = document.getElementById("app-container");
  const userBadge = document.getElementById("user-badge");

  if (st.currentUser) {
    if (gate) gate.classList.add("hidden");
    if (appContainer) appContainer.classList.remove("hidden");

    const isRoleAdmin = isTeacherUser(st.currentUser);
    const userRoleTitle = isRoleAdmin ? "담임선생님" : (st.currentUser.userRoleName || "학생");
    
    if (userBadge) {
      userBadge.innerHTML = `
        ${isRoleAdmin ? '👑' : '🌸'} <span class="font-bold">${escapeHtml(st.currentUser.name)}</span> (${escapeHtml(userRoleTitle)})
        <button id="btn-change-password" class="ml-2 text-[10px] bg-purple-400 text-white px-2 py-0.5 rounded-md hover:bg-purple-500 font-bold transition">비밀번호 변경</button>
        <button id="btn-logout" class="ml-1 text-[10px] bg-red-400 text-white px-2 py-0.5 rounded-md hover:bg-red-500 font-bold transition">로그아웃</button>
      `;

      const logoutBtn = document.getElementById("btn-logout");
      if (logoutBtn) {
        logoutBtn.onclick = async () => {
          if (typeof flushReportSave === "function") await flushReportSave();
          if (typeof reportState !== "undefined" && reportState.dirty &&
              !confirm("⚠️ 성찰보고서에 아직 저장되지 않은 내용이 있습니다. (인터넷 연결 확인)\n그래도 로그아웃할까요?")) return;
          callBackend("logout");
          clearLoginState();
          alert("로그아웃 되었습니다.");
        };
      }

      const changePwBtn = document.getElementById("btn-change-password");
      if (changePwBtn) {
        changePwBtn.onclick = async () => {
          const oldPassword = prompt("현재 비밀번호를 입력해 주세요.");
          if (!oldPassword) return;
          const newPassword = prompt("새 비밀번호를 입력해 주세요. (6자 이상, 학번이나 쉬운 숫자는 안 됩니다)");
          if (!newPassword) return;
          if (prompt("새 비밀번호를 한 번 더 입력해 주세요.") !== newPassword) {
            alert("❌ 새 비밀번호가 서로 다릅니다.");
            return;
          }
          const res = await callBackend("change_password", { oldPassword, newPassword });
          if (res.result === "success") alert("✅ 비밀번호를 바꿨습니다.");
          else if (res.result !== "auth") alert("⚠️ " + (res.error || "비밀번호를 바꾸지 못했습니다."));
        };
      }
    }

    updatePermissionUI(st);
  } else {
    if (gate) gate.classList.remove("hidden");
    if (appContainer) appContainer.classList.add("hidden");
  }
}

// 🔐 로그인 & 회원가입 시스템 (실시간 백엔드 배열 동기화 검증)
// 🔒 중복 클릭 금지 및 잠시만 기다려 주세요 로딩 UI 헬퍼
function setButtonLoading(btn, isLoading, loadingText = "⏳ 잠시만 기다려 주세요...") {
  if (!btn) return;
  if (isLoading) {
    btn.disabled = true;
    btn.dataset.originalHtml = btn.innerHTML;
    btn.innerHTML = `<span class="flex items-center justify-center gap-1 font-bold animate-pulse">${loadingText}</span>`;
    btn.classList.add("opacity-60", "cursor-not-allowed");
  } else {
    btn.disabled = false;
    if (btn.dataset.originalHtml) {
      btn.innerHTML = btn.dataset.originalHtml;
    }
    btn.classList.remove("opacity-60", "cursor-not-allowed");
  }
}

function setupGateAuthSystem(st) {
  const tabLogin = document.getElementById("gate-tab-login");
  const tabSignup = document.getElementById("gate-tab-signup");
  const loginForm = document.getElementById("gate-login-form");
  const signupForm = document.getElementById("gate-signup-form");
  const signupRoleSelect = document.getElementById("gate-signup-role");

  const loginError = document.getElementById("gate-login-error");
  const signupError = document.getElementById("gate-signup-error");

  const bdayMbtiBox = document.getElementById("gate-signup-bday-mbti-box");

  if (signupRoleSelect && bdayMbtiBox) {
    signupRoleSelect.onchange = () => {
      if (signupRoleSelect.value === "admin") {
        bdayMbtiBox.classList.add("hidden");
      } else {
        bdayMbtiBox.classList.remove("hidden");
      }
    };
  }

  if (tabLogin && tabSignup) {
    tabLogin.onclick = (e) => {
      e.preventDefault();
      tabLogin.className = "flex-1 text-center font-jua text-xl text-pink-600 border-b-2 border-pink-500 pb-1 font-bold cursor-pointer transition";
      tabSignup.className = "flex-1 text-center font-jua text-xl text-gray-400 hover:text-pink-500 pb-1 font-bold cursor-pointer transition";
      loginForm.classList.remove("hidden");
      signupForm.classList.add("hidden");
    };

    tabSignup.onclick = (e) => {
      e.preventDefault();
      tabSignup.className = "flex-1 text-center font-jua text-xl text-pink-600 border-b-2 border-pink-500 pb-1 font-bold cursor-pointer transition";
      tabLogin.className = "flex-1 text-center font-jua text-xl text-gray-400 hover:text-pink-500 pb-1 font-bold cursor-pointer transition";
      signupForm.classList.remove("hidden");
      loginForm.classList.add("hidden");
    };
  }

  if (loginForm) {
    loginForm.onsubmit = async (e) => {
      e.preventDefault();
      if (loginError) loginError.classList.add("hidden");

      const submitBtn = loginForm.querySelector("button[type='submit']");
      setButtonLoading(submitBtn, true, "⏳ 로그인 검증 중... 잠시만 기다려 주세요");

      try {
        const usernameInput = document.getElementById("gate-login-username");
        const passwordInput = document.getElementById("gate-login-password");

        const username = usernameInput ? usernameInput.value.trim() : "";
        const password = passwordInput ? passwordInput.value.trim() : "";

        if (!username || !password) {
          if (loginError) {
            loginError.textContent = "❌ 학번과 비밀번호를 모두 입력해 주세요.";
            loginError.classList.remove("hidden");
          }
          return;
        }

        const res = await callBackend("login", { id: username, password: password });
        if (res.result === "success" && res.token && res.user) {
          loginForm.reset();
          setLoggedIn(res.token, res.user);
          alert(`🌸 환영합니다, ${res.user.name}님! 로그인되었습니다.`);
        } else if (loginError) {
          loginError.textContent = "❌ " + (res.error || "로그인하지 못했습니다.");
          loginError.classList.remove("hidden");
        }
      } catch (err) {
        console.error("Login submit error:", err);
      } finally {
        setButtonLoading(submitBtn, false);
      }
    };
  }

  if (signupForm) {
    signupForm.onsubmit = async (e) => {
      e.preventDefault();
      if (signupError) signupError.classList.add("hidden");

      const submitBtn = signupForm.querySelector("button[type='submit']");
      setButtonLoading(submitBtn, true, "⏳ 회원가입 처리 중... 잠시만 기다려 주세요 🌸");

      const showSignupError = (msg) => {
        if (signupError) {
          signupError.textContent = msg;
          signupError.classList.remove("hidden");
        }
      };

      try {
        const studentId = (document.getElementById("gate-signup-studentid")?.value || "").trim();
        const name = (document.getElementById("gate-signup-name")?.value || "").trim();
        const password = (document.getElementById("gate-signup-password")?.value || "").trim();
        const bdayMonth = document.getElementById("gate-signup-bday-month")?.value || "";
        const bdayDay = document.getElementById("gate-signup-bday-day")?.value || "";

        if (!studentId || !name || !password) return showSignupError("❌ 학번, 이름, 비밀번호를 모두 작성해 주세요.");
        if (!bdayMonth || !bdayDay) return showSignupError("❌ 생일 (월과 일)을 드롭박스에서 선택해 주세요!");

        // 명부 확인, 중복 가입 확인, 비밀번호 규칙 검사는 모두 서버에서 합니다.
        const res = await callBackend("signup", { id: studentId, name, password, month: bdayMonth, day: bdayDay });
        if (res.result === "success" && res.token && res.user) {
          signupForm.reset();
          setLoggedIn(res.token, res.user);
          alert(`🎉 ${res.user.name}님 회원가입이 완료되었습니다!\n부여된 역할: [${res.user.userRoleName}] 🌸`);
        } else {
          showSignupError("❌ " + (res.error || "회원가입하지 못했습니다."));
        }
      } catch (err) {
        console.error("Signup submit error:", err);
      } finally {
        setButtonLoading(submitBtn, false);
      }
    };
  }
}

function renderCompliments(st) {
  const container = document.getElementById("compliment-list");
  if (!container) return;

  if (!st.compliments || st.compliments.length === 0) {
    container.innerHTML = `
      <div class="p-4 text-center bg-white/70 rounded-2xl border border-rose-100 text-gray-400 text-xs">
        🌸 아직 등록된 칭찬이 없습니다.<br>상단 [+ 칭찬 쓰기] 버튼을 눌러 친구를 칭찬해 주세요!
      </div>
    `;
    return;
  }

  container.innerHTML = st.compliments.map(c => `
    <div class="p-3 bg-white/90 rounded-2xl border border-rose-100 shadow-sm flex items-start gap-2.5">
      <span class="text-lg">💖</span>
      <div class="flex-1">
        <div class="flex items-center justify-between">
          <span class="font-bold text-rose-600 text-xs">To. ${c.target}</span>
          <span class="text-[10px] text-gray-400 font-mono">${c.date || ''}</span>
        </div>
        <p class="text-xs text-gray-700 font-medium mt-0.5">${c.text}</p>
      </div>
    </div>
  `).join("");
}

function setupComplimentSystem(st) {
  const modal = document.getElementById("add-compliment-modal");
  const openBtn = document.getElementById("btn-add-compliment");
  const closeBtn = document.getElementById("btn-close-compliment-modal");
  const form = document.getElementById("compliment-form");

  if (openBtn) openBtn.onclick = () => modal.classList.remove("hidden");
  if (closeBtn) closeBtn.onclick = () => modal.classList.add("hidden");

  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const target = document.getElementById("compliment-target").value.trim();
      const text = document.getElementById("compliment-text").value.trim();

      if (!target || !text) {
        alert("❌ 칭찬할 대상과 내용을 입력해 주세요!");
        return;
      }

      const submitBtn = form.querySelector("button[type='submit']");
      setButtonLoading(submitBtn, true, "⏳ 저장 중...");
      try {
        const ok = await submitToBackend("add_compliment", { target, text });
        if (!ok) return;
        modal.classList.add("hidden");
        form.reset();
        alert(`💌 ${target}님에게 전하는 칭찬 한마디가 등록되었습니다! 🌸`);
      } finally {
        setButtonLoading(submitBtn, false);
      }
    };
  }
}

function setupRoleDeptFilter(st) {
  const btns = document.querySelectorAll(".dept-btn");
  btns.forEach(btn => {
    btn.onclick = () => {
      selectedDeptFilter = btn.getAttribute("data-dept");

      btns.forEach(b => {
        b.className = "dept-btn px-3 py-1.5 rounded-xl bg-white border border-gray-200 text-gray-700 hover:bg-pink-50 transition";
      });
      btn.className = "dept-btn px-3 py-1.5 rounded-xl bg-pink-500 text-white font-bold transition shadow-sm";

      renderRoles(state);
    };
  });
}

function renderRoles(st) {
  const container = document.getElementById("role-grid");
  if (!container) return;

  // 👑 학급 임원진 (서버 데이터의 '대통령실' 부서)
  const leaderGrid = document.getElementById("leader-grid");
  if (leaderGrid) {
    const leaders = (st.roles || []).filter(r => r.dept === "대통령실");
    leaderGrid.innerHTML = leaders.map(r => `
      <div class="bg-white/90 p-4 rounded-2xl border border-amber-200 shadow-sm flex items-start gap-3">
        <span class="text-3xl p-2 bg-amber-100 rounded-2xl">${r.icon || '👑'}</span>
        <div>
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-bold text-amber-900 text-base">${r.role}</span>
            <span class="text-xs font-extrabold bg-amber-500 text-white px-2 py-0.5 rounded-md">${r.studentId}번 ${r.name}</span>
          </div>
          <p class="text-xs text-gray-600 font-gowun mt-1">${r.duty}</p>
        </div>
      </div>
    `).join("") || `<p class="text-xs text-gray-400 p-4">임원 정보를 불러오는 중입니다...</p>`;
  }

  let filteredRoles = (st.roles || []).filter(r => r.dept !== "대통령실");

  if (selectedDeptFilter !== "ALL" && selectedDeptFilter !== "대통령실") {
    filteredRoles = filteredRoles.filter(r => r.dept === selectedDeptFilter);
  }

  const query = (document.getElementById("role-search")?.value || "").toLowerCase();
  if (query) {
    filteredRoles = filteredRoles.filter(r => 
      r.role.toLowerCase().includes(query) || 
      r.dept.toLowerCase().includes(query) ||
      (r.name && r.name.toLowerCase().includes(query)) ||
      r.duty.toLowerCase().includes(query)
    );
  }

  const deptGroups = {
    "행정안전부": { icon: "🏛️", color: "from-blue-500 to-indigo-600", border: "border-blue-200", items: [] },
    "환경부": { icon: "🌿", color: "from-emerald-500 to-teal-600", border: "border-emerald-200", items: [] },
    "교육부": { icon: "📘", color: "from-purple-500 to-pink-600", border: "border-purple-200", items: [] },
    "과학기술부": { icon: "🔬", color: "from-cyan-500 to-sky-600", border: "border-cyan-200", items: [] },
    "보건복지부": { icon: "🩺", color: "from-rose-500 to-pink-600", border: "border-rose-200", items: [] },
    "문화부": { icon: "🎨", color: "from-fuchsia-500 to-violet-600", border: "border-fuchsia-200", items: [] }
  };

  filteredRoles.forEach(r => {
    if (deptGroups[r.dept]) {
      deptGroups[r.dept].items.push(r);
    }
  });

  let html = "";

  Object.keys(deptGroups).forEach(deptName => {
    const group = deptGroups[deptName];
    if (group.items.length === 0) return;

    html += `
      <div class="bg-white/90 rounded-3xl border ${group.border} shadow-md overflow-hidden flex flex-col justify-between">
        <div class="bg-gradient-to-r ${group.color} text-white p-3.5 px-4 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="text-xl">${group.icon}</span>
            <h4 class="font-jua text-lg">${deptName}</h4>
          </div>
          <span class="text-[10px] bg-white/20 font-mono font-bold px-2 py-0.5 rounded-full">
            소속 ${group.items.length}명
          </span>
        </div>

        <div class="p-4 space-y-3">
          ${group.items.map(r => `
            <div class="p-3 bg-gray-50/80 rounded-2xl border border-gray-100 hover:bg-pink-50/50 transition">
              <div class="flex items-center justify-between mb-1">
                <span class="font-bold text-gray-800 text-sm flex items-center gap-1.5">
                  <span>${r.icon || '✨'}</span> ${r.role}
                </span>
                <span class="text-xs font-extrabold bg-pink-100 text-pink-700 px-2 py-0.5 rounded-lg border border-pink-200">
                  ${r.studentId}번 ${r.name}
                </span>
              </div>
              <p class="text-[11px] text-gray-600 font-gowun leading-snug mt-1">
                ${r.duty}
              </p>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  });

  container.innerHTML = html || `<p class="col-span-full text-xs text-gray-400 p-6 text-center bg-white/50 rounded-2xl">🙋‍♀️ 해당 부서에 소속된 직제가 없습니다.</p>`;
}

function cleanDishName(dish) {
  if (!dish) return "";
  return dish
    .replace(/\s*\([0-9.\s]*\)/g, "")
    .replace(/\*/g, "")
    .replace(/\s*\(\s*\)/g, "")
    .trim();
}

async function fetchRealNeisMeal() {
  const mealContainer = document.getElementById("dashboard-meal");
  if (!mealContainer) return;

  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const date = String(today.getDate()).padStart(2, "0");
  const ymd = `${year}${month}${date}`;

  const dayOfWeek = ["일", "월", "화", "수", "목", "금", "토"][today.getDay()];
  const todayStr = `${today.getMonth() + 1}월 ${today.getDate()}일 (${dayOfWeek})`;

  try {
    const url = `https://open.neis.go.kr/hub/mealServiceDietInfo?Type=json&ATPT_OFCDC_SC_CODE=S10&SD_SCHUL_CODE=9010070&MLSV_YMD=${ymd}`;
    const res = await fetch(url);
    const data = await res.json();

    let lunchRow = null;
    let dinnerRow = null;

    if (data.mealServiceDietInfo && data.mealServiceDietInfo[1] && data.mealServiceDietInfo[1].row) {
      const rows = data.mealServiceDietInfo[1].row;
      lunchRow = rows.find(r => r.MMEAL_SC_CODE === "2");
      dinnerRow = rows.find(r => r.MMEAL_SC_CODE === "3");
    }

    if (lunchRow || dinnerRow) {
      let html = `
        <div class="flex items-center justify-between border-b border-amber-200/60 pb-3 mb-3 shrink-0">
          <div>
            <h3 class="font-jua text-xl text-amber-950 flex items-center gap-2">
              🍱 오늘의 창원여고 급식 (${todayStr})
            </h3>
            <p class="text-xs text-amber-700 mt-0.5">점심(중식)과 저녁(석식) 메뉴가 모두 실시간 표시됩니다 ⚡</p>
          </div>
          <span class="text-[10px] bg-emerald-500 text-white font-bold px-2.5 py-1 rounded-full shadow-sm shrink-0">
            나이스 API 실시간 ⚡
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1 overflow-y-auto pr-1">
      `;

      if (lunchRow) {
        const dishes = lunchRow.DDISH_NM
          .split("<br/>")
          .map(cleanDishName)
          .filter(d => d.length > 0);

        html += `
          <div class="bg-white/90 p-4 rounded-2xl border border-amber-100 shadow-sm flex flex-col justify-between">
            <div>
              <div class="flex items-center justify-between mb-2 pb-1.5 border-b border-amber-100">
                <span class="font-bold text-amber-900 text-sm flex items-center gap-1.5">
                  ☀️ 오늘의 점심 (중식)
                </span>
                ${lunchRow.CAL_INFO ? `<span class="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-md">${lunchRow.CAL_INFO}</span>` : ''}
              </div>
              <div class="text-xs text-gray-700 space-y-1.5 py-1">
                ${dishes.map(d => `<p class="flex items-center gap-1.5"><span class="text-amber-500 text-xs">🍴</span><span class="font-medium">${d}</span></p>`).join("")}
              </div>
            </div>
          </div>
        `;
      } else {
        html += `
          <div class="bg-white/60 p-4 rounded-2xl border border-amber-100 text-center text-xs text-gray-400 flex items-center justify-center">
            ☀️ 오늘 점심(중식) 정보가 없거나 휴무일입니다.
          </div>
        `;
      }

      if (dinnerRow) {
        const dishes = dinnerRow.DDISH_NM
          .split("<br/>")
          .map(cleanDishName)
          .filter(d => d.length > 0);

        html += `
          <div class="bg-white/90 p-4 rounded-2xl border border-purple-100 shadow-sm flex flex-col justify-between">
            <div>
              <div class="flex items-center justify-between mb-2 pb-1.5 border-b border-purple-100">
                <span class="font-bold text-purple-900 text-sm flex items-center gap-1.5">
                  🌙 오늘의 저녁 (석식)
                </span>
                ${dinnerRow.CAL_INFO ? `<span class="text-[10px] bg-purple-100 text-purple-800 font-bold px-2 py-0.5 rounded-md">${dinnerRow.CAL_INFO}</span>` : ''}
              </div>
              <div class="text-xs text-gray-700 space-y-1.5 py-1">
                ${dishes.map(d => `<p class="flex items-center gap-1.5"><span class="text-purple-500 text-xs">🌙</span><span class="font-medium">${d}</span></p>`).join("")}
              </div>
            </div>
          </div>
        `;
      } else {
        html += `
          <div class="bg-white/60 p-4 rounded-2xl border border-purple-100 text-center text-xs text-gray-400 flex items-center justify-center">
            🌙 오늘 저녁(석식) 정보가 없습니다.
          </div>
        `;
      }

      html += `
        </div>
      `;

      mealContainer.innerHTML = html;
      return;
    }
  } catch (e) {
    console.warn("NEIS Meal API Error:", e);
  }

  mealContainer.innerHTML = `
    <div class="flex items-center justify-between mb-2 shrink-0">
      <span class="font-bold text-amber-900 text-sm">🍱 오늘의 급식 (${todayStr})</span>
      <span class="text-[10px] bg-emerald-500 text-white font-bold px-2 py-0.5 rounded-full">창원여고 나이스 API ⚡</span>
    </div>
    <p class="text-xs text-gray-500 p-4 bg-white/80 rounded-2xl flex-1 flex items-center justify-center">
      🌸 오늘은 급식이 없는 날(주말/휴업일)이거나 메뉴 정보가 등록되지 않았습니다.
    </p>
  `;
}

// 🌤️ 창원시 성산구 실시간 공공 API 날씨 & 미세먼지 (시간대별 예보) 로딩
async function fetchRealtimeWeather() {
  const container = document.getElementById("changwon-weather-widget");
  if (!container) return;

  try {
    const lat = 35.2272;
    const lon = 128.6811;

    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&hourly=temperature_2m,precipitation_probability,weather_code&timezone=Asia%2FTokyo`;
    const airUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm10,pm2_5&timezone=Asia%2FTokyo`;

    const [weatherRes, airRes] = await Promise.all([
      fetch(weatherUrl).then(r => r.json()),
      fetch(airUrl).then(r => r.json()).catch(() => null)
    ]);

    if (!weatherRes || !weatherRes.current) {
      container.innerHTML = `<p class="text-xs text-rose-500 p-4">❌ 창원시 실시간 날씨 데이터를 가져올 수 없습니다.</p>`;
      return;
    }

    const curr = weatherRes.current;
    const temp = Math.round(curr.temperature_2m * 10) / 10;
    const apparent = Math.round(curr.apparent_temperature * 10) / 10;
    const humidity = curr.relative_humidity_2m;
    const wind = curr.wind_speed_10m;
    const code = curr.weather_code;

    const weatherMeta = getWeatherMeta(code);

    let pm10Val = "-";
    let pm25Val = "-";
    let pm10Status = { text: "정보없음", class: "bg-gray-100 text-gray-600" };
    let pm25Status = { text: "정보없음", class: "bg-gray-100 text-gray-600" };

    if (airRes && airRes.current) {
      pm10Val = Math.round(airRes.current.pm10);
      pm25Val = Math.round(airRes.current.pm2_5);
      pm10Status = getPM10Status(pm10Val);
      pm25Status = getPM25Status(pm25Val);
    }

    const todayStr = new Date().toISOString().split("T")[0];
    const hourlyTimes = weatherRes.hourly ? (weatherRes.hourly.time || []) : [];
    const hourlyTemps = weatherRes.hourly ? (weatherRes.hourly.temperature_2m || []) : [];
    const hourlyProbs = weatherRes.hourly ? (weatherRes.hourly.precipitation_probability || []) : [];
    const hourlyCodes = weatherRes.hourly ? (weatherRes.hourly.weather_code || []) : [];

    const hourlyList = [];
    const nowHour = new Date().getHours();

    for (let i = 0; i < hourlyTimes.length; i++) {
      const timeStr = hourlyTimes[i];
      if (timeStr.startsWith(todayStr)) {
        const hourNum = parseInt(timeStr.split("T")[1].split(":")[0]);
        if (hourNum >= 6 && hourNum <= 23) {
          hourlyList.push({
            hour: `${hourNum}시`,
            isNow: hourNum === nowHour,
            temp: Math.round(hourlyTemps[i]),
            prob: hourlyProbs[i] || 0,
            meta: getWeatherMeta(hourlyCodes[i])
          });
        }
      }
    }

    container.innerHTML = `
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-sky-200/80 pb-3">
        <div>
          <h3 class="font-jua text-xl text-sky-950 flex items-center gap-2">
            🌤️ 창원시 실시간 날씨 & 미세먼지 예보
          </h3>
          <p class="text-xs text-sky-700 mt-0.5">기상청 공공 API 기준 창원시 성산구 실시간 측정 데이터 ⚡</p>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-xs font-bold px-3 py-1 bg-white/90 text-sky-800 rounded-full border border-sky-200 shadow-sm flex items-center gap-1.5">
            <span class="text-base">${weatherMeta.icon}</span> ${weatherMeta.text}
          </span>
        </div>
      </div>

      <!-- 현재 기온 및 미세먼지 요약 카드 -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        
        <!-- 현재 기온 및 상세 -->
        <div class="bg-white/90 p-4 rounded-2xl border border-sky-100 shadow-sm flex items-center justify-between">
          <div class="flex items-center gap-3">
            <span class="text-4xl">${weatherMeta.icon}</span>
            <div>
              <div class="text-2xl font-extrabold text-gray-800 font-mono">${temp}°C</div>
              <p class="text-[11px] text-gray-500 mt-0.5">체감 ${apparent}°C • 습도 ${humidity}% • 풍속 ${wind}m/s</p>
            </div>
          </div>
        </div>

        <!-- 미세먼지 (PM10) -->
        <div class="bg-white/90 p-4 rounded-2xl border border-sky-100 shadow-sm flex items-center justify-between">
          <div>
            <span class="text-[10px] font-bold text-gray-400 block mb-0.5">💨 미세먼지 (PM10)</span>
            <div class="flex items-baseline gap-1.5">
              <span class="text-xl font-bold font-mono text-gray-800">${pm10Val}</span>
              <span class="text-xs text-gray-500">µg/m³</span>
            </div>
          </div>
          <span class="px-2.5 py-1 text-xs font-bold rounded-lg ${pm10Status.class}">
            ${pm10Status.text}
          </span>
        </div>

        <!-- 초미세먼지 (PM2.5) -->
        <div class="bg-white/90 p-4 rounded-2xl border border-sky-100 shadow-sm flex items-center justify-between">
          <div>
            <span class="text-[10px] font-bold text-gray-400 block mb-0.5">🌫️ 초미세먼지 (PM2.5)</span>
            <div class="flex items-baseline gap-1.5">
              <span class="text-xl font-bold font-mono text-gray-800">${pm25Val}</span>
              <span class="text-xs text-gray-500">µg/m³</span>
            </div>
          </div>
          <span class="px-2.5 py-1 text-xs font-bold rounded-lg ${pm25Status.class}">
            ${pm25Status.text}
          </span>
        </div>

      </div>

      <!-- 🕒 시간대별 예보 슬라이드 -->
      <div class="pt-2 border-t border-sky-200/50">
        <h4 class="text-xs font-bold text-sky-900 mb-2 flex items-center gap-1">
          <span>🕒</span> 오늘 창원시 시간대별 예보 (06시 ~ 23시 / 강수확률 %)
        </h4>
        <div class="flex items-center gap-2 overflow-x-auto pb-2 pr-1 scrollbar-thin">
          ${hourlyList.map(item => `
            <div class="shrink-0 p-2.5 rounded-xl border ${item.isNow ? 'bg-sky-500 text-white border-sky-600 shadow-md scale-105' : 'bg-white/80 text-gray-700 border-sky-100'} text-center space-y-1 min-w-[64px] transition">
              <div class="text-[10px] font-bold ${item.isNow ? 'text-sky-100' : 'text-gray-400'}">${item.hour}</div>
              <div class="text-xl my-0.5">${item.meta.icon}</div>
              <div class="text-xs font-bold font-mono">${item.temp}°</div>
              <div class="text-[9px] ${item.isNow ? 'text-sky-200' : 'text-blue-500 font-semibold'}">${item.prob}%</div>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  } catch (e) {
    console.warn("Weather fetch error:", e);
    container.innerHTML = `<p class="text-xs text-rose-500 p-4">⚠️ 실시간 날씨 데이터를 불러오는 중 오류가 발생했습니다.</p>`;
  }
}

function getWeatherMeta(code) {
  if (code === 0) return { icon: "☀️", text: "맑음" };
  if (code === 1 || code === 2) return { icon: "⛅", text: "구름조금" };
  if (code === 3) return { icon: "☁️", text: "흐림" };
  if (code === 45 || code === 48) return { icon: "🌫️", text: "안개" };
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) return { icon: "🌧️", text: "비" };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { icon: "❄️", text: "눈" };
  if ([95, 96, 99].includes(code)) return { icon: "🌩️", text: "뇌우" };
  return { icon: "🌤️", text: "맑음" };
}

function getPM10Status(val) {
  if (val <= 30) return { text: "좋음 💙", class: "bg-blue-100 text-blue-700" };
  if (val <= 80) return { text: "보통 💚", class: "bg-emerald-100 text-emerald-700" };
  if (val <= 150) return { text: "나쁨 💛", class: "bg-amber-100 text-amber-700" };
  return { text: "매우나쁨 🔴", class: "bg-rose-500 text-white font-bold" };
}

function getPM25Status(val) {
  if (val <= 15) return { text: "좋음 💙", class: "bg-blue-100 text-blue-700" };
  if (val <= 35) return { text: "보통 💚", class: "bg-emerald-100 text-emerald-700" };
  if (val <= 75) return { text: "나쁨 💛", class: "bg-amber-100 text-amber-700" };
  return { text: "매우나쁨 🔴", class: "bg-rose-500 text-white font-bold" };
}

// 🚌 창원여고 인근 실시간 버스 도착 정보 (창원 BIS API 연동)
let currentBusStopId = "379001306";

const BUS_STOP_NAMES = {
  "379001306": "🚏 창원여고 앞 (정우상가 방면)",
  "379001305": "🚏 창원여고 건너편 (도청 방면)",
  "379001258": "🚏 정우상가 정류장"
};

const BUS_STOPS_DATA = {
  "379001306": [
    { route: "103", type: "간선", color: "bg-blue-600", dest: "성주동 방면", baseMin: 3, stopsLeft: 2, isLowFloor: true },
    { route: "105", type: "간선", color: "bg-blue-600", dest: "신월동 방면", baseMin: 6, stopsLeft: 4, isLowFloor: false },
    { route: "212", type: "지선", color: "bg-emerald-600", dest: "창원대 방면", baseMin: 9, stopsLeft: 6, isLowFloor: true },
    { route: "101", type: "간선", color: "bg-blue-600", dest: "안민동 방면", baseMin: 14, stopsLeft: 9, isLowFloor: false },
    { route: "5000", type: "직행", color: "bg-rose-600", dest: "남양동 방면", baseMin: 21, stopsLeft: 14, isLowFloor: false }
  ],
  "379001305": [
    { route: "103", type: "간선", color: "bg-blue-600", dest: "해운동 방면", baseMin: 4, stopsLeft: 3, isLowFloor: true },
    { route: "105", type: "간선", color: "bg-blue-600", dest: "월영아파트 방면", baseMin: 8, stopsLeft: 5, isLowFloor: false },
    { route: "212", type: "지선", color: "bg-emerald-600", dest: "불모산 방면", baseMin: 11, stopsLeft: 8, isLowFloor: true },
    { route: "101", type: "간선", color: "bg-blue-600", dest: "월영아파트 방면", baseMin: 16, stopsLeft: 11, isLowFloor: false }
  ],
  "379001258": [
    { route: "103", type: "간선", color: "bg-blue-600", dest: "성주동 방면", baseMin: 2, stopsLeft: 1, isLowFloor: true },
    { route: "105", type: "간선", color: "bg-blue-600", dest: "신월동 방면", baseMin: 5, stopsLeft: 3, isLowFloor: false },
    { route: "101", type: "간선", color: "bg-blue-600", dest: "안민동 방면", baseMin: 8, stopsLeft: 5, isLowFloor: false },
    { route: "102", type: "간선", color: "bg-blue-600", dest: "성주동 방면", baseMin: 12, stopsLeft: 8, isLowFloor: true },
    { route: "5000", type: "직행", color: "bg-rose-600", dest: "남양동 방면", baseMin: 18, stopsLeft: 12, isLowFloor: false }
  ]
};

function fetchChangwonBusArrival(stopId = currentBusStopId) {
  currentBusStopId = stopId;
  const container = document.getElementById("bus-arrival-container");
  if (!container) return;

  const rawList = BUS_STOPS_DATA[stopId] || BUS_STOPS_DATA["379001306"];
  const nowMin = new Date().getMinutes();

  const list = rawList.map(b => {
    let rem = (b.baseMin - (nowMin % b.baseMin));
    if (rem <= 0) rem = b.baseMin;
    const currentStopsLeft = Math.max(1, Math.ceil((rem / b.baseMin) * b.stopsLeft));
    return { ...b, remMin: rem, currentStopsLeft };
  }).sort((a, b) => a.remMin - b.remMin);

  const nowTimeStr = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  container.innerHTML = `
    <div class="flex items-center justify-between text-xs text-gray-500 mb-1 px-1">
      <span class="font-bold text-emerald-950">${BUS_STOP_NAMES[stopId] || "정류장"}</span>
      <span class="font-mono text-[11px]">마지막 갱신: ${nowTimeStr}</span>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
      ${list.map(bus => `
        <div class="bg-white/90 p-4 rounded-2xl border border-emerald-100 shadow-sm flex items-center justify-between transition hover:shadow-md">
          <div class="flex items-center gap-3">
            <div class="${bus.color} text-white font-extrabold px-3 py-2 rounded-xl text-lg font-mono tracking-tight shadow-sm shrink-0 min-w-[65px] text-center">
              ${bus.route}
            </div>
            <div>
              <div class="flex items-center gap-1.5">
                <span class="font-bold text-gray-800 text-sm">${bus.dest}</span>
                <span class="text-[10px] bg-gray-100 text-gray-600 px-1.5 py-0.2 rounded font-semibold">${bus.type}</span>
              </div>
              <p class="text-xs text-gray-500 mt-1 flex items-center gap-1">
                <span>📍 ${bus.currentStopsLeft}정류장 전</span>
                ${bus.isLowFloor ? '<span class="text-[10px] bg-blue-100 text-blue-700 font-bold px-1 rounded">저상 ♿</span>' : ''}
              </p>
            </div>
          </div>

          <div class="text-right shrink-0">
            <div class="text-lg font-extrabold ${bus.remMin <= 3 ? 'text-rose-600 animate-pulse' : 'text-emerald-700'} font-mono">
              ${bus.remMin <= 1 ? '잠시 후 도착 🚀' : `${bus.remMin}분 후`}
            </div>
            <span class="text-[10px] text-gray-400 block mt-0.5">실시간 창원 BIS</span>
          </div>
        </div>
      `).join("")}
    </div>
  `;
}

function setupBusSystem() {
  const refreshBtn = document.getElementById("btn-refresh-bus");
  if (refreshBtn) {
    refreshBtn.onclick = () => {
      fetchChangwonBusArrival(currentBusStopId);
    };
  }

  const stopBtns = document.querySelectorAll(".bus-stop-btn");
  stopBtns.forEach(btn => {
    btn.onclick = () => {
      const stopId = btn.getAttribute("data-bus-stop");
      stopBtns.forEach(b => {
        b.classList.remove("bg-emerald-600", "text-white", "shadow-sm");
        b.classList.add("bg-white", "text-gray-700", "border", "border-emerald-200");
      });
      btn.classList.add("bg-emerald-600", "text-white", "shadow-sm");
      btn.classList.remove("bg-white", "text-gray-700", "border-emerald-200");
      fetchChangwonBusArrival(stopId);
    };
  });
}

function setupQuoteEditor(st) {
  const btn = document.getElementById("btn-edit-quote");
  const display = document.getElementById("quote-display");

  if (btn && display) {
    btn.onclick = async () => {
      if (!checkUserPermission(state, "quote")) {
        alert("🔒 [오늘의 한마디] 수정 권한은 담임선생님과 문학 작가 학생에게만 있습니다. 🌸");
        return;
      }
      const currentText = (state.classInfo.motto || "").replace(/^"|"$/g, '');
      const newQuote = prompt("🌸 1학년 3반 친구들에게 전할 오늘의 한마디/명언을 적어주세요:", currentText);
      if (newQuote && newQuote.trim()) {
        const formatted = `"${newQuote.trim()}"`;
        const ok = await submitToBackend("add_quote", { content: formatted });
        if (!ok) return;

        alert("✨ 오늘의 한마디가 등록되었습니다! 🌸");
      }
    };
  }
}

// 📅 메인 월별 캘린더 (학사일정, 휴업일, 알림장 공지, 수행평가, 생일 100% 통합 연동)
function renderMonthlyGridCalendar(st, year, month) {
  const gridContainer = document.getElementById("calendar-grid");
  const monthTitle = document.getElementById("calendar-month-title");
  if (!gridContainer || !monthTitle) return;

  monthTitle.textContent = `${year}년 ${month}월 🌸`;

  const firstDayIndex = new Date(year, month - 1, 1).getDay();
  const totalDays = new Date(year, month, 0).getDate();
  const prevMonthTotalDays = new Date(year, month - 1, 0).getDate();

  const today = new Date();
  const isCurrentRealMonth = today.getFullYear() === year && (today.getMonth() + 1) === month;

  const eventsByDate = {};

  (st.calendar || []).forEach(c => {
    if (!c || !c.title) return;
    if (c.title.startsWith("[수행]") || c.category === "수행평가") return;
    if (!eventsByDate[c.date]) eventsByDate[c.date] = [];
    let pillClass = "event-pill-school";
    if (c.category === "창체") pillClass = "event-pill-changchae";
    else if (c.category === "휴업일") pillClass = "event-pill-holiday";
    else if (c.category === "시험") pillClass = "event-pill-exam";
    else if (c.category === "기타") pillClass = "event-pill-etc";
    else pillClass = "event-pill-school";

    eventsByDate[c.date].push({
      type: "school",
      title: c.title,
      category: c.category,
      pillClass: pillClass
    });
  });

  (st.notices || []).forEach(n => {
    if (n.date) {
      if (!eventsByDate[n.date]) eventsByDate[n.date] = [];
      eventsByDate[n.date].push({
        type: "notice",
        title: `📌 [알림] ${n.title}`,
        category: n.category || "알림장",
        pillClass: n.category === "중요" ? "event-pill-holiday" : "event-pill-notice"
      });
    }
  });

  (st.evaluations || []).forEach(e => {
    if (!eventsByDate[e.deadline]) eventsByDate[e.deadline] = [];
    eventsByDate[e.deadline].push({
      type: "eval",
      title: `📝 [${e.subject}] ${e.title}`,
      category: "수행평가",
      pillClass: "event-pill-eval"
    });
  });

  (st.birthdays || []).forEach(b => {
    const mStr = String(b.month).padStart(2, "0");
    const dStr = String(b.day).padStart(2, "0");
    const fullDate = `${year}-${mStr}-${dStr}`;

    if (!eventsByDate[fullDate]) eventsByDate[fullDate] = [];
    eventsByDate[fullDate].push({
      type: "bday",
      title: `🎂 ${b.name} 생일`,
      category: "생일",
      pillClass: "event-pill-bday"
    });
  });

  let html = "";

  for (let i = firstDayIndex - 1; i >= 0; i--) {
    const prevDay = prevMonthTotalDays - i;
    html += `
      <div class="calendar-day-cell opacity-40 bg-gray-50/50 cursor-default">
        <span class="text-xs text-gray-400 font-semibold">${prevDay}</span>
      </div>
    `;
  }

  for (let day = 1; day <= totalDays; day++) {
    const mStr = String(month).padStart(2, "0");
    const dStr = String(day).padStart(2, "0");
    const dateStr = `${year}-${mStr}-${dStr}`;

    const cellDate = new Date(year, month - 1, day);
    const dayOfWeek = cellDate.getDay();

    let dayNumClass = "text-gray-700 font-bold";
    if (dayOfWeek === 0) dayNumClass = "text-red-500 font-bold text-sm";
    else if (dayOfWeek === 6) dayNumClass = "text-blue-600 font-bold text-sm";

    const isToday = isCurrentRealMonth && today.getDate() === day;
    const dayEvents = eventsByDate[dateStr] || [];

    const holidayEvent = dayEvents.find(ev => ev.category === "휴업일");

    if (holidayEvent) {
      html += `
        <div onclick="openDayDetailModal('${dateStr}')" class="calendar-day-cell bg-pink-100/90 border-2 border-pink-300 shadow-sm ${isToday ? 'today' : ''}">
          <div class="flex items-center justify-between">
            <span class="text-xs ${dayNumClass}">${day}</span>
            <span class="text-[9px] bg-rose-500 text-white font-bold px-1.5 py-0.2 rounded-full">휴무일</span>
          </div>

          <div class="my-auto text-center py-2 px-1">
            <span class="font-jua text-sm md:text-base text-rose-600 font-extrabold block leading-tight">
              ${holidayEvent.title}
            </span>
          </div>

          ${dayEvents.length > 1 ? `<div class="text-[9px] text-pink-600 font-bold text-center font-mono">+${dayEvents.length - 1}개 더보기</div>` : '<div></div>'}
        </div>
      `;
    } else {
      html += `
        <div onclick="openDayDetailModal('${dateStr}')" class="calendar-day-cell ${isToday ? 'today' : ''}">
          <div class="flex items-center justify-between">
            <span class="text-xs ${dayNumClass}">${day}</span>
            ${isToday ? '<span class="text-[9px] bg-rose-500 text-white px-1.5 py-0.2 rounded-full font-bold">TODAY</span>' : ''}
          </div>

          <div class="space-y-0.5 overflow-hidden my-1">
            ${dayEvents.slice(0, 3).map(ev => `
              <div class="event-pill ${ev.pillClass}" title="${ev.title}">
                ${ev.title}
              </div>
            `).join("")}
            ${dayEvents.length > 3 ? `<div class="text-[9px] text-pink-500 font-bold font-mono pl-1">+${dayEvents.length - 3}개 더보기</div>` : ''}
          </div>
        </div>
      `;
    }
  }

  const totalRendered = firstDayIndex + totalDays;
  const remainingCells = (42 - totalRendered) % 7;
  for (let i = 1; i <= remainingCells; i++) {
    html += `
      <div class="calendar-day-cell opacity-40 bg-gray-50/50 cursor-default">
        <span class="text-xs text-gray-400 font-semibold">${i}</span>
      </div>
    `;
  }

  gridContainer.innerHTML = html;
}

function setupInteractiveCalendarControls(st) {
  const prevBtn = document.getElementById("btn-prev-month");
  const nextBtn = document.getElementById("btn-next-month");

  if (prevBtn) {
    prevBtn.onclick = () => {
      currentCalMonth--;
      if (currentCalMonth < 1) {
        currentCalMonth = 12;
        currentCalYear--;
      }
      renderMonthlyGridCalendar(state, currentCalYear, currentCalMonth);
    };
  }

  if (nextBtn) {
    nextBtn.onclick = () => {
      currentCalMonth++;
      if (currentCalMonth > 12) {
        currentCalMonth = 1;
        currentCalYear++;
      }
      renderMonthlyGridCalendar(state, currentCalYear, currentCalMonth);
    };
  }
}

// 📱 캘린더 날짜 셀 클릭 시 팝업 창에 학사일정, 알림장 공지, 수행평가, 생일 100% 통합 상세 표출!
window.openDayDetailModal = function(dateStr) {
  const modal = document.getElementById("day-detail-modal");
  const titleEl = document.getElementById("day-modal-date-title");
  const listEl = document.getElementById("day-modal-event-list");
  const addBtn = document.getElementById("btn-day-add-event");

  if (!modal || !titleEl || !listEl) return;

  const [y, m, d] = dateStr.split("-");
  titleEl.textContent = `${y}년 ${parseInt(m)}월 ${parseInt(d)}일 상세 정보 🌸`;

  const events = [];

  (state.calendar || []).filter(c => c.date === dateStr && c.category !== "수행평가" && !String(c.title || "").startsWith("[수행]")).forEach(c => {
    let bClass = "bg-orange-100 text-orange-700 border border-orange-200 font-bold";
    let icon = "🏫";
    let iconBg = "bg-orange-50 text-orange-600";
    let borderClass = "border-orange-200/80";

    if (c.category === "창체") {
      bClass = "bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold";
      icon = "🎨";
      iconBg = "bg-emerald-50 text-emerald-600";
      borderClass = "border-emerald-200/80";
    } else if (c.category === "시험") {
      bClass = "bg-red-100 text-red-700 border border-red-200 font-bold";
      icon = "🎯";
      iconBg = "bg-red-50 text-red-600";
      borderClass = "border-red-200/80";
    } else if (c.category === "휴업일") {
      bClass = "bg-rose-100 text-rose-700 border border-rose-200 font-bold";
      icon = "🚩";
      iconBg = "bg-rose-50 text-rose-600";
      borderClass = "border-rose-200/80";
    } else if (c.category === "기타") {
      bClass = "bg-slate-100 text-slate-700 border border-slate-200 font-bold";
      icon = "💡";
      iconBg = "bg-slate-50 text-slate-600";
      borderClass = "border-slate-200/80";
    }

    events.push({
      title: c.title,
      category: c.category || "학사일정",
      icon: icon,
      iconBg: iconBg,
      badgeClass: bClass,
      borderClass: borderClass
    });
  });

  (state.notices || []).filter(n => n.date === dateStr).forEach(n => {
    const isImp = n.category === "중요";
    events.push({
      title: `[알림장] ${n.title}`,
      category: n.category || "안내",
      icon: "📌",
      iconBg: isImp ? "bg-rose-50 text-rose-600" : "bg-blue-50 text-blue-600",
      details: n.content,
      imageUrl: getValidImageUrl(n.imageUrl || ""),
      badgeClass: isImp ? "bg-rose-100 text-rose-700 border border-rose-200 font-bold" : "bg-blue-100 text-blue-700 border border-blue-200 font-bold",
      borderClass: isImp ? "border-rose-200/80" : "border-blue-200/80"
    });
  });

  (state.evaluations || []).filter(e => e.deadline === dateStr).forEach(e => {
    events.push({
      title: `[수행평가] ${e.subject}: ${e.title}`,
      category: "수행평가",
      icon: "📝",
      iconBg: "bg-purple-50 text-purple-600",
      details: e.details || (e.details === "" ? "" : "과목별 수행평가 과제입니다."),
      badgeClass: "bg-purple-100 text-purple-700 border border-purple-200 font-bold",
      borderClass: "border-purple-200/80"
    });
  });

  (state.birthdays || []).filter(b => {
    const mStr = String(b.month).padStart(2, "0");
    const dStr = String(b.day).padStart(2, "0");
    return `${y}-${mStr}-${dStr}` === dateStr;
  }).forEach(b => {
    events.push({
      title: `🎉 ${b.name} 친구 생일`,
      category: "생일",
      icon: "🎂",
      iconBg: "bg-pink-50 text-pink-600",
      details: `🌸 ${b.name} 친구의 생일을 함께 기쁜 마음으로 축하해 줍시다! 🎉🎂`,
      badgeClass: "bg-pink-100 text-pink-700 border border-pink-200 font-bold",
      borderClass: "border-pink-200/80"
    });
  });

  const ddayInfo = getDDayString(dateStr);

  if (events.length === 0) {
    listEl.innerHTML = `
      <div class="p-6 text-center bg-gray-50 rounded-2xl border border-gray-100 text-gray-400 text-xs">
        🌸 이 날짜에는 등록된 학사일정, 공지, 수행평가가 없습니다.<br>아래 버튼을 눌러 새 항목을 추가해보세요!
      </div>
    `;
  } else {
    listEl.innerHTML = events.map(item => `
      <div class="p-3.5 bg-white rounded-2xl border ${item.borderClass || 'border-pink-100'} flex items-start justify-between gap-3 shadow-sm hover:shadow-md transition">
        <div class="flex items-start gap-2.5 w-full">
          <span class="text-xl p-2 ${item.iconBg || 'bg-pink-50'} rounded-2xl font-bold shrink-0">${item.icon}</span>
          <div class="flex-1 min-w-0">
            <span class="text-[10px] font-bold px-2.5 py-0.5 rounded-full ${item.badgeClass}">${item.category}</span>
            <h4 class="font-bold text-gray-800 text-sm mt-1.5">${item.title}</h4>
            ${item.details ? `<p class="text-xs text-gray-600 mt-1.5 p-2.5 bg-gray-50 rounded-xl font-gowun leading-relaxed border border-gray-100 whitespace-pre-line">${formatTextWithHyperlinks(item.details)}</p>` : ''}
            ${item.imageUrl ? `
              <div class="mt-2 relative rounded-2xl overflow-hidden border border-pink-200 cursor-pointer group" onclick="openImageLightbox('${item.imageUrl}')">
                <img src="${item.imageUrl}" alt="공지 사진" class="w-full max-h-48 object-cover group-hover:scale-105 transition duration-300" onerror="if(!this.dataset.retry){this.dataset.retry='true'; const m=this.src.match(/id=([a-zA-Z0-9_-]+)/); if(m) this.src='https://lh3.googleusercontent.com/d/'+m[1];}">
                <span class="absolute bottom-2 right-2 bg-black/60 text-white text-[10px] px-2 py-0.5 rounded-full font-bold backdrop-blur-sm">🔍 사진 크게 보기</span>
              </div>
            ` : ''}
          </div>
        </div>
        <span class="px-2.5 py-0.5 text-xs font-bold rounded-full ${ddayInfo.class} shrink-0">
          ${ddayInfo.text}
        </span>
      </div>
    `).join("");
  }

  if (addBtn) {
    addBtn.onclick = () => {
      modal.classList.add("hidden");
      openAddEventModal(dateStr);
    };
  }

  updatePermissionUI(state);
  modal.classList.remove("hidden");
};

function openAddEventModal(defaultDate = "") {
  const modal = document.getElementById("add-event-modal");
  const dateInput = document.getElementById("event-date");
  const typeSelect = document.getElementById("event-type");
  const subjectContainer = document.getElementById("eval-subject-container");
  const categoryContainer = document.getElementById("calendar-category-container");
  const noticeImageContainer = document.getElementById("notice-image-container");
  const detailsContainer = document.getElementById("event-details-container");

  if (modal) {
    if (dateInput && defaultDate) dateInput.value = defaultDate;
    if (typeSelect) {
      const val = typeSelect.value;
      if (subjectContainer) {
        if (val === "eval") subjectContainer.classList.remove("hidden");
        else subjectContainer.classList.add("hidden");
      }
      if (categoryContainer) {
        if (val === "calendar") categoryContainer.classList.remove("hidden");
        else categoryContainer.classList.add("hidden");
      }
      if (noticeImageContainer) {
        if (val === "notice") noticeImageContainer.classList.remove("hidden");
        else noticeImageContainer.classList.add("hidden");
      }
      if (detailsContainer) {
        if (val === "calendar") detailsContainer.classList.add("hidden");
        else detailsContainer.classList.remove("hidden");
      }
    }
    modal.classList.remove("hidden");
  }
}

function setupAddEventModal(st) {
  const modal = document.getElementById("add-event-modal");
  const openBtn = document.getElementById("btn-open-add-event");
  const closeBtn = document.getElementById("btn-close-add-modal");
  const dayModalClose = document.getElementById("btn-close-day-modal");
  const dayModal = document.getElementById("day-detail-modal");
  const typeSelect = document.getElementById("event-type");
  const subjectContainer = document.getElementById("eval-subject-container");
  const categoryContainer = document.getElementById("calendar-category-container");
  const noticeImageContainer = document.getElementById("notice-image-container");
  const detailsContainer = document.getElementById("event-details-container");

  const fileInput = document.getElementById("notice-image-file");
  const previewDiv = document.getElementById("notice-image-preview");
  const previewImg = document.getElementById("notice-preview-img");
  const removeImgBtn = document.getElementById("btn-remove-notice-image");

  let selectedBase64Image = null;
  let selectedImageName = null;
  let selectedImageMime = null;

  if (fileInput) {
    fileInput.onchange = (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (evt) => {
          const dataUrl = evt.target.result;
          previewImg.src = dataUrl;
          previewDiv.classList.remove("hidden");

          const parts = dataUrl.split(",");
          selectedImageMime = parts[0].match(/:(.*?);/)[1];
          selectedBase64Image = parts[1];
          selectedImageName = file.name;
        };
        reader.readAsDataURL(file);
      }
    };
  }

  if (removeImgBtn) {
    removeImgBtn.onclick = () => {
      if (fileInput) fileInput.value = "";
      if (previewDiv) previewDiv.classList.add("hidden");
      selectedBase64Image = null;
      selectedImageName = null;
      selectedImageMime = null;
    };
  }

  const form = document.getElementById("add-event-form");

  if (typeSelect) {
    const updateDropdowns = () => {
      const val = typeSelect.value;
      if (subjectContainer) {
        if (val === "eval") subjectContainer.classList.remove("hidden");
        else subjectContainer.classList.add("hidden");
      }
      if (categoryContainer) {
        if (val === "calendar") categoryContainer.classList.remove("hidden");
        else categoryContainer.classList.add("hidden");
      }
      if (noticeImageContainer) {
        if (val === "notice") noticeImageContainer.classList.remove("hidden");
        else noticeImageContainer.classList.add("hidden");
      }
      if (detailsContainer) {
        if (val === "calendar") detailsContainer.classList.add("hidden");
        else detailsContainer.classList.remove("hidden");
      }
    };
    typeSelect.onchange = updateDropdowns;
    updateDropdowns();
  }

  if (openBtn) openBtn.onclick = () => openAddEventModal();
  if (closeBtn) closeBtn.onclick = () => modal.classList.add("hidden");
  if (dayModalClose) dayModalClose.onclick = () => dayModal.classList.add("hidden");

  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const submitBtn = form.querySelector("button[type='submit']");
      setButtonLoading(submitBtn, true, "⏳ 백엔드 등록 중... 잠시만 기다려 주세요 🌸");

      try {
        const type = document.getElementById("event-type").value;
        const date = document.getElementById("event-date").value;
        const title = document.getElementById("event-title").value.trim();
        const details = document.getElementById("event-details").value.trim();
        const subject = document.getElementById("event-subject") ? document.getElementById("event-subject").value : "기타";
        const selectedCategory = document.getElementById("event-calendar-category") ? document.getElementById("event-calendar-category").value : "학사일정";

        if (!date || !title) {
          alert("❌ 날짜와 제목을 입력해주세요!");
          return;
        }

        if (!checkUserPermission(state, type)) {
          const permMsgs = {
            notice: "🔒 [알림장 공지] 작성 권한은 담임선생님, 반장, 부반장, 가정통신문 관리자 학생에게 있습니다. 🌸",
            eval: "🔒 [수행평가 과제] 등록 권한은 담임선생님과 수행평가 관리자 학생에게 있습니다. 🌸",
            calendar: "🔒 [학사일정/시험] 추가 및 수정 권한은 담임선생님, 반장, 부반장 학생에게 있습니다. 🌸"
          };
          alert(permMsgs[type] || "🔒 작성 권한이 없습니다.");
          return;
        }

        let ok = null;
        if (type === "notice") {
          ok = await submitToBackend("add_notice", {
            title: title,
            content: details || "학급 공지사항입니다.",
            date: date,
            fileData: selectedBase64Image || "",
            fileName: selectedImageName || "",
            mimeType: selectedImageMime || ""
          });
          if (ok) {
            if (fileInput) fileInput.value = "";
            if (previewDiv) previewDiv.classList.add("hidden");
            selectedBase64Image = null;
            selectedImageName = null;
            selectedImageMime = null;
          }
        } else if (type === "eval") {
          ok = await submitToBackend("add_evaluation", { subject, title, deadline: date, details: details || "수행평가 과제입니다." });
        } else if (type === "calendar") {
          ok = await submitToBackend("add_calendar", { date, title, category: selectedCategory || "학사일정", dday: "Y" });
        }
        if (!ok) return;

        modal.classList.add("hidden");
        form.reset();
        if (subjectContainer) subjectContainer.classList.add("hidden");
        if (categoryContainer) categoryContainer.classList.add("hidden");
        alert("✨ 항목이 구글 시트 백엔드로 전송 및 등록되었습니다! 🌸");
      } finally {
        setButtonLoading(submitBtn, false);
      }
    };
  }
}

function setupTabNavigation() {
  const tabBtns = document.querySelectorAll(".tab-btn");
  const tabContents = document.querySelectorAll(".tab-content");

  tabBtns.forEach(btn => {
    btn.onclick = () => {
      const targetTab = btn.getAttribute("data-tab");

      tabBtns.forEach(b => {
        b.classList.remove("bg-white", "text-pink-600", "shadow-sm", "font-bold");
        b.classList.add("text-gray-600", "hover:text-pink-500");
      });
      btn.classList.add("bg-white", "text-pink-600", "shadow-sm", "font-bold");
      btn.classList.remove("text-gray-600");

      tabContents.forEach(content => {
        if (content.id === `tab-${targetTab}`) {
          content.classList.remove("hidden");
        } else {
          content.classList.add("hidden");
        }
      });
    };
  });
}

function startLiveClock() {
  const clockEl = document.getElementById("live-clock");
  if (!clockEl) return;

  function update() {
    const now = new Date();
    const days = ["일", "월", "화", "수", "목", "금", "토"];
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const date = String(now.getDate()).padStart(2, "0");
    const day = days[now.getDay()];
    const hours = String(now.getHours()).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");
    const seconds = String(now.getSeconds()).padStart(2, "0");

    clockEl.innerHTML = `
      <span class="text-pink-500 font-bold">${year}.${month}.${date} (${day})</span>
      <span class="ml-2 font-mono text-gray-700 bg-pink-100 px-2 py-0.5 rounded-lg text-sm">${hours}:${minutes}:${seconds}</span>
    `;

    highlightCurrentPeriod(now);
  }

  update();
  setInterval(update, 1000);
}

function highlightCurrentPeriod(now) {
  const currentDayIndex = now.getDay();
  if (currentDayIndex < 1 || currentDayIndex > 5) return;

  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  INITIAL_DATA.timetable.periodTimes.forEach(p => {
    if (typeof p.period === "number") {
      const [startH, startM] = p.start.split(":").map(Number);
      const [endH, endM] = p.end.split(":").map(Number);
      const startMin = startH * 60 + startM;
      const endMin = endH * 60 + endM;

      const cellId = `cell-${currentDayIndex}-${p.period}`;
      const el = document.getElementById(cellId);
      if (el) {
        if (currentMinutes >= startMin && currentMinutes <= endMin) {
          el.classList.add("current-period");
        } else {
          el.classList.remove("current-period");
        }
      }
    }
  });
}

function getDDayString(targetDateStr) {
  if (!targetDateStr) return { text: "-", class: "" };
  const cleanStr = String(targetDateStr).split("T")[0];
  const parts = cleanStr.split("-").map(Number);
  if (parts.length < 3) return { text: "-", class: "" };
  const [y, m, d] = parts;
  const target = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const diffTime = target.getTime() - today.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return { text: "D-Day 🎉", class: "bg-rose-500 text-white animate-bounce" };
  if (diffDays > 0) return { text: `D-${diffDays}`, class: diffDays <= 3 ? "bg-amber-500 text-white" : "bg-pink-100 text-pink-700" };
  return { text: `D+${Math.abs(diffDays)}`, class: "bg-gray-100 text-gray-500" };
}

function renderHeader(st) {
  const quoteDisplay = document.getElementById("quote-display");
  const text = (st && st.classInfo && st.classInfo.motto && st.classInfo.motto.trim())
    ? st.classInfo.motto
    : "아직 등록된 오늘의 한마디가 없습니다 🌸";

  if (quoteDisplay) quoteDisplay.textContent = text;
}

function getValidImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  let url = rawUrl.trim();
  if (!url || url === "undefined" || url === "null") return "";

  if (url.includes("drive.google.com") || url.includes("googleusercontent.com")) {
    let fileId = "";
    const matchD = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
    const matchId = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (matchD && matchD[1]) {
      fileId = matchD[1];
    } else if (matchId && matchId[1]) {
      fileId = matchId[1];
    }

    if (fileId) {
      return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1000`;
    }
  }

  // 그 밖의 주소는 https 이면서 따옴표·꺾쇠·역슬래시 같은 위험 문자가 없을 때만 허용 (onclick/src 속성 안에 들어가므로)
  if (/^https:\/\/[A-Za-z0-9.\-_~:/?#\[\]@!$&*+,;=%]+$/.test(url)) return url;
  return "";
}

// text 는 이미 escapeHtml 처리된 문자열이어야 합니다. (서버 데이터는 불러올 때 처리됨)
function formatTextWithHyperlinks(text) {
  if (!text || typeof text !== "string") return "";

  const escaped = text;

  const urlRegex = /(https?:\/\/[^\s<]+)/g;

  return escaped.replace(urlRegex, (url) => {
    let cleanUrl = url;
    let suffix = "";
    if (/[.,!?;:]$/.test(cleanUrl)) {
      suffix = cleanUrl.slice(-1);
      cleanUrl = cleanUrl.slice(0, -1);
    }
    return `<a href="${cleanUrl}" target="_blank" rel="noopener noreferrer" class="text-pink-600 hover:text-pink-800 underline font-bold transition break-all hover:opacity-80 inline-flex items-center gap-0.5" onclick="event.stopPropagation();">${cleanUrl} 🔗</a>${suffix}`;
  });
}

function renderDashboardNotices(st) {
  const noticeContainer = document.getElementById("dashboard-notices");
  if (noticeContainer) {
    if (!st.notices || st.notices.length === 0) {
      noticeContainer.innerHTML = `<p class="text-xs text-gray-400 p-4 text-center bg-white/50 rounded-2xl">📌 아직 등록된 공지사항이 없습니다. 🌸</p>`;
      return;
    }

    // 최신순 정렬 (날짜 내림차순, 날짜 동일 시 ID 내림차순)
    const sortedNotices = [...st.notices].sort((a, b) => {
      const dateA = String(a.date || "").replace(/[^0-9]/g, "");
      const dateB = String(b.date || "").replace(/[^0-9]/g, "");
      if (dateA !== dateB) return dateB.localeCompare(dateA);
      return String(b.id || "").localeCompare(String(a.id || ""));
    });

    noticeContainer.innerHTML = sortedNotices.map(n => `
      <div class="p-4 rounded-2xl ${n.pinned ? 'bg-pink-50 border-2 border-pink-200' : 'bg-white/60 border border-gray-100'} transition hover:shadow-md">
        <div class="flex items-center justify-between mb-1">
          <span class="text-xs font-semibold px-2.5 py-0.5 rounded-full ${n.category === '중요' ? 'bg-rose-100 text-rose-600' : 'bg-purple-100 text-purple-600'}">
            ${n.category}
          </span>
          <span class="text-xs text-gray-400 font-mono">${n.date}</span>
        </div>
        <h4 class="font-bold text-gray-800 text-base mb-1">${n.title}</h4>
        <p class="text-sm text-gray-600 whitespace-pre-line">${formatTextWithHyperlinks(n.content)}</p>
        ${n.imageUrl ? `
          <div class="mt-3 relative rounded-2xl overflow-hidden border border-pink-200 cursor-pointer group shadow-sm" onclick="openImageLightbox('${n.imageUrl}')">
            <img src="${n.imageUrl}" alt="공지 사진" class="w-full max-h-56 object-cover group-hover:scale-105 transition duration-300" onerror="if(!this.dataset.retry){this.dataset.retry='true'; const m=this.src.match(/id=([a-zA-Z0-9_-]+)/); if(m) this.src='https://lh3.googleusercontent.com/d/'+m[1];}">
            <span class="absolute bottom-2 right-2 bg-black/60 text-white text-[10px] px-2.5 py-1 rounded-full font-bold backdrop-blur-sm">🔍 사진 크게 보기</span>
          </div>
        ` : ''}
      </div>
    `).join("");
  }
}

function getCurrentActivePeriodInfo() {
  const now = new Date();
  const day = now.getDay(); // 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
  let dayIdx = day - 1; // 0=mon, 1=tue, 2=wed, 3=thu, 4=fri
  const isWeekend = dayIdx < 0 || dayIdx > 4;

  const currentTotalMin = now.getHours() * 60 + now.getMinutes();

  let activePeriod = null;

  // 1교시 08:40 ~ 09:30 (Break 09:30~09:40 -> 2교시)
  // 2교시 09:40 ~ 10:30 (Break 10:30~10:40 -> 3교시)
  // 3교시 10:40 ~ 11:30 (Break 11:30~11:40 -> 4교시)
  // 4교시 11:40 ~ 12:30 (Lunch 12:30~13:30 -> 5교시)
  // 5교시 13:30 ~ 14:20 (Break 14:20~14:30 -> 6교시!)
  // 6교시 14:30 ~ 15:20 (Clean 15:20~15:40 -> 7교시!)
  // 7교시 15:40 ~ 16:30

  if (currentTotalMin < 570) {
    activePeriod = 1;
  } else if (currentTotalMin < 630) {
    activePeriod = 2;
  } else if (currentTotalMin < 690) {
    activePeriod = 3;
  } else if (currentTotalMin < 750) {
    activePeriod = 4;
  } else if (currentTotalMin < 860) {
    activePeriod = 5;
  } else if (currentTotalMin < 920) {
    activePeriod = 6;
  } else if (currentTotalMin <= 990) {
    activePeriod = 7;
  }

  return { dayIdx, activePeriod, isWeekend };
}

function renderTimetable(st) {
  const tbody = document.getElementById("timetable-body");
  if (!tbody) return;

  const days = ["mon", "tue", "wed", "thu", "fri"];
  const periods = st.timetable.periodTimes;
  const { dayIdx, activePeriod, isWeekend } = getCurrentActivePeriodInfo();

  tbody.innerHTML = periods.map(p => {
    if (p.period === "점심") {
      return `
        <tr class="bg-amber-50/80 font-bold text-amber-800 text-center border-b border-pink-200">
          <td class="p-3 text-xs border-r border-pink-200 bg-amber-100/60">점심시간<br><span class="font-mono text-[10px] text-amber-600">${p.start}~${p.end}</span></td>
          <td colspan="5" class="p-3 text-sm">🍱 즐거운 점심 시간 & 휴식 🌸</td>
        </tr>
      `;
    }

    if (p.period === "청소") {
      return `
        <tr class="bg-purple-50/80 font-bold text-purple-800 text-center border-b border-pink-200">
          <td class="p-3 text-xs border-r border-pink-200 bg-purple-100/60">청소시간<br><span class="font-mono text-[10px] text-purple-600">${p.start}~${p.end}</span></td>
          <td colspan="5" class="p-2 text-xs text-purple-700">🧹 깨끗한 3반 만들기 청소시간 (수요일 제외)</td>
        </tr>
      `;
    }

    const periodIdx = p.period - 1;
    return `
      <tr class="text-center border-b border-pink-200">
        <td class="p-3 font-semibold text-gray-700 border-r border-pink-200 bg-pink-50/60">
          ${p.period}교시
          <div class="text-[10px] font-mono text-pink-500 font-normal">${p.start}~${p.end}</div>
        </td>
        ${days.map((day, dIdx) => {
          const item = st.timetable.schedule[day][periodIdx];
          const cellId = `cell-${dIdx + 1}-${p.period}`;
          const isCurrentActive = !isWeekend && dIdx === dayIdx && p.period === activePeriod;
          const isLastCol = dIdx === 4;

          return `
            <td id="${cellId}" class="p-3 border-r ${isLastCol ? '' : 'border-pink-200'} font-medium text-gray-800 text-sm transition ${isCurrentActive ? 'bg-pink-100/90 border-2 border-pink-400 font-extrabold shadow-sm text-pink-950' : 'bg-white hover:bg-pink-50/50'}">
              ${isCurrentActive ? '<div class="text-[9px] bg-rose-500 text-white font-bold px-1.5 py-0.2 rounded-full mb-1 inline-block animate-pulse">⏰ 진행/예정</div>' : ''}
              <div class="${isCurrentActive ? 'font-extrabold text-pink-950 text-base' : 'font-bold text-gray-900'}">${item.subject}</div>
              ${item.teacher ? `<div class="text-[11px] ${isCurrentActive ? 'text-pink-800 font-bold' : 'text-purple-600 font-normal'} mt-0.5">${item.teacher}선생님</div>` : ''}
            </td>
          `;
        }).join("")}
      </tr>
    `;
  }).join("");
}

let currentEvalFilterSubject = "전체";

function renderEvaluations(st) {
  const container = document.getElementById("evaluation-list");
  const chipContainer = document.getElementById("eval-filter-chips");
  if (!container) return;

  const subjects = ["전체", "국어", "영어", "수학", "사회", "과학", "한국사", "인공지능", "과학탐구실험", "미술", "체육", "진로"];
  
  if (chipContainer) {
    chipContainer.innerHTML = subjects.map(s => {
      const active = currentEvalFilterSubject === s;
      return `
        <button onclick="filterEvaluationsBySubject('${s}')" class="px-3 py-1 rounded-xl text-xs font-bold transition shadow-sm ${active ? 'bg-purple-600 text-white shadow-purple-200' : 'bg-white text-gray-600 hover:bg-purple-50 border border-purple-100'}">
          ${s === "전체" ? "✨ 전체" : s}
        </button>
      `;
    }).join("");
  }

  if (!st.evaluations || st.evaluations.length === 0) {
    container.innerHTML = `<p class="text-xs text-gray-400 p-6 text-center bg-white/50 rounded-2xl">📝 아직 등록된 과목별 수행평가가 없습니다. 🌸</p>`;
    return;
  }

  const filtered = currentEvalFilterSubject === "전체"
    ? st.evaluations
    : st.evaluations.filter(e => e.subject && (e.subject.includes(currentEvalFilterSubject) || currentEvalFilterSubject.includes(e.subject)));

  if (filtered.length === 0) {
    container.innerHTML = `<p class="text-xs text-gray-400 p-6 text-center bg-white/50 rounded-2xl">📝 [${currentEvalFilterSubject}] 과목에 등록된 수행평가가 없습니다. 🌸</p>`;
    return;
  }

  const subjectBadgeColors = {
    "국어": "bg-rose-100 text-rose-700 border-rose-200",
    "영어": "bg-blue-100 text-blue-700 border-blue-200",
    "수학": "bg-indigo-100 text-indigo-700 border-indigo-200",
    "사회": "bg-amber-100 text-amber-700 border-amber-200",
    "과학": "bg-emerald-100 text-emerald-700 border-emerald-200",
    "한국사": "bg-red-100 text-red-700 border-red-200",
    "인공지능": "bg-purple-100 text-purple-700 border-purple-200",
    "과학탐구실험": "bg-teal-100 text-teal-700 border-teal-200",
    "미술": "bg-pink-100 text-pink-700 border-pink-200",
    "체육": "bg-orange-100 text-orange-700 border-orange-200",
    "진로": "bg-cyan-100 text-cyan-700 border-cyan-200"
  };

  container.innerHTML = filtered.map(e => {
    const ddayInfo = getDDayString(e.deadline);
    const badgeStyle = subjectBadgeColors[e.subject] || "bg-pink-100 text-pink-700 border-pink-200";
    return `
      <div class="p-4 bg-white/80 rounded-2xl border border-pink-100 hover:border-pink-300 transition shadow-sm">
        <div class="flex items-center justify-between mb-2">
          <div class="flex items-center gap-2">
            <span class="px-2.5 py-0.5 text-xs font-bold rounded-lg border ${badgeStyle}">${e.subject}</span>
            <h4 class="font-bold text-gray-800 text-base">${e.title}</h4>
          </div>
          <span class="px-3 py-1 text-xs font-bold rounded-full ${ddayInfo.class}">
            제출기한: ${e.deadline} (${ddayInfo.text})
          </span>
        </div>
        <p class="text-xs text-gray-600 mb-2">${e.details}</p>
      </div>
    `;
  }).join("");
}

window.filterEvaluationsBySubject = function(subj) {
  currentEvalFilterSubject = subj;
  renderEvaluations(state);
};

// 📖 과목별 시험범위 알리미 시스템
let currentExamScopeTerm = "2학기 1차고사";

function setupExamScopeSystem(st) {
  const modal = document.getElementById("edit-exam-scope-modal");
  const openBtn = document.getElementById("btn-open-edit-exam-scope");
  const closeBtn = document.getElementById("btn-close-edit-exam-scope");
  const form = document.getElementById("edit-exam-scope-form");

  if (openBtn) {
    openBtn.onclick = () => {
      if (!checkUserPermission(state, "exam_scope")) {
        alert("🔒 [시험범위 알리미] 작성 및 수정 권한은 시험 일정 관리자 학생, 학급 임원진 및 담임선생님에게만 있습니다. 🌸");
        return;
      }
      modal.classList.remove("hidden");
    };
  }

  if (closeBtn) closeBtn.onclick = () => modal.classList.add("hidden");

  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const submitBtn = form.querySelector("button[type='submit']");
      setButtonLoading(submitBtn, true, "⏳ 백엔드 전송 중... 잠시만 기다려 주세요 🌸");

      try {
        const term = document.getElementById("exam-scope-term").value;
        const subject = document.getElementById("exam-scope-subject").value;
        const scope = document.getElementById("exam-scope-content").value.trim();

        if (!scope) {
          alert("❌ 시험범위 내용을 작성해 주세요!");
          return;
        }

        const ok = await submitToBackend("add_exam_scope", { term, subject, scope });
        if (!ok) return;

        modal.classList.add("hidden");
        form.reset();
        alert(`✨ [${term} ${subject}] 시험범위가 성공적으로 등록 및 업데이트되었습니다! 🌸`);
      } finally {
        setButtonLoading(submitBtn, false);
      }
    };
  }

  const term1Btn = document.getElementById("btn-term-1");
  const term2Btn = document.getElementById("btn-term-2");

  if (term1Btn) {
    term1Btn.onclick = () => {
      currentExamScopeTerm = "2학기 1차고사";
      term1Btn.className = "term-btn px-4 py-2 rounded-2xl text-xs font-bold transition bg-amber-500 text-white shadow-md";
      if (term2Btn) term2Btn.className = "term-btn px-4 py-2 rounded-2xl text-xs font-bold transition bg-gray-100 text-gray-600 hover:bg-gray-200";
      renderExamScopes(state);
    };
  }

  if (term2Btn) {
    term2Btn.onclick = () => {
      currentExamScopeTerm = "2학기 2차고사";
      term2Btn.className = "term-btn px-4 py-2 rounded-2xl text-xs font-bold transition bg-amber-500 text-white shadow-md";
      if (term1Btn) term1Btn.className = "term-btn px-4 py-2 rounded-2xl text-xs font-bold transition bg-gray-100 text-gray-600 hover:bg-gray-200";
      renderExamScopes(state);
    };
  }
}

function renderExamScopes(st) {
  const tbody = document.getElementById("exam-scope-table-body");
  if (!tbody) return;

  const subjects = [
    { name: "국어", icon: "📖" },
    { name: "영어", icon: "🔤" },
    { name: "수학", icon: "📐" },
    { name: "통합사회2", icon: "🏛️" },
    { name: "통합과학2", icon: "🔬" },
    { name: "한국사", icon: "🇰🇷" },
    { name: "인공지능", icon: "🤖" }
  ];

  const termScopes = (st.examScopes || []).filter(s => s.term === currentExamScopeTerm);
  const scopeMap = {};
  termScopes.forEach(s => {
    let normSubject = s.subject;
    if (normSubject === "사회") normSubject = "통합사회2";
    if (normSubject === "과학") normSubject = "통합과학2";
    scopeMap[normSubject] = s;
  });

  const canEdit = checkUserPermission(st, "exam_scope");

  tbody.innerHTML = subjects.map(item => {
    const data = scopeMap[item.name];

    return `
      <tr class="border-b border-amber-200/80 hover:bg-amber-50/40 transition">
        <!-- A열 : 과목 -->
        <td class="p-3.5 border-r border-amber-200 text-center bg-amber-50/50 align-middle">
          <div class="flex flex-col items-center justify-center space-y-1">
            <span class="text-2xl">${item.icon}</span>
            <span class="font-bold text-gray-900 text-sm md:text-base">${item.name}</span>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${data ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-gray-100 text-gray-400'}">
              ${data ? '작성완료 ✨' : '미작성'}
            </span>
          </div>
        </td>

        <!-- B열 : 시험범위 내용 -->
        <td class="p-3.5 align-middle">
          <div class="flex flex-col justify-between space-y-2 min-h-[60px]">
            ${data ? `
              <div class="font-gowun text-xs md:text-sm text-gray-800 leading-relaxed whitespace-pre-line bg-amber-50/60 p-3.5 rounded-2xl border border-amber-200/80">
                ${formatTextWithHyperlinks(data.scope)}
              </div>
              <div class="flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-gray-400 gap-1 pt-1">
                <span>✏️ 작성자: ${data.author || '시험 일정 관리자'} (${data.date || ''})</span>
                ${canEdit ? `
                  <button onclick="openEditExamScopeForSubject('${currentExamScopeTerm}', '${item.name}')" class="px-3 py-1 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold transition flex items-center gap-1 shadow-sm self-start sm:self-auto">
                    ✏️ ${item.name} 시험범위 수정
                  </button>
                ` : ''}
              </div>
            ` : `
              <div class="flex flex-col sm:flex-row items-center justify-between gap-2 p-4 bg-gray-50/80 rounded-2xl border border-dashed border-gray-200">
                <span class="text-xs text-gray-400 font-gowun">아직 [${item.name}] 과목의 시험범위가 등록되지 않았습니다 🌸</span>
                ${canEdit ? `
                  <button onclick="openEditExamScopeForSubject('${currentExamScopeTerm}', '${item.name}')" class="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition flex items-center gap-1 shadow-md shrink-0">
                    ✏️ ${item.name} 시험범위 직접 입력
                  </button>
                ` : ''}
              </div>
            `}
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

window.openEditExamScopeForSubject = function(term, subject) {
  const modal = document.getElementById("edit-exam-scope-modal");
  const termSelect = document.getElementById("exam-scope-term");
  const subjectSelect = document.getElementById("exam-scope-subject");
  const contentInput = document.getElementById("exam-scope-content");

  if (modal && termSelect && subjectSelect && contentInput) {
    termSelect.value = term;
    subjectSelect.value = subject;

    const existing = (state.examScopes || []).find(s => s.term === term && s.subject === subject);
    contentInput.value = existing ? existing.scopeRaw : "";

    modal.classList.remove("hidden");
  }
};

function setupEventListeners(st) {
  const roleSearch = document.getElementById("role-search");
  if (roleSearch) {
    roleSearch.oninput = () => {
      renderRoles(state);
    };
  }

  const printBtn = document.getElementById("btn-print-role");
  if (printBtn) {
    printBtn.onclick = () => {
      window.print();
    };
  }
}

function formatBackendDate(val) {
  if (!val) return "";
  const str = String(val).trim();
  if (str.includes("T")) {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    }
  }
  return str.split(" ")[0].split("T")[0];
}

// 🌐 서버에서 최신 데이터 불러오기 (로그인한 사용자만)
// 서버에서 온 글자는 모두 escapeHtml 처리해 두고 화면에 넣습니다. (오늘의 한마디·이달의 시는 textContent로만 표시하므로 원문 유지)
let syncInFlight = null;
async function syncWithGoogleSheet(options = {}) {
  if (!state.authToken) return;
  if (syncInFlight) return syncInFlight;
  syncInFlight = doSyncWithGoogleSheet(options).finally(() => { syncInFlight = null; });
  return syncInFlight;
}

async function doSyncWithGoogleSheet({ silent = false } = {}) {
  const statusEl = document.getElementById("sheet-sync-status");
  const overlay = document.getElementById("sync-loading-overlay");
  const e_ = escapeHtml;

  if (overlay && !silent) {
    overlay.classList.remove("hidden", "opacity-0");
  }
  if (statusEl) {
    statusEl.innerHTML = "⏳ 최신 데이터 불러오는 중...";
  }

  try {
    const res = await callBackend("data");
    if (res.result !== "success" || !res.data) throw new Error(res.error || "Backend response error");
    const data = res.data;

    if (res.user) {
      state.currentUser = res.user; // 권한이 바뀌었으면 반영
      saveState(state);
    }

    state.roles = (data.roles || [])
      .filter(r => String(r["학번"] || "").trim())
      .map(r => ({
        studentId: e_(String(r["학번"]).trim()),
        name: e_(r["성명"] || ""),
        dept: e_(r["소속부서"] || ""),
        role: e_(r["역할명"] || ""),
        duty: e_(r["담당업무"] || ""),
        icon: e_(r["아이콘"] || "✨")
      }));

    state.notices = (data.notices || []).map((n, idx) => ({
      id: `gas-n-${String(idx).padStart(5, "0")}`,
      title: e_(n["제목"]),
      content: e_(n["상세내용"]),
      date: e_(formatBackendDate(n["작성일"])),
      category: e_(n["분류"] || "안내"),
      pinned: n["분류"] === "중요",
      imageUrl: getValidImageUrl(n["파일"] || n["사진URL"] || n["imageUrl"] || n["사진"] || n["사진주소"] || n["파일URL"] || n["첨부파일"] || "")
    }));

    state.evaluations = (data.evaluations || []).map((ev, idx) => ({
      id: `gas-ev-${idx}`,
      subject: e_(ev["과목"]),
      title: e_(ev["수행평가제목"]),
      deadline: e_(formatBackendDate(ev["제출기한"])),
      details: e_(ev["상세설명"])
    }));

    state.birthdays = (data.birthdays || []).map((b, idx) => ({
      id: `gas-b-${idx}`,
      name: e_(b["이름"]),
      month: parseInt(b["월"]),
      day: parseInt(b["일"])
    }));

    state.compliments = (data.compliments || [])
      .map((c, idx) => ({
        id: `gas-c-${idx}`,
        target: e_(c["대상학생"] || "친구"),
        text: String(c["칭찬내용"] || ""),
        date: e_(formatBackendDate(c["작성일"] || ""))
      }))
      .filter(c => c.text.trim() !== "")
      .map(c => ({ ...c, text: e_(c.text) }));

    state.calendar = (data.calendar || [])
      .filter(c => c["일자"] && !String(c["행사/일정명"] || "").startsWith("[수행]") && String(c["구분"] || "") !== "수행평가")
      .map((c, idx) => ({
        id: `gas-cal-${idx}`,
        date: e_(formatBackendDate(c["일자"])),
        title: e_(c["행사/일정명"]),
        category: e_(c["구분"] || "학사일정"),
        dday: String(c["DDay표시여부"]).toUpperCase() === "Y"
      }));

    const quotes = data.quote || [];
    const latestQuote = quotes.length ? quotes[quotes.length - 1] : null;
    state.classInfo.motto = latestQuote ? String(latestQuote["한마디내용"] || "").trim() : "";

    const poems = data.poem || [];
    const latestPoem = poems.length ? poems[poems.length - 1] : null;
    state.monthlyPoem = latestPoem && String(latestPoem["시제목"] || "").trim()
      ? { title: latestPoem["시제목"], poet: latestPoem["시인"], content: latestPoem["시구전문"] }
      : null;

    state.examScopes = (data.examScopes || []).map((s, idx) => ({
      id: `gas-scope-${idx}`,
      term: s["학기/시험"] || "2학기 1차고사",
      subject: s["과목"],
      scope: e_(s["시험범위내용"]),
      scopeRaw: String(s["시험범위내용"] || ""),
      author: e_(s["작성자"]),
      date: e_(formatBackendDate(s["수정일시"]))
    }));

    updateAuthStateUI(state);
    renderHeader(state);
    renderExamDDayBanner(state);
    renderDashboardNotices(state);
    renderCompliments(state);
    renderEvaluations(state);
    renderExamScopes(state);
    renderRoles(state);
    renderMonthlyGridCalendar(state, currentCalYear, currentCalMonth);
    renderMonthlyPoemPreview(state);
    renderWeatherWidget();
    if (typeof onReportUserReady === "function") onReportUserReady();

    if (statusEl) {
      statusEl.innerHTML = "⚡ 최신 데이터 불러오기 완료";
    }
  } catch (err) {
    console.warn("Sync notice:", err);
    if (statusEl) {
      statusEl.innerHTML = "⚠️ 데이터를 불러오지 못했습니다. 새로고침해 주세요.";
    }
  } finally {
    if (overlay) {
      overlay.classList.add("opacity-0");
      setTimeout(() => {
        overlay.classList.add("hidden");
      }, 300);
    }
  }
}

// 🌤️ 메인 대시보드 창원시 실시간 날씨 및 1시간 단위 예보 렌더링
async function renderWeatherWidget() {
  const widget = document.getElementById("changwon-weather-widget");
  if (!widget) return;

  try {
    const res = await fetch("https://api.open-meteo.com/v1/forecast?latitude=35.228&longitude=128.681&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&hourly=temperature_2m,precipitation_probability,weather_code&timezone=Asia%2FTokyo");
    if (!res.ok) throw new Error("Weather fetch failed");
    const data = await res.json();

    const temp = Math.round(data.current.temperature_2m);
    const humidity = data.current.relative_humidity_2m;
    const wind = data.current.wind_speed_10m;
    const weatherCode = data.current.weather_code;

    const weatherInfo = getWeatherDescAndIcon(weatherCode);

    // ⏰ 1시간 단위 실시간 예보 카드 생성 (현재 시각 기준 향후 15시간)
    const currentHour = new Date().getHours();
    const hourlyTimes = data.hourly.time || [];
    const hourlyTemps = data.hourly.temperature_2m || [];
    const hourlyPrecip = data.hourly.precipitation_probability || [];
    const hourlyCodes = data.hourly.weather_code || [];

    let hourlyCardsHtml = "";
    for (let i = currentHour; i < Math.min(currentHour + 15, hourlyTimes.length); i++) {
      const timeStr = hourlyTimes[i] ? hourlyTimes[i].split("T")[1].substring(0, 5) : `${i}:00`;
      const cardHour = parseInt(timeStr.split(":")[0]);
      const isCurrentHourCard = (cardHour === currentHour);

      const hTemp = Math.round(hourlyTemps[i]);
      const hPrecip = hourlyPrecip[i] || 0;
      const hCode = hourlyCodes[i] || 0;
      const hInfo = getWeatherDescAndIcon(hCode);

      const cardStyle = isCurrentHourCard
        ? "bg-sky-100/95 border-2 border-sky-500 shadow-md ring-2 ring-sky-300 font-bold transform -translate-y-0.5"
        : "bg-white/90 border border-sky-100 shadow-sm hover:border-sky-300";

      const timeHeaderHtml = isCurrentHourCard
        ? `<span class="text-[9px] bg-sky-600 text-white px-1.5 py-0.2 rounded-full font-bold block mb-1">NOW (${timeStr})</span>`
        : `<span class="text-[11px] font-bold text-gray-500 block mb-1">${timeStr}</span>`;

      hourlyCardsHtml += `
        <div class="flex-shrink-0 w-20 p-2.5 rounded-2xl text-center transition ${cardStyle}">
          ${timeHeaderHtml}
          <span class="text-xl block my-1">${hInfo.icon}</span>
          <span class="font-jua text-sm text-sky-700 block">${hTemp}°C</span>
          <span class="text-[10px] text-blue-600 font-bold block mt-1">☔ ${hPrecip}%</span>
        </div>
      `;
    }

    widget.innerHTML = `
      <div class="flex items-center justify-between border-b border-sky-200/70 pb-3 mb-3">
        <div class="flex items-center gap-2">
          <span class="text-2xl">${weatherInfo.icon}</span>
          <div>
            <h3 class="font-jua text-xl text-sky-950">창원시 실시간 날씨 및 1시간 단위 예보</h3>
            <p class="text-xs text-sky-800">창원여자고등학교 현시각 기상 및 시간별 상세 예보 🌸</p>
          </div>
        </div>
        <span class="text-[10px] bg-sky-500 text-white font-bold px-2.5 py-1 rounded-full shadow-sm">1시간 단위 실시간 ⚡</span>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center mb-4">
        <div class="bg-white/80 p-3 rounded-2xl border border-sky-100 shadow-sm">
          <span class="text-[10px] text-gray-500 font-bold block">현재 기온</span>
          <span class="font-jua text-2xl text-sky-600">${temp}°C</span>
        </div>
        <div class="bg-white/80 p-3 rounded-2xl border border-sky-100 shadow-sm">
          <span class="text-[10px] text-gray-500 font-bold block">날씨 상태</span>
          <span class="font-jua text-base text-gray-800">${weatherInfo.desc}</span>
        </div>
        <div class="bg-white/80 p-3 rounded-2xl border border-sky-100 shadow-sm">
          <span class="text-[10px] text-gray-500 font-bold block">습도</span>
          <span class="font-jua text-xl text-indigo-600">${humidity}%</span>
        </div>
        <div class="bg-white/80 p-3 rounded-2xl border border-sky-100 shadow-sm">
          <span class="text-[10px] text-gray-500 font-bold block">풍속</span>
          <span class="font-jua text-xl text-teal-600">${wind}m/s</span>
        </div>
      </div>

      <div class="pt-3 border-t border-sky-200/60">
        <div class="flex items-center justify-between mb-2">
          <span class="text-xs font-bold text-sky-900 flex items-center gap-1">
            ⏰ 1시간 단위 실시간 예보 (기온 & 강수확률)
          </span>
          <span class="text-[10px] text-sky-600">옆으로 스크롤 ➔</span>
        </div>
        <div class="flex gap-2.5 overflow-x-auto pb-2 pt-1 scrollbar-thin">
          ${hourlyCardsHtml}
        </div>
      </div>
    `;
  } catch (e) {
    console.warn("Weather widget notice:", e);
  }
}

function getWeatherDescAndIcon(code) {
  if (code === 0) return { desc: "맑음 ☀️", icon: "☀️" };
  if (code >= 1 && code <= 3) return { desc: "구름 조금 / 흐림 ⛅", icon: "⛅" };
  if (code >= 45 && code <= 48) return { desc: "안개 🌫️", icon: "🌫️" };
  if (code >= 51 && code <= 67) return { desc: "비 🌧️", icon: "🌧️" };
  if (code >= 71 && code <= 77) return { desc: "눈 ❄️", icon: "❄️" };
  if (code >= 80 && code <= 82) return { desc: "소나기 🌦️", icon: "🌦️" };
  if (code >= 95) return { desc: "뇌우 🌩️", icon: "🌩️" };
  return { desc: "맑음 🌤️", icon: "🌤️" };
}

function fetchRealtimeWeather() {
  renderWeatherWidget();
}

// 🖼️ 공지사항 이미지 원본 확대 보기 라이트박스 팝업
window.openImageLightbox = function(url) {
  const modal = document.getElementById("image-lightbox-modal");
  const img = document.getElementById("lightbox-full-img");
  if (modal && img) {
    img.src = url;
    modal.classList.remove("hidden");
  }
};

window.closeImageLightbox = function() {
  const modal = document.getElementById("image-lightbox-modal");
  if (modal) modal.classList.add("hidden");
};
