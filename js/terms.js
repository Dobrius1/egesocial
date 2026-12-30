(function () {
  const STORAGE_KEY = "ege_obs_terms_status_v1";
  const allTerms = window.TERMS_DATA || [];

  let state = {
    block: "all",
    statusFilter: "all",
    onlyTop: false,
    search: "",
    mode: "cards", // "cards" | "list"
    order: allTerms.map((t) => t.id),
    currentIndex: 0,
    flipped: false,
    allExpanded: false,
    statuses: loadJSON(STORAGE_KEY, {})
  };

  const els = {
    statsText: document.getElementById("terms-stats-text"),
    progressBar: document.getElementById("terms-progress-bar"),
    blockFilters: document.getElementById("terms-block-filters"),
    searchInput: document.getElementById("terms-search"),
    statusFilter: document.getElementById("terms-status-filter"),
    topToggle: document.getElementById("terms-top-toggle"),
    shuffleBtn: document.getElementById("terms-shuffle-btn"),
    modeButtons: document.querySelectorAll("#section-terms .mode-btn"),
    cardsView: document.getElementById("terms-cards-view"),
    listView: document.getElementById("terms-list-view"),
    stage: document.getElementById("flashcard-stage"),
    controls: document.getElementById("flashcard-controls"),
    listCount: document.getElementById("terms-list-count"),
    listGrid: document.getElementById("terms-list-grid"),
    expandAllBtn: document.getElementById("terms-expand-all-btn")
  };

  if (!els.stage) return;

  const termsById = new Map(allTerms.map((t) => [t.id, t]));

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

  function setStatus(id, newStatus, autoNext) {
    if (newStatus === "todo") {
      delete state.statuses[id];
    } else {
      state.statuses[id] = newStatus;
    }
    saveJSON(STORAGE_KEY, state.statuses);
    updateProgress();

    if (state.mode === "cards" && autoNext) {
      const filtered = getFilteredTerms();
      if (filtered.length > 0) {
        if (state.currentIndex >= filtered.length) {
          state.currentIndex = 0;
        } else if (state.statusFilter === "all") {
          state.currentIndex = (state.currentIndex + 1) % filtered.length;
        }
      }
      state.flipped = false;
    }
    render();
  }

  function getFilteredTerms() {
    const q = state.search.trim().toLowerCase();
    return state.order
      .map((id) => termsById.get(id))
      .filter(Boolean)
      .filter((t) => {
        if (state.block !== "all" && t.block !== state.block) return false;
        if (state.statusFilter !== "all" && getStatus(t.id) !== state.statusFilter) return false;
        if (state.onlyTop && !t.isTop) return false;
        if (q) {
          const inTerm = t.term.toLowerCase().includes(q) || t.code.toLowerCase().includes(q);
          const inFeats = t.features.some((f) => f.toLowerCase().includes(q));
          if (!inTerm && !inFeats) return false;
        }
        return true;
      });
  }

  function updateProgress() {
    const total = allTerms.length;
    const done = allTerms.filter((t) => getStatus(t.id) === "done").length;
    const review = allTerms.filter((t) => getStatus(t.id) === "review").length;
    const pct = total ? Math.round((done / total) * 100) : 0;

    els.statsText.textContent = `Изучено: ${done} из ${total} (${pct}%)${review ? ` · На повторении: ${review}` : ""}`;
    els.progressBar.style.width = `${pct}%`;
  }

  function statusLabel(st) {
    if (st === "done") return "Знаю";
    if (st === "review") return "Повторить";
    return "Не изучено";
  }

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderCards(filtered) {
    if (!filtered.length) {
      els.stage.innerHTML = `<div class="empty-state">По выбранным фильтрам термины не найдены.</div>`;
      els.controls.innerHTML = "";
      return;
    }

    if (state.currentIndex >= filtered.length) state.currentIndex = 0;
    if (state.currentIndex < 0) state.currentIndex = filtered.length - 1;

    const item = filtered[state.currentIndex];
    const st = getStatus(item.id);

    const featuresHTML = item.features
      .map((f) => `<li>${escapeHTML(f)}</li>`)
      .join("");

    els.stage.innerHTML = `
      <div class="flashcard ${state.flipped ? "flipped" : ""}" id="active-flashcard" tabindex="0" role="button" aria-label="Перевернуть карточку">
        <div class="flashcard-face flashcard-front">
          <div class="flashcard-meta">
            <div class="flashcard-tags">
              <span class="block-tag">${escapeHTML(item.blockName)}</span>
              <span class="code-tag">${escapeHTML(item.code)}</span>
              ${item.isTop ? `<span class="top-tag">★ Топ ФИПИ / ЕГЭ</span>` : ""}
            </div>
            <span class="status-badge ${st}">${statusLabel(st)}</span>
          </div>

          <div class="flashcard-term-wrap">
            <h3 class="flashcard-term">${escapeHTML(item.term)}</h3>
            <p class="flashcard-hint">Вспомните минимум 3 признака и нажмите на карточку для проверки</p>
          </div>

          <div class="flashcard-meta" style="margin-bottom:0; justify-content:center;">
            <span class="flashcard-hint">Признаков в карточке: ${item.features.length}</span>
          </div>
        </div>

        <div class="flashcard-face flashcard-back">
          <div class="flashcard-meta">
            <div class="flashcard-tags">
              <span class="block-tag">${escapeHTML(item.blockName)}</span>
              <span class="code-tag">${escapeHTML(item.code)}</span>
              ${item.isTop ? `<span class="top-tag">★ Топ ФИПИ / ЕГЭ</span>` : ""}
            </div>
            <span class="status-badge ${st}">${statusLabel(st)}</span>
          </div>

          <div class="flashcard-back-title">${escapeHTML(item.term)}</div>
          <ul class="features-list">${featuresHTML}</ul>
          ${item.note ? `<div class="term-note">${escapeHTML(item.note)}</div>` : ""}
        </div>
      </div>
    `;

    els.controls.innerHTML = `
      <div class="fc-nav-row">
        <button class="btn btn-secondary" id="fc-prev-btn">← Назад</button>
        <span class="fc-counter">Карточка ${state.currentIndex + 1} из ${filtered.length}</span>
        <button class="btn btn-secondary" id="fc-next-btn">Вперёд →</button>
      </div>
      <div class="fc-grade-row">
        <button class="btn btn-success" id="fc-done-btn">Знаю ✓</button>
        <button class="btn btn-warning" id="fc-review-btn">Повторить ↻</button>
        <button class="btn btn-secondary" id="fc-flip-btn">${state.flipped ? "Показать термин" : "Показать признаки"}</button>
        ${st !== "todo" ? `<button class="btn btn-ghost" id="fc-reset-btn">Сбросить</button>` : ""}
      </div>
      <p class="fc-kbd-hint">Горячие клавиши: Пробел — перевернуть, ← и → — листать</p>
    `;

    document.getElementById("active-flashcard").addEventListener("click", () => {
      state.flipped = !state.flipped;
      document.getElementById("active-flashcard").classList.toggle("flipped", state.flipped);
      document.getElementById("fc-flip-btn").textContent = state.flipped ? "Показать термин" : "Показать признаки";
    });

    document.getElementById("fc-flip-btn").addEventListener("click", () => {
      state.flipped = !state.flipped;
      document.getElementById("active-flashcard").classList.toggle("flipped", state.flipped);
      document.getElementById("fc-flip-btn").textContent = state.flipped ? "Показать термин" : "Показать признаки";
    });

    document.getElementById("fc-prev-btn").addEventListener("click", () => {
      state.currentIndex = (state.currentIndex - 1 + filtered.length) % filtered.length;
      state.flipped = false;
      render();
    });

    document.getElementById("fc-next-btn").addEventListener("click", () => {
      state.currentIndex = (state.currentIndex + 1) % filtered.length;
      state.flipped = false;
      render();
    });

    document.getElementById("fc-done-btn").addEventListener("click", () => setStatus(item.id, "done", true));
    document.getElementById("fc-review-btn").addEventListener("click", () => setStatus(item.id, "review", true));

    const resetBtn = document.getElementById("fc-reset-btn");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => setStatus(item.id, "todo", false));
    }
  }

  function renderList(filtered) {
    els.listCount.textContent = `Найдено терминов: ${filtered.length}`;
    els.expandAllBtn.textContent = state.allExpanded ? "Свернуть все признаки" : "Раскрыть все признаки";

    if (!filtered.length) {
      els.listGrid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">По выбранным фильтрам термины не найдены.</div>`;
      return;
    }

    els.listGrid.innerHTML = filtered
      .map((item) => {
        const st = getStatus(item.id);
        const feats = item.features.map((f) => `<li>${escapeHTML(f)}</li>`).join("");
        return `
          <article class="term-card-item status-${st} ${state.allExpanded ? "open" : ""}" data-id="${item.id}">
            <div class="term-card-header">
              <div class="flashcard-tags">
                <span class="code-tag">${escapeHTML(item.code)}</span>
                ${item.isTop ? `<span class="top-tag">★ Топ ФИПИ</span>` : ""}
              </div>
              <span class="status-badge ${st}">${statusLabel(st)}</span>
            </div>
            <div class="term-card-title" data-action="toggle">${escapeHTML(item.term)}</div>
            <div class="term-card-body">
              <ul class="features-list">${feats}</ul>
              ${item.note ? `<div class="term-note">${escapeHTML(item.note)}</div>` : ""}
              <div class="term-card-actions">
                <button class="btn btn-success btn-sm" data-action="done">Знаю</button>
                <button class="btn btn-warning btn-sm" data-action="review">Повторить</button>
                ${st !== "todo" ? `<button class="btn btn-secondary btn-sm" data-action="todo">Сбросить</button>` : ""}
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function render() {
    const filtered = getFilteredTerms();
    if (state.mode === "cards") {
      els.cardsView.style.display = "block";
      els.listView.style.display = "none";
      renderCards(filtered);
    } else {
      els.cardsView.style.display = "none";
      els.listView.style.display = "block";
      renderList(filtered);
    }
  }

  // События фильтров
  els.blockFilters.addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    els.blockFilters.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
    btn.classList.add("active");
    state.block = btn.dataset.block;
    state.currentIndex = 0;
    state.flipped = false;
    render();
  });

  els.searchInput.addEventListener("input", (e) => {
    state.search = e.target.value;
    state.currentIndex = 0;
    state.flipped = false;
    render();
  });

  els.statusFilter.addEventListener("change", (e) => {
    state.statusFilter = e.target.value;
    state.currentIndex = 0;
    state.flipped = false;
    render();
  });

  els.topToggle.addEventListener("click", () => {
    state.onlyTop = !state.onlyTop;
    els.topToggle.classList.toggle("active", state.onlyTop);
    els.topToggle.setAttribute("aria-pressed", String(state.onlyTop));
    state.currentIndex = 0;
    state.flipped = false;
    render();
  });

  els.shuffleBtn.addEventListener("click", () => {
    for (let i = state.order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [state.order[i], state.order[j]] = [state.order[j], state.order[i]];
    }
    state.currentIndex = 0;
    state.flipped = false;
    render();
  });

  els.modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      els.modeButtons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.mode = btn.dataset.mode;
      render();
    });
  });

  els.expandAllBtn.addEventListener("click", () => {
    state.allExpanded = !state.allExpanded;
    render();
  });

  els.listGrid.addEventListener("click", (e) => {
    const card = e.target.closest(".term-card-item[data-id]");
    if (!card) return;
    const id = card.dataset.id;
    const actionEl = e.target.closest("[data-action]");
    if (!actionEl) {
      card.classList.toggle("open");
      return;
    }
    const action = actionEl.dataset.action;
    if (action === "toggle") {
      card.classList.toggle("open");
    } else if (action === "done" || action === "review" || action === "todo") {
      setStatus(id, action, false);
    }
  });

  // Горячие клавиши (только когда открыта секция терминов и фокус не в поле ввода)
  document.addEventListener("keydown", (e) => {
    const section = document.getElementById("section-terms");
    if (!section || !section.classList.contains("active") || state.mode !== "cards") return;
    if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) return;

    const filtered = getFilteredTerms();
    if (!filtered.length) return;

    if (e.code === "Space") {
      e.preventDefault();
      state.flipped = !state.flipped;
      const card = document.getElementById("active-flashcard");
      if (card) card.classList.toggle("flipped", state.flipped);
      const flipBtn = document.getElementById("fc-flip-btn");
      if (flipBtn) flipBtn.textContent = state.flipped ? "Показать термин" : "Показать признаки";
    } else if (e.code === "ArrowRight") {
      state.currentIndex = (state.currentIndex + 1) % filtered.length;
      state.flipped = false;
      render();
    } else if (e.code === "ArrowLeft") {
      state.currentIndex = (state.currentIndex - 1 + filtered.length) % filtered.length;
      state.flipped = false;
      render();
    }
  });

  updateProgress();
  render();
})();
