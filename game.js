// ================================================================
//  JIGSAW PUZZLE — PewPlay (originale PewPlay, revisionato 14/12/2026)
//  Mantenuti: cinque scene dipinte dal codice a pennellate (lago
//  alpino, faro al tramonto, bosco autunnale, campi di tulipani,
//  porto di notte), tessere dalla forma classica con linguette,
//  misure 12/24/48/70, aggancio al posto vero, Edges only, guida
//  Picture, miglior tempo per misura, chiavi vecchie
//  jigsaw:size/scene/played/done/best0..3/muted.
//  Nuovi: guscio pp-start/pp-panel, tema chiaro/scuro, Continue con
//  salvataggio automatico, Hint che indica tessera e posto, Tidy
//  tray che riordina le tessere libere, tastiera (N sceglie, frecce
//  spostano, Enter lascia), pausa vera congelata.
//  Niente kit.js/art.js: rng, rumore e sprite sono qui sotto.
// ================================================================
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('game'), ctx = canvas.getContext('2d');
  var startEl = $('start'), overlayEl = $('overlay'), hudEl = $('hud-mode'),
      scoreEl = $('scoreboard'), barEl = $('bar'), msgEl = $('msg'), srEl = $('sr-status');
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var SIZES = [
    { c: 4, r: 3, label: '12 pieces' },
    { c: 6, r: 4, label: '24 pieces' },
    { c: 8, r: 6, label: '48 pieces' },
    { c: 10, r: 7, label: '70 pieces' }
  ];
  var SCENES = ['Alpine Lake', 'Lighthouse at Dusk', 'Autumn Woods', 'Tulip Fields', 'Harbour by Night'];
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var fmt = function (s) { s = Math.floor(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  // ── salvataggi (prefisso gioco; vecchie chiavi intatte) ──
  var store = {
    get: function (k, fb) {
      try { var v = localStorage.getItem('jigsaw:' + k); return v === null ? fb : JSON.parse(v); }
      catch (e) { return fb; }
    },
    set: function (k, v) { try { localStorage.setItem('jigsaw:' + k, JSON.stringify(v)); } catch (e) { /* pieno */ } },
    del: function (k) { try { localStorage.removeItem('jigsaw:' + k); } catch (e) { /* ok */ } }
  };
  var muted = !!store.get('muted', false);

  // ── audio da codice ──
  var ac = null;
  function audio() {
    if (muted) return null;
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      return ac;
    } catch (e) { return null; }
  }
  function tone(freq, dur, type, vol, delay) {
    var a = audio(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain(), t = a.currentTime + (delay || 0);
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol || 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur);
  }
  function noise(dur, vol, freq) {
    var a = audio(); if (!a) return;
    var n = Math.max(1, Math.floor(a.sampleRate * dur));
    var buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var src = a.createBufferSource(); src.buffer = buf;
    var f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 1200;
    var g = a.createGain(); g.gain.value = vol || 0.06;
    src.connect(f); f.connect(g); g.connect(a.destination); src.start();
  }
  function winSound() { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.3, 'triangle', 0.12, i * 0.11); }); }

  // ── piccoli strumenti propri (prima in art.js/kit.js) ──
  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  function fbm(seed, oct) {
    // rumore di valore con ottave: serve ai profili delle montagne
    var r = rng(seed * 7919 + 13), grid = [];
    for (var i = 0; i < 512; i++) grid.push(r());
    function noise1(x) {
      var xi = Math.floor(x), xf = x - xi, u = xf * xf * (3 - 2 * xf);
      var a = grid[((xi % 512) + 512) % 512], b = grid[(((xi + 1) % 512) + 512) % 512];
      return a + (b - a) * u;
    }
    return function (x) {
      var v = 0, amp = 0.5, f = 0.012;
      for (var o = 0; o < (oct || 4); o++) { v += amp * noise1(x * f + o * 37.7); amp *= 0.5; f *= 2.1; }
      return v; // circa 0..1
    };
  }
  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
  }
  function shuffle(arr, rand) {
    var r = rand || Math.random;
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1)), t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  var spriteCache = {};
  function sprite(key, w, h, drawFn) {
    var hit = spriteCache[key];
    if (hit && hit.width === Math.round(w) && hit.height === Math.round(h)) return hit;
    var c = makeCanvas(w, h);
    drawFn(c.getContext('2d'), c.width, c.height);
    spriteCache[key] = c;
    return c;
  }

  // ── stato ──
  var sizeIdx = 1, cosyIdx = 1, scene = 0;
  var G = null, geo = {}, drag = null, selected = null, hintMark = null;
  var state = 'menu'; // menu | playing | paused | over
  var W = 0, H = 0, dpr = 1, particles = [], suppressSave = false;
  var msgTimer = 0, lastHudSecond = -1;

  function palette() {
    var light = document.documentElement.getAttribute('data-theme') === 'light';
    return light
      ? { table: '#b9834e', tableAlt: '#a97643', seam: 'rgba(90,55,20,.45)', grain: 'rgba(120,72,28,.20)',
          board: '#fff6e2', boardLine: 'rgba(122,90,40,.30)', frame: '#7a4e26',
          tray: '#3e6b4f', trayLine: '#5d3a1a', trayText: '#f3e5c3', gold: '#b97e10' }
      : { table: '#6e4525', tableAlt: '#633d20', seam: 'rgba(40,22,8,.55)', grain: 'rgba(255,214,160,.10)',
          board: '#f3e5c3', boardLine: 'rgba(90,70,40,.32)', frame: '#4a2d14',
          tray: '#2f5540', trayLine: '#3a2410', trayText: '#f3e5c3', gold: '#e2a33c' };
  }

  // ── PITTURA ─────────────────────────────────────
  function baseScene(c, w, h, k, rnd) {
    const sky = (stops) => { const g = c.createLinearGradient(0, 0, 0, h * 0.62); stops.forEach(([t, col]) => g.addColorStop(t, col)); c.fillStyle = g; c.fillRect(0, 0, w, h); };
    const ridge = (y0, amp, col, seed, rough = 1) => { const n = fbm(seed, 4); c.fillStyle = col; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 4) c.lineTo(x, y0 - (n(x * 0.6 / rough, 7) - 0.5) * amp * 2 - Math.abs(Math.sin(x / w * 3 + seed)) * amp * 0.6); c.lineTo(w, h); c.fill(); };
    const tree = (x, y, s, col) => { c.fillStyle = '#3a2412'; c.fillRect(x - s * 0.04, y - s * 0.2, s * 0.08, s * 0.2); c.fillStyle = col; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(x, y - s * (1.05 - i * 0.18)); c.lineTo(x - s * (0.18 + i * 0.07), y - s * (0.55 - i * 0.14)); c.lineTo(x + s * (0.18 + i * 0.07), y - s * (0.55 - i * 0.14)); c.fill(); } };
    if (k === 0) {
      sky([[0, '#5b8fd0'], [0.6, '#a8cce8'], [1, '#e8eef0']]);
      for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(255,255,255,.75)'; const x = rnd() * w, y = rnd() * h * 0.2 + h * 0.05; for (let j = 0; j < 6; j++) { c.beginPath(); c.ellipse(x + j * w * 0.025, y + Math.sin(j) * 6, w * 0.04, h * 0.025, 0, 0, 7); c.fill(); } }
      ridge(h * 0.36, h * 0.16, '#7a8aa8', 2, 0.6);
      c.fillStyle = 'rgba(255,255,255,.85)'; const n = fbm(2, 4); c.beginPath(); for (let x = 0; x <= w; x += 4) { const y = h * 0.36 - (n(x * 0.6 / 0.6, 7) - 0.5) * h * 0.32 - Math.abs(Math.sin(x / w * 3 + 2)) * h * 0.096; c.lineTo(x, y); } for (let x = w; x >= 0; x -= 4) { const y = h * 0.36 - (n(x * 0.6 / 0.6, 7) - 0.5) * h * 0.32 - Math.abs(Math.sin(x / w * 3 + 2)) * h * 0.096; c.lineTo(x, y + h * 0.05 + Math.sin(x * 0.05) * 6); } c.fill();
      ridge(h * 0.5, h * 0.08, '#3e6a4a', 5); ridge(h * 0.56, h * 0.05, '#2e5a3a', 8);
      const lg = c.createLinearGradient(0, h * 0.58, 0, h); lg.addColorStop(0, '#5a8ab8'); lg.addColorStop(1, '#2a4a6a'); c.fillStyle = lg; c.fillRect(0, h * 0.6, w, h * 0.4);
      for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(rnd() * w, h * 0.6 + rnd() * h * 0.4, w * 0.05 * rnd() + 4, 2); }
      for (let i = 0; i < 14; i++) tree(w * (0.02 + i * 0.075) + rnd() * 10, h * 0.62 + rnd() * 6, h * (0.12 + rnd() * 0.08), i % 2 ? '#1e4a2a' : '#2a5a32');
      c.fillStyle = '#5a7a3a'; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * 0.84); c.quadraticCurveTo(w * 0.3, h * 0.78, w * 0.45, h); c.fill();
      c.fillStyle = '#c84a3a'; c.fillRect(w * 0.7, h * 0.555, w * 0.07, h * 0.05); c.fillStyle = '#6a2a1a'; c.beginPath(); c.moveTo(w * 0.69, h * 0.56); c.lineTo(w * 0.735, h * 0.52); c.lineTo(w * 0.78, h * 0.56); c.fill();
    } else if (k === 1) {
      sky([[0, '#2a2a5a'], [0.45, '#c8608a'], [0.8, '#f2a050'], [1, '#f8d080']]);
      c.fillStyle = 'rgba(255,230,160,.95)'; c.beginPath(); c.arc(w * 0.66, h * 0.55, h * 0.08, 0, 7); c.fill();
      const sg = c.createLinearGradient(0, h * 0.58, 0, h); sg.addColorStop(0, '#d07a6a'); sg.addColorStop(1, '#2a2a4a'); c.fillStyle = sg; c.fillRect(0, h * 0.58, w, h * 0.42);
      for (let i = 0; i < 60; i++) { const y = h * 0.6 + rnd() * h * 0.38; c.fillStyle = `rgba(255,200,140,${0.4 - (y / h - 0.6)})`; c.fillRect(w * 0.66 - rnd() * w * 0.12, y, w * 0.24 * rnd() + 6, 2.5); }
      c.fillStyle = '#2a2018'; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * 0.6); c.lineTo(w * 0.12, h * 0.58); c.lineTo(w * 0.3, h * 0.7); c.lineTo(w * 0.38, h); c.fill();
      // faro
      const lx = w * 0.16, ly = h * 0.6; c.fillStyle = '#f0ece0'; c.beginPath(); c.moveTo(lx - w * 0.03, ly); c.lineTo(lx - w * 0.02, ly - h * 0.3); c.lineTo(lx + w * 0.02, ly - h * 0.3); c.lineTo(lx + w * 0.03, ly); c.fill();
      c.fillStyle = '#c83a2a'; for (let i = 0; i < 3; i++) c.fillRect(lx - w * 0.028 + i * 0.002 * w, ly - h * (0.07 + i * 0.09), w * 0.056 - i * 0.004 * w, h * 0.04);
      c.fillStyle = '#2a2a2a'; c.fillRect(lx - w * 0.026, ly - h * 0.36, w * 0.052, h * 0.06); c.fillStyle = '#ffe680'; c.fillRect(lx - w * 0.018, ly - h * 0.35, w * 0.036, h * 0.04);
      const bg = c.createRadialGradient(lx, ly - h * 0.33, 0, lx + w * 0.3, ly - h * 0.4, w * 0.4); bg.addColorStop(0, 'rgba(255,240,170,.5)'); bg.addColorStop(1, 'rgba(255,240,170,0)'); c.fillStyle = bg; c.beginPath(); c.moveTo(lx, ly - h * 0.33); c.lineTo(w * 0.7, h * 0.12); c.lineTo(w * 0.7, h * 0.3); c.fill();
      c.fillStyle = '#1a1410'; c.beginPath(); c.moveTo(w * 0.8, h * 0.62); c.lineTo(w * 0.9, h * 0.62); c.lineTo(w * 0.88, h * 0.65); c.lineTo(w * 0.82, h * 0.65); c.fill(); c.fillRect(w * 0.845, h * 0.54, 2, h * 0.08);
    } else if (k === 2) {
      sky([[0, '#e8d8a8'], [1, '#f2c878']]);
      for (let i = 0; i < 9; i++) { const x = rnd() * w, tw = w * (0.02 + rnd() * 0.025); const g = c.createLinearGradient(x, 0, x + tw, 0); g.addColorStop(0, '#3a2414'); g.addColorStop(0.5, '#6a4428'); g.addColorStop(1, '#2a1a0e'); c.fillStyle = g; c.fillRect(x, 0, tw, h * 0.85); }
      for (let i = 0; i < 260; i++) { c.fillStyle = ['#d8541e', '#e8a024', '#b83a18', '#f2c040', '#8a3a14'][Math.floor(rnd() * 5)]; c.beginPath(); c.arc(rnd() * w, rnd() * h * 0.6, w * (0.02 + rnd() * 0.05), 0, 7); c.fill(); }
      const pg = c.createLinearGradient(0, h * 0.6, 0, h); pg.addColorStop(0, '#a85a24'); pg.addColorStop(1, '#5a3014'); c.fillStyle = pg; c.fillRect(0, h * 0.62, w, h);
      c.fillStyle = '#d8b27a'; c.beginPath(); c.moveTo(w * 0.45, h * 0.62); c.quadraticCurveTo(w * 0.35, h * 0.8, w * 0.2, h); c.lineTo(w * 0.62, h); c.quadraticCurveTo(w * 0.52, h * 0.8, w * 0.5, h * 0.62); c.fill();
      for (let i = 0; i < 200; i++) { c.fillStyle = ['#e86a24', '#f2b040', '#c84a1a'][Math.floor(rnd() * 3)]; c.fillRect(rnd() * w, h * 0.62 + rnd() * h * 0.38, 4 + rnd() * 6, 3); }
      const lg = c.createRadialGradient(w * 0.48, h * 0.4, 0, w * 0.48, h * 0.4, w * 0.5); lg.addColorStop(0, 'rgba(255,240,200,.45)'); lg.addColorStop(1, 'rgba(255,240,200,0)'); c.fillStyle = lg; c.fillRect(0, 0, w, h);
    } else if (k === 3) {
      sky([[0, '#6aa8e0'], [1, '#d8ecf8']]);
      ridge(h * 0.45, h * 0.03, '#7aa85a', 3);
      const rows = 9;
      for (let i = 0; i < rows; i++) {
        const y0 = h * 0.45 + (i / rows) ** 1.6 * h * 0.55, y1 = h * 0.45 + ((i + 1) / rows) ** 1.6 * h * 0.55;
        c.fillStyle = ['#e8323a', '#f2d230', '#f07ab0', '#f2f0e8', '#e8642a', '#9a3ac8'][i % 6]; c.beginPath(); c.moveTo(-w * 0.2, y1); c.lineTo(w * 0.55 - (y0 - h * 0.45) * 0.3, y0); c.lineTo(w * 0.55 + (y0 - h * 0.45) * 2.2, y0); c.lineTo(w * 1.6, y1); c.fill();
        c.fillStyle = 'rgba(60,120,40,.5)'; c.fillRect(0, y1 - 2, w, 3);
      }
      // mulino
      const mx = w * 0.78, my = h * 0.46; c.fillStyle = '#6a4a3a'; c.beginPath(); c.moveTo(mx - w * 0.04, my); c.lineTo(mx - w * 0.025, my - h * 0.2); c.lineTo(mx + w * 0.025, my - h * 0.2); c.lineTo(mx + w * 0.04, my); c.fill();
      c.fillStyle = '#3a2a24'; c.beginPath(); c.moveTo(mx - w * 0.032, my - h * 0.2); c.lineTo(mx, my - h * 0.25); c.lineTo(mx + w * 0.032, my - h * 0.2); c.fill();
      c.strokeStyle = '#e8e0d0'; c.lineWidth = w * 0.006; for (let i = 0; i < 4; i++) { const a = 0.5 + i * Math.PI / 2; c.beginPath(); c.moveTo(mx, my - h * 0.2); c.lineTo(mx + Math.cos(a) * h * 0.17, my - h * 0.2 + Math.sin(a) * h * 0.17); c.stroke(); }
    } else {
      sky([[0, '#0a0e2a'], [1, '#2a2a5a']]);
      for (let i = 0; i < 120; i++) { c.fillStyle = `rgba(255,255,240,${rnd()})`; c.fillRect(rnd() * w, rnd() * h * 0.45, 1.5, 1.5); }
      c.fillStyle = '#f8f0d0'; c.beginPath(); c.arc(w * 0.8, h * 0.14, h * 0.06, 0, 7); c.fill();
      for (let i = 0; i < 22; i++) { const bw = w * (0.03 + rnd() * 0.05), bh = h * (0.12 + rnd() * 0.25), x = i * w / 22 + rnd() * 6, y = h * 0.6 - bh; c.fillStyle = ['#1a1a30', '#22223a', '#2a2440'][i % 3]; c.fillRect(x, y, bw, bh); for (let wy = y + 6; wy < h * 0.58; wy += 9) for (let wx = x + 4; wx < x + bw - 4; wx += 8) if (rnd() < 0.45) { c.fillStyle = ['#ffd870', '#ffe8a8', '#f2b040'][Math.floor(rnd() * 3)]; c.fillRect(wx, wy, 4, 5); } }
      const wg = c.createLinearGradient(0, h * 0.6, 0, h); wg.addColorStop(0, '#1a2244'); wg.addColorStop(1, '#0a0e1e'); c.fillStyle = wg; c.fillRect(0, h * 0.6, w, h);
      for (let i = 0; i < 160; i++) { c.fillStyle = ['rgba(255,216,112,.5)', 'rgba(255,240,180,.35)'][i % 2]; c.fillRect(rnd() * w, h * 0.62 + rnd() * h * 0.36, 8 + rnd() * 20, 2); }
      c.fillStyle = '#3a2a1a'; c.fillRect(0, h * 0.82, w * 0.4, h * 0.05); for (let i = 0; i < 6; i++) c.fillRect(i * w * 0.07, h * 0.82, w * 0.01, h * 0.18);
      c.fillStyle = '#ffe8a8'; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(w * (0.03 + i * 0.08), h * 0.8, 3, 0, 7); c.fill(); }
    }
  }
  function paint(c, w, h, k) {
    // 1) scena di base, 2) ripassata a pennellate orientate secondo il gradiente
    const rnd = rng(k * 101 + 7), base = makeCanvas(w, h), bc = base.getContext('2d');
    baseScene(bc, w, h, k, rnd);
    c.drawImage(base, 0, 0);
    const img = bc.getImageData(0, 0, w, h).data, px = (x, y) => { const i = (Math.min(h - 1, Math.max(0, y | 0)) * w + Math.min(w - 1, Math.max(0, x | 0))) * 4; return [img[i], img[i + 1], img[i + 2]]; };
    const lum = (x, y) => { const p = px(x, y); return p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11; };
    const N = Math.floor(w * h / 18), s = Math.max(2, w / 260);
    c.lineCap = 'round';
    for (let i = 0; i < N; i++) {
      const x = rnd() * w, y = rnd() * h, [r, g, b] = px(x, y);
      const gx = lum(x + 2, y) - lum(x - 2, y), gy = lum(x, y + 2) - lum(x, y - 2), ang = Math.atan2(gy, gx) + Math.PI / 2 + (rnd() - 0.5) * 0.4;
      const len = s * (1.5 + rnd() * 2.5), j = (rnd() - 0.5) * 18;
      c.strokeStyle = `rgba(${clamp(r + j, 0, 255) | 0},${clamp(g + j, 0, 255) | 0},${clamp(b + j, 0, 255) | 0},0.85)`;
      c.lineWidth = s * (0.7 + rnd() * 0.8);
      c.beginPath(); c.moveTo(x - Math.cos(ang) * len, y - Math.sin(ang) * len); c.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); c.stroke();
    }
    // tela: puntini chiari sparsi, come la grana del canvas
    c.globalAlpha = 0.1; c.fillStyle = '#d8cbb0';
    for (let i = 0; i < w * h / 260; i++) c.fillRect(rnd() * w, rnd() * h, 1.6, 1.6);
    c.globalAlpha = 1;
  }


  // ── tessere ─────────────────────────────────────
  function buildPieces(cols, rows, hE, vE) {
    var pieces = [];
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      pieces.push({
        r: r, c: c,
        top: r === 0 ? 0 : -hE[r - 1][c],
        bottom: r === rows - 1 ? 0 : hE[r][c],
        left: c === 0 ? 0 : -vE[r][c - 1],
        right: c === cols - 1 ? 0 : vE[r][c],
        x: 0, y: 0, fx: 0.5, fy: 0.5, placed: false,
        edge: r === 0 || c === 0 || r === rows - 1 || c === cols - 1
      });
    }
    return pieces;
  }
  function newPuzzle(countPlayed) {
    var S = SIZES[sizeIdx], cols = S.c, rows = S.r, hE = [], vE = [], r, c;
    for (r = 0; r < rows; r++) {
      hE.push([]); vE.push([]);
      for (c = 0; c < cols; c++) {
        hE[r].push(Math.random() < 0.5 ? 1 : -1);
        vE[r].push(Math.random() < 0.5 ? 1 : -1);
      }
    }
    G = {
      cols: cols, rows: rows, hE: hE, vE: vE,
      pieces: buildPieces(cols, rows, hE, vE),
      placed: 0, time: 0, moves: 0, ghost: false, edgesOnly: false,
      over: false, overT: 0, scattered: false
    };
    drag = null; selected = null; hintMark = null; particles = [];
    store.set('size', sizeIdx); store.set('scene', scene);
    if (countPlayed) store.set('played', store.get('played', 0) + 1);
    enterGame();
    scatter();
    save();
    announce(SCENES[scene] + ', ' + G.pieces.length + ' pieces. Drag a piece onto the board.');
  }
  function enterGame() {
    state = 'playing';
    startEl.classList.add('hidden'); overlayEl.classList.add('hidden');
    hudEl.classList.remove('hidden'); scoreEl.classList.remove('hidden'); barEl.classList.remove('hidden');
    layout(); updateHud(); paintToggles();
  }

  // ── geometria ───────────────────────────────────
  function layout() {
    if (!G) return;
    var land = W > H, ar = 4 / 3, bw, bh, bx, by, tray;
    if (land) {
      var top = H < 520 ? 84 : 104, bottom = H < 520 ? 70 : 84;
      bw = Math.min(W * 0.60, (H - top - bottom) * ar);
      bh = bw / ar;
      bx = 26 + Math.max(0, (W * 0.64 - bw) / 2 - 13);
      by = top + Math.max(0, (H - top - bottom - bh) / 2);
      tray = { x: bx + bw + 30, y: top, w: W - (bx + bw + 30) - 26, h: H - top - bottom };
    } else {
      var topP = 162, bottomP = 84;
      bw = Math.min(W - 36, (H - topP - bottomP) * 0.52 * ar);
      bh = bw / ar;
      bx = (W - bw) / 2;
      by = topP;
      tray = { x: 18, y: by + bh + 22, w: W - 36, h: H - (by + bh + 22) - bottomP };
    }
    var pw = bw / G.cols, ph = bh / G.rows, tab = Math.min(pw, ph) * 0.22;
    geo = { land: land, bw: bw, bh: bh, bx: bx, by: by, pw: pw, ph: ph, tab: tab, tray: tray,
            looseScale: geo.looseScale };
    for (var i = 0; i < G.pieces.length; i++) {
      var p = G.pieces[i];
      if (p.placed) { p.x = bx + p.c * pw; p.y = by + p.r * ph; }
      else if (G.scattered && (!drag || drag.p !== p)) {
        p.x = clamp(p.fx * W, 0, Math.max(0, W - pw));
        p.y = clamp(p.fy * H, 0, Math.max(0, H - ph));
      }
    }
  }
  function remember(p) {
    p.fx = W ? p.x / W : 0.5;
    p.fy = H ? p.y / H : 0.5;
  }
  function scatter() {
    // tessere libere nel vassoio: griglia che le fa stare tutte, con
    // scala ridotta se serve (a grandezza piena sul tavolo e in mano)
    var T = geo.tray, sw = geo.pw + geo.tab * 2.3, sh = geo.ph + geo.tab * 2.3;
    var free = G.pieces.filter(function (p) { return !p.placed; });
    if (!free.length) { G.scattered = true; return; }
    var best = { s: 0, cols: 1, rows: free.length };
    for (var cols = 1; cols <= free.length; cols++) {
      var rows = Math.ceil(free.length / cols);
      var sc = Math.min(1, (T.w - 14) / (cols * sw), (T.h - 52) / (rows * sh));
      if (sc > best.s) best = { s: sc, cols: cols, rows: rows };
    }
    geo.looseScale = Math.max(0.4, best.s);
    var cellW = (T.w - 14) / best.cols, cellH = (T.h - 52) / best.rows;
    var order = shuffle(free.slice());
    order.forEach(function (p, k) {
      var c = k % best.cols, r = Math.floor(k / best.cols);
      var cx = T.x + 7 + cellW * (c + 0.5) + (Math.random() - 0.5) * geo.tab * 0.35;
      var cy = T.y + 38 + cellH * (r + 0.5) + (Math.random() - 0.5) * geo.tab * 0.35;
      var hs = geo.looseScale || 1;
      cx = clamp(cx, T.x + (geo.pw / 2 + geo.tab) * hs + 2, T.x + T.w - (geo.pw / 2 + geo.tab) * hs - 2);
      cy = clamp(cy, T.y + 30 + (geo.ph / 2 + geo.tab) * hs, T.y + T.h - (geo.ph / 2 + geo.tab) * hs - 2);
      p.x = cx - geo.pw / 2;
      p.y = cy - geo.ph / 2;
      remember(p);
    });
    // anche l'ordine di disegno si mescola: Tidy porta sopra altre tessere
    G.pieces = G.pieces.filter(function (p) { return p.placed; }).concat(order);
    G.scattered = true;
  }
  function edgePath(c, x0, y0, x1, y1, t, tab) {
    if (!t) { c.lineTo(x1, y1); return; }
    var dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
    var ux = dx / L, uy = dy / L, nx = uy * t, ny = -ux * t;
    function P(a, b) { return [x0 + ux * L * a + nx * tab * b, y0 + uy * L * a + ny * tab * b]; }
    var p1 = P(0.36, 0); c.lineTo(p1[0], p1[1]);
    var a1 = P(0.42, 0.15), a2 = P(0.3, 0.95), a3 = P(0.5, 1);
    c.bezierCurveTo(a1[0], a1[1], a2[0], a2[1], a3[0], a3[1]);
    var b1 = P(0.7, 0.95), b2 = P(0.58, 0.15), b3 = P(0.64, 0);
    c.bezierCurveTo(b1[0], b1[1], b2[0], b2[1], b3[0], b3[1]);
    c.lineTo(x1, y1);
  }
  function piecePath(c, p, ox, oy) {
    var w = geo.pw, h = geo.ph, t = geo.tab;
    c.beginPath(); c.moveTo(ox, oy);
    edgePath(c, ox, oy, ox + w, oy, p.top, t);
    edgePath(c, ox + w, oy, ox + w, oy + h, p.right, t);
    edgePath(c, ox + w, oy + h, ox, oy + h, p.bottom, t);
    edgePath(c, ox, oy + h, ox, oy, p.left, t);
    c.closePath();
  }
  function artCanvas() {
    return sprite('jart' + scene + '_' + Math.round(geo.bw) + 'x' + Math.round(geo.bh),
      Math.round(geo.bw), Math.round(geo.bh),
      function (cc, ww, hh) { paint(cc, ww, hh, scene); });
  }
  function pieceSprite(p) {
    var m = geo.tab * 1.2, w = Math.round(geo.pw + m * 2), h = Math.round(geo.ph + m * 2);
    return sprite('jp' + scene + '_' + p.r + '_' + p.c + '_' + G.cols + '_' + Math.round(geo.pw), w, h, function (c) {
      var art = artCanvas();
      c.save(); piecePath(c, p, m, m); c.clip();
      c.drawImage(art, m - p.c * geo.pw, m - p.r * geo.ph, geo.bw, geo.bh);
      c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,.35)';
      c.translate(1, 1); piecePath(c, p, m, m); c.stroke();
      c.translate(-2, -2); c.strokeStyle = 'rgba(0,0,0,.35)';
      piecePath(c, p, m, m); c.stroke();
      c.restore();
      c.strokeStyle = 'rgba(40,30,20,.5)'; c.lineWidth = 1;
      piecePath(c, p, m, m); c.stroke();
    });
  }
  function drawPiece(p, lifted) {
    var m = geo.tab * 1.2, spr = pieceSprite(p);
    var scale = (!p.placed && !lifted && geo.looseScale) ? geo.looseScale : 1;
    ctx.save();
    ctx.translate(p.x + geo.pw / 2, p.y + geo.ph / 2);
    if (scale !== 1) ctx.scale(scale, scale);
    if (!p.placed) {
      ctx.shadowColor = 'rgba(0,0,0,.45)';
      ctx.shadowBlur = lifted ? 18 : 5;
      ctx.shadowOffsetY = lifted ? 10 : 2;
    }
    ctx.drawImage(spr, -geo.pw / 2 - m, -geo.ph / 2 - m, geo.pw + m * 2, geo.ph + m * 2);
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    if (selected === p && !p.placed) {
      ctx.strokeStyle = palette().gold; ctx.lineWidth = 3 / scale; ctx.setLineDash([7, 5]);
      piecePath(ctx, p, -geo.pw / 2, -geo.ph / 2); ctx.stroke();
    }
    ctx.restore();
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function draw() {
    var pal = palette();
    ctx.fillStyle = pal.table; ctx.fillRect(0, 0, W, H);
    // wooden table: planks, seams and grain
    var plankH = Math.max(64, H / 7);
    for (var py = 0, pi = 0; py < H; py += plankH, pi++) {
      if (pi % 2) { ctx.fillStyle = pal.tableAlt; ctx.fillRect(0, py, W, plankH); }
      ctx.fillStyle = pal.seam; ctx.fillRect(0, py, W, 2);
      ctx.strokeStyle = pal.grain; ctx.lineWidth = 1.4;
      for (var gi = 0; gi < 3; gi++) {
        var gy = py + plankH * (0.28 + gi * 0.24);
        ctx.beginPath();
        for (var gx = 0; gx <= W; gx += 32) ctx.lineTo(gx, gy + Math.sin(gx * 0.012 + pi * 2.1 + gi) * 2.4);
        ctx.stroke();
      }
    }
    if (!G) return;
    layout();
    var bx = geo.bx, by = geo.by, bw = geo.bw, bh = geo.bh, T = geo.tray;
    // vassoio delle tessere libere
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
    ctx.fillStyle = pal.trayLine;
    roundRect(T.x - 7, T.y - 7, T.w + 14, T.h + 14, 10); ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.fillStyle = pal.tray;
    roundRect(T.x, T.y, T.w, T.h, 7); ctx.fill();
    ctx.fillStyle = pal.trayText;
    ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PIECE TRAY', T.x + T.w / 2, T.y + 20);
    ctx.restore();
    // piano del puzzle
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
    ctx.fillStyle = pal.frame; ctx.fillRect(bx - 12, by - 12, bw + 24, bh + 24);
    ctx.fillStyle = pal.board; ctx.fillRect(bx - 4, by - 4, bw + 8, bh + 8);
    ctx.restore();
    if (G.ghost) {
      ctx.globalAlpha = 0.3;
      ctx.drawImage(artCanvas(), bx, by, bw, bh);
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = pal.boardLine; ctx.lineWidth = 1;
    var c, r;
    for (c = 1; c < G.cols; c++) {
      ctx.beginPath(); ctx.moveTo(bx + c * geo.pw, by); ctx.lineTo(bx + c * geo.pw, by + bh); ctx.stroke();
    }
    for (r = 1; r < G.rows; r++) {
      ctx.beginPath(); ctx.moveTo(bx, by + r * geo.ph); ctx.lineTo(bx + bw, by + r * geo.ph); ctx.stroke();
    }
    if (hintMark && hintMark.until > performance.now()) {
      var hp = hintMark.p, tx = bx + hp.c * geo.pw, ty = by + hp.r * geo.ph;
      ctx.save();
      ctx.strokeStyle = pal.gold; ctx.lineWidth = 4; ctx.setLineDash([9, 6]);
      piecePath(ctx, hp, tx, ty); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(hp.x + geo.pw / 2, hp.y + geo.ph / 2, Math.min(geo.pw, geo.ph) * 0.62 * (geo.looseScale || 1), 0, 7);
      ctx.stroke();
      ctx.restore();
    }
    G.pieces.forEach(function (p) { if (p.placed) drawPiece(p, false); });
    G.pieces.forEach(function (p) {
      if (!p.placed && (!drag || drag.p !== p) && (!G.edgesOnly || p.edge)) drawPiece(p, false);
    });
    if (drag) drawPiece(drag.p, true);
    // particelle dell'aggancio
    particles = particles.filter(function (pt) { return pt.life > 0; });
    particles.forEach(function (pt) {
      ctx.globalAlpha = Math.max(0, pt.life / 0.45);
      ctx.fillStyle = '#ffe8a0';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 2.4, 0, 7); ctx.fill();
    });
    ctx.globalAlpha = 1;
    if (G.over) {
      ctx.strokeStyle = pal.gold; ctx.lineWidth = 6;
      ctx.strokeRect(bx - 4, by - 4, bw + 8, bh + 8);
    }
  }
  function burst(x, y) {
    if (reduced) return;
    for (var i = 0; i < 8; i++) {
      var a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 70;
      particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: 0.45 });
    }
  }

  // ── salvataggio automatico / Continue ───────────
  function save() {
    if (suppressSave || !G || state === 'menu' || G.over) return;
    store.set('save', {
      scene: scene, sizeIdx: sizeIdx, hE: G.hE, vE: G.vE,
      placed: G.pieces.map(function (p) { return p.placed ? 1 : 0; }),
      order: G.pieces.map(function (p) { return p.r * G.cols + p.c; }),
      pos: G.pieces.map(function (p) { return [Math.round(p.fx * 1000) / 1000, Math.round(p.fy * 1000) / 1000]; }),
      time: Math.floor(G.time), moves: G.moves, ghost: G.ghost, edgesOnly: G.edgesOnly
    });
  }
  function loadSave() {
    var sv = store.get('save', null);
    if (!sv || !SIZES[sv.sizeIdx] || !SCENES[sv.scene] || !sv.hE || !sv.vE) return null;
    return sv;
  }
  function continueGame() {
    var sv = loadSave();
    if (!sv) return;
    scene = sv.scene; sizeIdx = sv.sizeIdx;
    if (sizeIdx < 2) cosyIdx = sizeIdx;
    var S = SIZES[sizeIdx];
    G = {
      cols: S.c, rows: S.r, hE: sv.hE, vE: sv.vE,
      pieces: buildPieces(S.c, S.r, sv.hE, sv.vE),
      placed: 0, time: sv.time || 0, moves: sv.moves || 0,
      ghost: !!sv.ghost, edgesOnly: !!sv.edgesOnly,
      over: false, overT: 0, scattered: true
    };
    var byId = {};
    G.pieces.forEach(function (p) { byId[p.r * G.cols + p.c] = p; });
    var ordered = [];
    (sv.order || []).forEach(function (id, i) {
      var p = byId[id];
      if (!p) return;
      p.placed = !!(sv.placed && sv.placed[i]);
      if (p.placed) G.placed++;
      if (sv.pos && sv.pos[i]) { p.fx = sv.pos[i][0]; p.fy = sv.pos[i][1]; }
      ordered.push(p);
    });
    if (ordered.length === G.pieces.length) G.pieces = ordered;
    drag = null; selected = null; hintMark = null; particles = [];
    enterGame();
    announce('Continuing ' + SCENES[scene] + ': ' + G.placed + ' of ' + G.pieces.length + ' pieces placed.');
  }

  // ── azioni ──────────────────────────────────────
  function dropPiece(q) {
    G.moves++;
    var tx = geo.bx + q.c * geo.pw, ty = geo.by + q.r * geo.ph;
    if (Math.hypot(q.x - tx, q.y - ty) < Math.min(geo.pw, geo.ph) * 0.3) {
      q.x = tx; q.y = ty; q.placed = true; G.placed++;
      if (selected === q) selected = null;
      if (hintMark && hintMark.p === q) hintMark = null;
      noise(0.05, 0.1, 1200);
      tone(500 + G.placed * 8, 0.07, 'triangle', 0.07);
      burst(tx + geo.pw / 2, ty + geo.ph / 2);
      announce(G.placed + ' of ' + G.pieces.length + ' pieces placed.');
      updateHud();
      if (G.placed === G.pieces.length) { finish(); return; }
    } else {
      noise(0.03, 0.03, 900);
    }
    remember(q);
    save();
  }
  function finish() {
    G.over = true; state = 'over';
    winSound();
    var t = Math.round(G.time), k = 'best' + sizeIdx, best = store.get(k, 0);
    var rec = !best || t < best;
    if (rec) store.set(k, t);
    store.set('done', store.get('done', 0) + 1);
    store.del('save');
    updateHud();
    var bestShown = best ? Math.min(best, t) : t;
    setTimeout(function () {
      if (state !== 'over') return;
      showPanel('Puzzle complete!', SCENES[scene],
        fmt(t) + ' · ' + G.pieces.length + ' pieces · ' + G.moves + ' moves' +
        (rec && best ? '\nNew best time!' : '\nBest time: ' + fmt(bestShown)),
        'Play again', function () { newPuzzle(true); },
        'Change picture', toMenu);
    }, reduced ? 150 : 900);
  }
  function showHint() {
    if (!G || G.over) return;
    var free = G.pieces.filter(function (p) { return !p.placed && (!G.edgesOnly || p.edge); });
    if (!free.length) {
      showMsg(G.edgesOnly ? 'No border pieces left — switch Edges only off.' : 'Every piece is home.');
      return;
    }
    // preferisci una tessera vicina a una già piazzata: aiuta davvero
    var scored = free.map(function (p) {
      var near = 0;
      G.pieces.forEach(function (q) {
        if (q.placed && Math.abs(q.r - p.r) + Math.abs(q.c - p.c) === 1) near++;
      });
      return { p: p, near: near };
    }).sort(function (a, b) { return b.near - a.near; });
    var pick = scored[0].p;
    hintMark = { p: pick, until: performance.now() + 3500 };
    selected = pick;
    tone(880, 0.08, 'triangle', 0.06);
    var where = (pick.r === 0 ? 'top' : pick.r === G.rows - 1 ? 'bottom' : 'row ' + (pick.r + 1)) +
      ', ' + (pick.c === 0 ? 'left edge' : pick.c === G.cols - 1 ? 'right edge' : 'column ' + (pick.c + 1));
    showMsg('Hint: the ringed piece belongs at ' + where + '.');
    announce('Hint: ringed piece belongs at ' + where + '.');
  }
  function tidy() {
    if (!G || G.over) return;
    scatter();
    noise(0.06, 0.05, 700);
    showMsg('Tray tidied: loose pieces spread out again.');
    save();
  }
  function togglePicture() {
    if (!G) return;
    G.ghost = !G.ghost; paintToggles(); save();
    announce(G.ghost ? 'Picture guide on.' : 'Picture guide off.');
  }
  function toggleEdges() {
    if (!G) return;
    G.edgesOnly = !G.edgesOnly; paintToggles(); save();
    var left = G.pieces.filter(function (p) { return !p.placed && p.edge; }).length;
    announce(G.edgesOnly ? 'Edges only: ' + left + ' border pieces showing.' : 'All pieces showing.');
  }
  function paintToggles() {
    if (!G) return;
    $('btn-picture').setAttribute('aria-pressed', String(G.ghost));
    $('btn-picture').textContent = G.ghost ? 'Hide picture' : 'Picture';
    $('btn-edges').setAttribute('aria-pressed', String(G.edgesOnly));
    $('btn-edges').textContent = G.edgesOnly ? 'All pieces' : 'Edges only';
  }

  // ── input ───────────────────────────────────────
  function pointerPos(e) {
    var r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  canvas.addEventListener('pointerdown', function (e) {
    if (state !== 'playing' || !G || G.over || drag) return;
    var p = pointerPos(e);
    var list = G.pieces.filter(function (q) { return !q.placed && (!G.edgesOnly || q.edge); });
    for (var i = list.length - 1; i >= 0; i--) {
      var q = list[i];
      var sc = geo.looseScale || 1;
      var cx = q.x + geo.pw / 2, cy = q.y + geo.ph / 2;
      if (Math.abs(p.x - cx) <= geo.pw * sc / 2 + geo.tab * 0.6 &&
          Math.abs(p.y - cy) <= geo.ph * sc / 2 + geo.tab * 0.6) {
        drag = { p: q, ox: p.x - cx, oy: p.y - cy, id: e.pointerId };
        selected = q;
        G.pieces.splice(G.pieces.indexOf(q), 1); G.pieces.push(q);
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
        noise(0.03, 0.04, 2400);
        e.preventDefault();
        return;
      }
    }
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var p = pointerPos(e);
    drag.p.x = clamp(p.x - drag.ox - geo.pw / 2, -geo.pw * 0.4, W - geo.pw * 0.6);
    drag.p.y = clamp(p.y - drag.oy - geo.ph / 2, 0, H - geo.ph * 0.6);
  });
  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    var q = drag.p; drag = null;
    if (state === 'playing' && G && !G.over) dropPiece(q);
    else remember(q);
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  function cyclePiece() {
    var free = G.pieces.filter(function (p) { return !p.placed && (!G.edgesOnly || p.edge); });
    if (!free.length) { announce('No loose pieces showing.'); return; }
    var i = free.indexOf(selected);
    selected = free[(i + 1) % free.length];
    G.pieces.splice(G.pieces.indexOf(selected), 1); G.pieces.push(selected);
    announce('Piece selected: row ' + (selected.r + 1) + ', column ' + (selected.c + 1) +
      ' of the picture. Arrows move it, Enter drops it.');
  }
  document.addEventListener('keydown', function (e) {
    var tag = e.target && e.target.tagName;
    if (e.code === 'Escape') {
      if (fsElement()) return; // Esc leaves fullscreen, no pause
      if (state === 'playing') { pause(); e.preventDefault(); }
      else if (state === 'paused') { resume(); e.preventDefault(); }
      return;
    }
    if (state !== 'playing' || !G || G.over) return;
    var handled = true, step = e.shiftKey ? 42 : 13;
    if (e.code === 'KeyP') togglePicture();
    else if (e.code === 'KeyE') toggleEdges();
    else if (e.code === 'KeyH') showHint();
    else if (e.code === 'KeyT') tidy();
    else if (e.code === 'KeyM') toggleSound();
    else if (e.code === 'KeyN') cyclePiece();
    else if (e.code.indexOf('Arrow') === 0) {
      if (!selected || selected.placed) cyclePiece();
      if (selected) {
        if (e.code === 'ArrowLeft') selected.x -= step;
        if (e.code === 'ArrowRight') selected.x += step;
        if (e.code === 'ArrowUp') selected.y -= step;
        if (e.code === 'ArrowDown') selected.y += step;
        selected.x = clamp(selected.x, -geo.pw * 0.4, W - geo.pw * 0.6);
        selected.y = clamp(selected.y, 0, H - geo.ph * 0.6);
        remember(selected);
      }
    } else if (e.code === 'Enter' || e.code === 'Space') {
      if (tag === 'BUTTON') handled = false;
      else if (selected && !selected.placed) dropPiece(selected);
      else handled = false;
    } else handled = false;
    if (handled) e.preventDefault();
  });

  // ── HUD / messaggi / pannelli ───────────────────
  function updateHud() {
    if (!G) return;
    $('hud-pieces').textContent = G.placed + '/' + G.pieces.length;
    $('hud-time').textContent = fmt(G.time);
    $('hud-mode-name').textContent = SCENES[scene];
    $('hud-mode-sub').textContent = G.pieces.length + ' pieces · drag a piece home';
    $('hud-progress').style.width = (G.pieces.length ? G.placed / G.pieces.length * 100 : 0) + '%';
    lastHudSecond = Math.floor(G.time);
  }
  function showMsg(text) {
    msgEl.textContent = text; msgEl.classList.remove('hidden');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(function () { msgEl.classList.add('hidden'); }, 3800);
  }
  function announce(text) { srEl.textContent = text; }
  var panelCb = {};
  function showPanel(eyebrow, title, text, primaryLabel, primaryCb, secondaryLabel, secondaryCb) {
    $('ov-title').textContent = eyebrow;
    $('ov-name').textContent = title;
    $('ov-text').textContent = text;
    var bp = $('ov-primary'), bs = $('ov-secondary');
    bp.textContent = primaryLabel; panelCb.primary = primaryCb;
    if (secondaryLabel) { bs.textContent = secondaryLabel; bs.classList.remove('hidden'); panelCb.secondary = secondaryCb; }
    else bs.classList.add('hidden');
    overlayEl.classList.remove('hidden');
    bp.focus();
  }
  $('ov-primary').addEventListener('click', function () { if (panelCb.primary) panelCb.primary(); });
  $('ov-secondary').addEventListener('click', function () { if (panelCb.secondary) panelCb.secondary(); });
  $('ov-menu').addEventListener('click', toMenu);

  function pause() {
    if (state !== 'playing') return;
    state = 'paused'; save();
    showPanel('Paused', 'Jigsaw Puzzle',
      SCENES[scene] + ' · ' + G.pieces.length + ' pieces\n' +
      G.placed + ' placed · ' + fmt(G.time) + ' · ' + G.moves + ' moves',
      'Resume', resume, 'Restart puzzle', function () { newPuzzle(false); });
  }
  function resume() {
    if (state !== 'paused') return;
    state = 'playing'; overlayEl.classList.add('hidden'); updateHud();
  }
  function toMenu() {
    if (state === 'playing' || state === 'paused') save();
    state = 'menu';
    overlayEl.classList.add('hidden');
    hudEl.classList.add('hidden'); scoreEl.classList.add('hidden'); barEl.classList.add('hidden');
    msgEl.classList.add('hidden');
    refreshStart();
    startEl.classList.remove('hidden');
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden && state === 'playing') pause(); });
  window.addEventListener('blur', function () { if (state === 'playing') pause(); });

  function toggleSound() {
    muted = !muted; store.set('muted', muted); paintSound();
    if (!muted) tone(660, 0.06, 'triangle', 0.07);
  }
  function paintSound() {
    var b = $('btn-sound');
    b.setAttribute('aria-pressed', String(!muted));
    b.setAttribute('aria-label', muted ? 'Sound off' : 'Sound on');
  }
  $('btn-sound').addEventListener('click', function (e) { toggleSound(); e.currentTarget.blur(); });
  $('btn-pause').addEventListener('click', function (e) { pause(); e.currentTarget.blur(); });
  $('btn-picture').addEventListener('click', function (e) { togglePicture(); e.currentTarget.blur(); });
  $('btn-edges').addEventListener('click', function (e) { toggleEdges(); e.currentTarget.blur(); });
  $('btn-hint').addEventListener('click', function (e) { showHint(); e.currentTarget.blur(); });
  $('btn-tidy').addEventListener('click', function (e) { tidy(); e.currentTarget.blur(); });


  // ── fullscreen: red button inside the game, also in the menu ──
  // iPhone Safari has no element fullscreen: the button stays hidden.
  // If the request is refused (iframe without allowfullscreen) it hides.
  var btnFs = $('btn-fullscreen');
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function fsSupported() {
    var el = document.documentElement;
    return !!((document.fullscreenEnabled || document.webkitFullscreenEnabled) &&
              (el.requestFullscreen || el.webkitRequestFullscreen));
  }
  function syncFs() { btnFs.setAttribute('aria-label', fsElement() ? 'Exit fullscreen' : 'Enter fullscreen'); }
  if (!fsSupported()) btnFs.classList.add('hidden');
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('webkitfullscreenchange', syncFs);
  btnFs.addEventListener('click', function (e) {
    e.currentTarget.blur();
    try {
      var pr;
      if (fsElement()) pr = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen();
      else {
        var el = document.documentElement;
        pr = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen();
      }
      if (pr && pr.catch) pr.catch(function () { btnFs.classList.add('hidden'); });
    } catch (err) { btnFs.classList.add('hidden'); }
  });

  // ── schermata iniziale ──────────────────────────
  function refreshStart() {
    for (var i = 0; i < 5; i++) $('btn-scene-' + i).setAttribute('aria-pressed', String(scene === i));
    $('btn-size-0').setAttribute('aria-pressed', String(cosyIdx === 0));
    $('btn-size-1').setAttribute('aria-pressed', String(cosyIdx === 1));
    var sv = loadSave(), bc = $('btn-continue');
    if (sv) {
      var placed = (sv.placed || []).filter(Boolean).length;
      bc.textContent = 'Continue ' + SCENES[sv.scene] + ' — ' + placed + ' of ' +
        SIZES[sv.sizeIdx].c * SIZES[sv.sizeIdx].r + ' pieces, ' + fmt(sv.time || 0);
      bc.classList.remove('hidden');
    } else bc.classList.add('hidden');
    var bits = [], done = store.get('done', 0);
    SIZES.forEach(function (s, i) {
      var b = store.get('best' + i, 0);
      if (b) bits.push(s.label + ' ' + fmt(b));
    });
    $('record').textContent = bits.length
      ? 'Best times: ' + bits.join(' · ') + (done ? ' · Completed: ' + done : '')
      : 'Tip: build the frame first with Edges only, then group pieces by colour.';
  }
  [0, 1, 2, 3, 4].forEach(function (i) {
    $('btn-scene-' + i).addEventListener('click', function () {
      scene = i; store.set('scene', scene); refreshStart();
      tone(660, 0.05, 'triangle', 0.05);
    });
  });
  [0, 1].forEach(function (i) {
    $('btn-size-' + i).addEventListener('click', function () {
      cosyIdx = i; refreshStart();
      tone(660, 0.05, 'triangle', 0.05);
    });
  });
  $('btn-play-cosy').addEventListener('click', function () { sizeIdx = cosyIdx; newPuzzle(true); });
  $('btn-play-48').addEventListener('click', function () { sizeIdx = 2; newPuzzle(true); });
  $('btn-play-70').addEventListener('click', function () { sizeIdx = 3; newPuzzle(true); });
  $('btn-continue').addEventListener('click', continueGame);

  // ── loop / resize ───────────────────────────────
  var lastT = 0;
  function loop(t) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, lastT ? (t - lastT) / 1000 : 0.016);
    lastT = t;
    if (state === 'playing' && G && !G.over) {
      G.time += dt;
      if (Math.floor(G.time) !== lastHudSecond) updateHud();
    }
    if (G && G.over) G.overT += dt;
    particles.forEach(function (pt) {
      pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 160 * dt;
    });
    draw();
  }
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layout();
  }
  window.addEventListener('resize', resize);
  window.addEventListener('pewplay-theme', function () { draw(); });

  // ── disposizioni per screenshot e prove ─────────
  function arrange(n) {
    suppressSave = true;
    scene = [0, 0, 1, 3][n] || 0;
    sizeIdx = [1, 1, 2, 2][n] || 1;
    var S = SIZES[sizeIdx], cols = S.c, rows = S.r, hE = [], vE = [], r = rng(4000 + n * 97), i, j;
    for (i = 0; i < rows; i++) {
      hE.push([]); vE.push([]);
      for (j = 0; j < cols; j++) { hE[i].push(r() < 0.5 ? 1 : -1); vE[i].push(r() < 0.5 ? 1 : -1); }
    }
    G = {
      cols: cols, rows: rows, hE: hE, vE: vE,
      pieces: buildPieces(cols, rows, hE, vE),
      placed: 0, time: [0, 214, 95, 512][n] || 0, moves: [0, 31, 18, 64][n] || 0,
      ghost: n === 2, edgesOnly: false, over: false, overT: 0, scattered: false
    };
    drag = null; selected = null; hintMark = null; particles = [];
    enterGame();
    scatter();
    var frac = [0, 0.45, 0.2, 0.7][n] || 0;
    var order = shuffle(G.pieces.slice(), rng(900 + n));
    var target = Math.floor(G.pieces.length * frac);
    order.slice(0, target).forEach(function (p) {
      p.placed = true; G.placed++;
      p.x = geo.bx + p.c * geo.pw; p.y = geo.by + p.r * geo.ph;
      remember(p);
    });
    if (n === 1) {
      var loose = G.pieces.find(function (p) { return !p.placed; });
      if (loose) {
        loose.x = geo.bx + loose.c * geo.pw + geo.pw * 0.4;
        loose.y = geo.by + loose.r * geo.ph - geo.ph * 0.3;
        remember(loose);
        selected = loose;
        G.pieces.splice(G.pieces.indexOf(loose), 1); G.pieces.push(loose);
      }
    }
    if (n === 3) showHint();
    updateHud(); paintToggles();
    suppressSave = false;
  }
  window.__jigsaw = {
    arrange: arrange,
    state: function () {
      return {
        state: state, scene: scene, sizeIdx: sizeIdx,
        placed: G ? G.placed : 0, total: G ? G.pieces.length : 0,
        time: G ? Math.floor(G.time) : 0, moves: G ? G.moves : 0,
        ghost: G ? G.ghost : false, edgesOnly: G ? G.edgesOnly : false,
        over: G ? G.over : false,
        pieces: G ? G.pieces.map(function (p) {
          return { r: p.r, c: p.c, placed: p.placed, edge: p.edge, x: Math.round(p.x), y: Math.round(p.y) };
        }) : []
      };
    },
    pieceXY: function (r, c) {
      var p = G.pieces.find(function (q) { return q.r === r && q.c === c; });
      return p ? { x: p.x + geo.pw / 2, y: p.y + geo.ph / 2 } : null;
    },
    targetXY: function (r, c) {
      return { x: geo.bx + c * geo.pw + geo.pw / 2, y: geo.by + r * geo.ph + geo.ph / 2 };
    },
    geo: function () {
      return { bx: geo.bx, by: geo.by, bw: geo.bw, bh: geo.bh, pw: geo.pw, ph: geo.ph, tray: geo.tray };
    }
  };

  // ── avvio ───────────────────────────────────────
  sizeIdx = clamp(store.get('size', 1), 0, 3);
  cosyIdx = sizeIdx < 2 ? sizeIdx : 1;
  scene = clamp(store.get('scene', 0), 0, 4);
  // fondo del menu: una partita già apparecchiata dietro le schede
  suppressSave = true;
  var S0 = SIZES[sizeIdx], hE0 = [], vE0 = [], r0 = rng(1234), i0, j0;
  for (i0 = 0; i0 < S0.r; i0++) {
    hE0.push([]); vE0.push([]);
    for (j0 = 0; j0 < S0.c; j0++) { hE0[i0].push(r0() < 0.5 ? 1 : -1); vE0[i0].push(r0() < 0.5 ? 1 : -1); }
  }
  G = {
    cols: S0.c, rows: S0.r, hE: hE0, vE: vE0,
    pieces: buildPieces(S0.c, S0.r, hE0, vE0),
    placed: 0, time: 0, moves: 0, ghost: true, edgesOnly: false,
    over: false, overT: 0, scattered: false
  };
  resize();
  scatter();
  suppressSave = false;
  paintSound(); refreshStart(); updateHud();
  requestAnimationFrame(loop);
})();
