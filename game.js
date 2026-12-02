// ================================================================
//  JIGSAW — PewPlay
//  @bg #2b2620
//  @accent #e2a33c
//  @files art.js
//  Puzzle a incastro con tessere dalla forma classica. I quadri sono
//  dipinti dal codice a pennellate (prima una scena di base, poi
//  migliaia di tocchi orientati che le danno l'aspetto di un olio).
//  Le tessere si agganciano al loro posto sul tavolo.
// ================================================================
(function () {
  'use strict';
  const { clamp, sfx, store, lerp, rand } = PP;
  const A = PP.art;
  const GAME_ID = 'jigsaw';
  const SIZES = [{ c: 4, r: 3, label: '12 pieces' }, { c: 6, r: 4, label: '24 pieces' }, { c: 8, r: 6, label: '48 pieces' }, { c: 10, r: 7, label: '70 pieces' }];
  const SCENES = ['Alpine Lake', 'Lighthouse at Dusk', 'Autumn Woods', 'Tulip Fields', 'Harbour by Night'];

  let sizeIdx = 1, scene = 0, frozen = false;
  let G = null, geo = {}, drag = null;

  // ── PITTURA ─────────────────────────────────────
  function baseScene(c, w, h, k, rnd) {
    const sky = (stops) => { const g = c.createLinearGradient(0, 0, 0, h * 0.62); stops.forEach(([t, col]) => g.addColorStop(t, col)); c.fillStyle = g; c.fillRect(0, 0, w, h); };
    const ridge = (y0, amp, col, seed, rough = 1) => { const n = A.fbm(seed, 3, 4); c.fillStyle = col; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 4) c.lineTo(x, y0 - (n(x * 0.6 / rough, 7) - 0.5) * amp * 2 - Math.abs(Math.sin(x / w * 3 + seed)) * amp * 0.6); c.lineTo(w, h); c.fill(); };
    const tree = (x, y, s, col) => { c.fillStyle = '#3a2412'; c.fillRect(x - s * 0.04, y - s * 0.2, s * 0.08, s * 0.2); c.fillStyle = col; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(x, y - s * (1.05 - i * 0.18)); c.lineTo(x - s * (0.18 + i * 0.07), y - s * (0.55 - i * 0.14)); c.lineTo(x + s * (0.18 + i * 0.07), y - s * (0.55 - i * 0.14)); c.fill(); } };
    if (k === 0) {
      sky([[0, '#5b8fd0'], [0.6, '#a8cce8'], [1, '#e8eef0']]);
      for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(255,255,255,.75)'; const x = rnd() * w, y = rnd() * h * 0.2 + h * 0.05; for (let j = 0; j < 6; j++) { c.beginPath(); c.ellipse(x + j * w * 0.025, y + Math.sin(j) * 6, w * 0.04, h * 0.025, 0, 0, 7); c.fill(); } }
      ridge(h * 0.36, h * 0.16, '#7a8aa8', 2, 0.6);
      c.fillStyle = 'rgba(255,255,255,.85)'; const n = A.fbm(2, 3, 4); c.beginPath(); for (let x = 0; x <= w; x += 4) { const y = h * 0.36 - (n(x * 0.6 / 0.6, 7) - 0.5) * h * 0.32 - Math.abs(Math.sin(x / w * 3 + 2)) * h * 0.096; c.lineTo(x, y); } for (let x = w; x >= 0; x -= 4) { const y = h * 0.36 - (n(x * 0.6 / 0.6, 7) - 0.5) * h * 0.32 - Math.abs(Math.sin(x / w * 3 + 2)) * h * 0.096; c.lineTo(x, y + h * 0.05 + Math.sin(x * 0.05) * 6); } c.fill();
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
    const rnd = A.rng(k * 101 + 7), base = A.canvas(w, h), bc = base.getContext('2d');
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
    // tela
    c.globalAlpha = 0.12; c.fillStyle = A.pat(c, 'grain', { color: '#d8cbb0', scale: 0.5 }); c.fillRect(0, 0, w, h); c.globalAlpha = 1;
  }

  // ── TESSERE ─────────────────────────────────────
  function newGame() {
    const S = SIZES[sizeIdx], cols = S.c, rows = S.r;
    const hE = [], vE = [];
    for (let r = 0; r < rows; r++) { hE.push([]); vE.push([]); for (let c = 0; c < cols; c++) { hE[r].push(Math.random() < 0.5 ? 1 : -1); vE[r].push(Math.random() < 0.5 ? 1 : -1); } }
    const pieces = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      pieces.push({ r, c, top: r === 0 ? 0 : -hE[r - 1][c], bottom: r === rows - 1 ? 0 : hE[r][c], left: c === 0 ? 0 : -vE[r][c - 1], right: c === cols - 1 ? 0 : vE[r][c], x: 0, y: 0, placed: false, edge: r === 0 || c === 0 || r === rows - 1 || c === cols - 1, rx: Math.random(), ry: Math.random() });
    }
    G = { cols, rows, pieces, placed: 0, time: 0, moves: 0, ghost: false, edgesOnly: false, over: false, scattered: false };
  }
  function prep() { newGame(); }
  function start() { prep(); store.set('played', store.get('played', 0) + 1); }
  function layout() {
    const W = PP.W, H = PP.H, land = W > H, ar = 4 / 3;
    let bw = land ? Math.min(W * 0.6, (H - 90) * ar) : Math.min(W - 30, (H * 0.48) * ar), bh = bw / ar;
    const bx = land ? (W * 0.62 - bw) / 2 + 10 : (W - bw) / 2, by = land ? 60 + (H - 70 - bh) / 2 : 104;
    const pw = bw / G.cols, ph = bh / G.rows, tab = Math.min(pw, ph) * 0.22;
    const tray = land ? { x: bx + bw + 30, y: 60, w: W - (bx + bw + 30) - 10, h: H - 70 } : { x: 10, y: by + bh + 20, w: W - 20, h: H - (by + bh + 20) - 10 };
    const changed = !geo.bw || Math.abs(geo.bw - bw) > 1 || geo.cols !== G.cols;
    geo = { W, H, land, bw, bh, bx, by, pw, ph, tab, tray, cols: G.cols };
    if (changed || !G.scattered) scatter(changed && G.scattered);
  }
  function scatter(keepRel) {
    // le tessere non piazzate vanno nel vassoio, in posizioni casuali ma stabili
    const T = geo.tray, sw = geo.pw + geo.tab * 1.2, sh = geo.ph + geo.tab * 1.2;
    const cols = Math.max(1, Math.floor((T.w - geo.tab) / sw)), rows = Math.max(1, Math.floor((T.h - geo.tab) / sh));
    const free = G.pieces.filter(p => !p.placed), slots = PP.shuffle([...Array(Math.max(cols * rows, free.length)).keys()]);
    free.forEach((p, k) => { const sl = slots[k] % (cols * rows), c = sl % cols, r = Math.floor(sl / cols), ox = (T.w - cols * sw) / 2, oy = (T.h - rows * sh) / 2; p.rx = (ox + c * sw + geo.tab * 0.6 + (Math.random() - 0.5) * geo.tab * (slots[k] >= cols * rows ? 3 : 0.8)) / Math.max(1, T.w - geo.pw - geo.tab * 2); p.ry = (oy + r * sh + geo.tab * 0.6 + (Math.random() - 0.5) * geo.tab * (slots[k] >= cols * rows ? 3 : 0.8)) / Math.max(1, T.h - geo.ph - geo.tab * 2); });
    for (const p of G.pieces) {
      if (p.placed) { p.x = geo.bx + p.c * geo.pw; p.y = geo.by + p.r * geo.ph; continue; }
      if (keepRel && p.inTray === false) { p.x = clamp(p.x, 0, geo.W - geo.pw); p.y = clamp(p.y, 0, geo.H - geo.ph); continue; }
      p.x = clamp(T.x + geo.tab + p.rx * Math.max(1, T.w - geo.pw - geo.tab * 2), T.x, T.x + T.w - geo.pw); p.y = clamp(T.y + geo.tab + p.ry * Math.max(1, T.h - geo.ph - geo.tab * 2), T.y, T.y + T.h - geo.ph); p.inTray = true;
    }
    G.scattered = true;
  }
  function edgePath(c, x0, y0, x1, y1, t, tab) {
    // lato da (x0,y0) a (x1,y1) con linguetta t (1 fuori, -1 dentro, 0 piatto) sulla normale sinistra
    if (!t) { c.lineTo(x1, y1); return; }
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = uy * t, ny = -ux * t;
    const P = (a, b) => [x0 + ux * L * a + nx * tab * b, y0 + uy * L * a + ny * tab * b];
    c.lineTo(...P(0.36, 0));
    c.bezierCurveTo(...P(0.42, 0.15), ...P(0.3, 0.95), ...P(0.5, 1));
    c.bezierCurveTo(...P(0.7, 0.95), ...P(0.58, 0.15), ...P(0.64, 0));
    c.lineTo(x1, y1);
  }
  function piecePath(c, p, ox, oy) {
    const w = geo.pw, h = geo.ph, t = geo.tab;
    c.beginPath(); c.moveTo(ox, oy);
    edgePath(c, ox, oy, ox + w, oy, p.top, t);
    edgePath(c, ox + w, oy, ox + w, oy + h, p.right, t);
    edgePath(c, ox + w, oy + h, ox, oy + h, p.bottom, t);
    edgePath(c, ox, oy + h, ox, oy, p.left, t);
    c.closePath();
  }
  function pieceSprite(p) {
    const m = geo.tab * 1.2, w = Math.round(geo.pw + m * 2), h = Math.round(geo.ph + m * 2);
    return A.sprite(`jp${scene}_${p.r}_${p.c}_${G.cols}_${Math.round(geo.pw)}`, w, h, (c) => {
      const art = A.sprite(`jart${scene}`, Math.round(geo.bw), Math.round(geo.bh), (cc, ww, hh) => paint(cc, ww, hh, scene));
      c.save(); piecePath(c, p, m, m); c.clip();
      c.drawImage(art, m - p.c * geo.pw, m - p.r * geo.ph, geo.bw, geo.bh);
      // smusso del cartoncino: luce in alto a sinistra, ombra in basso a destra
      c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,.35)'; c.translate(1, 1); piecePath(c, p, m, m); c.stroke();
      c.translate(-2, -2); c.strokeStyle = 'rgba(0,0,0,.35)'; piecePath(c, p, m, m); c.stroke();
      c.restore();
      c.strokeStyle = 'rgba(40,30,20,.45)'; c.lineWidth = 1; piecePath(c, p, m, m); c.stroke();
    });
  }
  function drawPiece(ctx, p, lifted) {
    const m = geo.tab * 1.2, spr = pieceSprite(p);
    if (!p.placed) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = lifted ? 18 : 5; ctx.shadowOffsetY = lifted ? 10 : 2; }
    ctx.drawImage(spr, p.x - m, p.y - m, geo.pw + m * 2, geo.ph + m * 2);
    if (!p.placed) ctx.restore();
  }
  function draw(ctx, W, H) {
    if (!G) prep();
    layout();
    // tavolo di legno e piano del puzzle in cartone
    ctx.fillStyle = '#2b2620'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = A.pat(ctx, 'wood', { color: '#5a3a22', scale: 1.1, rings: 0.25, warp: 0.4 }); ctx.fillRect(0, 0, W, H);
    A.vignette(ctx, W, H, 0.5);
    const { bx, by, bw, bh } = geo;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 14; ctx.fillStyle = '#d8cbb0'; ctx.fillRect(bx - 8, by - 8, bw + 16, bh + 16); ctx.restore();
    ctx.fillStyle = A.pat(ctx, 'paper', { color: '#cfc0a0', scale: 0.6 }); ctx.fillRect(bx - 8, by - 8, bw + 16, bh + 16);
    if (G.ghost) { ctx.globalAlpha = 0.28; ctx.drawImage(A.sprite(`jart${scene}`, Math.round(bw), Math.round(bh), (cc, ww, hh) => paint(cc, ww, hh, scene)), bx, by, bw, bh); ctx.globalAlpha = 1; }
    ctx.strokeStyle = 'rgba(90,70,40,.25)'; ctx.lineWidth = 1; for (let c = 1; c < G.cols; c++) { ctx.beginPath(); ctx.moveTo(bx + c * geo.pw, by); ctx.lineTo(bx + c * geo.pw, by + bh); ctx.stroke(); } for (let r = 1; r < G.rows; r++) { ctx.beginPath(); ctx.moveTo(bx, by + r * geo.ph); ctx.lineTo(bx + bw, by + r * geo.ph); ctx.stroke(); }
    for (const p of G.pieces) if (p.placed) drawPiece(ctx, p);
    for (const p of G.pieces) if (!p.placed && p !== (drag && drag.p) && (!G.edgesOnly || p.edge)) drawPiece(ctx, p);
    if (drag) drawPiece(ctx, drag.p, true);
    if (G.over) { const k = Math.min(1, (G.overT || 0) * 2); ctx.strokeStyle = `rgba(226,163,60,${k})`; ctx.lineWidth = 6; ctx.strokeRect(bx - 4, by - 4, bw + 8, bh + 8); }
    // barra
    const t = Math.floor(G.time);
    PP.text(`${G.placed}/${G.pieces.length}`, 14, 26, 16, '#ffe8c0', 'left', 900); PP.text(`${SCENES[scene]} · ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, 14, 44, 11, 'rgba(255,240,210,.65)', 'left', 750);
    const bw2 = 104, port = !geo.land, bxx = port ? 14 : Math.min(W - 120 - bw2 * 2 - 16, W / 2 - bw2 - 6), byy = port ? 56 : 10;
    G.btnGhost = A.button(ctx, bxx, byy, bw2, 36, G.ghost ? 'Hide picture' : 'Picture', { size: 12, primary: G.ghost, color: '#e2a33c' });
    G.btnEdge = A.button(ctx, bxx + bw2 + 8, byy, bw2, 36, G.edgesOnly ? 'All pieces' : 'Edges only', { size: 12, primary: G.edgesOnly, color: '#e2a33c' });
  }

  function update(dt) {
    if (!G) return;
    if (G.over) { G.overT = (G.overT || 0) + dt; return; }
    if (!frozen) G.time += dt;
  }
  function finish() {
    G.over = true; sfx.win();
    const t = Math.round(G.time), k = `best${sizeIdx}`, best = store.get(k, 0), rec = !best || t < best; if (rec) store.set(k, t);
    store.set('done', store.get('done', 0) + 1);
    PP.game.overDelay = 1600;
    PP.result({ title: 'Puzzle complete!', score: `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, label: SCENES[scene], record: rec && best > 0, best: best ? `${Math.floor(Math.min(best, t) / 60)}:${String(Math.min(best, t) % 60).padStart(2, '0')}` : undefined, stats: [{ label: 'Pieces', value: G.pieces.length }, { label: 'Moves', value: G.moves }] });
  }

  // ── INPUT ───────────────────────────────────────
  function pointerDown(p) {
    if (!G || G.over || frozen) return;
    if (A.hit(p, G.btnGhost)) { G.ghost = !G.ghost; return; }
    if (A.hit(p, G.btnEdge)) { G.edgesOnly = !G.edgesOnly; return; }
    // l'ultima disegnata sta sopra: si cerca dall'ultima
    const list = G.pieces.filter(q => !q.placed && (!G.edgesOnly || q.edge));
    for (let i = list.length - 1; i >= 0; i--) {
      const q = list[i];
      if (p.x >= q.x - geo.tab * 0.6 && p.x <= q.x + geo.pw + geo.tab * 0.6 && p.y >= q.y - geo.tab * 0.6 && p.y <= q.y + geo.ph + geo.tab * 0.6) {
        drag = { p: q, ox: p.x - q.x, oy: p.y - q.y };
        G.pieces.splice(G.pieces.indexOf(q), 1); G.pieces.push(q); sfx.noise(0.03, 0.04, 2400); return;
      }
    }
  }
  function pointerMove(p) { if (drag) { drag.p.x = p.x - drag.ox; drag.p.y = p.y - drag.oy; drag.p.inTray = false; } }
  function pointerUp() {
    if (!drag) return;
    const q = drag.p; drag = null; G.moves++;
    const tx = geo.bx + q.c * geo.pw, ty = geo.by + q.r * geo.ph;
    if (Math.hypot(q.x - tx, q.y - ty) < Math.min(geo.pw, geo.ph) * 0.3) {
      q.x = tx; q.y = ty; q.placed = true; G.placed++;
      sfx.noise(0.05, 0.1, 1200); sfx.tone(500 + G.placed * 8, 0.06, 'triangle', 0.08);
      PP.burst(tx + geo.pw / 2, ty + geo.ph / 2, '#ffe8a0', 6, 80, 2, 0.4, 0);
      if (G.placed === G.pieces.length) finish();
    } else sfx.noise(0.03, 0.03, 900);
  }
  function keyDown(code) { if (!G) return; if (code === 'KeyP') G.ghost = !G.ghost; if (code === 'KeyE') G.edgesOnly = !G.edgesOnly; }

  function demo(n) {
    sizeIdx = n === 3 ? 2 : 1; scene = [0, 0, 1, 3][n]; start(); frozen = true; layout();
    const frac = [0, 0.45, 0.2, 0.7][n];
    G.pieces.forEach(p => { if ((p.edge && Math.random() < frac + 0.35) || Math.random() < frac * 0.6) { p.placed = true; p.x = geo.bx + p.c * geo.pw; p.y = geo.by + p.r * geo.ph; G.placed++; } });
    G.time = [0, 214, 95, 512][n]; G.ghost = n === 2;
    const loose = G.pieces.find(p => !p.placed); if (loose && n === 1) { loose.x = geo.bx + loose.c * geo.pw + geo.pw * 0.35; loose.y = geo.by + loose.r * geo.ph - geo.ph * 0.25; drag = { p: loose, ox: 0, oy: 0 }; }
  }
  function icon(c, S) {
    const g2 = geo, G2 = G;
    G = { cols: 2, rows: 2 }; geo = { pw: S * 0.42, ph: S * 0.42, tab: S * 0.09 };
    const art = A.canvas(Math.round(S * 0.84), Math.round(S * 0.84)); paint(art.getContext('2d'), art.width, art.height, 1);
    c.fillStyle = '#5a3a22'; c.fillRect(0, 0, S, S);
    const ps = [{ r: 0, c: 0, top: 0, left: 0, right: 1, bottom: -1 }, { r: 0, c: 1, top: 0, right: 0, left: -1, bottom: 1 }, { r: 1, c: 0, left: 0, bottom: 0, top: 1, right: -1 }, { r: 1, c: 1, right: 0, bottom: 0, left: 1, top: -1 }];
    ps.forEach((p, i) => { const ox = S * 0.08 + p.c * geo.pw + (i === 3 ? S * 0.05 : 0), oy = S * 0.08 + p.r * geo.ph + (i === 3 ? S * 0.06 : 0); c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 8; c.shadowOffsetY = 3; piecePath(c, p, ox, oy); c.fillStyle = '#000'; c.fill(); c.restore(); c.save(); piecePath(c, p, ox, oy); c.clip(); c.drawImage(art, ox - p.c * geo.pw, oy - p.r * geo.ph, geo.pw * 2, geo.ph * 2); c.restore(); });
    geo = g2; G = G2;
  }

  PP.run({
    id: GAME_ID,
    title: 'Jigsaw Puzzle',
    intro: 'Five hand-painted scenes cut into classic jigsaw pieces.\nDrag each piece to its place on the board: it clicks in when it is right.',
    stats: () => [{ label: 'Completed', value: store.get('done', 0), hi: true }, { label: 'Best time', value: store.get(`best${sizeIdx}`, 0) ? `${Math.floor(store.get(`best${sizeIdx}`) / 60)}:${String(store.get(`best${sizeIdx}`) % 60).padStart(2, '0')}` : '—' }],
    choices: () => [
      { label: 'Picture', style: 'cards', value: scene, onChange: i => { scene = i; PP.showMain(); }, options: SCENES.map(s => ({ label: s })) },
      { label: 'Pieces', options: SIZES.map(s => s.label), value: sizeIdx, onChange: i => { sizeIdx = i; PP.showMain(); } },
    ],
    playLabel: 'Tip out the pieces',
    pauseText: () => `${G.placed} of ${G.pieces.length} pieces`,
    init() { sizeIdx = store.get('size', 1); scene = store.get('scene', 0); },
    start() { frozen = false; store.set('size', sizeIdx); store.set('scene', scene); start(); },
    update, draw, pointerDown, pointerMove, pointerUp, keyDown, demo, icon,
  });
})();
