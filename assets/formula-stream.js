/* Faint formula field for the cream page. The white article covers it. */
function initializeFormulaField() {
  const main = document.querySelector(".main-content");
  const side = document.querySelector(".sidebar");
  const links = document.querySelector(".rail-links");
  const toggle = document.querySelector(".mobile-toggle");
  if (!main || !side || !links || !toggle) return;

  const FORMULAS = [
    "∇ · E = ρ / ε₀",
    "∇ · B = 0",
    "∇ × E = −∂B/∂t",
    "∇ × B = μ₀J + μ₀ε₀ ∂E/∂t",
    "iℏ ∂Ψ/∂t = ĤΨ",
    "Ad Astra per Aspera",
    "知行合一",
    "E = ℏω",
    "Δx Δp ≥ ℏ/2",
    "nᵢ² = np",
    "E_g = E_c − E_v",
    "f(E) = 1 / (1 + e^((E − E_F) / kT))",
    "Jₙ = qnμₙE + qDₙ∇n"
  ];

  const NAVY = [23, 63, 95];
  const WARM = [138, 90, 59];
  const MOTTO = "Ad Astra per Aspera";
  const ZH = "知行合一";
  const LANES = 7;
  const REACH = 168;
  const PUSH = 22;
  const GAP = 64;
  const BOW = 12;

  const canvas = document.createElement("canvas");
  canvas.className = "formula-field";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = window.matchMedia("(max-width: 980px)");
  const pointer = { x: -1e4, y: -1e4, on: false };
  let influence = 0;
  let quiet = false;
  let width = 1;
  let height = 1;
  let fieldWidth = 0;
  let fieldHeight = 0;
  let phoneLeft = 0;
  let band = 0;
  let zone;
  let phase = 0;
  let last = 0;
  let raf = 0;
  let running = false;

  const tiers = [
    { size: 13, alpha: 0.13, speed: 16 },
    { size: 15, alpha: 0.18, speed: 24 },
    { size: 17, alpha: 0.24, speed: 32 }
  ];
  const coarse = window.matchMedia("(pointer: coarse)").matches;

  function phone() {
    return narrow.matches;
  }

  function face(size, text) {
    const cjk = text === ZH ? ', "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif' : "";
    return `italic ${size}px Georgia, "Times New Roman", serif${cjk}`;
  }

  function measure(size, gap) {
    const widths = FORMULAS.map((text) => {
      ctx.font = face(size, text);
      return ctx.measureText(text).width;
    });
    return { widths, period: widths.reduce((sum, w) => sum + w + gap, 0) };
  }

  const mobileGap = 36;
  let mobileMetrics;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, document.documentElement.clientWidth);
    height = Math.max(1, document.documentElement.clientHeight);
    // The opaque article hides everything except the left rail or mobile header.
    const box = main.getBoundingClientRect();
    fieldWidth = phone() ? width : Math.ceil(box.left);
    fieldHeight = phone() ? Math.ceil(box.top + window.scrollY) : height;
    if (phone()) {
      phoneLeft = toggle.getBoundingClientRect().right + 14;
      band = box.top;
      mobileMetrics ??= measure(14, mobileGap);
    } else {
      updateZone();
      for (const tier of tiers) tier.metrics ??= measure(tier.size, GAP);
    }
    canvas.width = Math.round(fieldWidth * dpr);
    canvas.height = Math.round(fieldHeight * dpr);
    canvas.style.width = `${fieldWidth}px`;
    canvas.style.height = `${fieldHeight}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sync();
    if (!running) draw();
  }

  function updateZone() {
    if (phone()) return;
    const box = side.getBoundingClientRect();
    const rail = links.getBoundingClientRect();
    zone = {
      left: box.left - 6,
      right: box.right + 6,
      top: box.top,
      sidebarBottom: box.bottom,
      bottom: rail.bottom + 10
    };
  }

  function crossesProfile(zone, x, y, textWidth) {
    if (!zone) return false;
    return x < zone.right && x + textWidth > zone.left && y + 12 > zone.top && y - 12 < zone.bottom;
  }

  function nearSidebar() {
    return !phone() && pointer.x >= zone.left - 6 && pointer.x <= zone.right + 6
      && pointer.y >= zone.top && pointer.y <= zone.sidebarBottom;
  }

  function displace(x, y) {
    if (coarse || quiet || influence < 0.01) return { x, y, tint: 0 };
    const dx = x - pointer.x;
    const dy = y - pointer.y;
    const dist = Math.hypot(dx, dy);
    if (dist >= REACH || dist < 0.001) return { x, y, tint: 0 };
    const envelope = Math.sin((Math.PI * dist) / REACH) * influence;
    return {
      x: x + (dx / dist) * PUSH * envelope,
      y: y + (dy / dist) * PUSH * envelope,
      tint: envelope
    };
  }

  function color(text, alpha, tint) {
    if (text === MOTTO || text === ZH) {
      const strength = Math.min(0.88, 0.78 + 0.1 * tint);
      return `rgba(${WARM[0]}, ${WARM[1]}, ${WARM[2]}, ${strength.toFixed(3)})`;
    }
    const strength = Math.min(0.5, alpha + (0.46 - alpha) * tint);
    return `rgba(${NAVY[0]}, ${NAVY[1]}, ${NAVY[2]}, ${strength.toFixed(3)})`;
  }

  function drawPhone() {
    if (band < 32) return;
    const left = phoneLeft;
    const right = width - 12;
    const room = right - left;
    if (room < 80) return;
    const size = 14;
    const y = band * 0.52;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, 0, room, band);
    ctx.clip();
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const { widths: measured, period } = mobileMetrics;
    let cursor = -((phase * 22) % period);
    let index = 0;
    while (cursor < right) {
      const text = FORMULAS[index % FORMULAS.length];
      const textWidth = measured[index % FORMULAS.length];
      if (cursor + textWidth > left) {
        ctx.font = face(size, text);
        ctx.fillStyle = color(text, 0.5, 0);
        ctx.fillText(text, cursor, y);
      }
      cursor += textWidth + mobileGap;
      index += 1;
    }
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, fieldWidth, fieldHeight);
    if (phone()) {
      drawPhone();
      return;
    }
    const band = height * 0.6;
    const bandTop = (height - band) / 2;
    const span = band / Math.max(LANES - 1, 1);
    for (let lane = 0; lane < LANES; lane += 1) {
      const tier = tiers[lane % tiers.length];
      const { widths: measured, period } = tier.metrics;
      const baseY = bandTop + span * lane;
      const bow = BOW * (0.55 + (lane % tiers.length) * 0.25);
      let cursor = -((phase * tier.speed) % period);
      let index = lane % FORMULAS.length;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      while (cursor < fieldWidth + PUSH) {
        const text = FORMULAS[index % FORMULAS.length];
        const textWidth = measured[index % FORMULAS.length];
        const center = cursor + textWidth / 2;
        const along = (center / Math.max(width, 1)) * Math.PI;
        const y = baseY - Math.sin(along) * bow;
        if (cursor + textWidth > -20 && !crossesProfile(zone, cursor, y, textWidth)) {
          const moved = displace(center, y);
          ctx.font = face(tier.size, text);
          ctx.fillStyle = color(text, tier.alpha, moved.tint);
          ctx.fillText(text, moved.x - textWidth / 2, moved.y);
        }
        cursor += textWidth + GAP;
        index += 1;
      }
    }
  }

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (now - last < 32) return;
    const dt = last === 0 ? 0 : Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    phase += dt;
    quiet = nearSidebar();
    const goal = pointer.on && !quiet ? 1 : 0;
    influence += (goal - influence) * Math.min(1, dt * 6);
    draw();
  }

  function sync() {
    const should = !reduced.matches && !document.hidden && (!phone() || band >= 32);
    if (should === running) return;
    running = should;
    if (running) {
      last = 0;
      raf = requestAnimationFrame(frame);
    } else {
      cancelAnimationFrame(raf);
    }
  }

  window.addEventListener("pointermove", (event) => {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.on = true;
  }, { passive: true });
  window.addEventListener("pointerleave", () => { pointer.on = false; });
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", sync);
  window.addEventListener("resize", resize);
  function onScroll() {
    if (phone()) {
      if (band < 32 && window.scrollY >= fieldHeight) return;
      band = main.getBoundingClientRect().top;
      sync();
    } else {
      updateZone();
    }
    if (!running) draw();
  }
  side.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });

  resize();
}

// Let the article paint before measuring fonts for the decorative canvas.
requestAnimationFrame(() => requestAnimationFrame(initializeFormulaField));
