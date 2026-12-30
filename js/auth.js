(function () {
  const TOKEN_KEY = "ege_obs_auth_token_v1";
  const STATUS_KEYS = {
    plans: "ege_obs_plans_status_v1",
    terms: "ege_obs_terms_status_v1",
    t23: "ege_obs_t23_status_v1",
    theory: "ege_obs_theory_status_v1"
  };

  const cfg = window.APP_CONFIG || {};
  const apiUrl = (cfg.API_URL || "").trim();
  const requireToken = cfg.REQUIRE_TOKEN !== false;

  let currentToken = null;
  let saveTimer = null;

  function loadJSON(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function countDone(obj) {
    return Object.values(obj || {}).filter((v) => v === "done").length;
  }

  function collectProgress() {
    const data = {
      plans: loadJSON(STATUS_KEYS.plans),
      terms: loadJSON(STATUS_KEYS.terms),
      t23: loadJSON(STATUS_KEYS.t23),
      theory: loadJSON(STATUS_KEYS.theory)
    };
    const stats = {
      plans_done: countDone(data.plans),
      terms_done: countDone(data.terms),
      t23_done: countDone(data.t23),
      theory_done: countDone(data.theory)
    };
    return { data, stats };
  }

  function applyCloudProgress(cloudData) {
    if (!cloudData || typeof cloudData !== "object") return false;
    let changed = false;
    Object.keys(STATUS_KEYS).forEach((k) => {
      if (cloudData[k] && typeof cloudData[k] === "object") {
        const local = loadJSON(STATUS_KEYS[k]);
        const merged = Object.assign({}, local, cloudData[k]);
        if (JSON.stringify(merged) !== JSON.stringify(local)) {
          localStorage.setItem(STATUS_KEYS[k], JSON.stringify(merged));
          changed = true;
        }
      }
    });
    return changed;
  }

  function setSyncBadge(text, stateClass) {
    const badge = document.getElementById("auth-status-badge");
    if (!badge) return;
    badge.style.display = "inline-flex";
    badge.className = "auth-badge " + (stateClass || "");
    badge.innerHTML = `<span>${text}</span> <button class="auth-logout-btn" id="auth-logout-btn" title="Выйти">✕</button>`;
    const btn = document.getElementById("auth-logout-btn");
    if (btn) {
      btn.addEventListener("click", () => {
        localStorage.removeItem(TOKEN_KEY);
        window.location.reload();
      });
    }
  }

  function showGate(errorMsg) {
    const gate = document.getElementById("auth-gate");
    if (!gate) return;
    gate.style.display = "flex";
    const errEl = document.getElementById("auth-gate-error");
    if (errEl) {
      errEl.textContent = errorMsg || "";
      errEl.style.display = errorMsg ? "block" : "none";
    }
  }

  function hideGate() {
    const gate = document.getElementById("auth-gate");
    if (gate) gate.style.display = "none";
  }

  async function verifyAndLogin(token) {
    const clean = String(token || "").trim().toUpperCase();
    if (!clean) {
      showGate("Введите код доступа или перейдите по пригласительной ссылке.");
      return;
    }

    const errEl = document.getElementById("auth-gate-error");
    const submitBtn = document.getElementById("auth-gate-submit");
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Проверка...";
    }

    try {
      const resp = await fetch(`${apiUrl}?action=auth&token=${encodeURIComponent(clean)}`);
      const res = await resp.json();

      if (res && res.ok) {
        currentToken = clean;
        localStorage.setItem(TOKEN_KEY, clean);
        hideGate();
        setSyncBadge(`Код: ${clean}`, "synced");

        const changed = applyCloudProgress(res.progress);
        if (changed) {
          // Перезагружаем один раз, чтобы все тренажёры отрисовали подтянутый прогресс
          window.location.reload();
          return;
        }
      } else {
        localStorage.removeItem(TOKEN_KEY);
        showGate((res && res.error) || "Неверный или заблокированный код доступа.");
      }
    } catch (e) {
      showGate("Не удалось связаться с сервером проверки. Проверьте интернет.");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Войти";
      }
    }
  }

  async function saveToCloud() {
    if (!apiUrl || !currentToken) return;
    const { data, stats } = collectProgress();
    setSyncBadge(`Код: ${currentToken} · сохранение...`, "syncing");
    try {
      await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "save",
          token: currentToken,
          progress: data,
          stats: stats
        })
      });
      setSyncBadge(`Код: ${currentToken} · сохранено`, "synced");
    } catch {
      setSyncBadge(`Код: ${currentToken} · локально`, "offline");
    }
  }

  window.SyncManager = {
    scheduleSave: function () {
      if (!apiUrl || !currentToken) return;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(saveToCloud, 1500);
    }
  };

  function init() {
    if (!apiUrl) {
      // Режим без бэкенда — сайт работает свободно локально
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const urlToken = params.get("token");
    if (urlToken) {
      localStorage.setItem(TOKEN_KEY, urlToken.trim().toUpperCase());
      // Убираем токен из адресной строки для красоты
      const cleanUrl = window.location.origin + window.location.pathname;
      window.history.replaceState({}, document.title, cleanUrl);
    }

    const savedToken = localStorage.getItem(TOKEN_KEY);

    const form = document.getElementById("auth-gate-form");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const input = document.getElementById("auth-gate-input");
        verifyAndLogin(input ? input.value : "");
      });
    }

    if (savedToken) {
      verifyAndLogin(savedToken);
    } else if (requireToken) {
      showGate("");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
