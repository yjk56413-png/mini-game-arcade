(() => {
  "use strict";

  const ROUND_SECONDS = 60;
  const STORAGE_BEST_KEY = "juicy_slash_best_score_v1";
  const STORAGE_SOUND_KEY = "juicy_slash_sound_v1";
  const COMBO_WINDOW_SEC = 0.28;
  const BLADE_LIFE_MS = 145;

  // Fruit & hazard definitions (all artwork drawn procedurally via Canvas 2D)
  const FRUIT_CATALOG = [
    {
      id: "watermelon",
      name: "Watermelon",
      points: 10,
      radiusScale: 1.12,
      rindColor: "#1f9d55",
      stripeColor: "#0e5a2f",
      pithColor: "#d9f99d",
      fleshColor: "#ff4769",
      juiceColor: "#ff4769",
      weight: 22
    },
    {
      id: "orange",
      name: "Orange",
      points: 10,
      radiusScale: 0.96,
      rindColor: "#ff8c24",
      pithColor: "#fff1d0",
      fleshColor: "#ffa726",
      juiceColor: "#ff9b26",
      weight: 22
    },
    {
      id: "apple",
      name: "Apple",
      points: 10,
      radiusScale: 0.95,
      rindColor: "#e63946",
      highlightColor: "#ff758f",
      fleshColor: "#fff6dc",
      juiceColor: "#ff6b6b",
      weight: 20
    },
    {
      id: "kiwi",
      name: "Kiwi",
      points: 15,
      radiusScale: 0.88,
      rindColor: "#8c6239",
      fleshColor: "#7bed5f",
      coreColor: "#dfffbe",
      juiceColor: "#7bed5f",
      weight: 16
    },
    {
      id: "strawberry",
      name: "Strawberry",
      points: 15,
      radiusScale: 0.9,
      rindColor: "#ff2e63",
      fleshColor: "#ff7597",
      juiceColor: "#ff3b73",
      weight: 16
    },
    {
      id: "dragonfruit",
      name: "Dragonfruit",
      points: 20,
      radiusScale: 1.02,
      rindColor: "#e81cff",
      finColor: "#70e000",
      fleshColor: "#f8f9fa",
      juiceColor: "#f74bff",
      weight: 12
    }
  ];

  const STARFRUIT_SPEC = {
    id: "starfruit",
    name: "Golden Starfruit",
    points: 50,
    timeBonus: 3,
    radiusScale: 1.02,
    rindColor: "#ffd24c",
    fleshColor: "#fff5b8",
    juiceColor: "#ffd24c"
  };

  // Safe localStorage helpers
  function safeGetStorage(key, fallback) {
    try {
      const value = window.localStorage.getItem(key);
      return value !== null ? value : fallback;
    } catch {
      return fallback;
    }
  }

  function safeSetStorage(key, value) {
    try {
      window.localStorage.setItem(key, String(value));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  // Procedural Web Audio API Sound Engine (zero external files needed)
  class SoundEngine {
    constructor(enabled) {
      this.enabled = enabled;
      this.ctx = null;
      this.noiseBuffer = null;
      this.lastWhooshAt = 0;
    }

    ensureContext() {
      if (!this.enabled) return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    createNoiseBuffer(ctx) {
      const length = Math.floor(ctx.sampleRate * 0.45);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag);
      if (this.enabled) {
        this.ensureContext();
      }
    }

    playWhoosh(speedNorm = 0.5) {
      const ctx = this.ensureContext();
      if (!ctx || !this.noiseBuffer) return;

      const nowMs = performance.now();
      if (nowMs - this.lastWhooshAt < 95) return;
      this.lastWhooshAt = nowMs;

      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      const baseFreq = 650 + speedNorm * 950;
      filter.frequency.setValueAtTime(baseFreq, t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(220, baseFreq * 0.45), t + 0.11);
      filter.Q.value = 1.6;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.06 + speedNorm * 0.05, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.13);
    }

    playSlice(comboIndex = 1, isSpecial = false) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const t = ctx.currentTime;
      const pitchBoost = Math.min(comboIndex - 1, 6) * 45;

      // Crisp wet pop oscillator
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isSpecial ? "triangle" : "sine";
      osc.frequency.setValueAtTime((isSpecial ? 620 : 340) + pitchBoost, t);
      osc.frequency.exponentialRampToValueAtTime((isSpecial ? 1240 : 720) + pitchBoost, t + 0.08);

      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.15);

      // Juicy splash burst
      if (this.noiseBuffer) {
        const splash = ctx.createBufferSource();
        splash.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.setValueAtTime(1400, t);

        const sGain = ctx.createGain();
        sGain.gain.setValueAtTime(0.08, t);
        sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);

        splash.connect(hp);
        hp.connect(sGain);
        sGain.connect(ctx.destination);
        splash.start(t);
        splash.stop(t + 0.09);
      }

      if (isSpecial) {
        this.playArpeggio([784, 988, 1175, 1568], 0.045, 0.11);
      }
    }

    playCombo(count) {
      const base = 523.25; // C5
      const notes = [base, base * 1.25, base * 1.5];
      if (count >= 4) notes.push(base * 2);
      if (count >= 5) notes.push(base * 2.5);
      this.playArpeggio(notes, 0.055, 0.12);
    }

    playBomb() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;

      // Sub-bass impact
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(150, t);
      osc.frequency.exponentialRampToValueAtTime(36, t + 0.36);

      gain.gain.setValueAtTime(0.26, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);

      if (this.noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(950, t);
        lp.frequency.exponentialRampToValueAtTime(160, t + 0.36);

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.24, t);
        nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);

        noise.connect(lp);
        lp.connect(nGain);
        nGain.connect(ctx.destination);
        noise.start(t);
        noise.stop(t + 0.4);
      }
    }

    playTick() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(880, t);
      gain.gain.setValueAtTime(0.045, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.06);
    }

    playGameStart() {
      this.playArpeggio([440, 554.37, 659.25, 880], 0.055, 0.11);
    }

    playGameOver() {
      this.playArpeggio([659.25, 587.33, 523.25, 392.0], 0.09, 0.13);
    }

    playArpeggio(freqs, stepSec, peakGain) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t0 = ctx.currentTime;
      freqs.forEach((freq, idx) => {
        const t = t0 + idx * stepSec;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(peakGain, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.2);
      });
    }
  }

  // Geometry helper: exact line segment to circle intersection (prevents fast-swipe tunneling)
  function segmentIntersectsCircle(x1, y1, x2, y2, cx, cy, r) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) {
      return Math.hypot(cx - x1, cy - y1) <= r;
    }
    let t = ((cx - x1) * dx + (cy - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const closestX = x1 + t * dx;
    const closestY = y1 + t * dy;
    const distSq = (cx - closestX) * (cx - closestX) + (cy - closestY) * (cy - closestY);
    return distSq <= r * r;
  }

  function randomRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function pickWeightedFruit() {
    let total = 0;
    for (const item of FRUIT_CATALOG) total += item.weight;
    let roll = Math.random() * total;
    for (const item of FRUIT_CATALOG) {
      roll -= item.weight;
      if (roll <= 0) return item;
    }
    return FRUIT_CATALOG[0];
  }

  // DOM References
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("scoreValue");
  const bestScoreEl = document.getElementById("bestScoreValue");
  const timerEl = document.getElementById("timerValue");
  const timerPill = document.getElementById("timerPill");

  const soundBtn = document.getElementById("soundBtn");
  const soundLabel = document.getElementById("soundLabel");
  const pauseBtn = document.getElementById("pauseBtn");
  const pauseBtnText = document.getElementById("pauseBtnText");
  const pauseIcon = document.getElementById("pauseIcon");
  const resumeIcon = document.getElementById("resumeIcon");
  const restartHudBtn = document.getElementById("restartHudBtn");

  const startOverlay = document.getElementById("startOverlay");
  const pauseOverlay = document.getElementById("pauseOverlay");
  const gameOverOverlay = document.getElementById("gameOverOverlay");

  const startBtn = document.getElementById("startBtn");
  const resumeBtn = document.getElementById("resumeBtn");
  const pauseRestartBtn = document.getElementById("pauseRestartBtn");
  const playAgainBtn = document.getElementById("playAgainBtn");

  const comboToast = document.getElementById("comboToast");
  const newBestBadge = document.getElementById("newBestBadge");
  const finalScoreEl = document.getElementById("finalScoreValue");
  const rankEl = document.getElementById("rankValue");
  const summaryFruitsEl = document.getElementById("summaryFruits");
  const summaryComboEl = document.getElementById("summaryCombo");
  const summaryBestEl = document.getElementById("summaryBest");

  // Game State
  const initialSoundOn = safeGetStorage(STORAGE_SOUND_KEY, "1") !== "0";
  const sound = new SoundEngine(initialSoundOn);

  const state = {
    mode: "start", // "start" | "playing" | "paused" | "gameover"
    width: 800,
    height: 600,
    dpr: 1,
    score: 0,
    bestScore: parseInt(safeGetStorage(STORAGE_BEST_KEY, "0"), 10) || 0,
    bestScoreAtRoundStart: 0,
    timeLeft: ROUND_SECONDS,
    lastWholeSecond: ROUND_SECONDS,
    elapsedPlayTime: 0,
    spawnTimer: 0.35,
    fruitsSliced: 0,
    bestCombo: 0,
    comboCount: 0,
    comboWindow: 0,
    comboLastX: 0,
    comboLastY: 0,
    shakePower: 0,
    flashAlpha: 0,
    flashColor: "#ffffff",
    entities: [],
    halves: [],
    particles: [],
    splats: [],
    popups: [],
    bladePoints: [],
    ambientMotes: [],
    isSlicing: false,
    activePointerId: null,
    lastFrameTime: performance.now(),
    toastTimer: null
  };

  // Initialize ambient background motes
  function initAmbientMotes() {
    state.ambientMotes = [];
    for (let i = 0; i < 26; i++) {
      state.ambientMotes.push({
        x: Math.random(),
        y: Math.random(),
        r: randomRange(1.5, 4.2),
        vy: randomRange(-0.015, -0.045),
        vx: randomRange(-0.008, 0.008),
        alpha: randomRange(0.12, 0.42),
        hue: Math.random() < 0.5 ? 188 : 335
      });
    }
  }

  // Responsive Canvas Sizing
  function resizeCanvas() {
    const parent = canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(280, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    state.width = w;
    state.height = h;
    state.dpr = dpr;

    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  }

  // UI Synchronization
  function updateSoundUI() {
    soundBtn.setAttribute("aria-pressed", String(sound.enabled));
    soundLabel.textContent = sound.enabled ? "Sound" : "Muted";
  }

  function updateHUD() {
    scoreEl.textContent = String(state.score);
    bestScoreEl.textContent = String(state.bestScore);
    const displaySec = Math.max(0, Math.ceil(state.timeLeft));
    timerEl.textContent = String(displaySec);

    if (state.mode === "playing" && displaySec <= 10 && displaySec > 0) {
      timerPill.classList.add("urgent");
    } else {
      timerPill.classList.remove("urgent");
    }
  }

  function updateControlButtons() {
    const inRound = state.mode === "playing" || state.mode === "paused";
    pauseBtn.disabled = !inRound;
    restartHudBtn.disabled = state.mode === "start";

    const isPaused = state.mode === "paused";
    pauseBtnText.textContent = isPaused ? "Resume" : "Pause";
    pauseIcon.classList.toggle("hidden", isPaused);
    resumeIcon.classList.toggle("hidden", !isPaused);
  }

  function showComboBanner(text) {
    comboToast.textContent = text;
    comboToast.classList.remove("hidden");
    // Restart CSS keyframe animation cleanly
    void comboToast.offsetWidth;
    comboToast.style.animation = "none";
    void comboToast.offsetWidth;
    comboToast.style.animation = "";

    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      comboToast.classList.add("hidden");
    }, 950);
  }

  function flashBonusTimer() {
    timerPill.classList.add("bonus-flash");
    setTimeout(() => timerPill.classList.remove("bonus-flash"), 450);
  }

  function getArcadeRank(score) {
    if (score >= 900) return "Grandmaster of Juice";
    if (score >= 600) return "Arcade Blade Legend";
    if (score >= 400) return "Combo Virtuoso";
    if (score >= 220) return "Swift Slicer";
    if (score >= 100) return "Fruit Contender";
    return "Fresh Apprentice";
  }

  // Round Lifecycle
  function resetRoundData() {
    state.score = 0;
    state.bestScoreAtRoundStart = state.bestScore;
    state.timeLeft = ROUND_SECONDS;
    state.lastWholeSecond = ROUND_SECONDS;
    state.elapsedPlayTime = 0;
    state.spawnTimer = 0.28;
    state.fruitsSliced = 0;
    state.bestCombo = 0;
    state.comboCount = 0;
    state.comboWindow = 0;
    state.shakePower = 0;
    state.flashAlpha = 0;
    state.entities = [];
    state.halves = [];
    state.particles = [];
    state.splats = [];
    state.popups = [];
    state.bladePoints = [];
    state.isSlicing = false;
    state.activePointerId = null;
    comboToast.classList.add("hidden");
  }

  function startGame() {
    sound.ensureContext();
    resetRoundData();
    state.mode = "playing";
    startOverlay.classList.add("hidden");
    pauseOverlay.classList.add("hidden");
    gameOverOverlay.classList.add("hidden");
    updateHUD();
    updateControlButtons();
    sound.playGameStart();
    // Spawn first wave right away for instant action
    spawnWave();
  }

  function pauseGame() {
    if (state.mode !== "playing") return;
    state.mode = "paused";
    state.isSlicing = false;
    state.activePointerId = null;
    state.bladePoints = [];
    pauseOverlay.classList.remove("hidden");
    updateControlButtons();
    updateHUD();
  }

  function resumeGame() {
    if (state.mode !== "paused") return;
    sound.ensureContext();
    state.mode = "playing";
    state.lastFrameTime = performance.now();
    pauseOverlay.classList.add("hidden");
    updateControlButtons();
    updateHUD();
  }

  function togglePause() {
    if (state.mode === "playing") pauseGame();
    else if (state.mode === "paused") resumeGame();
  }

  function endGame() {
    commitPendingCombo();
    state.mode = "gameover";
    state.isSlicing = false;
    state.activePointerId = null;
    state.bladePoints = [];

    const isNewBest = state.score > 0 && state.score > state.bestScoreAtRoundStart;
    if (state.score > state.bestScore) {
      state.bestScore = state.score;
      safeSetStorage(STORAGE_BEST_KEY, state.bestScore);
    }

    // Check against pre-round or updated best
    if (isNewBest) {
      newBestBadge.textContent = "NEW HIGH SCORE!";
      newBestBadge.className = "arcade-badge badge-gold";
    } else {
      newBestBadge.textContent = "TIME'S UP!";
      newBestBadge.className = "arcade-badge badge-pink";
    }

    finalScoreEl.textContent = String(state.score);
    rankEl.textContent = getArcadeRank(state.score);
    summaryFruitsEl.textContent = String(state.fruitsSliced);
    summaryComboEl.textContent = `${state.bestCombo}x`;
    summaryBestEl.textContent = String(state.bestScore);

    updateHUD();
    updateControlButtons();
    comboToast.classList.add("hidden");
    gameOverOverlay.classList.remove("hidden");
    sound.playGameOver();
  }

  function toggleSound() {
    sound.setEnabled(!sound.enabled);
    safeSetStorage(STORAGE_SOUND_KEY, sound.enabled ? "1" : "0");
    updateSoundUI();
  }

  // Spawning & Physics
  function getBaseRadius() {
    const minDim = Math.min(state.width, state.height);
    return Math.max(24, Math.min(44, minDim * 0.068));
  }

  function spawnEntity(kind, spec, xOffsetNorm = null) {
    const W = state.width;
    const H = state.height;
    const baseR = getBaseRadius();
    const radius = baseR * (spec ? spec.radiusScale : 0.94);
    const gravity = H * 1.12;

    const sideLaunch = kind !== "bomb" && Math.random() < 0.24;
    let x, y, targetX, peakY, timeToTarget;

    if (sideLaunch) {
      const fromLeft = Math.random() < 0.5;
      x = fromLeft ? -radius * 0.6 : W + radius * 0.6;
      y = randomRange(H * 0.58, H * 0.8);
      targetX = fromLeft ? randomRange(W * 0.5, W * 0.82) : randomRange(W * 0.18, W * 0.5);
      peakY = randomRange(H * 0.16, H * 0.34);
      const rise = Math.max(H * 0.2, y - peakY);
      const vy = -Math.sqrt(2 * gravity * rise);
      timeToTarget = Math.max(0.55, (-vy / gravity) * 1.35);
      const vx = (targetX - x) / timeToTarget;

      state.entities.push({
        kind,
        spec,
        x,
        y,
        vx,
        vy,
        gravity,
        radius,
        rot: randomRange(0, Math.PI * 2),
        vRot: randomRange(-3.8, 3.8),
        sliced: false,
        pulse: Math.random() * Math.PI * 2
      });
      return;
    }

    const margin = Math.max(radius + 16, W * 0.1);
    x = xOffsetNorm !== null
      ? margin + xOffsetNorm * Math.max(40, W - margin * 2)
      : randomRange(margin, Math.max(margin + 10, W - margin));
    y = H + radius + randomRange(6, 26);

    peakY = randomRange(H * 0.12, H * 0.34);
    const rise = y - peakY;
    const vy = -Math.sqrt(2 * gravity * rise);
    const tApex = -vy / gravity;

    // Aim across the play area toward opposite/central region
    const safeMinX = W * 0.18;
    const safeMaxX = W * 0.82;
    targetX = x < W * 0.5
      ? randomRange(Math.max(safeMinX, x + W * 0.05), safeMaxX)
      : randomRange(safeMinX, Math.min(safeMaxX, x - W * 0.05));
    const vx = (targetX - x) / (tApex * 1.15);

    state.entities.push({
      kind,
      spec,
      x,
      y,
      vx,
      vy,
      gravity,
      radius,
      rot: randomRange(0, Math.PI * 2),
      vRot: randomRange(-3.4, 3.4),
      sliced: false,
      pulse: Math.random() * Math.PI * 2
    });
  }

  function spawnWave() {
    const progress = Math.min(1, state.elapsedPlayTime / ROUND_SECONDS);
    const isFinale = state.timeLeft <= 13;

    const minCount = isFinale ? 3 : progress > 0.45 ? 2 : 1;
    const maxCount = isFinale ? 5 : progress > 0.6 ? 4 : 3;
    const count = Math.floor(randomRange(minCount, maxCount + 0.99));

    // Spread spawn positions nicely across screen width
    for (let i = 0; i < count; i++) {
      const slot = (i + randomRange(0.15, 0.85)) / count;
      const roll = Math.random();

      // Rare golden starfruit (~6% chance)
      if (roll < 0.065) {
        spawnEntity("starfruit", STARFRUIT_SPEC, slot);
      } else {
        spawnEntity("fruit", pickWeightedFruit(), slot);
      }
    }

    // Bomb chance ramps gently after 4 seconds (capped so gameplay stays fun)
    const bombChance = state.elapsedPlayTime < 4 ? 0 : isFinale ? 0.34 : 0.18 + progress * 0.16;
    if (Math.random() < bombChance) {
      spawnEntity("bomb", null);
    }

    // Next wave interval
    state.spawnTimer = isFinale
      ? randomRange(0.75, 1.15)
      : randomRange(1.05 - progress * 0.25, 1.65 - progress * 0.35);
  }

  // Effects & Scoring
  function addPopup(x, y, text, color, scale = 1) {
    const padX = Math.min(state.width * 0.36, 96 * scale);
    state.popups.push({
      x: Math.max(padX, Math.min(state.width - padX, x)),
      y: Math.max(44, Math.min(state.height - 36, y)),
      text,
      color,
      scale,
      life: 0.88,
      maxLife: 0.88,
      vy: -68
    });
  }

  function spawnFruitJuice(entity, sliceAngle) {
    const { x, y, spec, radius } = entity;

    // Background stain splat
    const lobes = [];
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + randomRange(-0.3, 0.3);
      lobes.push({
        dx: Math.cos(ang) * randomRange(radius * 0.25, radius * 0.72),
        dy: Math.sin(ang) * randomRange(radius * 0.25, radius * 0.72),
        r: randomRange(radius * 0.22, radius * 0.48)
      });
    }
    state.splats.push({
      x,
      y,
      r: radius * 0.65,
      color: spec.juiceColor,
      lobes,
      life: 4.2,
      maxLife: 4.2
    });

    // Directional juice droplets
    const dropletCount = entity.kind === "starfruit" ? 26 : 18;
    for (let i = 0; i < dropletCount; i++) {
      const spreadAngle = sliceAngle + (Math.random() < 0.5 ? 0 : Math.PI) + randomRange(-0.95, 0.95);
      const speed = randomRange(110, 420);
      state.particles.push({
        x,
        y,
        vx: Math.cos(spreadAngle) * speed,
        vy: Math.sin(spreadAngle) * speed - randomRange(20, 90),
        gravity: 680,
        r: randomRange(3, 7.5),
        color: entity.kind === "starfruit" && i % 2 === 0 ? "#ffffff" : spec.juiceColor,
        life: randomRange(0.45, 0.8),
        maxLife: 0.8,
        spark: entity.kind === "starfruit" && i % 3 === 0
      });
    }

    // Two spinning sliced halves separating perpendicular to slice angle
    const perpX = -Math.sin(sliceAngle);
    const perpY = Math.cos(sliceAngle);
    const push = randomRange(85, 145);

    for (const side of [-1, 1]) {
      state.halves.push({
        spec,
        x: x + perpX * side * 6,
        y: y + perpY * side * 6,
        vx: entity.vx * 0.75 + perpX * side * push,
        vy: entity.vy * 0.75 + perpY * side * push - 55,
        gravity: entity.gravity,
        radius,
        sliceAngle,
        rot: sliceAngle,
        vRot: side * randomRange(2.4, 5.2),
        side,
        alpha: 1
      });
    }
  }

  function spawnBombExplosion(x, y) {
    state.shakePower = 18;
    state.flashAlpha = 0.55;
    state.flashColor = "#ff4757";

    for (let i = 0; i < 34; i++) {
      const ang = randomRange(0, Math.PI * 2);
      const spd = randomRange(90, 520);
      const isSmoke = i % 3 === 0;
      state.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        gravity: isSmoke ? -40 : 420,
        r: isSmoke ? randomRange(10, 20) : randomRange(3, 7),
        color: isSmoke ? "#3a364f" : i % 2 === 0 ? "#ff4757" : "#ffb703",
        life: randomRange(0.4, 0.85),
        maxLife: 0.85,
        spark: !isSmoke
      });
    }
  }

  function commitPendingCombo() {
    if (state.comboCount >= 3) {
      const bonus = state.comboCount * 10 - 10; // 3x -> +20, 4x -> +30, 5x -> +40
      state.score += bonus;
      if (state.score > state.bestScore) {
        state.bestScore = state.score;
        safeSetStorage(STORAGE_BEST_KEY, state.bestScore);
      }
      if (state.comboCount > state.bestCombo) {
        state.bestCombo = state.comboCount;
      }

      state.shakePower = Math.max(state.shakePower, Math.min(10, state.comboCount * 2));
      addPopup(
        state.comboLastX,
        state.comboLastY - 26,
        `${state.comboCount}x COMBO! +${bonus}`,
        "#42f5ff",
        1.22
      );
      showComboBanner(`${state.comboCount} FRUIT COMBO! +${bonus}`);
      sound.playCombo(state.comboCount);
      updateHUD();
    } else if (state.comboCount > state.bestCombo) {
      state.bestCombo = state.comboCount;
    }

    state.comboCount = 0;
    state.comboWindow = 0;
  }

  function handleSliceHit(entity, sliceAngle) {
    entity.sliced = true;

    if (entity.kind === "bomb") {
      state.comboCount = 0;
      state.comboWindow = 0;
      state.score = Math.max(0, state.score - 20);
      spawnBombExplosion(entity.x, entity.y);
      addPopup(entity.x, entity.y, "-20 BOMB!", "#ff5c6c", 1.25);
      sound.playBomb();
      updateHUD();
      return;
    }

    state.fruitsSliced += 1;
    state.comboCount += 1;
    state.comboWindow = COMBO_WINDOW_SEC;
    state.comboLastX = entity.x;
    state.comboLastY = entity.y;

    const pts = entity.spec.points;
    state.score += pts;

    if (entity.kind === "starfruit") {
      state.timeLeft = Math.min(ROUND_SECONDS + 15, state.timeLeft + entity.spec.timeBonus);
      state.lastWholeSecond = Math.ceil(state.timeLeft);
      flashBonusTimer();
      state.flashAlpha = 0.22;
      state.flashColor = "#ffd24c";
      addPopup(entity.x, entity.y, `+${pts} & +${entity.spec.timeBonus}s!`, "#ffd24c", 1.25);
      sound.playSlice(state.comboCount, true);
    } else {
      addPopup(entity.x, entity.y, `+${pts}`, "#ffffff", 1.0);
      sound.playSlice(state.comboCount, false);
    }

    if (state.score > state.bestScore) {
      state.bestScore = state.score;
      safeSetStorage(STORAGE_BEST_KEY, state.bestScore);
    }

    spawnFruitJuice(entity, sliceAngle);
    updateHUD();
  }

  function processSliceSegment(x1, y1, x2, y2) {
    if (state.mode !== "playing") return;
    const dist = Math.hypot(x2 - x1, y2 - y1);
    if (dist < 2.5) return;

    const speedNorm = Math.min(1, dist / 45);
    if (dist > 14) {
      sound.playWhoosh(speedNorm);
    }

    const sliceAngle = Math.atan2(y2 - y1, x2 - x1);
    for (const entity of state.entities) {
      if (entity.sliced) continue;
      // Slightly generous hitbox on fruits, slightly tighter on bombs for fair arcade feel
      const hitRadius = entity.kind === "bomb" ? entity.radius * 0.86 : entity.radius * 1.08;
      if (segmentIntersectsCircle(x1, y1, x2, y2, entity.x, entity.y, hitRadius)) {
        handleSliceHit(entity, sliceAngle);
      }
    }
  }

  // Pointer Input (Mouse & Touch unified via Pointer Events)
  function getCanvasCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ev.clientX - rect.left,
      y: ev.clientY - rect.top
    };
  }

  function onPointerDown(ev) {
    if (state.mode !== "playing") return;
    if (ev.pointerType === "mouse" && ev.button !== 0) return;

    sound.ensureContext();
    const pos = getCanvasCoords(ev);
    state.isSlicing = true;
    state.activePointerId = ev.pointerId;
    state.bladePoints = [{ x: pos.x, y: pos.y, time: performance.now() }];

    if (canvas.setPointerCapture) {
      try {
        canvas.setPointerCapture(ev.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
    }
  }

  function onPointerMove(ev) {
    if (state.mode !== "playing" || !state.isSlicing) return;
    if (state.activePointerId !== null && ev.pointerId !== state.activePointerId) return;

    const pos = getCanvasCoords(ev);
    const now = performance.now();
    const prev = state.bladePoints[state.bladePoints.length - 1];

    if (prev) {
      processSliceSegment(prev.x, prev.y, pos.x, pos.y);
    }

    state.bladePoints.push({ x: pos.x, y: pos.y, time: now });
  }

  function endSlicing(ev) {
    if (state.activePointerId !== null && ev.pointerId !== state.activePointerId) return;
    state.isSlicing = false;
    state.activePointerId = null;
    if (state.mode === "playing" && state.comboCount >= 3) {
      commitPendingCombo();
    }
  }

  // Update Simulation
  function update(dt, nowMs) {
    // Update ambient background motes in all modes
    for (const mote of state.ambientMotes) {
      mote.x += mote.vx * dt;
      mote.y += mote.vy * dt;
      if (mote.y < -0.05) {
        mote.y = 1.05;
        mote.x = Math.random();
      }
      if (mote.x < -0.05) mote.x = 1.05;
      if (mote.x > 1.05) mote.x = -0.05;
    }

    // Prune expired blade trail points
    while (state.bladePoints.length > 0 && nowMs - state.bladePoints[0].time > BLADE_LIFE_MS) {
      state.bladePoints.shift();
    }

    if (state.mode !== "playing") return;

    // Countdown Timer
    state.timeLeft -= dt;
    state.elapsedPlayTime += dt;

    const ceilSec = Math.max(0, Math.ceil(state.timeLeft));
    if (ceilSec !== state.lastWholeSecond) {
      state.lastWholeSecond = ceilSec;
      updateHUD();
      if (ceilSec <= 5 && ceilSec >= 1) {
        sound.playTick();
      }
    }

    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      updateHUD();
      endGame();
      return;
    }

    // Combo window expiry
    if (state.comboCount > 0) {
      state.comboWindow -= dt;
      if (state.comboWindow <= 0) {
        commitPendingCombo();
      }
    }

    // Wave spawner
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnWave();
    }

    // Screen shake & flash decay
    if (state.shakePower > 0) {
      state.shakePower = Math.max(0, state.shakePower - dt * 44);
    }
    if (state.flashAlpha > 0) {
      state.flashAlpha = Math.max(0, state.flashAlpha - dt * 1.4);
    }

    // Update active fruits & bombs
    const outMargin = state.height + 140;
    for (let i = state.entities.length - 1; i >= 0; i--) {
      const ent = state.entities[i];
      if (ent.sliced) {
        state.entities.splice(i, 1);
        continue;
      }
      ent.x += ent.vx * dt;
      ent.y += ent.vy * dt;
      ent.vy += ent.gravity * dt;
      ent.rot += ent.vRot * dt;
      ent.pulse += dt * 7;

      // Occasional spark from lit bomb fuse
      if (ent.kind === "bomb" && Math.random() < 0.45) {
        const fuseAngle = ent.rot - Math.PI * 0.45;
        const fx = ent.x + Math.cos(fuseAngle) * (ent.radius * 1.18);
        const fy = ent.y + Math.sin(fuseAngle) * (ent.radius * 1.18);
        state.particles.push({
          x: fx,
          y: fy,
          vx: randomRange(-45, 45),
          vy: randomRange(-70, -10),
          gravity: 220,
          r: randomRange(1.8, 3.4),
          color: Math.random() < 0.5 ? "#ffd24c" : "#ff5722",
          life: 0.22,
          maxLife: 0.22,
          spark: true
        });
      }

      if (ent.y > outMargin && ent.vy > 0) {
        state.entities.splice(i, 1);
      }
    }

    // Update sliced fruit halves
    for (let i = state.halves.length - 1; i >= 0; i--) {
      const h = state.halves[i];
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.vy += h.gravity * dt;
      h.rot += h.vRot * dt;
      if (h.y > outMargin) {
        state.halves.splice(i, 1);
      }
    }

    // Update particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
    }

    // Update background splats
    for (let i = state.splats.length - 1; i >= 0; i--) {
      const s = state.splats[i];
      s.life -= dt;
      if (s.life <= 0) {
        state.splats.splice(i, 1);
      }
    }

    // Update floating score popups
    for (let i = state.popups.length - 1; i >= 0; i--) {
      const pop = state.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        state.popups.splice(i, 1);
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= 0.94;
    }
  }

  // Procedural Vector Artwork Rendering
  function drawFruitArt(spec, r, isInterior = false) {
    const id = spec.id;

    if (id === "watermelon") {
      // Outer dark green rind
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = spec.rindColor;
      ctx.fill();

      if (!isInterior) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.strokeStyle = spec.stripeColor;
        ctx.lineWidth = r * 0.16;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.arc(i * r * 0.42, 0, r * 0.95, -Math.PI * 0.45, Math.PI * 0.45);
          ctx.stroke();
        }
        ctx.restore();
      } else {
        // Pith + crimson flesh + black seeds
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.87, 0, Math.PI * 2);
        ctx.fillStyle = spec.pithColor;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
        ctx.fillStyle = spec.fleshColor;
        ctx.fill();

        ctx.fillStyle = "#1b1426";
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const sx = Math.cos(a) * r * 0.44;
          const sy = Math.sin(a) * r * 0.44;
          ctx.beginPath();
          ctx.ellipse(sx, sy, r * 0.06, r * 0.035, a, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (id === "orange") {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.15, 0, 0, r);
      grad.addColorStop(0, "#ffbe4f");
      grad.addColorStop(1, "#f26b1d");
      ctx.fillStyle = grad;
      ctx.fill();

      if (isInterior) {
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
        ctx.fillStyle = spec.pithColor;
        ctx.fill();

        ctx.fillStyle = spec.fleshColor;
        for (let i = 0; i < 8; i++) {
          const a0 = (i / 8) * Math.PI * 2 + 0.06;
          const a1 = ((i + 1) / 8) * Math.PI * 2 - 0.06;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, r * 0.78, a0, a1);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        // Fresh green leaf at top
        ctx.beginPath();
        ctx.ellipse(r * 0.18, -r * 0.92, r * 0.28, r * 0.13, -0.45, 0, Math.PI * 2);
        ctx.fillStyle = "#38e58d";
        ctx.fill();
      }
    } else if (id === "apple") {
      // Apple silhouette
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.72);
      ctx.bezierCurveTo(r * 0.65, -r * 1.12, r * 1.15, -r * 0.2, r * 0.86, r * 0.56);
      ctx.bezierCurveTo(r * 0.62, r * 1.08, r * 0.16, r * 0.98, 0, r * 0.82);
      ctx.bezierCurveTo(-r * 0.16, r * 0.98, -r * 0.62, r * 1.08, -r * 0.86, r * 0.56);
      ctx.bezierCurveTo(-r * 1.15, -r * 0.2, -r * 0.65, -r * 1.12, 0, -r * 0.72);
      ctx.closePath();

      if (isInterior) {
        ctx.fillStyle = spec.rindColor;
        ctx.fill();
        ctx.save();
        ctx.scale(0.86, 0.86);
        ctx.fillStyle = spec.fleshColor;
        ctx.fill();
        ctx.restore();
        // Twin core seeds
        ctx.fillStyle = "#4b2e19";
        ctx.beginPath();
        ctx.ellipse(-r * 0.12, 0, r * 0.05, r * 0.09, -0.25, 0, Math.PI * 2);
        ctx.ellipse(r * 0.12, 0, r * 0.05, r * 0.09, 0.25, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
        grad.addColorStop(0, "#ff6b81");
        grad.addColorStop(1, "#c9184a");
        ctx.fillStyle = grad;
        ctx.fill();
      }

      // Stem & leaf
      ctx.strokeStyle = "#6c4624";
      ctx.lineWidth = r * 0.11;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.72);
      ctx.quadraticCurveTo(r * 0.08, -r * 1.05, r * 0.2, -r * 1.12);
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(-r * 0.22, -r * 0.96, r * 0.24, r * 0.11, 0.35, 0, Math.PI * 2);
      ctx.fillStyle = "#2ed573";
      ctx.fill();
    } else if (id === "kiwi") {
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.92, r * 1.04, 0, 0, Math.PI * 2);
      ctx.fillStyle = spec.rindColor;
      ctx.fill();

      if (isInterior) {
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.82, r * 0.94, 0, 0, Math.PI * 2);
        ctx.fillStyle = spec.fleshColor;
        ctx.fill();

        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.3, r * 0.36, 0, 0, Math.PI * 2);
        ctx.fillStyle = spec.coreColor;
        ctx.fill();

        ctx.fillStyle = "#171421";
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.54, r * 0.036, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Subtle fuzzy texture rings
        ctx.strokeStyle = "rgba(55, 34, 15, 0.35)";
        ctx.lineWidth = r * 0.06;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.62, 0.4, 2.3);
        ctx.stroke();
      }
    } else if (id === "strawberry") {
      // Plump berry body
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.78);
      ctx.bezierCurveTo(r * 0.98, -r * 0.75, r * 1.05, r * 0.18, 0, r * 1.06);
      ctx.bezierCurveTo(-r * 1.05, r * 0.18, -r * 0.98, -r * 0.75, 0, -r * 0.78);
      ctx.closePath();

      if (isInterior) {
        ctx.fillStyle = spec.rindColor;
        ctx.fill();
        ctx.save();
        ctx.scale(0.8, 0.8);
        ctx.fillStyle = spec.fleshColor;
        ctx.fill();
        ctx.restore();
      } else {
        const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
        grad.addColorStop(0, "#ff5c8a");
        grad.addColorStop(1, "#d90429");
        ctx.fillStyle = grad;
        ctx.fill();

        // Golden seeds
        ctx.fillStyle = "#ffe66d";
        const seedCoords = [
          [-0.36, -0.2], [0, -0.25], [0.36, -0.2],
          [-0.28, 0.15], [0.05, 0.12], [0.32, 0.16],
          [-0.14, 0.48], [0.16, 0.48]
        ];
        for (const [sx, sy] of seedCoords) {
          ctx.beginPath();
          ctx.arc(sx * r, sy * r, r * 0.045, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Leafy crown
      ctx.fillStyle = "#2ec4b6";
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.ellipse(i * r * 0.19, -r * 0.78, r * 0.22, r * 0.1, i * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === "dragonfruit") {
      // Lime fins behind magenta body
      ctx.fillStyle = spec.finColor;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(r * 0.72, -r * 0.16);
        ctx.lineTo(r * 1.14, 0);
        ctx.lineTo(r * 0.72, r * 0.16);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
      ctx.fillStyle = spec.rindColor;
      ctx.fill();

      if (isInterior) {
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
        ctx.fillStyle = spec.fleshColor;
        ctx.fill();

        ctx.fillStyle = "#171421";
        for (let i = 0; i < 14; i++) {
          const a = i * 2.399;
          const dist = Math.sqrt((i + 0.5) / 14) * r * 0.62;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist, r * 0.036, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (id === "starfruit") {
      // Radiant 5-pointed starfruit
      ctx.beginPath();
      const spikes = 5;
      for (let i = 0; i < spikes * 2; i++) {
        const rad = i % 2 === 0 ? r * 1.14 : r * 0.56;
        const a = (i * Math.PI) / spikes - Math.PI / 2;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      const grad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.15);
      grad.addColorStop(0, "#fff8cc");
      grad.addColorStop(0.55, "#ffd24c");
      grad.addColorStop(1, "#ff8c24");
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = "#fff4b0";
      ctx.lineWidth = r * 0.07;
      ctx.stroke();

      if (isInterior) {
        ctx.save();
        ctx.scale(0.68, 0.68);
        ctx.fillStyle = spec.fleshColor;
        ctx.fill();
        ctx.restore();
      }
    }

    // Crisp glossy highlight on whole fruits
    if (!isInterior) {
      ctx.beginPath();
      ctx.ellipse(-r * 0.32, -r * 0.34, r * 0.24, r * 0.12, -0.6, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
      ctx.fill();
    }
  }

  function drawBomb(ent) {
    const r = ent.radius;
    const pulse = 0.5 + 0.5 * Math.sin(ent.pulse * 1.8);

    ctx.save();
    ctx.translate(ent.x, ent.y);
    ctx.rotate(ent.rot);

    // Pulsing danger halo
    ctx.beginPath();
    ctx.arc(0, 0, r * (1.16 + pulse * 0.12), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 71, 87, ${0.14 + pulse * 0.2})`;
    ctx.fill();

    // Fuse stem
    ctx.strokeStyle = "#d4a373";
    ctx.lineWidth = r * 0.14;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.85);
    ctx.quadraticCurveTo(r * 0.22, -r * 1.2, r * 0.08, -r * 1.22);
    ctx.stroke();

    // Metallic sphere
    const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.32, r * 0.12, 0, 0, r);
    grad.addColorStop(0, "#5c5b72");
    grad.addColorStop(0.55, "#232136");
    grad.addColorStop(1, "#0d0c16");
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 71, 87, 0.7)";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Crisp warning "X" emblem
    ctx.strokeStyle = "#ff4757";
    ctx.lineWidth = r * 0.18;
    ctx.lineCap = "round";
    const s = r * 0.34;
    ctx.beginPath();
    ctx.moveTo(-s, -s);
    ctx.lineTo(s, s);
    ctx.moveTo(s, -s);
    ctx.lineTo(-s, s);
    ctx.stroke();

    // Bright spark tip
    ctx.beginPath();
    ctx.arc(r * 0.08, -r * 1.22, r * (0.14 + pulse * 0.08), 0, Math.PI * 2);
    ctx.fillStyle = "#ffd24c";
    ctx.fill();

    ctx.restore();
  }

  function drawWholeEntity(ent) {
    if (ent.kind === "bomb") {
      drawBomb(ent);
      return;
    }

    ctx.save();
    ctx.translate(ent.x, ent.y);

    // Golden aura for Starfruit
    if (ent.kind === "starfruit") {
      const glow = 0.5 + 0.5 * Math.sin(ent.pulse * 1.5);
      ctx.beginPath();
      ctx.arc(0, 0, ent.radius * (1.32 + glow * 0.15), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 210, 76, ${0.18 + glow * 0.18})`;
      ctx.fill();
    }

    ctx.rotate(ent.rot);
    drawFruitArt(ent.spec, ent.radius, false);
    ctx.restore();
  }

  function drawSlicedHalf(h) {
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.rotate(h.rot);

    // Clip to half plane along the original slice axis
    ctx.beginPath();
    if (h.side < 0) {
      ctx.rect(-h.radius * 1.5, -h.radius * 1.5, h.radius * 3, h.radius * 1.5);
    } else {
      ctx.rect(-h.radius * 1.5, 0, h.radius * 3, h.radius * 1.5);
    }
    ctx.clip();

    drawFruitArt(h.spec, h.radius, true);

    // Juicy cut rim line
    ctx.beginPath();
    ctx.moveTo(-h.radius, 0);
    ctx.lineTo(h.radius, 0);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  function drawBladeTrail(nowMs) {
    const pts = state.bladePoints;
    if (pts.length < 2) return;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const age = (nowMs - p1.time) / BLADE_LIFE_MS;
      const life = Math.max(0, 1 - age);
      const progress = i / pts.length;
      const width = Math.max(1.5, life * progress * 15);

      // Outer neon cyan glow
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = `rgba(66, 245, 255, ${life * 0.55})`;
      ctx.lineWidth = width * 1.65;
      ctx.stroke();

      // Inner white-hot blade core
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = `rgba(255, 255, 255, ${life * 0.95})`;
      ctx.lineWidth = width * 0.58;
      ctx.stroke();
    }

    ctx.restore();
  }

  function render(nowMs) {
    const W = state.width;
    const H = state.height;

    ctx.save();
    ctx.scale(state.dpr, state.dpr);
    ctx.clearRect(0, 0, W, H);

    // Subtle arcade stage rings
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.035)";
    ctx.lineWidth = 1.5;
    const cx = W * 0.5;
    const cy = H * 0.52;
    const minDim = Math.min(W, H);
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Ambient floating motes
    for (const mote of state.ambientMotes) {
      ctx.beginPath();
      ctx.arc(mote.x * W, mote.y * H, mote.r, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${mote.hue}, 95%, 70%, ${mote.alpha})`;
      ctx.fill();
    }

    // Apply screen shake during active impact
    if (state.shakePower > 0.2) {
      const sx = (Math.random() - 0.5) * state.shakePower;
      const sy = (Math.random() - 0.5) * state.shakePower;
      ctx.translate(sx, sy);
    }

    // Background juice splatters
    for (const splat of state.splats) {
      const alpha = Math.min(1, splat.life / splat.maxLife) * 0.28;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = splat.color;
      ctx.beginPath();
      ctx.arc(splat.x, splat.y, splat.r, 0, Math.PI * 2);
      ctx.fill();
      for (const lobe of splat.lobes) {
        ctx.beginPath();
        ctx.arc(splat.x + lobe.dx, splat.y + lobe.dy, lobe.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Sliced halves
    for (const half of state.halves) {
      drawSlicedHalf(half);
    }

    // Whole fruits & bombs
    for (const ent of state.entities) {
      drawWholeEntity(ent);
    }

    // Juice droplets & sparks
    for (const p of state.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.45 + alpha * 0.55), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Blade trail
    drawBladeTrail(nowMs);

    // Floating score & combo popups
    const popupFontSize = Math.round(Math.min(22, Math.max(16, W * 0.048)));
    for (const pop of state.popups) {
      const t = pop.life / pop.maxLife;
      const scale = pop.scale * (t > 0.8 ? 1 + (1 - t) * 0.6 : 1);
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 1.4);
      ctx.translate(pop.x, pop.y);
      ctx.scale(scale, scale);
      ctx.font = `900 ${popupFontSize}px 'Segoe UI', system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "rgba(12, 10, 29, 0.85)";
      ctx.strokeText(pop.text, 0, 0);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, 0, 0);
      ctx.restore();
    }

    // Impact flash overlay
    if (state.flashAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = state.flashAlpha;
      ctx.fillStyle = state.flashColor;
      ctx.fillRect(-30, -30, W + 60, H + 60);
      ctx.restore();
    }

    ctx.restore();
  }

  // Main Animation Loop
  function tick(nowMs) {
    const dt = Math.min(0.05, Math.max(0, (nowMs - state.lastFrameTime) / 1000));
    state.lastFrameTime = nowMs;

    update(dt, nowMs);
    render(nowMs);
    requestAnimationFrame(tick);
  }

  // Event Listeners
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("lostpointercapture", endSlicing);
  window.addEventListener("pointerup", endSlicing);
  window.addEventListener("pointercancel", endSlicing);
  window.addEventListener("blur", () => {
    state.isSlicing = false;
    state.activePointerId = null;
  });

  startBtn.addEventListener("click", startGame);
  pauseBtn.addEventListener("click", togglePause);
  resumeBtn.addEventListener("click", resumeGame);
  restartHudBtn.addEventListener("click", startGame);
  pauseRestartBtn.addEventListener("click", startGame);
  playAgainBtn.addEventListener("click", startGame);
  soundBtn.addEventListener("click", toggleSound);

  window.addEventListener("keydown", (ev) => {
    const key = ev.key.toLowerCase();
    if (key === "m") {
      toggleSound();
    } else if (key === "p" || key === "escape") {
      togglePause();
    } else if (key === "r" && state.mode !== "start") {
      startGame();
    } else if ((key === " " || key === "enter") && state.mode === "start" && document.activeElement === document.body) {
      ev.preventDefault();
      startGame();
    }
  });

  // Auto-pause if player switches tabs mid-round
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state.mode === "playing") {
      pauseGame();
    }
  });

  if (typeof ResizeObserver !== "undefined" && canvas.parentElement) {
    const ro = new ResizeObserver(resizeCanvas);
    ro.observe(canvas.parentElement);
  } else {
    window.addEventListener("resize", resizeCanvas);
  }

  // Bootstrap
  initAmbientMotes();
  resizeCanvas();
  updateSoundUI();
  updateHUD();
  updateControlButtons();
  requestAnimationFrame(tick);
})();
