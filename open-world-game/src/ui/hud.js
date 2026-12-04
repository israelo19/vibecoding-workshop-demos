// In-game HUD: minimap dial, money tag, heat lamps, clock, objective ticket, prompt chip,
// speedometer + radio readout, toasts. update(state) diffs against the last frame and only
// touches the DOM for values that actually changed.

import { h, clamp, fmtMoney, fmtClock, fmtTimer, countUp, prefersReducedMotion } from './dom.js';
import { icon } from './icons.js';
import { districtInfo } from './map.js';

const DIAL = 196; // minimap canvas diameter in design px
const SPEED_MAX = 200;
const SWEEP_START = 150, SWEEP = 240; // speedometer needle angles (deg, clockwise from +x)

function bezelSVG() {
  // 240 box, centre 120. Rotating compass card between r=100 and r=117.
  let ticks = '';
  for (let d = 0; d < 360; d += 15) {
    const major = d % 45 === 0;
    if (d % 90 === 0) continue;
    const r0 = major ? 103 : 106, r1 = 114;
    const a = (d - 90) * Math.PI / 180;
    ticks += `<line x1="${(120 + Math.cos(a) * r0).toFixed(1)}" y1="${(120 + Math.sin(a) * r0).toFixed(1)}" x2="${(120 + Math.cos(a) * r1).toFixed(1)}" y2="${(120 + Math.sin(a) * r1).toFixed(1)}" stroke-width="${major ? 3 : 1.8}"/>`;
  }
  const letter = (ch, deg) => `<text x="120" y="17.500" transform="rotate(${deg} 120 120)">${ch}</text>`;
  // Two layers so the per-frame rotation is a compositor-only transform:
  // a static rim (with the drop shadow) and the rotating compass card on top of it.
  return `
  <svg class="mb-mini__rim" viewBox="0 0 240 240" aria-hidden="true">
    <circle cx="120" cy="120" r="108" fill="none" stroke="#111C36" stroke-width="21.500"/>
    <circle cx="120" cy="120" r="107.500" fill="none" stroke="#F6EFE2" stroke-width="14.500"/>
  </svg>
  <svg class="mb-mini__rose" viewBox="0 0 240 240" aria-hidden="true">
    <g stroke="#111C36" stroke-linecap="round">${ticks}</g>
    <g class="mb-mini__letters">${letter('E', 90)}${letter('S', 180)}${letter('W', 270)}</g>
    <path d="M120 .500l13 21h-26z" fill="#EF6F57" stroke="#111C36" stroke-width="2.600" stroke-linejoin="round"/>
    <text class="mb-mini__n" x="120" y="19.500">N</text>
  </svg>`;
}

function speedoSVG() {
  const cx = 110, cy = 110;
  const ang = (v) => (SWEEP_START + (v / SPEED_MAX) * SWEEP) * Math.PI / 180;
  const pt = (v, r) => [cx + Math.cos(ang(v)) * r, cy + Math.sin(ang(v)) * r];
  let ticks = '', nums = '';
  for (let v = 0; v <= SPEED_MAX; v += 10) {
    const major = v % 20 === 0;
    const [x0, y0] = pt(v, major ? 79 : 85), [x1, y1] = pt(v, 93);
    ticks += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke-width="${major ? 3.4 : 1.8}"/>`;
    if (v % 40 === 0) {
      const [nx, ny] = pt(v, 63);
      nums += `<text x="${nx.toFixed(1)}" y="${(ny + 6).toFixed(1)}">${v}</text>`;
    }
  }
  const arc = (v0, v1, r) => {
    const [x0, y0] = pt(v0, r), [x1, y1] = pt(v1, r);
    const large = (v1 - v0) / SPEED_MAX * SWEEP > 180 ? 1 : 0;
    return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  };
  return `
  <svg class="mb-speedo__dial" viewBox="0 0 220 220" aria-hidden="true">
    <circle cx="110" cy="110" r="108.500" fill="#111C36"/>
    <circle cx="110" cy="110" r="104" fill="#F6EFE2"/>
    <circle cx="110" cy="110" r="98" fill="none" stroke="#111C36" stroke-width="1.600" opacity=".35"/>
    <path d="${arc(0, SPEED_MAX, 96)}" fill="none" stroke="#2757C9" stroke-width="6"/>
    <path d="${arc(160, SPEED_MAX, 96)}" fill="none" stroke="#EF6F57" stroke-width="6"/>
    <g stroke="#111C36" stroke-linecap="butt">${ticks}</g>
    <g class="mb-speedo__nums">${nums}</g>
    <rect x="68" y="152" width="84" height="42" rx="9" fill="#111C36"/>
    <rect x="71.500" y="155.500" width="77" height="35" rx="6" fill="none" stroke="#F6EFE2" stroke-width="1.400" opacity=".4"/>
  </svg>
  <svg class="mb-speedo__needle" viewBox="-110 -110 220 220" aria-hidden="true">
    <path d="M-16 -4.500L84 -1.600a1.600 1.600 0 0 1 0 3.200L-16 4.500z" fill="#EF6F57" stroke="#111C36" stroke-width="2.200" stroke-linejoin="round"/>
  </svg>
  <svg class="mb-speedo__hub" viewBox="-110 -110 220 220" aria-hidden="true">
    <circle r="11.500" fill="#111C36"/>
    <circle r="4.500" fill="#F7C531"/>
  </svg>`;
}

function pipSVG() {
  return `<svg class="mb-pip__svg" viewBox="0 0 30 36" aria-hidden="true">
    <g class="mb-pip__rays" stroke-linecap="round" stroke-width="2.400" fill="none"><path d="M15 1.500v3.500M4 5.500l2.600 2.600M26 5.500l-2.600 2.600"/></g>
    <path class="mb-pip__dome" d="M6 24v-6.500a9 9 0 0 1 18 0V24z"/>
    <path class="mb-pip__glint" d="M10.500 17a4.600 4.600 0 0 1 3.500-4" fill="none" stroke-width="2" stroke-linecap="round"/>
    <rect class="mb-pip__base" x="2.500" y="24" width="25" height="8" rx="3"/>
  </svg>`;
}

function clockSVG() {
  return `<svg class="mb-clock__dial" viewBox="0 0 40 40" aria-hidden="true">
    <circle cx="20" cy="20" r="18.500" fill="#F6EFE2" stroke="#111C36" stroke-width="3"/>
    <g stroke="#111C36" stroke-width="1.800" stroke-linecap="round"><path d="M20 4.500v3M20 32.500v3M4.500 20h3M32.500 20h3"/></g>
    <line class="mb-clock__h" x1="20" y1="20" x2="20" y2="11" stroke="#111C36" stroke-width="3.200" stroke-linecap="round"/>
    <line class="mb-clock__m" x1="20" y1="20" x2="20" y2="6.500" stroke="#2757C9" stroke-width="2.200" stroke-linecap="round"/>
    <circle cx="20" cy="20" r="2.200" fill="#EF6F57"/>
  </svg>`;
}

export function createHUD(ctx) {
  const { root, map } = ctx;
  const reduced = prefersReducedMotion();

  // ---- build -----------------------------------------------------------------------------------
  const el = h('div', { class: 'mb-hud is-hidden', 'aria-hidden': 'true' });

  // objective ticket (top-left)
  const objText = h('div', { class: 'mb-ticket__text' });
  const objKicker = h('div', { class: 'mb-ticket__kicker', text: 'Current gig' });
  const progLabel = h('span', { class: 'mb-progress__label' });
  const progPct = h('span', { class: 'mb-progress__pct' });
  const progFill = h('div', { class: 'mb-progress__fill' });
  const progress = h('div', { class: 'mb-progress', hidden: true },
    h('div', { class: 'mb-progress__head' }, progLabel, progPct),
    h('div', { class: 'mb-progress__track' }, progFill));
  const timerNum = h('span', { class: 'mb-ticket__timernum', text: '0:00' });
  const timer = h('div', { class: 'mb-ticket__timer', hidden: true }, h('span', { class: 'mb-ticket__timeric', html: icon('timer') }), timerNum);
  const ticket = h('div', { class: 'mb-ticket' },
    h('div', { class: 'mb-ticket__stub', html: icon('dest') }),
    h('div', { class: 'mb-ticket__main' }, objKicker, objText, progress),
    timer);
  const objective = h('div', { class: 'mb-objective is-off' }, ticket);

  // status cluster (top-right)
  const clockText = h('span', { class: 'mb-clock__text', text: '12:00' });
  const clockGlyph = h('span', { class: 'mb-clock__glyph', html: icon('sun') });
  const clock = h('div', { class: 'mb-clock', html: clockSVG() }, h('div', { class: 'mb-clock__read' }, clockGlyph, clockText));
  const clockH = clock.querySelector('.mb-clock__h');
  const clockM = clock.querySelector('.mb-clock__m');
  const moneyNum = h('span', { class: 'mb-money__num', text: '$0' });
  const moneyDeltas = h('div', { class: 'mb-money__deltas' });
  const money = h('div', { class: 'mb-money' },
    h('div', { class: 'mb-money__tag' }, h('span', { class: 'mb-money__hole' }), h('span', { class: 'mb-money__coin', html: icon('coin') }), moneyNum));
  const pips = [];
  const pipRow = h('div', { class: 'mb-heat__pips' });
  for (let i = 0; i < 5; i++) {
    const p = h('span', { class: 'mb-pip', html: pipSVG() });
    p.style.setProperty('--i', i);
    pips.push(p);
    pipRow.appendChild(p);
  }
  const heatLabel = h('span', { class: 'mb-heat__label', text: 'Heat' });
  const heat = h('div', { class: 'mb-heat', 'data-level': '0' }, heatLabel, pipRow);
  const status = h('div', { class: 'mb-status' }, h('div', { class: 'mb-status__row' }, moneyDeltas, clock, money), heat);

  // minimap (bottom-left)
  const canvas = h('canvas', { class: 'mb-mini__canvas' });
  const dial = h('div', { class: 'mb-mini__dial', html: bezelSVG() });
  dial.insertBefore(canvas, dial.firstChild);
  dial.appendChild(h('span', { class: 'mb-mini__lubber' }));
  const rose = dial.querySelector('.mb-mini__rose');
  const districtEl = h('span', { class: 'mb-sign__district' });
  const streetEl = h('span', { class: 'mb-sign__street' });
  const sign = h('div', { class: 'mb-sign' }, districtEl, h('div', { class: 'mb-sign__plate' }, streetEl));
  const mini = h('div', { class: 'mb-mini' }, dial, sign);

  // prompt chip (bottom-centre)
  const promptKey = h('kbd', { class: 'mb-key' });
  const promptLabel = h('span', { class: 'mb-prompt__label' });
  const prompt = h('div', { class: 'mb-prompt is-off' }, promptKey, promptLabel);

  // driving cluster (bottom-right)
  const radioName = h('span', { class: 'mb-radio__name' });
  const radioGenre = h('span', { class: 'mb-radio__genre' });
  const radio = h('div', { class: 'mb-radio is-off' },
    h('span', { class: 'mb-radio__ic', html: icon('radio') }),
    h('div', { class: 'mb-radio__text' }, radioName, radioGenre),
    h('span', { class: 'mb-radio__eq' }, h('i'), h('i'), h('i'), h('i')));
  const speedNum = h('span', { class: 'mb-speedo__num', text: '0' });
  const vehicle = h('div', { class: 'mb-speedo__plate' });
  const speedo = h('div', { class: 'mb-speedo', html: speedoSVG() },
    h('div', { class: 'mb-speedo__read' }, speedNum),
    h('span', { class: 'mb-speedo__unit', text: 'km/h' }),
    vehicle);
  const needle = speedo.querySelector('.mb-speedo__needle');
  const drive = h('div', { class: 'mb-drive is-off' }, radio, speedo);

  el.append(objective, status, mini, prompt, drive);
  root.appendChild(el);

  // toasts live outside the HUD so they also work over menus
  const toasts = h('div', { class: 'mb-toasts', role: 'status', 'aria-live': 'polite' });
  root.appendChild(toasts);

  // ---- state -------------------------------------------------------------------------------------
  const g = canvas.getContext('2d');
  let dpr = 0;
  let visible = false;
  let last = {};
  let moneyShown = null, moneyCancel = null;
  let needleDeg = SWEEP_START, needleTarget = SWEEP_START;
  let viewRadius = 120;
  let lastFrame = performance.now();
  let lastDraw = { x: NaN, z: NaN, h: NaN, r: NaN, blips: null, n: -1, route: null, v: -1, t: 0, bx: NaN };

  function sizeCanvas() {
    const want = clamp((window.devicePixelRatio || 1) * (ctx.scale ? ctx.scale() : 1), 1, 3);
    if (Math.abs(want - dpr) < 0.01) return;
    dpr = want;
    canvas.width = canvas.height = Math.round(DIAL * dpr);
    lastDraw.x = NaN;
  }

  function setText(node, key, value) {
    if (last[key] === value) return false;
    last[key] = value;
    node.textContent = value;
    return true;
  }

  function retrigger(node, cls, ms, slot) {
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
    clearTimeout(slot.t);
    slot.t = setTimeout(() => node.classList.remove(cls), ms);
  }
  const slots = { heat: {}, obj: {}, radio: {}, prompt: {}, money: {} };

  function spawnDelta(diff) {
    const chip = h('span', { class: 'mb-delta ' + (diff >= 0 ? 'is-plus' : 'is-minus'), text: fmtMoney(diff, { sign: true }) });
    moneyDeltas.appendChild(chip);
    while (moneyDeltas.children.length > 3) moneyDeltas.firstChild.remove();
    setTimeout(() => chip.remove(), 1700);
  }

  // ---- per-frame update ----------------------------------------------------------------------------
  function update(st) {
    const now = performance.now();
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    if (!visible || !st) return;

    // money
    const m = Math.round(Number(st.money) || 0);
    if (m !== last.money) {
      if (last.money === undefined) {
        moneyNum.textContent = fmtMoney(m);
      } else {
        const from = moneyShown ?? last.money;
        if (moneyCancel) moneyCancel();
        spawnDelta(m - last.money);
        retrigger(money, m >= last.money ? 'is-up' : 'is-down', 700, slots.money);
        moneyCancel = countUp(moneyNum, from, m, clamp(Math.abs(m - from) * 2, 350, 900), (v) => { moneyShown = v; return fmtMoney(v); }, () => { moneyShown = null; });
      }
      last.money = m;
    }

    // heat: five patrol lamps
    const heatV = clamp(Number(st.heat) || 0, 0, 5);
    const heatQ = Math.round(heatV * 4) / 4;
    if (heatQ !== last.heat) {
      for (let i = 0; i < 5; i++) {
        const level = heatV - i;
        const state = level >= 0.999 ? 'on' : level > 0.05 ? 'warm' : 'off';
        if (pips[i].dataset.state !== state) pips[i].dataset.state = state;
      }
      const lvl = String(Math.ceil(heatV - 0.05));
      if (heat.dataset.level !== lvl) heat.dataset.level = lvl;
      if (last.heat !== undefined && heatQ > last.heat && Math.ceil(heatQ - 0.05) > Math.ceil(last.heat - 0.05)) retrigger(heat, 'is-rising', 1300, slots.heat);
      last.heat = heatQ;
    }

    // clock
    const ck = fmtClock(st.clock);
    if (setText(clockText, 'clock', ck)) {
      const t = (((Number(st.clock) || 0) % 24) + 24) % 24;
      clockH.style.transform = `rotate(${((t % 12) / 12 * 360).toFixed(1)}deg)`;
      clockM.style.transform = `rotate(${((t % 1) * 360).toFixed(1)}deg)`;
      const night = t < 6 || t >= 19.5;
      if (night !== last.night) {
        last.night = night;
        clockGlyph.innerHTML = icon(night ? 'moon' : 'sun');
        clock.classList.toggle('is-night', night);
      }
    }

    // objective ticket
    const obj = st.objective ? String(st.objective) : '';
    if (obj !== last.objective) {
      const had = !!last.objective;
      last.objective = obj;
      if (obj) {
        objText.textContent = obj;
        objective.classList.remove('is-off');
        retrigger(objective, had ? 'is-swap' : 'is-in', 600, slots.obj);
      } else objective.classList.add('is-off');
    }
    const hasTimer = st.timer != null && Number.isFinite(Number(st.timer));
    if (hasTimer !== last.hasTimer) { last.hasTimer = hasTimer; timer.hidden = !hasTimer; }
    if (hasTimer) {
      setText(timerNum, 'timer', fmtTimer(st.timer));
      const urgent = Number(st.timer) < 10;
      if (urgent !== last.urgent) { last.urgent = urgent; timer.classList.toggle('is-urgent', urgent); }
    }
    const pr = st.progress && typeof st.progress === 'object' ? st.progress : null;
    if (!!pr !== last.hasProgress) { last.hasProgress = !!pr; progress.hidden = !pr; }
    if (pr) {
      setText(progLabel, 'progLabel', pr.label ? String(pr.label) : '');
      const v = Math.round(clamp(Number(pr.value) || 0, 0, 1) * 200) / 200;
      if (v !== last.progV) {
        last.progV = v;
        progFill.style.transform = `scaleX(${v})`;
        progPct.textContent = Math.round(v * 100) + '%';
      }
    }

    // prompt chip
    const pk = st.prompt ? String(st.prompt.key ?? '') : '';
    const pl = st.prompt ? String(st.prompt.label ?? '') : '';
    const pid = st.prompt ? pk + '\u0001' + pl : '';
    if (pid !== last.prompt) {
      last.prompt = pid;
      if (st.prompt) {
        promptKey.textContent = pk;
        promptKey.classList.toggle('is-wide', pk.length > 1);
        promptLabel.textContent = pl;
        prompt.classList.remove('is-off');
        retrigger(prompt, 'is-pop', 350, slots.prompt);
      } else prompt.classList.add('is-off');
    }

    // district + street sign
    const dKey = st.district ? String(st.district) : '';
    if (dKey !== last.district) {
      last.district = dKey;
      const info = districtInfo(dKey);
      // show the engine's own wording when it sends a display name; expand bare ids ("oldtown")
      districtEl.textContent = /^[a-z0-9_-]+$/.test(dKey) ? info.label || dKey : dKey;
      districtEl.style.setProperty('--tint', info.tint);
      districtEl.hidden = !dKey;
    }
    const street = st.street ? String(st.street) : '';
    if (street !== last.street) {
      last.street = street;
      streetEl.textContent = street || 'Marlow Bay';
    }

    // driving cluster
    const driving = st.speed != null;
    if (driving !== last.driving) {
      last.driving = driving;
      drive.classList.toggle('is-off', !driving);
    }
    if (driving) {
      const kmh = Math.max(0, Number(st.speed) || 0);
      setText(speedNum, 'speed', String(Math.round(kmh)));
      needleTarget = SWEEP_START + clamp(kmh / SPEED_MAX, 0, 1.04) * SWEEP;
      setText(vehicle, 'vehicle', st.vehicleName ? String(st.vehicleName) : '');
      const hasName = !!st.vehicleName;
      if (hasName !== last.hasVehicle) { last.hasVehicle = hasName; vehicle.hidden = !hasName; }
    } else needleTarget = SWEEP_START;
    const nd = needleTarget - needleDeg;
    if (Math.abs(nd) > 0.08) {
      needleDeg += reduced ? nd : nd * Math.min(1, dt * 9);
      needle.style.transform = `rotate(${needleDeg.toFixed(2)}deg)`;
    }
    const rName = st.radio ? String(st.radio.name ?? '') : '';
    if (rName !== last.radio || (st.radio ? String(st.radio.genre ?? '') : '') !== last.radioGenre) setRadio(st.radio, false);

    // minimap
    sizeCanvas();
    const p = st.player || {};
    const speedK = driving ? Math.max(0, Number(st.speed) || 0) : 0;
    const wantR = driving ? clamp(150 + speedK * 0.75, 150, 250) : 115;
    viewRadius += (wantR - viewRadius) * Math.min(1, dt * 1.6);
    const blips = Array.isArray(st.blips) ? st.blips : null;
    const bA = blips && blips[0], bZ = blips && blips[blips.length - 1];
    const b0 = (bA ? +bA.x || 0 : 0) + (bZ ? +bZ.z || 0 : 0) * 1.37;
    const changed = p.x !== lastDraw.x || p.z !== lastDraw.z || p.heading !== lastDraw.h || Math.abs(viewRadius - lastDraw.r) > 0.2 ||
      blips !== lastDraw.blips || (blips ? blips.length : 0) !== lastDraw.n || b0 !== lastDraw.bx || st.route !== lastDraw.route ||
      map.version !== lastDraw.v || now - lastDraw.t > 66;
    if (changed) {
      const a = map.drawMini(g, DIAL, dpr, st, viewRadius, now / 1000);
      if (p.heading !== lastDraw.h) rose.style.transform = `rotate(${a.toFixed(4)}rad)`;
      lastDraw = { x: p.x, z: p.z, h: p.heading, r: viewRadius, blips, n: blips ? blips.length : 0, bx: b0, route: st.route, v: map.version, t: now };
    }
  }

  function setRadio(station, announce) {
    const name = station ? String(station.name ?? '') : '';
    const genre = station ? String(station.genre ?? '') : '';
    const changed = name !== last.radio;
    last.radio = name; last.radioGenre = genre;
    radio.classList.toggle('is-off', !station);
    if (station) { radioName.textContent = name; radioGenre.textContent = genre; }
    if (station && (changed || announce)) retrigger(radio, 'is-tuning', 1600, slots.radio);
  }

  function toast(text, { kind = 'info' } = {}) {
    const k = kind === 'money' || kind === 'warn' ? kind : 'info';
    const node = h('div', { class: 'mb-toast mb-toast--' + k },
      h('span', { class: 'mb-toast__ic', html: icon(k === 'money' ? 'coin' : k === 'warn' ? 'warn' : 'info') }),
      h('span', { class: 'mb-toast__text', text: String(text ?? '') }));
    toasts.appendChild(node);
    while (toasts.children.length > 4) toasts.firstChild.remove();
    const life = k === 'warn' ? 4600 : 3600;
    setTimeout(() => {
      node.classList.add('is-out');
      setTimeout(() => node.remove(), reduced ? 0 : 320);
    }, life);
    return node;
  }

  return {
    el,
    show() {
      visible = true;
      el.classList.remove('is-hidden');
      el.setAttribute('aria-hidden', 'false');
      toasts.classList.add('has-hud');
      lastDraw.x = NaN;
    },
    hide() {
      visible = false;
      el.classList.add('is-hidden');
      el.setAttribute('aria-hidden', 'true');
      toasts.classList.remove('has-hud');
    },
    get visible() { return visible; },
    update,
    toast,
    radioChanged(station) { setRadio(station, true); },
    setFlag(name, on) { el.classList.toggle(name, !!on); },
    resize() { dpr = 0; sizeCanvas(); },
  };
}
