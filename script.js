(() => {
  "use strict";

  const STORAGE_KEY = "birthday_countdown_profile_v1";

  const FUN_FACTS = [
    "Every birthday marks one complete 940-million-kilometer trip around the Sun!",
    "The custom of putting glowing candles on round cakes began in ancient Greece to honor the moon.",
    "Roughly 20 million people around the world share your exact birthday.",
    "In Brazil, the birthday honoree traditionally gives the very first slice of cake to the person they love most.",
    "In Denmark, families hang a festive flag outside the window so everyone knows a birthday is underway.",
    "Scientists found that celebrating milestones boosts happiness and strengthens our favorite memories.",
    "Tap anywhere to launch a burst of rainbow party confetti and floating balloons!"
  ];

  const canvas = document.getElementById("bg-canvas");
  const ctx = canvas.getContext("2d");
  const setupOverlay = document.getElementById("setup-overlay");
  const setupForm = document.getElementById("setup-form");
  const nameInput = document.getElementById("name-input");
  const monthInput = document.getElementById("month-input");
  const dayInput = document.getElementById("day-input");
  const editBtn = document.getElementById("edit-btn");
  const heroTitle = document.getElementById("hero-title");
  const targetDateLabel = document.getElementById("target-date-label");
  const milestoneBadge = document.getElementById("milestone-badge");
  const finalPulseEl = document.getElementById("final-pulse");
  const progressFill = document.getElementById("progress-fill");
  const progressPercent = document.getElementById("progress-percent");
  const progressLabel = document.getElementById("progress-label");
  const factEl = document.getElementById("fact-text");
  const celebrationEl = document.getElementById("celebration");
  const celebrationTitle = document.getElementById("celebration-title");
  const stageEl = document.getElementById("stage");
  const soundBtn = document.getElementById("sound-btn");
  const shareBtn = document.getElementById("share-btn");
  const fullscreenBtn = document.getElementById("fullscreen-btn");
  const toastEl = document.getElementById("toast");

  const digitContainers = {
    days: document.getElementById("days-digits"),
    hours: document.getElementById("hours-digits"),
    minutes: document.getElementById("minutes-digits"),
    seconds: document.getElementById("seconds-digits")
  };

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const params = new URLSearchParams(window.location.search);
  const testSeconds = parseInt(params.get("test"), 10);
  const isTestMode = Number.isFinite(testSeconds) && testSeconds > 0;
  const testTargetMs = isTestMode ? Date.now() + testSeconds * 1000 : null;
  const testStartMs = isTestMode ? Date.now() : null;
  let celebrationTriggered = false;

  /* =========================================================
     LOAD / SAVE PERSONAL BIRTHDAY PROFILE (localStorage + URL)
     ========================================================= */
  let profile = null;

  function loadProfile() {
    const urlName = params.get("name");
    const urlMonth = parseInt(params.get("month"), 10);
    const urlDay = parseInt(params.get("day"), 10);
    if (urlName && Number.isFinite(urlMonth) && Number.isFinite(urlDay)) {
      return { name: urlName.slice(0, 32), month: Math.max(0, Math.min(11, urlMonth)), day: Math.max(1, Math.min(31, urlDay)) };
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.name === "string" && Number.isFinite(parsed.month) && Number.isFinite(parsed.day)) {
          return parsed;
        }
      }
    } catch { /* ignore storage restrictions */ }
    return null;
  }

  function saveProfile(p) {
    profile = p;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch { /* ignore */ }
    updateProfileUI();
  }

  function updateProfileUI() {
    const name = profile?.name?.trim();
    heroTitle.textContent = name ? `${name}'s Birthday` : "Birthday";
    document.title = name ? `${name}'s Birthday Countdown` : "Birthday Countdown";
  }

  function openSetup() {
    if (profile) {
      nameInput.value = profile.name;
      monthInput.value = String(profile.month);
      dayInput.value = String(profile.day);
    }
    setupOverlay.hidden = false;
    setTimeout(() => nameInput.focus(), 50);
  }

  profile = loadProfile();
  if (!profile && !isTestMode) {
    // Show setup screen on first visit
    const sampleDate = new Date();
    monthInput.value = String(sampleDate.getMonth());
    dayInput.value = String(sampleDate.getDate());
    setupOverlay.hidden = false;
  } else if (!profile && isTestMode) {
    profile = { name: "Your", month: 0, day: 1 };
  }
  updateProfileUI();

  setupForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = nameInput.value.trim() || "Friend";
    const month = Math.max(0, Math.min(11, parseInt(monthInput.value, 10) || 0));
    const maxDays = new Date(2028, month + 1, 0).getDate(); // allow Feb 29
    const day = Math.max(1, Math.min(maxDays, parseInt(dayInput.value, 10) || 1));
    saveProfile({ name, month, day });
    setupOverlay.hidden = true;
    celebrationTriggered = false;
    celebrationEl.hidden = true;
    stageEl.style.opacity = "1";
    tick();
    showToast(`Saved ${name}'s birthday!`);
  });

  editBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    openSetup();
  });

  function makeSafeDate(year, month, day) {
    const maxDay = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(day, maxDay), 0, 0, 0, 0);
  }

  function getTargetInfo(now) {
    if (isTestMode) {
      return {
        isCelebration: testTargetMs - now.getTime() <= 0,
        target: new Date(testTargetMs),
        prev: new Date(testStartMs),
        year: now.getFullYear()
      };
    }
    const m = profile ? profile.month : 0;
    const d = profile ? profile.day : 1;
    const year = now.getFullYear();
    const start = makeSafeDate(year, m, d);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1, 0, 0, 0, 0);
    if (now >= start && now < end) {
      return { isCelebration: true, target: start, prev: makeSafeDate(year - 1, m, d), year };
    }
    const targetYear = now >= end ? year + 1 : year;
    return {
      isCelebration: false,
      target: makeSafeDate(targetYear, m, d),
      prev: makeSafeDate(targetYear - 1, m, d),
      year: targetYear
    };
  }

  const prevStrings = { days: "", hours: "", minutes: "", seconds: "" };
  function renderDigits(unit, valueStr) {
    const container = digitContainers[unit];
    const prev = prevStrings[unit];
    if (prev === valueStr) return;

    if (container.children.length !== valueStr.length) {
      container.innerHTML = "";
      for (let i = 0; i < valueStr.length; i++) {
        const slot = document.createElement("span");
        slot.className = "digit-slot";
        const ch = document.createElement("span");
        ch.className = "digit-char active";
        ch.textContent = valueStr[i];
        slot.appendChild(ch);
        container.appendChild(slot);
      }
      prevStrings[unit] = valueStr;
      return;
    }

    for (let i = 0; i < valueStr.length; i++) {
      if (prev[i] === valueStr[i]) continue;
      const slot = container.children[i];
      if (prefersReducedMotion) { slot.firstChild.textContent = valueStr[i]; continue; }
      slot.querySelectorAll(".digit-char").forEach((el) => {
        el.classList.remove("active", "enter");
        el.classList.add("exit");
        setTimeout(() => el.remove(), 360);
      });
      const nextEl = document.createElement("span");
      nextEl.className = "digit-char enter";
      nextEl.textContent = valueStr[i];
      slot.appendChild(nextEl);
      void nextEl.offsetHeight;
      nextEl.classList.remove("enter");
      nextEl.classList.add("active");
    }
    prevStrings[unit] = valueStr;
  }

  /* Web Audio: Playful Birthday Party Melody */
  let audioCtx = null;
  let soundEnabled = false;
  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  }

  function playPartyNote(freq, delay = 0, vol = 0.06) {
    if (!soundEnabled || !audioCtx) return;
    const t = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.45);
  }

  function playPopChime() {
    const notes = [523.25, 587.33, 659.25, 783.99, 1046.5];
    const f = notes[Math.floor(Math.random() * notes.length)];
    playPartyNote(f, 0, 0.055);
    playPartyNote(f * 1.25, 0.07, 0.04);
  }

  function playBirthdayTune() {
    // Classic opening motif: C4 C4 D4 C4 F4 E4
    const tune = [[261.63, 0], [261.63, 0.22], [293.66, 0.42], [261.63, 0.72], [349.23, 1.02], [329.63, 1.32]];
    tune.forEach(([f, d]) => playPartyNote(f * 2, d, 0.07));
  }

  /* Floating Balloons & Rainbow Confetti Canvas */
  let w = 0, h = 0, dpr = 1;
  const mouse = { x: -9999, y: -9999, active: false };
  const balloons = [];
  const confetti = [];
  const rainbow = ["#ff5e84", "#ffd147", "#38e4ae", "#4dc8ff", "#b678ff", "#ff8b4d"];

  function resize() {
    w = window.innerWidth;
    h = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function createBalloon(randomY = false) {
    return {
      x: Math.random() * w,
      y: randomY ? Math.random() * h : h + 60,
      r: 18 + Math.random() * 18,
      vy: 0.45 + Math.random() * 0.85,
      phase: Math.random() * Math.PI * 2,
      color: rainbow[Math.floor(Math.random() * rainbow.length)],
      alpha: 0.35 + Math.random() * 0.35
    };
  }

  function initBalloons() {
    balloons.length = 0;
    const count = prefersReducedMotion ? 8 : 22;
    for (let i = 0; i < count; i++) balloons.push(createBalloon(true));
  }

  function spawnConfetti(x, y, count = 34) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 2.2 + Math.random() * 5.8;
      confetti.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 2.2,
        w: 6 + Math.random() * 6,
        h: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.22,
        life: 1,
        decay: 0.012 + Math.random() * 0.012,
        color: rainbow[Math.floor(Math.random() * rainbow.length)]
      });
    }
  }

  let frame = 0;
  function animate() {
    frame++;
    ctx.clearRect(0, 0, w, h);

    for (let i = 0; i < balloons.length; i++) {
      const b = balloons[i];
      if (!prefersReducedMotion) {
        b.y -= b.vy;
        b.x += Math.sin(frame * 0.015 + b.phase) * 0.6;
        if (mouse.active) {
          const dx = b.x - mouse.x;
          const dy = b.y - mouse.y;
          const d = Math.hypot(dx, dy);
          if (d < 140 && d > 1) {
            b.x += (dx / d) * (1 - d / 140) * 2.4;
            b.y += (dy / d) * (1 - d / 140) * 2.4;
          }
        }
        if (b.y < -80) balloons[i] = createBalloon(false);
      }
      ctx.save();
      ctx.globalAlpha = b.alpha;
      // String
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y + b.r * 1.18);
      ctx.quadraticCurveTo(b.x + Math.sin(frame * 0.04 + b.phase) * 8, b.y + b.r * 2.1, b.x, b.y + b.r * 2.9);
      ctx.stroke();
      // Balloon Body
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.r * 0.85, b.r * 1.1, 0, 0, Math.PI * 2);
      ctx.fill();
      // Gloss highlight
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath();
      ctx.ellipse(b.x - b.r * 0.28, b.y - b.r * 0.34, b.r * 0.16, b.r * 0.34, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.x += c.vx;
      c.y += c.vy;
      c.vy += 0.095;
      c.vx *= 0.98;
      c.rot += c.vRot;
      c.life -= c.decay;
      if (c.life <= 0) { confetti.splice(i, 1); continue; }
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.globalAlpha = c.life;
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }

    if (celebrationTriggered && !prefersReducedMotion && frame % 30 === 0) {
      spawnConfetti(w * (0.18 + Math.random() * 0.64), h * (0.18 + Math.random() * 0.45), 30);
    }
    requestAnimationFrame(animate);
  }

  let factIdx = 0;
  factEl.textContent = FUN_FACTS[0];
  setInterval(() => {
    factIdx = (factIdx + 1) % FUN_FACTS.length;
    factEl.classList.add("fading");
    setTimeout(() => {
      factEl.textContent = FUN_FACTS[factIdx];
      factEl.classList.remove("fading");
    }, prefersReducedMotion ? 0 : 300);
  }, 6000);

  let lastFinalSec = null;
  function tick() {
    if (!profile && !isTestMode) return;
    const now = new Date();
    const info = getTargetInfo(now);

    if (info.isCelebration) {
      if (!celebrationTriggered) {
        celebrationTriggered = true;
        document.body.classList.remove("final-ten");
        const nm = profile?.name?.trim();
        celebrationTitle.textContent = nm && nm !== "Your" ? `Happy Birthday, ${nm}!` : "Happy Birthday!";
        celebrationEl.hidden = false;
        stageEl.style.opacity = "0.14";
        progressFill.style.width = "100%";
        progressPercent.textContent = "100%";
        playBirthdayTune();
        if (!prefersReducedMotion) spawnConfetti(w * 0.5, h * 0.42, 65);
      }
      return;
    }

    if (celebrationTriggered) {
      celebrationTriggered = false;
      celebrationEl.hidden = true;
      stageEl.style.opacity = "1";
    }

    targetDateLabel.textContent = isTestMode
      ? `Test Mode (${testSeconds}s Preview)`
      : info.target.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });

    const diffMs = Math.max(0, info.target.getTime() - now.getTime());
    const totalSec = Math.ceil(diffMs / 1000);
    const days = Math.floor(diffMs / 86400000);
    const hours = Math.floor((diffMs / 3600000) % 24);
    const minutes = Math.floor((diffMs / 60000) % 60);
    const seconds = Math.floor((diffMs / 1000) % 60);

    const p2 = (n) => String(n).padStart(2, "0");
    renderDigits("days", days >= 100 ? String(days) : p2(days));
    renderDigits("hours", p2(hours));
    renderDigits("minutes", p2(minutes));
    renderDigits("seconds", p2(seconds));

    const span = Math.max(1, info.target.getTime() - info.prev.getTime());
    const pct = Math.min(100, Math.max(0, ((now.getTime() - info.prev.getTime()) / span) * 100));
    progressFill.style.width = `${pct.toFixed(2)}%`;
    progressPercent.textContent = `${pct.toFixed(1)}%`;
    progressLabel.textContent = isTestMode ? "Party preview" : "Orbit around the sun";

    if (totalSec <= 10 && totalSec > 0) {
      milestoneBadge.textContent = "Final 10 Seconds — Ready to Wish!";
      milestoneBadge.hidden = false;
      document.body.classList.add("final-ten");
      if (lastFinalSec !== totalSec) {
        lastFinalSec = totalSec;
        finalPulseEl.textContent = String(totalSec);
        finalPulseEl.classList.remove("pop");
        void finalPulseEl.offsetWidth;
        finalPulseEl.classList.add("pop");
        playPartyNote(523.25 + (10 - totalSec) * 40, 0, 0.06);
      }
    } else {
      document.body.classList.remove("final-ten");
      lastFinalSec = null;
      if ([100, 50, 10, 1].includes(days)) {
        milestoneBadge.textContent = days === 1 ? "Birthday Tomorrow!" : `${days} Days To Go!`;
        milestoneBadge.hidden = false;
      } else {
        milestoneBadge.hidden = true;
      }
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
  }

  soundBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    soundEnabled = !soundEnabled;
    soundBtn.setAttribute("aria-pressed", String(soundEnabled));
    soundBtn.title = soundEnabled ? "Sound: On" : "Sound: Off";
    if (soundEnabled) { ensureAudio(); playPopChime(); showToast("Party chimes enabled"); }
    else showToast("Sound muted");
  });

  shareBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    let shareUrl = window.location.href;
    if (profile && !isTestMode) {
      const u = new URL(window.location.href);
      u.searchParams.set("name", profile.name);
      u.searchParams.set("month", String(profile.month));
      u.searchParams.set("day", String(profile.day));
      shareUrl = u.toString();
    }
    try { await navigator.clipboard.writeText(shareUrl); showToast("Birthday link copied!"); }
    catch { showToast("Copy URL from address bar"); }
  });

  fullscreenBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  });
  document.addEventListener("fullscreenchange", () => document.body.classList.toggle("is-fullscreen", Boolean(document.fullscreenElement)));

  window.addEventListener("pointermove", (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true; });
  window.addEventListener("pointerleave", () => { mouse.active = false; });
  window.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".controls") || e.target.closest(".setup-overlay")) return;
    spawnConfetti(e.clientX, e.clientY, 34);
    if (soundEnabled) { ensureAudio(); playPopChime(); }
  });
  window.addEventListener("resize", () => { resize(); initBalloons(); });

  resize();
  initBalloons();
  animate();
  tick();
  setInterval(tick, 200);
})();
