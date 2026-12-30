(function () {
  const STORAGE_STATUS_KEY = "ege_obs_theory_status_v1";
  const allTopics = window.THEORY_DATA || [];
  const allTerms = window.TERMS_DATA || [];

  let state = {
    block: "all",
    statusFilter: "all",
    search: "",
    activeId: allTopics.length ? allTopics[0].id : null,
    statuses: loadJSON(STORAGE_STATUS_KEY, {})
  };

  const els = {
    list: document.getElementById("theory-list"),
    count: document.getElementById("theory-count"),
    workspace: document.getElementById("theory-workspace"),
    statsText: document.getElementById("theory-stats-text"),
    progressBar: document.getElementById("theory-progress-bar"),
    blockFilters: document.getElementById("theory-block-filters"),
    searchInput: document.getElementById("theory-search"),
    statusFilter: document.getElementById("theory-status-filter")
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
      // ignore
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
    return allTopics.filter((t) => {
      if (state.block !== "all" && t.block !== state.block) return false;
      if (state.statusFilter !== "all" && getStatus(t.id) !== state.statusFilter) return false;
      if (q) {
        if (t.title.toLowerCase().includes(q)) return true;
        return t.slides.some((sl) => {
          if (sl.title && sl.title.toLowerCase().includes(q)) return true;
          if (sl.blocks && sl.blocks.some((bl) => bl.some((p) => p.text.toLowerCase().includes(q)))) return true;
          if (sl.tables && sl.tables.some((tb) => tb.some((row) => row.some((c) => c.toLowerCase().includes(q))))) return true;
          return false;
        });
      }
      return true;
    });
  }

  function updateProgress() {
    const total = allTopics.length;
    const done = allTopics.filter((t) => getStatus(t.id) === "done").length;
    const progress = allTopics.filter((t) => getStatus(t.id) === "review").length;
    const pct = total ? Math.round((done / total) * 100) : 0;

    els.statsText.textContent = `Выучено: ${done} из ${total} (${pct}%)${progress ? ` · В процессе: ${progress}` : ""}`;
    els.progressBar.style.width = `${pct}%`;
  }

  function statusLabel(st) {
    if (st === "done") return "Выучил";
    if (st === "review") return "В процессе";
    return "Не учил";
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
      els.list.innerHTML = `<li class="plan-item"><span class="plan-item-block">Темы в этом блоке ещё не загружены или не найдены</span></li>`;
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
            <span class="plan-item-block">${escapeHTML(t.blockName)} · ${t.slides.length} сл.</span>
          </li>
        `;
      })
      .join("");
  }

  function renderSlide(slide) {
    let bodyHTML = "";

    if (slide.blocks && slide.blocks.length) {
      slide.blocks.forEach((paras) => {
        if (paras.length === 1 && paras[0].level === 0) {
          bodyHTML += `<p class="theory-p">${escapeHTML(paras[0].text)}</p>`;
        } else {
          bodyHTML += `<ul class="theory-ul">`;
          paras.forEach((p) => {
            const cls = p.level > 0 ? "theory-li sub" : "theory-li";
            bodyHTML += `<li class="${cls}">${escapeHTML(p.text)}</li>`;
          });
          bodyHTML += `</ul>`;
        }
      });
    }

    if (slide.tables && slide.tables.length) {
      slide.tables.forEach((rows) => {
        if (!rows.length) return;
        const head = rows[0];
        const rest = rows.slice(1);
        bodyHTML += `<div class="theory-table-wrap"><table class="theory-table">`;
        bodyHTML += `<thead><tr>${head.map((c) => `<th>${escapeHTML(c)}</th>`).join("")}</tr></thead>`;
        if (rest.length) {
          bodyHTML += `<tbody>${rest
            .map((r) => `<tr>${r.map((c) => `<td>${escapeHTML(c)}</td>`).join("")}</tr>`)
            .join("")}</tbody>`;
        }
        bodyHTML += `</table></div>`;
      });
    }

    return `
      <div class="theory-slide-card">
        ${slide.title ? `<h4 class="theory-slide-title">${escapeHTML(slide.title)}</h4>` : ""}
        <div class="theory-slide-body">${bodyHTML}</div>
      </div>
    `;
  }

  function renderWorkspace() {
    const topic = allTopics.find((t) => t.id === state.activeId);
    if (!topic) {
      els.workspace.innerHTML = `<div class="empty-state">Выберите тему слева, чтобы открыть конспект.</div>`;
      return;
    }

    const st = getStatus(topic.id);
    const slidesHTML = topic.slides.map(renderSlide).join("");

    // Find related terms by codifier code
    const relatedTerms = allTerms.filter((t) => topic.codes && topic.codes.includes(t.code));
    const relatedTermsHTML = relatedTerms.length
      ? `
        <div class="theory-related-box">
          <h4>Термины №18 по этой теме (${relatedTerms.length})</h4>
          <div class="theory-related-chips">
            ${relatedTerms
              .map((t) => `<span class="related-chip" title="${escapeHTML(t.features.join("; "))}">${escapeHTML(t.term)}</span>`)
              .join("")}
          </div>
        </div>
      `
      : "";

    els.workspace.innerHTML = `
      <div class="topic-meta">
        <div class="flashcard-tags">
          <span class="block-tag">${escapeHTML(topic.blockName)}</span>
          <span class="code-tag">Кодификатор ${escapeHTML(topic.code)}</span>
        </div>
        <span class="status-badge ${st}">${statusLabel(st)}</span>
      </div>

      <h3 class="topic-title">${escapeHTML(topic.title)}</h3>

      <div class="theory-status-bar">
        <button class="btn btn-success btn-sm" id="theory-done-btn">Выучил ✓</button>
        <button class="btn btn-warning btn-sm" id="theory-review-btn">В процессе</button>
        ${st !== "todo" ? `<button class="btn btn-secondary btn-sm" id="theory-todo-btn">Сбросить</button>` : ""}
      </div>

      <div class="theory-slides-container">
        ${slidesHTML}
      </div>

      ${relatedTermsHTML}
    `;

    document.getElementById("theory-done-btn").addEventListener("click", () => setStatus(topic.id, "done"));
    document.getElementById("theory-review-btn").addEventListener("click", () => setStatus(topic.id, "review"));
    const resetBtn = document.getElementById("theory-todo-btn");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => setStatus(topic.id, "todo"));
    }
  }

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
    state.activeId = item.dataset.id;
    renderList();
    renderWorkspace();
    els.workspace.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  updateProgress();
  renderList();
  renderWorkspace();
})();
