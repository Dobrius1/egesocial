(function () {
  const STORAGE_STATUS_KEY = "ege_obs_plans_status_v1";
  const STORAGE_DRAFTS_KEY = "ege_obs_plans_drafts_v1";

  const plans = window.PLANS_DATA || [];

  let state = {
    block: "all",
    statusFilter: "all",
    search: "",
    activePlanId: plans.length ? plans[0].id : null,
    statuses: loadJSON(STORAGE_STATUS_KEY, {}),
    drafts: loadJSON(STORAGE_DRAFTS_KEY, {})
  };

  const els = {
    list: document.getElementById("plans-list"),
    count: document.getElementById("plans-count"),
    workspace: document.getElementById("plan-workspace"),
    statsText: document.getElementById("plans-stats-text"),
    progressBar: document.getElementById("plans-progress-bar"),
    blockFilters: document.getElementById("block-filters"),
    searchInput: document.getElementById("plan-search"),
    statusFilter: document.getElementById("status-filter"),
    randomBtn: document.getElementById("random-plan-btn")
  };

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      if (window.SyncManager && key.includes('_status_')) window.SyncManager.scheduleSave();
    } catch {
      // Игнорируем, если localStorage недоступен
    }
  }

  function getStatus(planId) {
    return state.statuses[planId] || "todo";
  }

  function setStatus(planId, newStatus) {
    if (newStatus === "todo") {
      delete state.statuses[planId];
    } else {
      state.statuses[planId] = newStatus;
    }
    saveJSON(STORAGE_STATUS_KEY, state.statuses);
    updateProgress();
    renderList();
    renderWorkspace();
  }

  function getFilteredPlans() {
    const query = state.search.trim().toLowerCase();
    return plans.filter((plan) => {
      const matchBlock = state.block === "all" || plan.block === state.block;
      const matchStatus = state.statusFilter === "all" || getStatus(plan.id) === state.statusFilter;
      const matchQuery = !query || plan.title.toLowerCase().includes(query);
      return matchBlock && matchStatus && matchQuery;
    });
  }

  function updateProgress() {
    const total = plans.length;
    const done = plans.filter((p) => getStatus(p.id) === "done").length;
    const review = plans.filter((p) => getStatus(p.id) === "review").length;
    const pct = total ? Math.round((done / total) * 100) : 0;

    els.statsText.textContent = `Освоено: ${done} из ${total} (${pct}%)${review ? ` · На повторении: ${review}` : ""}`;
    els.progressBar.style.width = `${pct}%`;
  }

  function renderList() {
    const filtered = getFilteredPlans();
    els.count.textContent = filtered.length;

    if (!filtered.length) {
      els.list.innerHTML = `<li class="plan-item"><span class="plan-item-block">Темы не найдены</span></li>`;
      return;
    }

    els.list.innerHTML = filtered
      .map((plan) => {
        const st = getStatus(plan.id);
        const isActive = plan.id === state.activePlanId ? "active" : "";
        return `
          <li class="plan-item ${isActive}" data-id="${plan.id}">
            <div class="plan-item-top">
              <span class="plan-item-title">${escapeHTML(plan.title)}</span>
              <span class="status-dot ${st}" title="${statusLabel(st)}"></span>
            </div>
            <span class="plan-item-block">${escapeHTML(plan.blockName)}</span>
          </li>
        `;
      })
      .join("");
  }

  function renderWorkspace() {
    const plan = plans.find((p) => p.id === state.activePlanId);
    if (!plan) {
      els.workspace.innerHTML = `<div class="empty-state">Выберите тему слева, чтобы начать тренировку.</div>`;
      return;
    }

    const st = getStatus(plan.id);
    const draft = state.drafts[plan.id] || "";
    const mandatoryCount = plan.points.filter((pt) => pt.mandatory).length;

    const refPointsHTML = plan.points
      .map((pt, idx) => {
        const subs = pt.subpoints && pt.subpoints.length
          ? `<ul class="ref-subpoints">${pt.subpoints
              .map((sub, sIdx) => `<li>${String.fromCharCode(1072 + sIdx)}) ${escapeHTML(sub)}</li>`)
              .join("")}</ul>`
          : "";
        return `
          <div class="ref-point ${pt.mandatory ? "mandatory" : ""}">
            <div class="ref-point-title">
              <span>${idx + 1}. ${escapeHTML(pt.title)}</span>
              ${pt.mandatory ? `<span class="mandatory-tag">Обязательный пункт</span>` : ""}
            </div>
            ${subs}
          </div>
        `;
      })
      .join("");

    els.workspace.innerHTML = `
      <div class="topic-meta">
        <span class="block-tag">${escapeHTML(plan.blockName)}</span>
        <span class="status-badge ${st}">${statusLabel(st)}</span>
      </div>

      <h3 class="topic-title">${escapeHTML(plan.title)}</h3>
      <p class="task-prompt">
        Составьте сложный план (не менее 3 пунктов, из них не менее 3 детализированы в подпунктах).
        В этой теме ключевых обязательных пунктов: <strong>${mandatoryCount}</strong>.
      </p>

      <textarea id="plan-input" class="plan-textarea" placeholder="1. Понятие...&#10;2. Признаки:&#10;   а) ...&#10;   б) ...&#10;   в) ...">${escapeHTML(draft)}</textarea>

      <div class="action-row">
        <button class="btn btn-primary" id="toggle-review-btn">Проверить по ключам ФИПИ</button>
        <button class="btn btn-ghost" id="clear-draft-btn">Очистить поле</button>
      </div>

      <div class="review-box" id="review-box">
        <div class="review-heading">
          <span>Эталонный план (ключи ФИПИ)</span>
        </div>

        <div class="reference-plan">${refPointsHTML}</div>

        ${plan.tip ? `<div class="fipi-tip"><strong>На что обратить внимание:</strong> ${escapeHTML(plan.tip)}</div>` : ""}

        <div class="checklist-box">
          <h4>Самопроверка по критериям ЕГЭ (макс. 4 балла)</h4>
          <label class="check-item">
            <input type="checkbox">
            <span><strong>К1:</strong> В плане есть не менее 3 пунктов, непосредственно раскрывающих тему.</span>
          </label>
          <label class="check-item">
            <input type="checkbox">
            <span><strong>К1:</strong> Есть минимум 3 детализированных пункта, включая не менее 2 обязательных из ключей.</span>
          </label>
          <label class="check-item">
            <input type="checkbox">
            <span><strong>К1:</strong> В каждом детализированном пункте минимум 3 подпункта (кроме случаев, где по науке возможно только 2).</span>
          </label>
          <label class="check-item">
            <input type="checkbox">
            <span><strong>К2 (+1 балл):</strong> Нет фактических ошибок и некорректных формулировок.</span>
          </label>
        </div>

        <div class="self-grade-row">
          <button class="btn btn-success" id="mark-done-btn">Освоено (4/4)</button>
          <button class="btn btn-warning" id="mark-review-btn">На повторение</button>
          ${st !== "todo" ? `<button class="btn btn-secondary" id="mark-todo-btn">Сбросить статус</button>` : ""}
        </div>
      </div>
    `;

    bindWorkspaceEvents(plan.id);
  }

  function bindWorkspaceEvents(planId) {
    const textarea = document.getElementById("plan-input");
    const reviewBox = document.getElementById("review-box");
    const toggleBtn = document.getElementById("toggle-review-btn");
    const clearBtn = document.getElementById("clear-draft-btn");

    textarea.addEventListener("input", () => {
      state.drafts[planId] = textarea.value;
      saveJSON(STORAGE_DRAFTS_KEY, state.drafts);
    });

    toggleBtn.addEventListener("click", () => {
      const isVisible = reviewBox.classList.toggle("visible");
      toggleBtn.textContent = isVisible ? "Скрыть эталон" : "Проверить по ключам ФИПИ";
    });

    clearBtn.addEventListener("click", () => {
      textarea.value = "";
      delete state.drafts[planId];
      saveJSON(STORAGE_DRAFTS_KEY, state.drafts);
    });

    document.getElementById("mark-done-btn").addEventListener("click", () => setStatus(planId, "done"));
    document.getElementById("mark-review-btn").addEventListener("click", () => setStatus(planId, "review"));

    const resetBtn = document.getElementById("mark-todo-btn");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => setStatus(planId, "todo"));
    }
  }

  function statusLabel(st) {
    if (st === "done") return "Освоено";
    if (st === "review") return "Повторить";
    return "Не решено";
  }

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // События фильтров
  els.blockFilters.addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    els.blockFilters.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
    btn.classList.add("active");
    state.block = btn.dataset.block;
    renderList();
  });

  els.searchInput.addEventListener("input", (e) => {
    state.search = e.target.value;
    renderList();
  });

  els.statusFilter.addEventListener("change", (e) => {
    state.statusFilter = e.target.value;
    renderList();
  });

  els.list.addEventListener("click", (e) => {
    const item = e.target.closest(".plan-item[data-id]");
    if (!item) return;
    state.activePlanId = item.dataset.id;
    renderList();
    renderWorkspace();
  });

  els.randomBtn.addEventListener("click", () => {
    const filtered = getFilteredPlans();
    if (!filtered.length) return;
    const pool = filtered.length > 1
      ? filtered.filter((p) => p.id !== state.activePlanId)
      : filtered;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    state.activePlanId = pick.id;
    renderList();
    renderWorkspace();
  });

  // Первый рендер
  updateProgress();
  renderList();
  renderWorkspace();
})();
