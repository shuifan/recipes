(() => {
  const DATA = window.RECIPE_DATA;
  if (!DATA || !Array.isArray(DATA.recipes)) return;

  const STORAGE_KEYS = {
    plan: "kitchen_recipes_plan_v1",
    largeFont: "kitchen_recipes_large_font_v1",
    wakeLockWanted: "kitchen_recipes_wakelock_v1",
    checkedSteps: "kitchen_recipes_steps_v1",
    checkedIngs: "kitchen_recipes_ings_v1",
  };

  const QUICK_KEYWORDS = ["豆腐", "鸡蛋", "毛豆", "鸡翅", "五花肉", "虾", "土豆", "茄子", "电饭煲", "空气炸锅"];

  const recipeById = new Map(DATA.recipes.map((r) => [r.id, r]));

  const state = {
    group: "all",
    query: "",
    plan: loadSet(STORAGE_KEYS.plan),
    largeFont: localStorage.getItem(STORAGE_KEYS.largeFont) === "1",
    activeRecipeId: null,
    planTab: "dishes",
    comboMode: "1m1v",
    randomPicks: [],
    checkedSteps: loadMap(STORAGE_KEYS.checkedSteps),
    checkedIngs: loadMap(STORAGE_KEYS.checkedIngs),
    wakeLockWanted: localStorage.getItem(STORAGE_KEYS.wakeLockWanted) !== "0",
    wakeLock: null,
    wakeLockPendingGesture: false,
    toastTimer: null,
  };

  // Elements
  const elSubtitle = document.getElementById("site-subtitle");
  const elFooterText = document.getElementById("site-footer-text");
  const elSearch = document.getElementById("search-input");
  const elSearchClear = document.getElementById("search-clear");
  const elQuickTags = document.getElementById("quick-tags");
  const elGroupTabs = document.getElementById("group-tabs");
  const elResultMeta = document.getElementById("result-meta");
  const elSections = document.getElementById("recipe-sections");
  const elEmpty = document.getElementById("empty-state");
  const elBtnResetFilter = document.getElementById("btn-reset-filter");
  const elBtnFont = document.getElementById("btn-font");
  const elFontLabel = document.getElementById("font-label");
  const elBtnRandom = document.getElementById("btn-random");
  const elBtnWakeLockMain = document.getElementById("btn-wakelock-main");

  const elPlanBar = document.getElementById("plan-bar");
  const elPlanBarCount = document.getElementById("plan-bar-count");
  const elPlanBarPreview = document.getElementById("plan-bar-preview");
  const elBtnOpenPlan = document.getElementById("btn-open-plan");

  const elDetailOverlay = document.getElementById("detail-overlay");
  const elBtnDetailBack = document.getElementById("btn-detail-back");
  const elBtnWakeLock = document.getElementById("btn-wakelock");
  const elBtnDetailPlan = document.getElementById("btn-detail-plan");
  const elDetailPlanLabel = document.getElementById("detail-plan-label");
  const elDetailCategory = document.getElementById("detail-category");
  const elDetailSource = document.getElementById("detail-source");
  const elDetailTitle = document.getElementById("detail-title");
  const elDetailVariant = document.getElementById("detail-variant");
  const elDetailIngredients = document.getElementById("detail-ingredients");
  const elDetailSteps = document.getElementById("detail-steps");
  const elBtnResetSteps = document.getElementById("btn-reset-steps");
  const elDetailNotesSection = document.getElementById("detail-notes-section");
  const elDetailNotes = document.getElementById("detail-notes");
  const elDetailLinkWrap = document.getElementById("detail-link-wrap");
  const elBtnPrev = document.getElementById("btn-prev-recipe");
  const elBtnNext = document.getElementById("btn-next-recipe");

  const elPlanModal = document.getElementById("plan-modal");
  const elPlanModalSubtitle = document.getElementById("plan-modal-subtitle");
  const elPlanSheetBody = document.getElementById("plan-sheet-body");
  const elBtnClosePlan = document.getElementById("btn-close-plan");
  const elBtnCopyPlan = document.getElementById("btn-copy-plan");
  const elBtnClearPlan = document.getElementById("btn-clear-plan");

  const elRandomModal = document.getElementById("random-modal");
  const elBtnCloseRandom = document.getElementById("btn-close-random");
  const elComboOptions = document.getElementById("combo-options");
  const elRandomResults = document.getElementById("random-results");
  const elBtnReroll = document.getElementById("btn-reroll");
  const elBtnAddRandom = document.getElementById("btn-add-random");

  const elToast = document.getElementById("toast");

  function loadSet(key) {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "[]");
      return new Set(Array.isArray(raw) ? raw.filter((id) => recipeById.has(id)) : []);
    } catch {
      return new Set();
    }
  }

  function saveSet(key, set) {
    try {
      localStorage.setItem(key, JSON.stringify([...set]));
    } catch {}
  }

  function loadMap(key) {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "{}");
      return raw && typeof raw === "object" ? raw : {};
    } catch {
      return {};
    }
  }

  function saveMap(key, obj) {
    try {
      localStorage.setItem(key, JSON.stringify(obj));
    } catch {}
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function splitTitleVariant(name) {
    const idx = name.indexOf("（");
    if (idx > 0 && name.endsWith("）")) {
      return {
        main: name.slice(0, idx),
        variant: name.slice(idx + 1, -1),
      };
    }
    return { main: name, variant: "" };
  }

  function highlightQuery(text, query) {
    const safe = escapeHtml(text);
    const trimmed = query.trim();
    if (!trimmed) return safe;
    const tokens = trimmed.split(/\s+/).filter(Boolean).map(escapeRegExp);
    if (!tokens.length) return safe;
    const re = new RegExp(`(${tokens.join("|")})`, "gi");
    return safe.replace(re, '<mark class="hl">$1</mark>');
  }

  function highlightCookTerms(text) {
    const safe = escapeHtml(text);
    const pattern =
      /(中大火|中小火|最小火|大火|中火|小火|关火|\d+(?:\.\d+)?(?:\s*[～~\-]\s*\d+(?:\.\d+)?)?\s*(?:°C|℃)|(?:约\s*)?(?:\d+(?:\.\d+)?(?:\s*[～~\-]\s*\d+(?:\.\d+)?)?|半|一|两)\s*(?:分钟|小时|秒|天|晚|夜|周|勺|茶勺|大勺|小勺|碗|克|公斤|斤|厘米|个|只|根|片|瓣|颗|把|头|棵|块|包|袋)|(?:至少|每隔?)\s*\d+\s*(?:分钟|小时)|一晚|一夜|半小时|半分钟|半勺|小半勺|小半碗|半碗|一小把)/g;
    return safe.replace(pattern, '<span class="cook-hl">$1</span>');
  }

  function highlightQty(text) {
    const safe = escapeHtml(text);
    const pattern =
      /(\d+(?:\.\d+)?(?:\s*[～~\-\/]\s*\d+(?:\.\d+)?)?\s*(?:克|公斤|斤|勺|大勺|小勺|茶勺|碗|个|只|根|片|瓣|颗|把|头|棵|块|包|袋|节|小把|小节|拇指长|掌长)|(?:约\s*)?\d+(?:\.\d+)?\s*(?:个|克|公斤)|小半勺|小半碗|半勺|半碗|半根|半掌长|一小把|各\s*1\s*(?:勺|小勺|小把))/g;
    return safe.replace(pattern, '<span class="qty-hl">$1</span>');
  }

  function showToast(msg) {
    elToast.textContent = msg;
    elToast.hidden = false;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      elToast.hidden = true;
    }, 2000);
  }

  function getFilteredRecipes() {
    const q = state.query.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    return DATA.recipes.filter((r) => {
      if (state.group !== "all" && r.group !== state.group) return false;
      if (!tokens.length) return true;
      const haystack = `${r.name} ${r.category} ${r.ingredients} ${r.steps.join(" ")} ${(r.notes || []).join(" ")}`.toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });
  }

  function renderQuickTags() {
    const q = state.query.trim();
    elQuickTags.innerHTML =
      '<span class="quick-tag-label">快搜:</span>' +
      QUICK_KEYWORDS.map((kw) => {
        const active = q === kw ? " active" : "";
        return `<button type="button" class="quick-tag${active}" data-kw="${escapeHtml(kw)}">${escapeHtml(kw)}</button>`;
      }).join("");
  }

  function renderGroupTabs() {
    const total = DATA.recipes.length;
    const tabs = [
      `<button type="button" class="group-tab${state.group === "all" ? " active" : ""}" data-group="all">全部 <span class="tab-count">${total}</span></button>`,
      ...DATA.groups.map((g) => {
        const active = state.group === g.id ? " active" : "";
        return `<button type="button" class="group-tab${active}" data-group="${g.id}">${escapeHtml(g.name)} <span class="tab-count">${g.count}</span></button>`;
      }),
    ];
    elGroupTabs.innerHTML = tabs.join("");
  }

  function renderRecipeList() {
    const filtered = getFilteredRecipes();
    const q = state.query.trim();

    if (q) {
      elResultMeta.hidden = false;
      elResultMeta.innerHTML = `<span>找到 <strong>${filtered.length}</strong> 道与「${escapeHtml(q)}」相关的菜</span><button type="button" class="text-btn" id="btn-inline-clear">清空</button>`;
      const inlineClear = document.getElementById("btn-inline-clear");
      if (inlineClear) {
        inlineClear.addEventListener("click", () => {
          state.query = "";
          elSearch.value = "";
          elSearchClear.hidden = true;
          renderAll();
        });
      }
    } else {
      elResultMeta.hidden = true;
    }

    if (!filtered.length) {
      elSections.innerHTML = "";
      elEmpty.hidden = false;
      return;
    }

    elEmpty.hidden = true;

    const groupsToShow =
      state.group === "all"
        ? DATA.groups
        : DATA.groups.filter((g) => g.id === state.group);

    const htmlParts = [];
    for (const g of groupsToShow) {
      const items = filtered.filter((r) => r.group === g.id);
      if (!items.length) continue;

      const rowsHtml = items
        .map((r) => {
          const { main, variant } = splitTitleVariant(r.name);
          const picked = state.plan.has(r.id);
          const previewText = r.ingredients.replace(/\n+/g, " ");
          return `
            <div class="recipe-row">
              <button type="button" class="recipe-row-main" data-open="${r.id}">
                <div class="recipe-row-top">
                  <span class="recipe-name">${highlightQuery(main, q)}</span>
                  ${variant ? `<span class="recipe-variant-badge">${highlightQuery(variant, q)}</span>` : ""}
                </div>
                <div class="recipe-preview">${highlightQuery(previewText, q)}</div>
              </button>
              <button
                type="button"
                class="recipe-pick-btn${picked ? " picked" : ""}"
                data-pick="${r.id}"
                aria-label="${picked ? "移出今日菜单" : "加入今日菜单"}：${escapeHtml(r.name)}"
                title="${picked ? "已加入今日菜单" : "加入今日菜单"}"
              >${picked ? "✓" : "+"}</button>
            </div>
          `;
        })
        .join("");

      htmlParts.push(`
        <section class="group-block" data-group-section="${g.id}">
          <div class="group-header">
            <h2 class="group-name">${escapeHtml(g.name)}</h2>
            <span class="group-count">${items.length} 道</span>
          </div>
          <div class="recipe-grid">${rowsHtml}</div>
        </section>
      `);
    }

    elSections.innerHTML = htmlParts.join("");
  }

  function renderPlanBar() {
    const count = state.plan.size;
    if (count === 0) {
      elPlanBar.hidden = true;
      return;
    }
    elPlanBar.hidden = false;
    elPlanBarCount.textContent = String(count);
    const names = [...state.plan]
      .map((id) => recipeById.get(id)?.name)
      .filter(Boolean)
      .map((n) => splitTitleVariant(n).main);
    elPlanBarPreview.textContent = names.join(" · ");
  }

  function renderFontState() {
    document.body.classList.toggle("large-font", state.largeFont);
    elBtnFont.classList.toggle("active", state.largeFont);
    elFontLabel.textContent = state.largeFont ? "标准字" : "大字";
  }

  function renderAll() {
    elSubtitle.textContent = `${DATA.recipes.length} 道菜 · ${DATA.groups.length} 个分组`;
    if (elFooterText) {
      elFooterText.textContent = `小红书收藏家常菜谱整理 · 共 ${DATA.recipes.length} 道 · 原帖链接已清理个人参数`;
    }
    renderQuickTags();
    renderGroupTabs();
    renderRecipeList();
    renderPlanBar();
    renderFontState();
  }

  // Ingredients interactive rendering (preserves exact prose while allowing item tap-off)
  function renderIngredientsInteractive(recipe) {
    const checkedSet = new Set(state.checkedIngs[recipe.id] || []);
    const lines = recipe.ingredients.split("\n");
    let itemCounter = 0;

    const html = lines
      .map((line) => {
        const parts = line.split("、");
        const inner = parts
          .map((part, i) => {
            const key = String(itemCounter++);
            const cls = checkedSet.has(key) ? "ing-item checked" : "ing-item";
            const sep = i < parts.length - 1 ? "、" : "";
            return `<span class="${cls}" data-ing-idx="${key}">${highlightQty(part)}</span>${sep}`;
          })
          .join("");
        return `<div class="ingredient-line">${inner}</div>`;
      })
      .join("");

    elDetailIngredients.innerHTML = html;
  }

  function renderStepsInteractive(recipe) {
    const doneSet = new Set(state.checkedSteps[recipe.id] || []);
    elBtnResetSteps.hidden = doneSet.size === 0;

    elDetailSteps.innerHTML = recipe.steps
      .map((step, idx) => {
        const isDone = doneSet.has(idx);
        return `
          <li class="step-item${isDone ? " done" : ""}" data-step-idx="${idx}">
            <span class="step-num">${isDone ? "✓" : idx + 1}</span>
            <p class="step-text">${highlightCookTerms(step)}</p>
          </li>
        `;
      })
      .join("");
  }

  function openRecipe(id, pushHash = true) {
    const recipe = recipeById.get(id);
    if (!recipe) return;
    state.activeRecipeId = id;

    const { main, variant } = splitTitleVariant(recipe.name);
    elDetailCategory.textContent = recipe.category;
    elDetailSource.textContent = `来源：${recipe.source}`;
    elDetailTitle.textContent = main;
    if (variant) {
      elDetailVariant.textContent = `（${variant}）`;
      elDetailVariant.hidden = false;
    } else {
      elDetailVariant.hidden = true;
    }

    renderIngredientsInteractive(recipe);
    renderStepsInteractive(recipe);

    if (recipe.notes && recipe.notes.length) {
      elDetailNotesSection.hidden = false;
      elDetailNotes.innerHTML = recipe.notes.map((n) => `<li>${highlightCookTerms(n)}</li>`).join("");
    } else {
      elDetailNotesSection.hidden = true;
      elDetailNotes.innerHTML = "";
    }

    if (recipe.url) {
      const linkLabel = recipe.url.includes("bilibili.com")
        ? "查看 B 站原视频 ↗"
        : "查看小红书原帖 ↗";
      elDetailLinkWrap.innerHTML = `
        <a class="xhs-link" href="${escapeHtml(recipe.url)}" target="_blank" rel="noopener noreferrer">
          ${linkLabel}
        </a>
      `;
    } else {
      elDetailLinkWrap.innerHTML = `<span class="no-link-note">用户自整理配方（无原帖链接）</span>`;
    }

    updateDetailPlanBtn();
    updateDetailPager();

    elDetailOverlay.hidden = false;
    elDetailOverlay.scrollTop = 0;
    document.body.classList.add("modal-open");

    if (pushHash && location.hash !== `#recipe/${id}`) {
      history.pushState({ recipeId: id }, "", `#recipe/${id}`);
    }
  }

  function closeRecipe(fromPopState = false) {
    if (!state.activeRecipeId) return;
    state.activeRecipeId = null;
    elDetailOverlay.hidden = true;
    if (elPlanModal.hidden && elRandomModal.hidden) {
      document.body.classList.remove("modal-open");
    }
    if (!fromPopState && location.hash.startsWith("#recipe/")) {
      history.replaceState(null, "", location.pathname + location.search);
    }
  }

  function updateDetailPlanBtn() {
    if (!state.activeRecipeId) return;
    const picked = state.plan.has(state.activeRecipeId);
    elBtnDetailPlan.classList.toggle("picked", picked);
    elDetailPlanLabel.textContent = picked ? "✓ 已在菜单" : "+ 今日菜单";
  }

  function updateDetailPager() {
    const list = getFilteredRecipes();
    const pool = list.some((r) => r.id === state.activeRecipeId) ? list : DATA.recipes;
    const idx = pool.findIndex((r) => r.id === state.activeRecipeId);
    const prev = idx > 0 ? pool[idx - 1] : null;
    const next = idx >= 0 && idx < pool.length - 1 ? pool[idx + 1] : null;

    elBtnPrev.disabled = !prev;
    elBtnPrev.textContent = prev ? `← ${splitTitleVariant(prev.name).main}` : "← 已是第一道";
    elBtnPrev.dataset.targetId = prev ? prev.id : "";

    elBtnNext.disabled = !next;
    elBtnNext.textContent = next ? `${splitTitleVariant(next.name).main} →` : "已是最后一道 →";
    elBtnNext.dataset.targetId = next ? next.id : "";
  }

  function togglePlan(id) {
    const recipe = recipeById.get(id);
    if (!recipe) return;
    if (state.plan.has(id)) {
      state.plan.delete(id);
      showToast(`已移出「${splitTitleVariant(recipe.name).main}」`);
    } else {
      state.plan.add(id);
      showToast(`已加入今日菜单：${splitTitleVariant(recipe.name).main}`);
    }
    saveSet(STORAGE_KEYS.plan, state.plan);
    renderRecipeList();
    renderPlanBar();
    updateDetailPlanBtn();
    if (!elPlanModal.hidden) {
      renderPlanSheet();
    }
  }

  // Wake Lock support (auto-enabled on open + auto-reacquired on visibility restore)
  function renderWakeLockUI() {
    const active = Boolean(state.wakeLock);
    const wanted = state.wakeLockWanted;
    const btns = [elBtnWakeLockMain, elBtnWakeLock].filter(Boolean);
    btns.forEach((btn) => {
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", wanted ? "true" : "false");
      const textEl = btn.querySelector(".wakelock-text");
      if (textEl) {
        if (btn === elBtnWakeLockMain) {
          textEl.textContent = active ? "常亮中" : wanted ? "常亮" : "已关";
        } else {
          textEl.textContent = active ? "常亮中" : wanted ? "防息屏" : "防息屏关";
        }
      }
    });
  }

  async function requestWakeLock(silent = true) {
    if (!("wakeLock" in navigator) || !state.wakeLockWanted) return false;
    if (document.visibilityState !== "visible") return false;
    if (state.wakeLock) {
      renderWakeLockUI();
      return true;
    }
    try {
      const sentinel = await navigator.wakeLock.request("screen");
      state.wakeLock = sentinel;
      state.wakeLockPendingGesture = false;
      sentinel.addEventListener("release", () => {
        if (state.wakeLock === sentinel) {
          state.wakeLock = null;
          renderWakeLockUI();
        }
      });
      renderWakeLockUI();
      return true;
    } catch {
      state.wakeLockPendingGesture = true;
      renderWakeLockUI();
      if (!silent) {
        showToast("当前浏览器暂不支持自动防息屏");
      }
      return false;
    }
  }

  async function releaseWakeLock() {
    if (state.wakeLock) {
      const sentinel = state.wakeLock;
      state.wakeLock = null;
      try {
        await sentinel.release();
      } catch {}
    }
    renderWakeLockUI();
  }

  function initWakeLockUI() {
    if (!("wakeLock" in navigator)) return;
    if (elBtnWakeLockMain) elBtnWakeLockMain.hidden = false;
    if (elBtnWakeLock) elBtnWakeLock.hidden = false;
    renderWakeLockUI();

    if (state.wakeLockWanted) {
      requestWakeLock(true);
    }

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && state.wakeLockWanted && !state.wakeLock) {
        requestWakeLock(true);
      }
    });

    const retryOnGesture = () => {
      if (state.wakeLockWanted && !state.wakeLock && state.wakeLockPendingGesture) {
        requestWakeLock(true);
      }
    };
    window.addEventListener("pointerdown", retryOnGesture, { passive: true });
    window.addEventListener("touchstart", retryOnGesture, { passive: true });
  }

  async function toggleWakeLock() {
    if (!("wakeLock" in navigator)) return;
    if (state.wakeLockWanted) {
      state.wakeLockWanted = false;
      try {
        localStorage.setItem(STORAGE_KEYS.wakeLockWanted, "0");
      } catch {}
      await releaseWakeLock();
      showToast("已关闭自动防息屏");
      return;
    }
    state.wakeLockWanted = true;
    try {
      localStorage.setItem(STORAGE_KEYS.wakeLockWanted, "1");
    } catch {}
    const ok = await requestWakeLock(false);
    if (ok) {
      showToast("已开启厨房防息屏");
    }
  }

  // Meal Plan Sheet
  function openPlanSheet() {
    renderPlanSheet();
    elPlanModal.hidden = false;
    document.body.classList.add("modal-open");
  }

  function closePlanSheet() {
    elPlanModal.hidden = true;
    if (!state.activeRecipeId && elRandomModal.hidden) {
      document.body.classList.remove("modal-open");
    }
  }

  function getOrderedPlanRecipes() {
    return DATA.recipes.filter((r) => state.plan.has(r.id));
  }

  function renderPlanSheet() {
    const items = getOrderedPlanRecipes();
    elPlanModalSubtitle.textContent = `已选 ${items.length} 道菜`;

    document.querySelectorAll(".sheet-tab").forEach((btn) => {
      const active = btn.dataset.tab === state.planTab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    if (!items.length) {
      elPlanSheetBody.innerHTML = `<div class="empty-state" style="padding: 32px 12px;"><p class="empty-desc" style="margin:0;">还没有选菜，点菜谱右侧的「+」加入今日菜单。</p></div>`;
      return;
    }

    if (state.planTab === "dishes") {
      elPlanSheetBody.innerHTML = items
        .map(
          (r) => `
          <div class="plan-dish-card">
            <button type="button" class="plan-dish-info" data-plan-open="${r.id}">
              <div class="plan-dish-cat">${escapeHtml(r.category)}</div>
              <div class="plan-dish-name">${escapeHtml(r.name)}</div>
            </button>
            <button type="button" class="plan-remove-btn" data-plan-remove="${r.id}" aria-label="移除 ${escapeHtml(r.name)}">×</button>
          </div>
        `
        )
        .join("");
    } else {
      elPlanSheetBody.innerHTML = items
        .map(
          (r) => `
          <div class="shopping-card">
            <h3 class="shopping-dish-title">${escapeHtml(r.name)}</h3>
            <p class="shopping-dish-ing">${highlightQty(r.ingredients).replace(/\n/g, "<br/>")}</p>
          </div>
        `
        )
        .join("");
    }
  }

  async function copyPlanToClipboard() {
    const items = getOrderedPlanRecipes();
    if (!items.length) {
      showToast("今日菜单还是空的");
      return;
    }
    const text = [
      `今日菜单（${items.length} 道）`,
      "",
      ...items.map((r, i) => `${i + 1}. ${r.name}\n食材：${r.ingredients.replace(/\n+/g, " ")}`),
    ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      showToast("已复制菜单与食材清单");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      showToast("已复制菜单与食材清单");
    }
  }

  // Random Meal Picker
  function pickOne(list, excludeIds) {
    const candidates = list.filter((r) => !excludeIds.has(r.id));
    if (!candidates.length) return null;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function rollRandomCombo() {
    const meats = DATA.recipes.filter((r) => r.group === "meat" || r.group === "seafood");
    const vegs = DATA.recipes.filter((r) => r.group === "veg" || r.group === "tofu-egg");
    const extras = DATA.recipes.filter((r) => r.group === "soup" || r.group === "staple");
    const used = new Set();
    const picks = [];

    const add = (item) => {
      if (item) {
        used.add(item.id);
        picks.push(item);
      }
    };

    if (state.comboMode === "1m1v") {
      add(pickOne(meats, used));
      add(pickOne(vegs, used));
    } else if (state.comboMode === "1m2v") {
      add(pickOne(meats, used));
      add(pickOne(vegs, used));
      add(pickOne(vegs, used));
    } else {
      add(pickOne(meats, used));
      add(pickOne(vegs, used));
      add(pickOne(extras, used));
    }

    state.randomPicks = picks;
    renderRandomResults();
  }

  function renderRandomResults() {
    elRandomResults.innerHTML = state.randomPicks
      .map(
        (r) => `
        <div class="plan-dish-card">
          <button type="button" class="plan-dish-info" data-random-open="${r.id}">
            <div class="plan-dish-cat">${escapeHtml(r.category)}</div>
            <div class="plan-dish-name">${escapeHtml(r.name)}</div>
            <div class="recipe-preview" style="margin-top:3px;">${escapeHtml(r.ingredients.replace(/\n+/g, " "))}</div>
          </button>
        </div>
      `
      )
      .join("");
  }

  function openRandomModal() {
    rollRandomCombo();
    elRandomModal.hidden = false;
    document.body.classList.add("modal-open");
  }

  function closeRandomModal() {
    elRandomModal.hidden = true;
    if (!state.activeRecipeId && elPlanModal.hidden) {
      document.body.classList.remove("modal-open");
    }
  }

  // Event bindings
  elSearch.addEventListener("input", (e) => {
    state.query = e.target.value;
    elSearchClear.hidden = !state.query;
    renderQuickTags();
    renderRecipeList();
  });

  elSearchClear.addEventListener("click", () => {
    state.query = "";
    elSearch.value = "";
    elSearchClear.hidden = true;
    renderQuickTags();
    renderRecipeList();
    elSearch.focus();
  });

  elQuickTags.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-kw]");
    if (!btn) return;
    const kw = btn.dataset.kw;
    state.query = state.query.trim() === kw ? "" : kw;
    elSearch.value = state.query;
    elSearchClear.hidden = !state.query;
    renderQuickTags();
    renderRecipeList();
  });

  elGroupTabs.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-group]");
    if (!btn) return;
    state.group = btn.dataset.group;
    renderGroupTabs();
    renderRecipeList();
    btn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  });

  elSections.addEventListener("click", (e) => {
    const pickBtn = e.target.closest("[data-pick]");
    if (pickBtn) {
      togglePlan(pickBtn.dataset.pick);
      return;
    }
    const openBtn = e.target.closest("[data-open]");
    if (openBtn) {
      openRecipe(openBtn.dataset.open);
    }
  });

  elBtnResetFilter.addEventListener("click", () => {
    state.group = "all";
    state.query = "";
    elSearch.value = "";
    elSearchClear.hidden = true;
    renderAll();
  });

  elBtnFont.addEventListener("click", () => {
    state.largeFont = !state.largeFont;
    try {
      localStorage.setItem(STORAGE_KEYS.largeFont, state.largeFont ? "1" : "0");
    } catch {}
    renderFontState();
    showToast(state.largeFont ? "已切换为厨房大字模式" : "已恢复标准字号");
  });

  elBtnDetailBack.addEventListener("click", () => closeRecipe(false));
  if (elBtnWakeLockMain) elBtnWakeLockMain.addEventListener("click", toggleWakeLock);
  elBtnWakeLock.addEventListener("click", toggleWakeLock);
  elBtnDetailPlan.addEventListener("click", () => {
    if (state.activeRecipeId) togglePlan(state.activeRecipeId);
  });

  elDetailIngredients.addEventListener("click", (e) => {
    const item = e.target.closest("[data-ing-idx]");
    if (!item || !state.activeRecipeId) return;
    const key = item.dataset.ingIdx;
    const set = new Set(state.checkedIngs[state.activeRecipeId] || []);
    if (set.has(key)) set.delete(key);
    else set.add(key);
    state.checkedIngs[state.activeRecipeId] = [...set];
    saveMap(STORAGE_KEYS.checkedIngs, state.checkedIngs);
    item.classList.toggle("checked", set.has(key));
  });

  elDetailSteps.addEventListener("click", (e) => {
    const li = e.target.closest("[data-step-idx]");
    if (!li || !state.activeRecipeId) return;
    const idx = Number(li.dataset.stepIdx);
    const set = new Set(state.checkedSteps[state.activeRecipeId] || []);
    if (set.has(idx)) set.delete(idx);
    else set.add(idx);
    state.checkedSteps[state.activeRecipeId] = [...set];
    saveMap(STORAGE_KEYS.checkedSteps, state.checkedSteps);
    renderStepsInteractive(recipeById.get(state.activeRecipeId));
  });

  elBtnResetSteps.addEventListener("click", () => {
    if (!state.activeRecipeId) return;
    delete state.checkedSteps[state.activeRecipeId];
    saveMap(STORAGE_KEYS.checkedSteps, state.checkedSteps);
    renderStepsInteractive(recipeById.get(state.activeRecipeId));
  });

  elBtnPrev.addEventListener("click", () => {
    if (elBtnPrev.dataset.targetId) openRecipe(elBtnPrev.dataset.targetId, true);
  });

  elBtnNext.addEventListener("click", () => {
    if (elBtnNext.dataset.targetId) openRecipe(elBtnNext.dataset.targetId, true);
  });

  elBtnOpenPlan.addEventListener("click", openPlanSheet);
  elBtnClosePlan.addEventListener("click", closePlanSheet);
  elPlanModal.addEventListener("click", (e) => {
    if (e.target === elPlanModal) closePlanSheet();
  });

  elPlanModal.querySelector(".sheet-tabs").addEventListener("click", (e) => {
    const tab = e.target.closest("[data-tab]");
    if (!tab) return;
    state.planTab = tab.dataset.tab;
    renderPlanSheet();
  });

  elPlanSheetBody.addEventListener("click", (e) => {
    const removeBtn = e.target.closest("[data-plan-remove]");
    if (removeBtn) {
      togglePlan(removeBtn.dataset.planRemove);
      return;
    }
    const openBtn = e.target.closest("[data-plan-open]");
    if (openBtn) {
      closePlanSheet();
      openRecipe(openBtn.dataset.planOpen);
    }
  });

  elBtnCopyPlan.addEventListener("click", copyPlanToClipboard);
  elBtnClearPlan.addEventListener("click", () => {
    if (!state.plan.size) return;
    state.plan.clear();
    saveSet(STORAGE_KEYS.plan, state.plan);
    renderRecipeList();
    renderPlanBar();
    updateDetailPlanBtn();
    renderPlanSheet();
    showToast("已清空今日菜单");
  });

  elBtnRandom.addEventListener("click", openRandomModal);
  elBtnCloseRandom.addEventListener("click", closeRandomModal);
  elRandomModal.addEventListener("click", (e) => {
    if (e.target === elRandomModal) closeRandomModal();
  });

  elComboOptions.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-combo]");
    if (!chip) return;
    state.comboMode = chip.dataset.combo;
    elComboOptions.querySelectorAll(".combo-chip").forEach((c) => {
      c.classList.toggle("active", c === chip);
    });
    rollRandomCombo();
  });

  elRandomResults.addEventListener("click", (e) => {
    const openBtn = e.target.closest("[data-random-open]");
    if (openBtn) {
      closeRandomModal();
      openRecipe(openBtn.dataset.randomOpen);
    }
  });

  elBtnReroll.addEventListener("click", rollRandomCombo);
  elBtnAddRandom.addEventListener("click", () => {
    for (const r of state.randomPicks) {
      state.plan.add(r.id);
    }
    saveSet(STORAGE_KEYS.plan, state.plan);
    renderRecipeList();
    renderPlanBar();
    closeRandomModal();
    showToast(`已将 ${state.randomPicks.length} 道菜加入今日菜单`);
  });

  window.addEventListener("popstate", () => {
    const match = location.hash.match(/^#recipe\/([a-z0-9]+)$/i);
    if (match && recipeById.has(match[1])) {
      openRecipe(match[1], false);
    } else {
      closeRecipe(true);
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!elPlanModal.hidden) closePlanSheet();
      else if (!elRandomModal.hidden) closeRandomModal();
      else if (state.activeRecipeId) closeRecipe(false);
    }
  });

  // Boot
  initWakeLockUI();
  renderAll();
  const initMatch = location.hash.match(/^#recipe\/([a-z0-9]+)$/i);
  if (initMatch && recipeById.has(initMatch[1])) {
    openRecipe(initMatch[1], false);
  }
})();
