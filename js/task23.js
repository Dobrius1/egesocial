(function () {
  const STORAGE_STATUS_KEY = "ege_obs_t23_status_v1";
  const STORAGE_DRAFTS_KEY = "ege_obs_t23_drafts_v1";

  const tasks = window.TASK23_DATA || [];

  let state = {
    category: "all",
    statusFilter: "all",
    search: "",
    activeId: tasks.length ? tasks[0].id : null,
    statuses: loadJSON(STORAGE_STATUS_KEY, {}),
    drafts: loadJSON(STORAGE_DRAFTS_KEY, {})
  };

  const els = {
    list: document.getElementById("t23-list"),
    count: document.getElementById("t23-count"),
    workspace: document.getElementById("t23-workspace"),
    statsText: document.getElementById("t23-stats-text"),
    progressBar: document.getElementById("t23-progress-bar"),
    catFilters: document.getElementById("t23-cat-filters"),
    searchInput: document.getElementById("t23-search"),
    statusFilter: document.getElementById("t23-status-filter"),
    randomBtn: document.getElementById("t23-random-btn")
  };

  if (!els.workspace) return;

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
      // Игнорируем
    }
  }

  function getStatus(id) {
    return state.statuses[id] || "todo";
  }

  function setStatus(id, newStatus) {
    if (newStatus === "todo") {
      delete state.statuses[id];
    } else {
      state.statuses[id] = newStatus;
    }
    saveJSON(STORAGE_STATUS_KEY, state.statuses);
    updateProgress();
    renderList();
    renderWorkspace();
  }

  function getFiltered() {
    const q = state.search.trim().toLowerCase();
    return tasks.filter((t) => {
      const matchCat = state.category === "all" || t.category === state.category;
      const matchSt = state.statusFilter === "all" || getStatus(t.id) === state.statusFilter;
      const matchQ = !q || t.title.toLowerCase().includes(q) || t.prompt.toLowerCase().includes(q);
      return matchCat && matchSt && matchQ;
    });
  }

  function updateProgress() {
    const total = tasks.length;
    const done = tasks.filter((t) => getStatus(t.id) === "done").length;
    const review = tasks.filter((t) => getStatus(t.id) === "review").length;
    const pct = total ? Math.round((done / total) * 100) : 0;

    els.statsText.textContent = `Освоено: ${done} из ${total} (${pct}%)${review ? ` · На повторении: ${review}` : ""}`;
    els.progressBar.style.width = `${pct}%`;
  }

  function statusLabel(st) {
    if (st === "done") return "Освоено (3/3)";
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

  function renderList() {
    const filtered = getFiltered();
    els.count.textContent = filtered.length;

    if (!filtered.length) {
      els.list.innerHTML = `<li class="plan-item"><span class="plan-item-block">Задания не найдены</span></li>`;
      return;
    }

    els.list.innerHTML = filtered
      .map((t) => {
        const st = getStatus(t.id);
        const isActive = t.id === state.activeId ? "active" : "";
        return `
          <li class="plan-item ${isActive}" data-id="${t.id}">
            <div class="plan-item-top">
              <span class="plan-item-title">${escapeHTML(t.title)}</span>
              <span class="status-dot ${st}" title="${statusLabel(st)}"></span>
            </div>
            <span class="plan-item-block">${escapeHTML(t.categoryName)}</span>
          </li>
        `;
      })
      .join("");
  }

  function renderWorkspace() {
    const item = tasks.find((t) => t.id === state.activeId);
    if (!item) {
      els.workspace.innerHTML = `<div class="empty-state">Выберите задание слева, чтобы начать тренировку.</div>`;
      return;
    }

    const st = getStatus(item.id);
    const draft = state.drafts[item.id] || ["", "", ""];

    const answersHTML = item.answers
      .map((ans, i) => `
        <div class="ref-point mandatory">
          <div class="ref-point-title">
            <span>Подтверждение ${i + 1}</span>
          </div>
          <p class="t23-answer-text">${escapeHTML(ans)}</p>
        </div>
      `)
      .join("");

    els.workspace.innerHTML = `
      <div class="topic-meta">
        <span class="block-tag">${escapeHTML(item.categoryName)}</span>
        <span class="status-badge ${st}">${statusLabel(st)}</span>
      </div>

      <h3 class="topic-title">${escapeHTML(item.title)}</h3>
      <p class="task-prompt">${escapeHTML(item.prompt)}</p>

      <div class="t23-inputs">
        <label class="t23-input-group">
          <span>Подтверждение 1</span>
          <textarea class="t23-textarea" data-idx="0" placeholder="В Конституции РФ закреплено, что...">${escapeHTML(draft[0] || "")}</textarea>
        </label>
        <label class="t23-input-group">
          <span>Подтверждение 2</span>
          <textarea class="t23-textarea" data-idx="1" placeholder="Согласно Конституции РФ...">${escapeHTML(draft[1] || "")}</textarea>
        </label>
        <label class="t23-input-group">
          <span>Подтверждение 3</span>
          <textarea class="t23-textarea" data-idx="2" placeholder="Конституция РФ гарантирует...">${escapeHTML(draft[2] || "")}</textarea>
        </label>
      </div>

      <div class="action-row">
        <button class="btn btn-primary" id="t23-toggle-review-btn">Проверить по Конституции РФ</button>
        <button class="btn btn-ghost" id="t23-clear-btn">Очистить поля</button>
      </div>

      <div class="review-box" id="t23-review-box">
        <div class="review-heading">
          <span>Эталонные подтверждения (Конституция РФ)</span>
          <span class="t23-article-note">Номера статей даны для ориентира — на ЕГЭ их писать не обязательно</span>
        </div>

        <div class="reference-plan">${answersHTML}</div>

        ${item.tip ? `<div class="fipi-tip"><strong>Совет эксперта:</strong> ${escapeHTML(item.tip)}</div>` : ""}

        <div class="checklist-box">
          <h4>Самопроверка по критериям ЕГЭ (макс. 3 балла)</h4>
          <label class="check-item">
            <input type="checkbox">
            <span>Приведено <strong>3 отдельных развёрнутых подтверждения</strong> (по 1 баллу за каждое).</span>
          </label>
          <label class="check-item">
            <input type="checkbox">
            <span>Каждое подтверждение опирается именно на положения <strong>Конституции РФ</strong> (а не на общие рассуждения).</span>
          </label>
          <label class="check-item">
            <input type="checkbox">
            <span>Нет фактических ошибок и неверных ссылок на номера статей.</span>
          </label>
        </div>

        <div class="self-grade-row">
          <button class="btn btn-success" id="t23-done-btn">Освоено (3/3)</button>
          <button class="btn btn-warning" id="t23-review-btn">На повторение</button>
          ${st !== "todo" ? `<button class="btn btn-secondary" id="t23-todo-btn">Сбросить статус</button>` : ""}
        </div>
      </div>
    `;

    bindWorkspaceEvents(item.id);
  }

  function bindWorkspaceEvents(id) {
    const textareas = els.workspace.querySelectorAll(".t23-textarea");
    const reviewBox = document.getElementById("t23-review-box");
    const toggleBtn = document.getElementById("t23-toggle-review-btn");
    const clearBtn = document.getElementById("t23-clear-btn");

    textareas.forEach((ta) => {
      ta.addEventListener("input", () => {
        const cur = state.drafts[id] || ["", "", ""];
        cur[Number(ta.dataset.idx)] = ta.value;
        state.drafts[id] = cur;
        saveJSON(STORAGE_DRAFTS_KEY, state.drafts);
      });
    });

    toggleBtn.addEventListener("click", () => {
      const isVisible = reviewBox.classList.toggle("visible");
      toggleBtn.textContent = isVisible ? "Скрыть эталон" : "Проверить по Конституции РФ";
    });

    clearBtn.addEventListener("click", () => {
      textareas.forEach((ta) => (ta.value = ""));
      delete state.drafts[id];
      saveJSON(STORAGE_DRAFTS_KEY, state.drafts);
    });

    document.getElementById("t23-done-btn").addEventListener("click", () => setStatus(id, "done"));
    document.getElementById("t23-review-btn").addEventListener("click", () => setStatus(id, "review"));

    const resetBtn = document.getElementById("t23-todo-btn");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => setStatus(id, "todo"));
    }
  }

  els.catFilters.addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    els.catFilters.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
    btn.classList.add("active");
    state.category = btn.dataset.cat;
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
    state.activeId = item.dataset.id;
    renderList();
    renderWorkspace();
  });

  els.randomBtn.addEventListener("click", () => {
    const filtered = getFiltered();
    if (!filtered.length) return;
    const pool = filtered.length > 1 ? filtered.filter((t) => t.id !== state.activeId) : filtered;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    state.activeId = pick.id;
    renderList();
    renderWorkspace();
  });

  updateProgress();
  renderList();
  renderWorkspace();
})();
