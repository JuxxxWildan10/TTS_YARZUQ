(function () {
  "use strict";

  const STORAGE_KEY = "tts_pintar_v3";
  const COUNTDOWN_SECONDS = 15 * 60;
  const INITIAL_HINTS = 10;
  const MAX_HINTS = 15;
  const HINT_LETTER_COST = 1;
  const HINT_WORD_COST = 3;

  const PUZZLES = window.TTS_PUZZLES;
  const THEME_ORDER = [
    "nusantara",
    "teknologi",
    "sains",
    "kuliner",
    "olahraga",
    "bahasa",
    "dunia",
    "alam",
  ];

  // Persistent app preferences & per-theme-set states
  let store = loadStore();

  // Runtime pointers
  let currentTheme = null;
  let currentSetIndex = 0;
  let currentPuzzle = null;
  let cellMeta = []; // [r][c] => { isBlock, answer, number, acrossId, downId }
  let clueMap = {}; // clueId => clue object with cells: [[r,c], ...]
  let allClues = []; // across (10) + down (10)
  let activeRow = 0;
  let activeCol = 0;
  let activeDir = "across";
  let paused = false;
  let timerHandle = null;
  let wrongFlashCells = new Set(); // "r,c"
  let confirmCallback = null;
  let pendingAlertFocusCell = null;
  let activeClueTab = "across";

  // DOM Cache
  const els = {
    themeBtn: document.getElementById("btn-theme-picker"),
    themeLabel: document.getElementById("current-theme-label"),
    btnNextSet: document.getElementById("btn-next-set"),
    setLabel: document.getElementById("current-set-label"),
    timerChip: document.getElementById("stat-timer-chip"),
    timer: document.getElementById("stat-timer"),
    progress: document.getElementById("stat-progress"),
    progressBar: document.getElementById("progress-bar-fill"),
    score: document.getElementById("stat-score"),
    hints: document.getElementById("stat-hints"),
    btnPause: document.getElementById("btn-pause"),
    iconPause: document.getElementById("icon-pause"),
    iconPlay: document.getElementById("icon-play"),
    btnAutoCheck: document.getElementById("btn-autocheck"),
    btnSound: document.getElementById("btn-sound"),
    iconSoundOn: document.getElementById("icon-sound-on"),
    iconSoundOff: document.getElementById("icon-sound-off"),
    btnDarkMode: document.getElementById("btn-darkmode"),
    iconMoon: document.getElementById("icon-moon"),
    iconSun: document.getElementById("icon-sun"),
    btnHelp: document.getElementById("btn-help"),

    activeClueBadge: document.getElementById("active-clue-badge"),
    activeClueLen: document.getElementById("active-clue-len"),
    activeClueText: document.getElementById("active-clue-text"),
    btnPrevClue: document.getElementById("btn-prev-clue"),
    btnToggleDir: document.getElementById("btn-toggle-dir"),
    btnNextClue: document.getElementById("btn-next-clue"),
    gameAlert: document.getElementById("game-alert"),
    gameAlertText: document.getElementById("game-alert-text"),
    btnCloseAlert: document.getElementById("btn-close-alert"),

    grid: document.getElementById("crossword-grid"),
    hiddenInput: document.getElementById("hidden-cell-input"),
    pauseOverlay: document.getElementById("pause-overlay"),
    btnResumeOverlay: document.getElementById("btn-resume-overlay"),

    btnHintLetter: document.getElementById("btn-hint-letter"),
    btnHintWord: document.getElementById("btn-hint-word"),
    btnBuyHint: document.getElementById("btn-buy-hint"),
    btnCheckWord: document.getElementById("btn-check-word"),
    btnCheckAll: document.getElementById("btn-check-all"),
    btnClearWord: document.getElementById("btn-clear-word"),
    btnToggleKb: document.getElementById("btn-toggle-kb"),
    btnRevealAll: document.getElementById("btn-reveal-all"),
    btnReset: document.getElementById("btn-reset"),
    virtualKb: document.getElementById("virtual-keyboard"),

    listAcross: document.getElementById("list-across"),
    listDown: document.getElementById("list-down"),
    panelAcross: document.getElementById("panel-across"),
    panelDown: document.getElementById("panel-down"),
    solvedAcrossPill: document.getElementById("solved-across-pill"),
    solvedDownPill: document.getElementById("solved-down-pill"),
    tabCountAcross: document.getElementById("tab-count-across"),
    tabCountDown: document.getElementById("tab-count-down"),
    clueTabs: document.querySelectorAll(".clue-tab"),

    toastContainer: document.getElementById("toast-container"),
    confettiCanvas: document.getElementById("confetti-canvas"),

    modalThemes: document.getElementById("modal-themes"),
    themeList: document.getElementById("theme-list"),
    modalHelp: document.getElementById("modal-help"),
    modalConfirm: document.getElementById("modal-confirm"),
    modalConfirmTitle: document.getElementById("modal-confirm-title"),
    modalConfirmMsg: document.getElementById("modal-confirm-msg"),
    btnConfirmYes: document.getElementById("btn-confirm-yes"),
    modalWin: document.getElementById("modal-win"),
    winStars: document.getElementById("win-stars"),
    winSubtitle: document.getElementById("win-subtitle"),
    winTime: document.getElementById("win-time"),
    winScore: document.getElementById("win-score"),
    winHints: document.getElementById("win-hints"),
    btnWinThemes: document.getElementById("btn-win-themes"),
    btnWinReplay: document.getElementById("btn-win-replay"),
    btnWinNextSet: document.getElementById("btn-win-next-set"),
    modalTimeout: document.getElementById("modal-timeout"),
    modalTimeoutMsg: document.getElementById("modal-timeout-msg"),
    btnTimeoutReveal: document.getElementById("btn-timeout-reveal"),
    btnTimeoutReplay: document.getElementById("btn-timeout-replay"),
    modalAlert: document.getElementById("modal-alert"),
    modalAlertTitle: document.getElementById("modal-alert-title"),
    modalAlertMsg: document.getElementById("modal-alert-msg"),
    btnAlertOk: document.getElementById("btn-alert-ok"),
  };

  function loadStore() {
    const defaults = {
      prefs: {
        darkMode: false,
        sound: true,
        autoCheck: false,
        virtualKb: window.innerWidth <= 880,
        activeThemeId: "nusantara",
        activeSetIndex: 0,
      },
      states: {},
      bestStats: {},
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        prefs: Object.assign({}, defaults.prefs, parsed.prefs || {}),
        states: parsed.states || {},
        bestStats: parsed.bestStats || {},
      };
    } catch (_) {
      return defaults;
    }
  }

  function saveStore() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch (_) {
      // Ignore storage quota errors
    }
  }

  function createEmptyThemeState(puzzle) {
    const entries = Array.from({ length: puzzle.rows }, () => Array(puzzle.cols).fill(""));
    const hintCells = Array.from({ length: puzzle.rows }, () => Array(puzzle.cols).fill(false));
    return {
      entries,
      hintCells,
      solvedClues: {},
      hintedWords: {},
      score: 0,
      hintsLeft: INITIAL_HINTS,
      hintsUsed: 0,
      remainingSec: COUNTDOWN_SECONDS,
      completed: false,
      revealed: false,
      timeUp: false,
    };
  }

  function isSessionEnded(st) {
    return Boolean(st.completed || st.revealed || st.timeUp);
  }

  function stateKey(themeId = store.prefs.activeThemeId, setIdx = store.prefs.activeSetIndex) {
    return `${themeId}::${setIdx}`;
  }

  function getThemeState(themeId = store.prefs.activeThemeId, setIdx = store.prefs.activeSetIndex) {
    const theme = PUZZLES[themeId] || PUZZLES.nusantara;
    const safeIdx = Math.max(0, Math.min(setIdx, theme.sets.length - 1));
    const puzzle = theme.sets[safeIdx];
    const key = stateKey(theme.id, safeIdx);
    if (!store.states[key]) {
      store.states[key] = createEmptyThemeState(puzzle);
    }
    const st = store.states[key];
    if (typeof st.remainingSec !== "number") {
      st.remainingSec = Math.max(0, COUNTDOWN_SECONDS - (st.elapsedSec || 0));
      st.timeUp = Boolean(st.remainingSec === 0 && !st.completed && !st.revealed);
    }
    return st;
  }

  function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    const num = parseInt(clean, 16);
    return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
  }

  function applyThemeAccent(puzzle) {
    const rgb = hexToRgb(puzzle.accent || "#2563eb");
    document.documentElement.style.setProperty("--accent", puzzle.accent || "#2563eb");
    document.documentElement.style.setProperty("--accent-rgb", rgb);
    document.documentElement.style.setProperty("--accent-soft", `rgba(${rgb}, 0.12)`);
    document.documentElement.style.setProperty("--accent-mid", `rgba(${rgb}, 0.24)`);
  }

  function applyPrefsUI() {
    document.documentElement.setAttribute("data-theme", store.prefs.darkMode ? "dark" : "light");
    els.iconMoon.classList.toggle("hidden", store.prefs.darkMode);
    els.iconSun.classList.toggle("hidden", !store.prefs.darkMode);

    window.TTSAudio.setEnabled(store.prefs.sound);
    els.iconSoundOn.classList.toggle("hidden", !store.prefs.sound);
    els.iconSoundOff.classList.toggle("hidden", store.prefs.sound);

    els.btnAutoCheck.setAttribute("aria-pressed", String(store.prefs.autoCheck));
    els.virtualKb.classList.toggle("hidden", !store.prefs.virtualKb);
  }

  function loadPuzzle(themeId, setIdx = store.prefs.activeSetIndex) {
    if (!PUZZLES[themeId]) themeId = "nusantara";
    const theme = PUZZLES[themeId];
    const safeIdx = Number.isInteger(setIdx) && setIdx >= 0 && setIdx < theme.sets.length ? setIdx : 0;

    store.prefs.activeThemeId = themeId;
    store.prefs.activeSetIndex = safeIdx;
    currentTheme = theme;
    currentSetIndex = safeIdx;
    currentPuzzle = theme.sets[safeIdx];

    const st = getThemeState(themeId, safeIdx);
    paused = false;
    wrongFlashCells.clear();
    hideGameAlert();

    applyThemeAccent(currentTheme);
    els.themeLabel.textContent = currentTheme.title;
    if (els.setLabel) {
      els.setLabel.textContent = `Paket ${safeIdx + 1}/${currentTheme.sets.length}`;
    }

    buildMetadata(currentPuzzle);
    renderGrid();
    renderClueLists();

    // Select first unsolved across clue, or first across clue
    const firstUnsolved = allClues.find((c) => !st.solvedClues[c.id]) || allClues[0];
    selectClue(firstUnsolved.id, true);

    updatePauseUI();
    updateHUD();
    startTimer();
    if (st.timeUp && !st.revealed && !st.completed) {
      showToast("Waktu 15 menit untuk paket ini sudah habis. Tekan Reset atau Solusi.", "warn");
    }
    saveStore();
  }

  function buildMetadata(puzzle) {
    const H = puzzle.rows;
    const W = puzzle.cols;
    cellMeta = Array.from({ length: H }, (_, r) =>
      Array.from({ length: W }, (_, c) => ({
        isBlock: puzzle.grid[r][c] === ".",
        answer: puzzle.grid[r][c],
        number: null,
        acrossId: null,
        downId: null,
      }))
    );

    clueMap = {};
    allClues = [];

    const registerClue = (raw) => {
      const id = `${raw.dir}-${raw.number}`;
      const cells = [];
      for (let i = 0; i < raw.length; i++) {
        const rr = raw.dir === "across" ? raw.row : raw.row + i;
        const cc = raw.dir === "across" ? raw.col + i : raw.col;
        cells.push([rr, cc]);
        if (raw.dir === "across") {
          cellMeta[rr][cc].acrossId = id;
        } else {
          cellMeta[rr][cc].downId = id;
        }
      }
      cellMeta[raw.row][raw.col].number = raw.number;
      const clueObj = Object.assign({}, raw, { id, cells });
      clueMap[id] = clueObj;
      allClues.push(clueObj);
    };

    puzzle.across.forEach(registerClue);
    puzzle.down.forEach(registerClue);
  }

  function renderGrid() {
    const H = currentPuzzle.rows;
    const W = currentPuzzle.cols;
    els.grid.style.setProperty("--cols", W);
    els.grid.style.setProperty("--rows", H);
    els.grid.innerHTML = "";

    const frag = document.createDocumentFragment();
    for (let r = 0; r < H; r++) {
      for (let c = 0; c < W; c++) {
        const meta = cellMeta[r][c];
        const cell = document.createElement("div");
        cell.className = meta.isBlock ? "cell cell--block" : "cell cell--playable";
        cell.dataset.r = r;
        cell.dataset.c = c;
        cell.setAttribute("role", "gridcell");

        if (!meta.isBlock) {
          if (meta.number !== null) {
            const numSpan = document.createElement("span");
            numSpan.className = "cell-num";
            numSpan.textContent = meta.number;
            cell.appendChild(numSpan);
          }
          const letterSpan = document.createElement("span");
          letterSpan.className = "cell-letter";
          cell.appendChild(letterSpan);
        }
        frag.appendChild(cell);
      }
    }
    els.grid.appendChild(frag);
    refreshGridView();
  }

  function isCellLocked(r, c) {
    const st = getThemeState();
    if (isSessionEnded(st)) return true;
    if (st.hintCells[r][c]) return true;
    const meta = cellMeta[r][c];
    if (meta.acrossId && st.solvedClues[meta.acrossId]) return true;
    if (meta.downId && st.solvedClues[meta.downId]) return true;
    return false;
  }

  function isCellSolved(r, c) {
    const st = getThemeState();
    const meta = cellMeta[r][c];
    return Boolean((meta.acrossId && st.solvedClues[meta.acrossId]) || (meta.downId && st.solvedClues[meta.downId]));
  }

  function getActiveClue() {
    const meta = cellMeta[activeRow] && cellMeta[activeRow][activeCol];
    if (!meta || meta.isBlock) return allClues[0];
    if (activeDir === "across" && meta.acrossId) return clueMap[meta.acrossId];
    if (activeDir === "down" && meta.downId) return clueMap[meta.downId];
    const fallbackId = meta.acrossId || meta.downId;
    if (fallbackId) {
      activeDir = clueMap[fallbackId].dir;
      return clueMap[fallbackId];
    }
    return allClues[0];
  }

  function refreshGridView() {
    const st = getThemeState();
    const activeClue = getActiveClue();
    const activeWordSet = new Set(activeClue.cells.map(([r, c]) => `${r},${c}`));

    const cells = els.grid.children;
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const r = Number(cell.dataset.r);
      const c = Number(cell.dataset.c);
      const meta = cellMeta[r][c];
      if (meta.isBlock) continue;

      const key = `${r},${c}`;
      const val = st.entries[r][c] || "";
      const letterEl = cell.querySelector(".cell-letter");
      if (letterEl.textContent !== val) {
        letterEl.textContent = val;
      }

      cell.classList.toggle("cell--word", activeWordSet.has(key));
      cell.classList.toggle("cell--filled", val !== "");
      cell.classList.toggle("cell--active", r === activeRow && c === activeCol);
      cell.classList.toggle("cell--solved", isCellSolved(r, c));
      cell.classList.toggle("cell--hint", Boolean(st.hintCells[r][c]));
      cell.classList.toggle("cell--wrong", wrongFlashCells.has(key));
    }

    refreshActiveClueBanner(activeClue);
    refreshClueHighlights(activeClue);
  }

  function refreshActiveClueBanner(clue) {
    const dirLabel = clue.dir === "across" ? "MENDATAR" : "MENURUN";
    els.activeClueBadge.textContent = `${clue.number} ${dirLabel}`;
    els.activeClueLen.textContent = `${clue.length} huruf`;
    els.activeClueText.textContent = clue.clue;
  }

  function renderClueLists() {
    const st = getThemeState();
    const renderOneList = (ul, items) => {
      ul.innerHTML = "";
      items.forEach((raw) => {
        const clue = clueMap[`${raw.dir}-${raw.number}`];
        const li = document.createElement("li");
        li.className = "clue-item";
        li.dataset.clueId = clue.id;

        const num = document.createElement("span");
        num.className = "clue-num";
        num.textContent = clue.number;

        const body = document.createElement("div");
        body.className = "clue-body";

        const txt = document.createElement("div");
        txt.className = "clue-item-text";
        txt.textContent = clue.clue;

        const meta = document.createElement("div");
        meta.className = "clue-item-meta";
        meta.innerHTML = `<span>${clue.length} huruf</span>`;

        if (st.solvedClues[clue.id]) {
          li.classList.add("solved");
          const badge = document.createElement("span");
          badge.className = st.hintedWords[clue.id] ? "clue-hinted-badge" : "clue-check-badge";
          badge.textContent = st.hintedWords[clue.id] ? "• Terbantu Hint" : "✓ Selesai";
          meta.appendChild(badge);
        }

        body.appendChild(txt);
        body.appendChild(meta);
        li.appendChild(num);
        li.appendChild(body);
        li.addEventListener("click", () => {
          selectClue(clue.id, true);
          focusHiddenInput();
        });
        ul.appendChild(li);
      });
    };

    renderOneList(els.listAcross, currentPuzzle.across);
    renderOneList(els.listDown, currentPuzzle.down);
    refreshClueHighlights(getActiveClue());
  }

  function refreshClueHighlights(activeClue) {
    const st = getThemeState();
    const items = document.querySelectorAll(".clue-item");
    items.forEach((li) => {
      const id = li.dataset.clueId;
      const isActive = id === activeClue.id;
      const isSolved = Boolean(st.solvedClues[id]);
      li.classList.toggle("active", isActive);
      li.classList.toggle("solved", isSolved);

      const meta = li.querySelector(".clue-item-meta");
      const existingStatus = meta.querySelector(".clue-check-badge, .clue-hinted-badge");
      if (isSolved && !existingStatus) {
        const badge = document.createElement("span");
        badge.className = st.hintedWords[id] ? "clue-hinted-badge" : "clue-check-badge";
        badge.textContent = st.hintedWords[id] ? "• Terbantu Hint" : "✓ Selesai";
        meta.appendChild(badge);
      } else if (!isSolved && existingStatus) {
        existingStatus.remove();
      }

      if (isActive) {
        const list = li.parentElement;
        if (list) {
          const itemTop = li.offsetTop - list.offsetTop;
          const itemBottom = itemTop + li.offsetHeight;
          if (itemTop < list.scrollTop) {
            list.scrollTop = itemTop - 6;
          } else if (itemBottom > list.scrollTop + list.clientHeight) {
            list.scrollTop = itemBottom - list.clientHeight + 6;
          }
        }
      }
    });

    // Switch mobile clue tab automatically to follow active direction
    setClueTab(activeClue.dir);
  }

  function setClueTab(tab) {
    activeClueTab = tab;
    els.clueTabs.forEach((btn) => {
      const match = btn.dataset.tab === tab;
      btn.classList.toggle("active", match);
      btn.setAttribute("aria-selected", String(match));
    });
    els.panelAcross.classList.toggle("active-tab", tab === "across");
    els.panelDown.classList.toggle("active-tab", tab === "down");
  }

  function updateHUD() {
    const st = getThemeState();
    const acrossSolved = currentPuzzle.across.filter((c) => st.solvedClues[`across-${c.number}`]).length;
    const downSolved = currentPuzzle.down.filter((c) => st.solvedClues[`down-${c.number}`]).length;
    const totalSolved = acrossSolved + downSolved;

    updateTimerUI(st.remainingSec);
    els.progress.textContent = `${totalSolved}/20`;
    els.progressBar.style.width = `${(totalSolved / 20) * 100}%`;
    els.score.textContent = String(st.score);
    els.hints.textContent = String(st.hintsLeft);

    els.solvedAcrossPill.textContent = `${acrossSolved}/10`;
    els.solvedDownPill.textContent = `${downSolved}/10`;
    els.tabCountAcross.textContent = `${acrossSolved}/10`;
    els.tabCountDown.textContent = `${downSolved}/10`;

    // Hint buttons state
    const activeClue = getActiveClue();
    const activeSolved = Boolean(st.solvedClues[activeClue.id]);
    const disabled = isSessionEnded(st) || paused;

    els.btnHintLetter.disabled = disabled || activeSolved || st.hintsLeft < HINT_LETTER_COST;
    els.btnHintWord.disabled = disabled || activeSolved || st.hintsLeft < HINT_WORD_COST;
    els.btnCheckWord.disabled = disabled;
    els.btnCheckAll.disabled = disabled;
    els.btnClearWord.disabled = disabled || activeSolved;
    els.btnRevealAll.disabled = st.completed || st.revealed;

    // Show +2 Hint exchange / emergency option when hints are low
    const lowHints = st.hintsLeft < HINT_WORD_COST && !isSessionEnded(st);
    els.btnBuyHint.classList.toggle("hidden", !lowHints);
    if (lowHints) {
      if (st.score >= 50) {
        els.btnBuyHint.innerHTML = `<span class="tool-ico">➕</span><span>+2 Hint (50 Skor)</span>`;
        els.btnBuyHint.disabled = false;
      } else if (st.hintsLeft === 0) {
        els.btnBuyHint.innerHTML = `<span class="tool-ico">🆘</span><span>+1 Hint Darurat</span>`;
        els.btnBuyHint.disabled = false;
      } else {
        els.btnBuyHint.innerHTML = `<span class="tool-ico">➕</span><span>+2 Hint (Perlu 50 Skor)</span>`;
        els.btnBuyHint.disabled = true;
      }
    }
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function updateTimerUI(remainingSec) {
    els.timer.textContent = formatTime(remainingSec);
    if (els.timerChip) {
      const warn = remainingSec > 30 && remainingSec <= 120;
      const danger = remainingSec <= 30;
      els.timerChip.classList.toggle("stat-timer-warn", warn);
      els.timerChip.classList.toggle("stat-timer-danger", danger);
    }
  }

  function startTimer() {
    stopTimer();
    timerHandle = setInterval(() => {
      const st = getThemeState();
      if (!paused && !isSessionEnded(st) && !hasOpenModal()) {
        st.remainingSec = Math.max(0, st.remainingSec - 1);
        updateTimerUI(st.remainingSec);
        if (st.remainingSec === 0) {
          handleTimeUp();
        } else if (st.remainingSec % 5 === 0) {
          saveStore();
        }
      }
    }, 1000);
  }

  function handleTimeUp() {
    const st = getThemeState();
    if (st.timeUp || st.completed || st.revealed) return;
    st.timeUp = true;
    paused = false;
    saveStore();
    window.TTSAudio.error();
    updatePauseUI();
    updateHUD();

    const solvedCount = Object.keys(st.solvedClues).length;
    if (els.modalTimeoutMsg) {
      els.modalTimeoutMsg.textContent = `Batas waktu 15 menit untuk "${currentTheme.title}" (${currentPuzzle.setTitle}) telah berakhir. Kamu menjawab ${solvedCount}/20 soal dengan skor ${st.score}.`;
    }
    if (els.modalTimeout) {
      openModal(els.modalTimeout);
    }
  }

  function stopTimer() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  function updatePauseUI() {
    const st = getThemeState();
    const showPause = paused && !isSessionEnded(st);
    els.pauseOverlay.classList.toggle("hidden", !showPause);
    els.iconPause.classList.toggle("hidden", showPause);
    els.iconPlay.classList.toggle("hidden", !showPause);
  }

  function togglePause() {
    const st = getThemeState();
    if (isSessionEnded(st)) return;
    paused = !paused;
    updatePauseUI();
    updateHUD();
    if (!paused) focusHiddenInput();
  }

  function selectClue(clueId, jumpToEmpty = true) {
    const clue = clueMap[clueId];
    if (!clue) return;
    const st = getThemeState();
    activeDir = clue.dir;

    if (jumpToEmpty) {
      const emptyCell = clue.cells.find(([r, c]) => !st.entries[r][c] && !isCellLocked(r, c));
      const target = emptyCell || clue.cells[0];
      activeRow = target[0];
      activeCol = target[1];
    } else {
      activeRow = clue.row;
      activeCol = clue.col;
    }

    refreshGridView();
    updateHUD();
  }

  function clickCell(r, c) {
    const meta = cellMeta[r][c];
    if (meta.isBlock || paused) return;

    if (r === activeRow && c === activeCol) {
      // Toggle direction if intersection
      if (meta.acrossId && meta.downId) {
        activeDir = activeDir === "across" ? "down" : "across";
      }
    } else {
      activeRow = r;
      activeCol = c;
      if (activeDir === "across" && !meta.acrossId && meta.downId) {
        activeDir = "down";
      } else if (activeDir === "down" && !meta.downId && meta.acrossId) {
        activeDir = "across";
      }
    }

    refreshGridView();
    updateHUD();
    focusHiddenInput();
  }

  function toggleDirection() {
    const meta = cellMeta[activeRow][activeCol];
    if (meta && meta.acrossId && meta.downId) {
      activeDir = activeDir === "across" ? "down" : "across";
      refreshGridView();
      updateHUD();
    } else {
      showToast("Kotak ini hanya memiliki satu arah.", "warn");
    }
    focusHiddenInput();
  }

  function cycleClue(step) {
    const active = getActiveClue();
    const idx = allClues.findIndex((c) => c.id === active.id);
    const st = getThemeState();
    for (let offset = 1; offset <= allClues.length; offset++) {
      const nextIdx = (idx + step * offset + allClues.length) % allClues.length;
      const cand = allClues[nextIdx];
      if (!st.solvedClues[cand.id] || offset === allClues.length) {
        selectClue(cand.id, true);
        focusHiddenInput();
        return;
      }
    }
  }

  function focusHiddenInput() {
    if (paused || hasOpenModal()) return;
    try {
      els.hiddenInput.focus({ preventScroll: true });
    } catch (_) {
      els.hiddenInput.focus();
    }
  }

  function popCell(r, c) {
    const el = els.grid.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`);
    if (!el) return;
    el.classList.remove("cell--pop");
    void el.offsetWidth;
    el.classList.add("cell--pop");
  }

  function flashCellsCorrect(cells) {
    cells.forEach(([r, c]) => {
      const el = els.grid.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`);
      if (!el) return;
      el.classList.add("cell--correct-flash");
      setTimeout(() => el.classList.remove("cell--correct-flash"), 550);
    });
  }

  function handleLetterInput(ch) {
    const st = getThemeState();
    if (paused || isSessionEnded(st)) return;
    const letter = ch.toUpperCase();
    if (!/^[A-Z]$/.test(letter)) return;

    const r = activeRow;
    const c = activeCol;
    if (cellMeta[r][c].isBlock) return;

    if (isCellLocked(r, c)) {
      // If user types the exact already-locked letter, seamlessly advance!
      if (st.entries[r][c] === letter) {
        advanceCursor(r, c);
        refreshGridView();
        updateHUD();
        return;
      }
      wrongFlashCells.add(`${r},${c}`);
      setTimeout(() => {
        wrongFlashCells.delete(`${r},${c}`);
        refreshGridView();
      }, 360);
      showToast("Kotak ini sudah terkunci benar.", "warn");
      return;
    }

    wrongFlashCells.delete(`${r},${c}`);
    if (wrongFlashCells.size === 0) hideGameAlert();
    st.entries[r][c] = letter;
    popCell(r, c);

    if (store.prefs.autoCheck && letter !== cellMeta[r][c].answer) {
      wrongFlashCells.add(`${r},${c}`);
      window.TTSAudio.error();
      showGameAlert(`Jawaban salah! Huruf "${letter}" belum tepat pada kotak ini.`);
    } else {
      window.TTSAudio.tap();
    }

    const activeClueSolved = evaluateWordsAtCell(r, c);

    if (!st.completed && !hasOpenModal()) {
      if (activeClueSolved) {
        cycleClue(1);
      } else {
        advanceCursor(r, c);
      }
    }

    refreshGridView();
    updateHUD();
    saveStore();
  }

  function advanceCursor(r, c) {
    const st = getThemeState();
    const clue = getActiveClue();
    const idx = clue.cells.findIndex(([cr, cc]) => cr === r && cc === c);
    if (idx === -1) return;

    // 1. Prefer next empty unlocked cell after idx
    for (let i = idx + 1; i < clue.cells.length; i++) {
      const [nr, nc] = clue.cells[i];
      if (!st.entries[nr][nc] && !isCellLocked(nr, nc)) {
        activeRow = nr;
        activeCol = nc;
        return;
      }
    }
    // 2. Otherwise next empty unlocked cell from start of word
    for (let i = 0; i < idx; i++) {
      const [nr, nc] = clue.cells[i];
      if (!st.entries[nr][nc] && !isCellLocked(nr, nc)) {
        activeRow = nr;
        activeCol = nc;
        return;
      }
    }
    // 3. Otherwise simply step to next unlocked cell after idx
    for (let i = idx + 1; i < clue.cells.length; i++) {
      const [nr, nc] = clue.cells[i];
      if (!isCellLocked(nr, nc)) {
        activeRow = nr;
        activeCol = nc;
        return;
      }
    }
  }

  function handleBackspace() {
    const st = getThemeState();
    if (paused || isSessionEnded(st)) return;
    const clue = getActiveClue();
    const idx = clue.cells.findIndex(([cr, cc]) => cr === activeRow && cc === activeCol);

    if (!isCellLocked(activeRow, activeCol) && st.entries[activeRow][activeCol] !== "") {
      st.entries[activeRow][activeCol] = "";
      wrongFlashCells.delete(`${activeRow},${activeCol}`);
      if (wrongFlashCells.size === 0) hideGameAlert();
      window.TTSAudio.erase();
    } else if (idx > 0) {
      // Step backward to nearest unlocked cell and clear it
      for (let i = idx - 1; i >= 0; i--) {
        const [pr, pc] = clue.cells[i];
        activeRow = pr;
        activeCol = pc;
        if (!isCellLocked(pr, pc)) {
          st.entries[pr][pc] = "";
          wrongFlashCells.delete(`${pr},${pc}`);
          if (wrongFlashCells.size === 0) hideGameAlert();
          window.TTSAudio.erase();
          break;
        }
      }
    }

    refreshGridView();
    updateHUD();
    saveStore();
  }

  function moveByArrow(dr, dc) {
    if (paused) return;
    const H = currentPuzzle.rows;
    const W = currentPuzzle.cols;
    let nr = activeRow + dr;
    let nc = activeCol + dc;

    while (nr >= 0 && nr < H && nc >= 0 && nc < W) {
      if (!cellMeta[nr][nc].isBlock) {
        activeRow = nr;
        activeCol = nc;
        const meta = cellMeta[nr][nc];
        if (dc !== 0 && meta.acrossId) activeDir = "across";
        else if (dr !== 0 && meta.downId) activeDir = "down";
        else if (activeDir === "across" && !meta.acrossId && meta.downId) activeDir = "down";
        else if (activeDir === "down" && !meta.downId && meta.acrossId) activeDir = "across";

        refreshGridView();
        updateHUD();
        return;
      }
      nr += dr;
      nc += dc;
    }
  }

  function evaluateWordsAtCell(r, c, hintWordId = null) {
    const st = getThemeState();
    const meta = cellMeta[r][c];
    const candidateIds = [meta.acrossId, meta.downId].filter(Boolean);
    const activeIdBefore = getActiveClue().id;
    let newlySolvedAny = false;
    let activeClueSolved = false;
    const wrongCompletedClues = [];

    candidateIds.forEach((cid) => {
      if (st.solvedClues[cid]) return;
      const clue = clueMap[cid];
      const allFilled = clue.cells.every(([cr, cc]) => st.entries[cr][cc] !== "");
      const wrongCells = clue.cells.filter(([cr, cc]) => st.entries[cr][cc] !== cellMeta[cr][cc].answer);

      if (allFilled && wrongCells.length === 0) {
        st.solvedClues[cid] = true;
        newlySolvedAny = true;
        if (cid === activeIdBefore) {
          activeClueSolved = true;
        }

        const isFullHintWord = hintWordId === cid;
        const hintCountInWord = clue.cells.filter(([cr, cc]) => st.hintCells[cr][cc]).length;
        const selfCount = clue.length - hintCountInWord;
        const dirName = clue.dir === "across" ? "Mendatar" : "Menurun";

        if (hintCountInWord > 0 || isFullHintWord) {
          st.hintedWords[cid] = true;
        }

        if (!isFullHintWord && selfCount > 0) {
          if (hintCountInWord === 0) {
            const pts = 100 + clue.length * 10;
            st.score += pts;
            let bonusMsg = "";
            if (st.hintsLeft < MAX_HINTS) {
              st.hintsLeft += 1;
              bonusMsg = " • +1 Bonus Hint";
            }
            showToast(`✓ ${clue.number} ${dirName} benar! +${pts} Skor${bonusMsg}`, "success");
          } else {
            const pts = Math.max(20, Math.round((selfCount / clue.length) * (80 + clue.length * 10)));
            st.score += pts;
            showToast(`✓ ${clue.number} ${dirName} selesai! +${pts} Skor`, "success");
          }
        }

        flashCellsCorrect(clue.cells);
        clue.cells.forEach(([cr, cc]) => wrongFlashCells.delete(`${cr},${cc}`));
        if (wrongFlashCells.size === 0) hideGameAlert();
      } else if (allFilled && wrongCells.length > 0 && !hintWordId) {
        wrongCompletedClues.push({ clue, wrongCells });
      }
    });

    if (newlySolvedAny) {
      if (Object.keys(st.solvedClues).length === 20) {
        handleVictory();
        return false;
      } else {
        window.TTSAudio.wordSolved();
      }
    }

    if (wrongCompletedClues.length > 0 && !st.completed) {
      const activeId = getActiveClue().id;
      const primary = wrongCompletedClues.find((item) => item.clue.id === activeId) || wrongCompletedClues[0];
      wrongCompletedClues.forEach((item) => {
        item.wrongCells.forEach(([wr, wc]) => wrongFlashCells.add(`${wr},${wc}`));
      });
      const dirName = primary.clue.dir === "across" ? "Mendatar" : "Menurun";
      const msg = `Jawaban untuk ${primary.clue.number} ${dirName} masih salah (${primary.wrongCells.length} huruf keliru ditandai merah). Silakan periksa kembali!`;
      window.TTSAudio.error();
      showGameAlert(msg);
      showWrongAlertModal("Jawaban Salah!", msg, primary.wrongCells[0]);
    }

    return activeClueSolved;
  }

  // Hint Features
  function useHintLetter() {
    const st = getThemeState();
    if (paused || isSessionEnded(st)) return;
    const clue = getActiveClue();
    if (st.solvedClues[clue.id]) {
      showToast("Kata aktif sudah lengkap terjawab!", "warn");
      return;
    }
    if (st.hintsLeft < HINT_LETTER_COST) {
      showToast("Poin Hint tidak cukup!", "warn");
      return;
    }

    // Prefer active cell if unlocked & not already correct
    let target = null;
    if (!isCellLocked(activeRow, activeCol) && st.entries[activeRow][activeCol] !== cellMeta[activeRow][activeCol].answer) {
      target = [activeRow, activeCol];
    } else {
      target = clue.cells.find(([r, c]) => !isCellLocked(r, c) && st.entries[r][c] !== cellMeta[r][c].answer);
    }

    if (!target) {
      showToast("Semua huruf di kata ini sudah terisi benar.", "warn");
      return;
    }

    const [tr, tc] = target;
    st.hintsLeft -= HINT_LETTER_COST;
    st.hintsUsed += 1;
    st.entries[tr][tc] = cellMeta[tr][tc].answer;
    st.hintCells[tr][tc] = true;
    wrongFlashCells.delete(`${tr},${tc}`);

    activeRow = tr;
    activeCol = tc;
    popCell(tr, tc);
    window.TTSAudio.hint();
    showToast(`💡 Huruf "${cellMeta[tr][tc].answer}" terbuka (-1 Hint).`, "warn");

    const activeClueSolved = evaluateWordsAtCell(tr, tc, null);
    if (!st.completed && !hasOpenModal()) {
      if (activeClueSolved) {
        cycleClue(1);
      } else {
        advanceCursor(tr, tc);
      }
    }

    refreshGridView();
    updateHUD();
    saveStore();
    focusHiddenInput();
  }

  function useHintWord() {
    const st = getThemeState();
    if (paused || isSessionEnded(st)) return;
    const clue = getActiveClue();
    if (st.solvedClues[clue.id]) {
      showToast("Kata aktif sudah terjawab!", "warn");
      return;
    }
    if (st.hintsLeft < HINT_WORD_COST) {
      showToast(`Butuh ${HINT_WORD_COST} Poin Hint untuk Hint Kata.`, "warn");
      return;
    }

    st.hintsLeft -= HINT_WORD_COST;
    st.hintsUsed += 1;
    st.hintedWords[clue.id] = true;

    clue.cells.forEach(([r, c]) => {
      if (st.entries[r][c] !== cellMeta[r][c].answer) {
        st.entries[r][c] = cellMeta[r][c].answer;
        st.hintCells[r][c] = true;
        popCell(r, c);
      }
      wrongFlashCells.delete(`${r},${c}`);
    });

    window.TTSAudio.hint();
    const dirName = clue.dir === "across" ? "Mendatar" : "Menurun";
    showToast(`✨ ${clue.number} ${dirName}: "${clue.answer}" dibuka (-3 Hint).`, "warn");

    // Check clue & any crossing clues completed by these cells
    clue.cells.forEach(([r, c]) => {
      if (!st.completed) evaluateWordsAtCell(r, c, clue.id);
    });

    refreshGridView();
    updateHUD();
    saveStore();
    if (!st.completed) {
      cycleClue(1);
    }
  }

  function buyOrEmergencyHint() {
    const st = getThemeState();
    if (isSessionEnded(st)) return;
    if (st.score >= 50) {
      st.score -= 50;
      st.hintsLeft = Math.min(MAX_HINTS, st.hintsLeft + 2);
      window.TTSAudio.hint();
      showToast("➕ Berhasil menukar 50 skor untuk +2 Hint!", "success");
    } else if (st.hintsLeft === 0) {
      st.hintsLeft += 1;
      window.TTSAudio.hint();
      showToast("🆘 +1 Hint Darurat diberikan agar permainan tetap lanjut!", "warn");
    }
    updateHUD();
    saveStore();
    focusHiddenInput();
  }

  function checkCells(cells, scopeLabel) {
    const st = getThemeState();
    if (paused || isSessionEnded(st)) return;

    let filled = 0;
    let wrong = 0;
    const wrongCoords = [];
    const wrongList = [];
    const correctList = [];

    cells.forEach(([r, c]) => {
      const val = st.entries[r][c];
      if (!val) return;
      filled += 1;
      if (val !== cellMeta[r][c].answer) {
        wrong += 1;
        wrongCoords.push([r, c]);
        wrongList.push(`${r},${c}`);
      } else {
        correctList.push([r, c]);
      }
    });

    if (filled === 0) {
      showToast(`Belum ada huruf yang diisi pada ${scopeLabel}.`, "warn");
      return;
    }

    wrongList.forEach((k) => wrongFlashCells.add(k));
    if (wrong > 0) {
      st.score = Math.max(0, st.score - wrong * 5);
      window.TTSAudio.error();
      const msg = `Ditemukan ${wrong} huruf keliru pada ${scopeLabel} yang ditandai merah (skor -${wrong * 5}).`;
      showGameAlert(msg);
      showWrongAlertModal("Jawaban Salah!", msg, wrongCoords[0]);
    } else {
      hideGameAlert();
      window.TTSAudio.tap();
      flashCellsCorrect(correctList);
      showToast(`Semua ${filled} huruf pada ${scopeLabel} sudah benar!`, "success");
    }

    refreshGridView();
    updateHUD();
    saveStore();
    if (!hasOpenModal()) focusHiddenInput();
  }

  function checkActiveWord() {
    const clue = getActiveClue();
    checkCells(clue.cells, `${clue.number} ${clue.dir === "across" ? "Mendatar" : "Menurun"}`);
  }

  function checkAllBoard() {
    const cells = [];
    for (let r = 0; r < currentPuzzle.rows; r++) {
      for (let c = 0; c < currentPuzzle.cols; c++) {
        if (!cellMeta[r][c].isBlock) cells.push([r, c]);
      }
    }
    checkCells(cells, "seluruh papan");
  }

  function clearActiveWord() {
    const st = getThemeState();
    if (paused || isSessionEnded(st)) return;
    const clue = getActiveClue();
    if (st.solvedClues[clue.id]) return;

    let cleared = 0;
    clue.cells.forEach(([r, c]) => {
      if (!isCellLocked(r, c) && st.entries[r][c] !== "") {
        st.entries[r][c] = "";
        wrongFlashCells.delete(`${r},${c}`);
        cleared += 1;
      }
    });

    if (cleared > 0) {
      if (wrongFlashCells.size === 0) hideGameAlert();
      window.TTSAudio.erase();
      selectClue(clue.id, true);
      saveStore();
    } else {
      showToast("Tidak ada huruf yang bisa dihapus pada kata ini.", "warn");
    }
    focusHiddenInput();
  }

  function applyRevealAllAnswers() {
    const st = getThemeState();
    st.revealed = true;
    paused = false;
    wrongFlashCells.clear();
    hideGameAlert();

    for (let r = 0; r < currentPuzzle.rows; r++) {
      for (let c = 0; c < currentPuzzle.cols; c++) {
        if (!cellMeta[r][c].isBlock) {
          if (st.entries[r][c] !== cellMeta[r][c].answer) {
            st.hintCells[r][c] = true;
          }
          st.entries[r][c] = cellMeta[r][c].answer;
        }
      }
    }
    allClues.forEach((clue) => {
      st.solvedClues[clue.id] = true;
      st.hintedWords[clue.id] = true;
    });

    refreshGridView();
    renderClueLists();
    updatePauseUI();
    updateHUD();
    saveStore();
    showToast("Seluruh kunci jawaban ditampilkan.", "warn");
  }

  function revealAllAnswers() {
    openConfirm(
      "Tampilkan Kunci Jawaban?",
      "Seluruh jawaban akan dibuka dan sesi saat ini tidak masuk skor rekor. Kamu tetap bisa menekan Reset kapan saja untuk bermain lagi.",
      applyRevealAllAnswers
    );
  }

  function applyResetCurrentTheme(toastMsg = "Permainan di-reset ke 15:00.") {
    store.states[stateKey()] = createEmptyThemeState(currentPuzzle);
    paused = false;
    wrongFlashCells.clear();
    hideGameAlert();
    renderGrid();
    renderClueLists();
    selectClue(allClues[0].id, true);
    updatePauseUI();
    updateHUD();
    saveStore();
    if (toastMsg) showToast(toastMsg, "success");
    focusHiddenInput();
  }

  function resetCurrentTheme() {
    openConfirm(
      "Reset Permainan?",
      `Semua isian, skor, dan waktu (15:00) untuk "${currentTheme.title} — ${currentPuzzle.setTitle}" akan dikembalikan ke awal.`,
      () => applyResetCurrentTheme("Permainan di-reset ke 15:00.")
    );
  }

  function handleVictory() {
    const st = getThemeState();
    if (st.completed) return;
    st.completed = true;
    paused = false;

    const usedSec = Math.max(0, COUNTDOWN_SECONDS - st.remainingSec);
    const timeBonus = Math.round(st.remainingSec / 3);
    st.score += timeBonus;

    let stars = 3;
    if (st.hintsUsed >= 5) stars = 1;
    else if (st.hintsUsed >= 2) stars = 2;

    const key = stateKey();
    const prevBest = store.bestStats[key];
    if (!prevBest || st.score > prevBest.bestScore) {
      store.bestStats[key] = {
        bestScore: st.score,
        bestTime: usedSec,
        stars,
      };
    }

    saveStore();
    window.TTSAudio.win();
    launchConfetti();

    els.winStars.textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
    els.winSubtitle.textContent = `"${currentTheme.title}" (${currentPuzzle.setTitle} • Sisa waktu ${formatTime(st.remainingSec)}) tuntas${timeBonus > 0 ? ` (+${timeBonus} bonus kecepatan!)` : "!"}`;
    els.winTime.textContent = formatTime(usedSec);
    els.winScore.textContent = String(st.score);
    els.winHints.textContent = String(st.hintsUsed);

    setTimeout(() => openModal(els.modalWin), 380);
  }

  // Modals & Theme Picker
  function hasOpenModal() {
    return [els.modalThemes, els.modalHelp, els.modalConfirm, els.modalWin, els.modalAlert, els.modalTimeout].some(
      (m) => m && !m.classList.contains("hidden")
    );
  }

  function showGameAlert(message) {
    if (!els.gameAlert || !els.gameAlertText) return;
    els.gameAlertText.textContent = message;
    els.gameAlert.classList.remove("hidden");
  }

  function hideGameAlert() {
    if (!els.gameAlert) return;
    els.gameAlert.classList.add("hidden");
  }

  function showWrongAlertModal(title, msg, focusCell = null) {
    if (!els.modalAlert) return;
    els.modalAlertTitle.textContent = title;
    els.modalAlertMsg.textContent = msg;
    pendingAlertFocusCell = focusCell;
    openModal(els.modalAlert);
  }

  function closeAlertModal() {
    if (!els.modalAlert || els.modalAlert.classList.contains("hidden")) return;
    els.modalAlert.classList.add("hidden");
    if (pendingAlertFocusCell) {
      activeRow = pendingAlertFocusCell[0];
      activeCol = pendingAlertFocusCell[1];
      pendingAlertFocusCell = null;
      refreshGridView();
      updateHUD();
    }
    focusHiddenInput();
  }

  function openModal(modal) {
    modal.classList.remove("hidden");
  }

  function closeModal(modal) {
    modal.classList.add("hidden");
    focusHiddenInput();
  }

  function openConfirm(title, msg, onConfirm) {
    els.modalConfirmTitle.textContent = title;
    els.modalConfirmMsg.textContent = msg;
    confirmCallback = onConfirm;
    openModal(els.modalConfirm);
  }

  function renderThemePicker() {
    els.themeList.innerHTML = "";
    THEME_ORDER.forEach((id) => {
      const theme = PUZZLES[id];
      const isCurrentTheme = id === currentTheme.id;

      const card = document.createElement("div");
      card.className = `theme-card${isCurrentTheme ? " active" : ""}`;

      const top = document.createElement("div");
      top.className = "theme-card-top";

      const info = document.createElement("div");
      info.className = "theme-card-info";
      info.innerHTML = `
        <h3><span class="theme-swatch" style="background:${theme.accent}"></span>${theme.title}</h3>
        <p>${theme.subtitle}</p>
      `;

      top.appendChild(info);
      card.appendChild(top);

      const setsRow = document.createElement("div");
      setsRow.className = "theme-sets-row";

      theme.sets.forEach((s, idx) => {
        const st = getThemeState(id, idx);
        const solvedCount = Object.keys(st.solvedClues).length;
        const isCurrent = isCurrentTheme && idx === currentSetIndex;

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `set-btn${isCurrent ? " active" : ""}${st.completed ? " done" : ""}`;

        let statusText = `${solvedCount}/20`;
        if (st.completed) statusText = "✓ Tuntas";
        else if (st.revealed) statusText = "Solusi";
        else if (st.timeUp) statusText = "Waktu Habis";

        btn.innerHTML = `<span>${s.setTitle}</span> <span class="set-btn-sub">${statusText}</span>`;
        btn.addEventListener("click", () => {
          closeModal(els.modalThemes);
          if (!isCurrent) {
            loadPuzzle(id, idx);
            showToast(`Memuat ${theme.title} (${s.setTitle})`, "info");
          }
        });
        setsRow.appendChild(btn);
      });

      card.appendChild(setsRow);
      els.themeList.appendChild(card);
    });
  }

  // Toast Notification
  function showToast(message, type = "info") {
    const toast = document.createElement("div");
    toast.className = `toast toast--${type}`;
    toast.textContent = message;
    els.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transition = "opacity 0.2s ease";
      setTimeout(() => toast.remove(), 220);
    }, 2800);
  }

  // Lightweight Confetti Animation
  function launchConfetti() {
    const canvas = els.confettiCanvas;
    const ctx = canvas.getContext("2d");
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    canvas.classList.remove("hidden");

    const colors = ["#2563eb", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6"];
    const pieces = Array.from({ length: 110 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * -canvas.height * 0.5,
      w: 6 + Math.random() * 6,
      h: 8 + Math.random() * 6,
      vx: -2 + Math.random() * 4,
      vy: 2.5 + Math.random() * 4,
      rot: Math.random() * Math.PI * 2,
      vr: -0.1 + Math.random() * 0.2,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));

    let frame = 0;
    function tick() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      pieces.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      frame += 1;
      if (frame < 165) {
        requestAnimationFrame(tick);
      } else {
        canvas.classList.add("hidden");
      }
    }
    requestAnimationFrame(tick);
  }

  // Event Wiring
  function bindEvents() {
    // Grid clicks
    els.grid.addEventListener("click", (e) => {
      const cell = e.target.closest(".cell--playable");
      if (!cell) return;
      clickCell(Number(cell.dataset.r), Number(cell.dataset.c));
    });

    // Hidden input handling (supports both Desktop & Mobile soft keyboards)
    els.hiddenInput.addEventListener("beforeinput", (e) => {
      if (e.inputType === "deleteContentBackward") {
        e.preventDefault();
        handleBackspace();
      }
    });

    els.hiddenInput.addEventListener("input", () => {
      const raw = els.hiddenInput.value.replace(/[^a-zA-Z]/g, "");
      els.hiddenInput.value = "";
      if (!raw) return;
      for (const ch of raw) {
        handleLetterInput(ch);
      }
    });

    // Document-wide keyboard handler when no modal is open
    document.addEventListener("keydown", (e) => {
      if (els.modalAlert && !els.modalAlert.classList.contains("hidden")) {
        if (e.key === "Escape" || e.key === "Enter") {
          e.preventDefault();
          closeAlertModal();
        }
        return;
      }
      if (e.key === "Escape") {
        [els.modalThemes, els.modalHelp, els.modalConfirm, els.modalWin, els.modalTimeout].forEach((m) => {
          if (m && !m.classList.contains("hidden")) closeModal(m);
        });
        return;
      }
      if (hasOpenModal() || paused) return;

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        handleBackspace();
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        moveByArrow(0, 1);
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        moveByArrow(0, -1);
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        moveByArrow(1, 0);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        moveByArrow(-1, 0);
        return;
      }
      if (e.key === " ") {
        e.preventDefault();
        toggleDirection();
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        cycleClue(e.shiftKey ? -1 : 1);
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        cycleClue(1);
        return;
      }

      // If focus drifted onto a button and user types a letter directly, capture it!
      if (/^[a-zA-Z]$/.test(e.key) && document.activeElement !== els.hiddenInput) {
        e.preventDefault();
        focusHiddenInput();
        handleLetterInput(e.key);
      }
    });

    // Virtual Keyboard
    els.virtualKb.addEventListener("click", (e) => {
      const btn = e.target.closest(".kb-key");
      if (!btn) return;
      const key = btn.dataset.key;
      const action = btn.dataset.action;
      if (key) {
        handleLetterInput(key);
      } else if (action === "backspace") {
        handleBackspace();
      } else if (action === "dir") {
        toggleDirection();
      }
      focusHiddenInput();
    });

    // Active clue navigation
    els.btnPrevClue.addEventListener("click", () => cycleClue(-1));
    els.btnNextClue.addEventListener("click", () => cycleClue(1));
    els.btnToggleDir.addEventListener("click", toggleDirection);

    // Clue mobile tabs
    els.clueTabs.forEach((tab) => {
      tab.addEventListener("click", () => setClueTab(tab.dataset.tab));
    });

    // Toolbar actions
    els.btnHintLetter.addEventListener("click", useHintLetter);
    els.btnHintWord.addEventListener("click", useHintWord);
    els.btnBuyHint.addEventListener("click", buyOrEmergencyHint);
    els.btnCheckWord.addEventListener("click", checkActiveWord);
    els.btnCheckAll.addEventListener("click", checkAllBoard);
    els.btnClearWord.addEventListener("click", clearActiveWord);
    els.btnRevealAll.addEventListener("click", revealAllAnswers);
    els.btnReset.addEventListener("click", resetCurrentTheme);

    els.btnToggleKb.addEventListener("click", () => {
      store.prefs.virtualKb = !store.prefs.virtualKb;
      applyPrefsUI();
      saveStore();
      focusHiddenInput();
    });

    // Topbar actions
    els.btnPause.addEventListener("click", togglePause);
    els.btnResumeOverlay.addEventListener("click", togglePause);

    els.btnAutoCheck.addEventListener("click", () => {
      store.prefs.autoCheck = !store.prefs.autoCheck;
      applyPrefsUI();
      saveStore();
      showToast(
        store.prefs.autoCheck
          ? "Cek Instan aktif: huruf salah langsung ditandai merah."
          : "Cek Instan dimatikan.",
        "info"
      );
      focusHiddenInput();
    });

    els.btnSound.addEventListener("click", () => {
      store.prefs.sound = !store.prefs.sound;
      applyPrefsUI();
      saveStore();
      if (store.prefs.sound) window.TTSAudio.tap();
      focusHiddenInput();
    });

    els.btnDarkMode.addEventListener("click", () => {
      store.prefs.darkMode = !store.prefs.darkMode;
      applyPrefsUI();
      saveStore();
      focusHiddenInput();
    });

    els.themeBtn.addEventListener("click", () => {
      renderThemePicker();
      openModal(els.modalThemes);
    });

    if (els.btnNextSet) {
      els.btnNextSet.addEventListener("click", () => {
        const nextIdx = (currentSetIndex + 1) % currentTheme.sets.length;
        loadPuzzle(currentTheme.id, nextIdx);
        showToast(`Beralih ke ${currentTheme.title} — Paket ${nextIdx + 1}/${currentTheme.sets.length}`, "info");
        focusHiddenInput();
      });
    }

    els.btnHelp.addEventListener("click", () => openModal(els.modalHelp));

    // Modal closers
    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const modal = document.getElementById(btn.dataset.close);
        if (modal) closeModal(modal);
      });
    });

    [els.modalThemes, els.modalHelp, els.modalConfirm, els.modalWin, els.modalTimeout].forEach((backdrop) => {
      if (backdrop) {
        backdrop.addEventListener("click", (e) => {
          if (e.target === backdrop) closeModal(backdrop);
        });
      }
    });

    if (els.btnTimeoutReveal) {
      els.btnTimeoutReveal.addEventListener("click", () => {
        closeModal(els.modalTimeout);
        applyRevealAllAnswers();
      });
    }

    if (els.btnTimeoutReplay) {
      els.btnTimeoutReplay.addEventListener("click", () => {
        closeModal(els.modalTimeout);
        applyResetCurrentTheme("Timer diulang ke 15:00!");
      });
    }

    if (els.btnCloseAlert) {
      els.btnCloseAlert.addEventListener("click", () => {
        hideGameAlert();
        focusHiddenInput();
      });
    }

    if (els.btnAlertOk) {
      els.btnAlertOk.addEventListener("click", closeAlertModal);
    }

    if (els.modalAlert) {
      els.modalAlert.addEventListener("click", (e) => {
        if (e.target === els.modalAlert) closeAlertModal();
      });
    }

    els.btnConfirmYes.addEventListener("click", () => {
      const cb = confirmCallback;
      confirmCallback = null;
      closeModal(els.modalConfirm);
      if (cb) cb();
    });

    els.btnWinThemes.addEventListener("click", () => {
      closeModal(els.modalWin);
      renderThemePicker();
      openModal(els.modalThemes);
    });

    els.btnWinReplay.addEventListener("click", () => {
      closeModal(els.modalWin);
      applyResetCurrentTheme(null);
    });

    if (els.btnWinNextSet) {
      els.btnWinNextSet.addEventListener("click", () => {
        closeModal(els.modalWin);
        const nextIdx = (currentSetIndex + 1) % currentTheme.sets.length;
        loadPuzzle(currentTheme.id, nextIdx);
        showToast(`Memulai ${currentTheme.title} — Paket ${nextIdx + 1}/${currentTheme.sets.length}`, "info");
        focusHiddenInput();
      });
    }
  }

  // Initialize App
  applyPrefsUI();
  bindEvents();
  loadPuzzle(store.prefs.activeThemeId, store.prefs.activeSetIndex);
})();
