// ===== Données =====
const COLORS = ['#ff5c7a', '#ffb347', '#ffe066', '#7bd389', '#5ac8fa', '#b388ff'];

const GAMES = {
  candy: { name: 'Bonbons', emoji: '🍬' },
  block: { name: 'Blocs', emoji: '🧱' },
  bubble: { name: 'Bulles', emoji: '🫧' },
  tri: { name: 'Tri', emoji: '🗂️' },
  cook: { name: 'Cuisine', emoji: '🍳' },
};

// Un tableau de niveaux par jeu : ajouter des niveaux = ajouter des objets ici.
const LEVELS = {
  candy: [{ size: 6, colors: 4, target: 300, moves: 20 }],
  block: [{ pieces: 3, target: 6 }],
  bubble: [{ cols: 8, rows: 4, colors: 4, shots: 25 }],
  tri: [{ cols: 6, colors: 4, cap: 4 }],
  cook: [{ orders: 4, time: 90 }],
};

const SAVE_KEY = 'jeux-maman-v1';
let save = JSON.parse(localStorage.getItem(SAVE_KEY) || '{"unlocked":{}}');

const $app = document.getElementById('app');
let cleanups = [];
function onLeave(fn) { cleanups.push(fn); }
function leaveGame() {
  cleanups.forEach(f => f());
  cleanups = [];
}

// ===== Navigation =====
function showMenu() {
  leaveGame();
  $app.innerHTML = `<h1>Mes jeux</h1>
    <div class="menu">${Object.entries(GAMES).map(([k, g]) =>
      `<button class="card" data-g="${k}"><span class="emo">${g.emoji}</span>${g.name}</button>`).join('')}
    </div>`;
  $app.querySelectorAll('[data-g]').forEach(b => b.onclick = () => showLevels(b.dataset.g));
}

function showLevels(g) {
  leaveGame();
  const unlocked = save.unlocked[g] || 1;
  $app.innerHTML = `<div class="top"><button class="back">←</button><h2>${GAMES[g].emoji} ${GAMES[g].name}</h2></div>
    <div class="menu">${LEVELS[g].map((_, i) => {
      const n = i + 1;
      return `<button class="card" data-n="${n}" ${n > unlocked ? 'disabled' : ''}>Niveau ${n}</button>`;
    }).join('')}</div>`;
  $app.querySelector('.back').onclick = showMenu;
  $app.querySelectorAll('[data-n]').forEach(b => b.onclick = () => startLevel(g, +b.dataset.n));
}

function startLevel(g, n) {
  leaveGame();
  $app.innerHTML = `<div class="top"><button class="back">←</button>
      <h2>${GAMES[g].emoji} ${GAMES[g].name} · niveau ${n}</h2></div>
    <div id="board"></div>
    <div id="over" class="overlay hidden"></div>`;
  $app.querySelector('.back').onclick = () => showLevels(g);
  const board = $app.querySelector('#board');
  const end = (won, text) => endLevel(g, n, won, text);
  GAME_FN[g](LEVELS[g][n - 1], board, end);
}

function endLevel(g, n, won, text) {
  leaveGame();
  if (won) {
    save.unlocked[g] = Math.max(save.unlocked[g] || 1, n + 1);
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  }
  const o = $app.querySelector('#over');
  if (!o) return;
  o.classList.remove('hidden');
  o.innerHTML = `<div class="box">
      <p>${won ? '🎉 Bravo !' : 'Perdu…'}<br>${text}</p>
      ${won && LEVELS[g][n] ? '<button id="nx">Niveau suivant</button>' : ''}
      <button id="re">Rejouer</button>
      <button id="mn">Menu</button>
    </div>`;
  const q = s => o.querySelector(s);
  if (q('#nx')) q('#nx').onclick = () => startLevel(g, n + 1);
  q('#re').onclick = () => startLevel(g, n);
  q('#mn').onclick = showMenu;
}

// ===== Jeu 1 : Bonbons (style Candy Crush) =====
function candy(cfg, board, end) {
  const S = cfg.size;
  let score = 0, moves = cfg.moves, sel = null, over = false;
  const rnd = () => Math.floor(Math.random() * cfg.colors);

  // Grille initiale sans alignement de 3
  const g = [];
  for (let r = 0; r < S; r++) {
    g.push([]);
    for (let c = 0; c < S; c++) {
      let v;
      do {
        v = rnd();
      } while ((c > 1 && g[r][c - 1] === v && g[r][c - 2] === v) ||
               (r > 1 && g[r - 1][c] === v && g[r - 2][c] === v));
      g[r].push(v);
    }
  }

  function matches() {
    const hit = new Set();
    for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) {
      const v = g[r][c];
      if (v == null) continue;
      if (c <= S - 3 && g[r][c + 1] === v && g[r][c + 2] === v) {
        hit.add(r + ',' + c); hit.add(r + ',' + (c + 1)); hit.add(r + ',' + (c + 2));
      }
      if (r <= S - 3 && g[r + 1][c] === v && g[r + 2][c] === v) {
        hit.add(r + ',' + c); hit.add((r + 1) + ',' + c); hit.add((r + 2) + ',' + c);
      }
    }
    return hit;
  }

  function resolve() {
    let chain = 0;
    while (true) {
      const hit = matches();
      if (!hit.size) break;
      chain++;
      hit.forEach(k => {
        const [r, c] = k.split(',').map(Number);
        g[r][c] = null;
        score += 10 * chain;
      });
      // gravité + nouvelles pièces
      for (let c = 0; c < S; c++) {
        const col = [];
        for (let r = S - 1; r >= 0; r--) if (g[r][c] != null) col.push(g[r][c]);
        for (let r = S - 1; r >= 0; r--) g[r][c] = col.length ? col.shift() : rnd();
      }
    }
  }

  function draw() {
    board.innerHTML = `<div class="info">Score ${score}/${cfg.target} · Coups ${moves}</div>
      <div class="cgrid" style="grid-template-columns:repeat(${S},1fr)">
        ${g.map((row, r) => row.map((v, c) =>
          `<div class="cell ${sel && sel[0] === r && sel[1] === c ? 'sel' : ''}" data-r="${r}" data-c="${c}">
             <i style="background:${COLORS[v]}"></i></div>`).join('')).join('')}
      </div>`;
    board.querySelectorAll('.cell').forEach(d => d.onclick = () => tap(+d.dataset.r, +d.dataset.c));
  }

  function tap(r, c) {
    if (over) return;
    if (!sel) { sel = [r, c]; draw(); return; }
    const [a, b] = sel;
    if (a === r && b === c) { sel = null; draw(); return; }
    if (Math.abs(a - r) + Math.abs(b - c) === 1) {
      sel = null;
      swap(a, b, r, c);
    } else {
      sel = [r, c];
      draw();
    }
  }

  function swap(a, b, r, c) {
    [g[a][b], g[r][c]] = [g[r][c], g[a][b]];
    if (!matches().size) {
      // échange invalide : on annule
      [g[a][b], g[r][c]] = [g[r][c], g[a][b]];
      draw();
      return;
    }
    moves--;
    resolve();
    draw();
    if (score >= cfg.target) { over = true; end(true, `Score : ${score}`); }
    else if (moves <= 0) { over = true; end(false, `Score : ${score}/${cfg.target}`); }
  }

  draw();
}

// ===== Jeu 2 : Blocs (style Block Blast) =====
const SHAPES = [
  [[0, 0]],
  [[0, 0], [0, 1]],
  [[0, 0], [1, 0]],
  [[0, 0], [0, 1], [0, 2]],
  [[0, 0], [1, 0], [2, 0]],
  [[0, 0], [0, 1], [1, 0], [1, 1]],
  [[0, 0], [0, 1], [0, 2], [1, 1]],
  [[0, 0], [1, 0], [1, 1]],
  [[0, 0], [0, 1], [0, 2], [0, 3]],
  [[0, 0], [1, 0], [2, 0], [2, 1]],
];

function block(cfg, board, end) {
  const S = 8;
  const grid = Array.from({ length: S }, () => Array(S).fill(null));
  let score = 0, lines = 0, sel = -1, over = false, tray = [];

  const newPiece = () => ({
    cells: SHAPES[Math.floor(Math.random() * SHAPES.length)],
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
  });
  const refill = () => { tray = Array.from({ length: cfg.pieces }, newPiece); sel = -1; };
  refill();

  const fits = (p, r0, c0) => p.cells.every(([dr, dc]) => {
    const r = r0 + dr, c = c0 + dc;
    return r >= 0 && c >= 0 && r < S && c < S && !grid[r][c];
  });
  const canPlaceAny = () => tray.some(p => {
    for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) if (fits(p, r, c)) return true;
    return false;
  });

  function place(r0, c0) {
    if (over || sel < 0) return;
    const p = tray[sel];
    if (!fits(p, r0, c0)) return;
    p.cells.forEach(([dr, dc]) => grid[r0 + dr][c0 + dc] = p.color);
    score += p.cells.length;
    tray.splice(sel, 1);
    sel = -1;

    // lignes et colonnes complètes
    const rows = [], cols = [];
    for (let r = 0; r < S; r++) if (grid[r].every(Boolean)) rows.push(r);
    for (let c = 0; c < S; c++) if (grid.every(row => row[c])) cols.push(c);
    rows.forEach(r => grid[r].fill(null));
    cols.forEach(c => grid.forEach(row => row[c] = null));
    const cleared = rows.length + cols.length;
    lines += cleared;
    score += cleared * 10;

    if (!tray.length) refill();
    draw();
    if (lines >= cfg.target) { over = true; end(true, `Lignes : ${lines}`); }
    else if (!canPlaceAny()) { over = true; end(false, `Lignes : ${lines}/${cfg.target}`); }
  }

  function pieceHTML(p, i) {
    const R = Math.max(...p.cells.map(x => x[0])) + 1;
    const C = Math.max(...p.cells.map(x => x[1])) + 1;
    const cells = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const on = p.cells.some(([a, b]) => a === r && b === c);
      cells.push(`<i class="${on ? 'on' : ''}" style="${on ? 'background:' + p.color : ''}"></i>`);
    }
    return `<button class="piece ${i === sel ? 'sel' : ''}" data-i="${i}"
      style="grid-template-columns:repeat(${C},22px)">${cells.join('')}</button>`;
  }

  function draw() {
    board.innerHTML = `<div class="info">Lignes ${lines}/${cfg.target} · Score ${score}</div>
      <div class="bgrid">${grid.map((row, r) => row.map((v, c) =>
        `<div class="cell" data-r="${r}" data-c="${c}"><i style="background:${v || 'transparent'}"></i></div>`
      ).join('')).join('')}</div>
      <p class="hint">Choisis une pièce, puis touche la case où la poser</p>
      <div class="tray">${tray.map((p, i) => pieceHTML(p, i)).join('')}</div>`;
    board.querySelectorAll('.piece').forEach(b => b.onclick = () => {
      const i = +b.dataset.i;
      sel = sel === i ? -1 : i;
      draw();
    });
    board.querySelectorAll('.bgrid .cell').forEach(d => d.onclick = () => place(+d.dataset.r, +d.dataset.c));
  }

  draw();
}

// ===== Jeu 3 : Bulles (style Bubble Witch) =====
function bubble(cfg, board, end) {
  const ROWS = 12;               // lignes de jeu (la ligne 11 doit rester libre)
  const cw = Math.min(window.innerWidth - 24, 420);
  const s = cw / cfg.cols;
  const ch = s * 14;
  const sy = s * 13.5;           // position du tireur
  const SPEED = s * 0.3;

  board.innerHTML = '<div class="info"></div>';
  const info = board.querySelector('.info');
  const cv = document.createElement('canvas');
  cv.width = cw; cv.height = ch;
  cv.style.width = cw + 'px';
  board.appendChild(cv);
  const ctx = cv.getContext('2d');

  const rc = () => Math.floor(Math.random() * cfg.colors);
  const occ = Array.from({ length: ROWS }, () => Array(cfg.cols).fill(null));
  for (let r = 0; r < cfg.rows; r++) for (let c = 0; c < cfg.cols; c++) occ[r][c] = rc();

  let shot = null, shots = cfg.shots, cur = rc(), nxt = rc(), score = 0, over = false;

  const nb = (r, c) => [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]
    .filter(([a, b]) => a >= 0 && a < ROWS && b >= 0 && b < cfg.cols);

  function finish(won) {
    if (over) return;
    over = true;
    end(won, `Score : ${score}`);
  }

  function land(r, c) {
    occ[r][c] = shot.color;
    shot = null;

    // groupe de même couleur (3 ou plus)
    const color = occ[r][c];
    const grp = [[r, c]], seen = new Set([r + ',' + c]);
    for (let i = 0; i < grp.length; i++) {
      const [a, b] = grp[i];
      for (const [x, y] of nb(a, b)) {
        const k = x + ',' + y;
        if (!seen.has(k) && occ[x][y] === color) { seen.add(k); grp.push([x, y]); }
      }
    }
    let popped = 0;
    if (grp.length >= 3) {
      grp.forEach(([a, b]) => occ[a][b] = null);
      popped = grp.length;
    }

    // bulles non reliées au plafond : elles tombent
    const reach = new Set(), q = [];
    for (let c2 = 0; c2 < cfg.cols; c2++) if (occ[0][c2] != null) { q.push([0, c2]); reach.add('0,' + c2); }
    for (let i = 0; i < q.length; i++) {
      const [a, b] = q[i];
      for (const [x, y] of nb(a, b)) {
        const k = x + ',' + y;
        if (!reach.has(k) && occ[x][y] != null) { reach.add(k); q.push([x, y]); }
      }
    }
    let dropped = 0;
    for (let a = 0; a < ROWS; a++) for (let b = 0; b < cfg.cols; b++) {
      if (occ[a][b] != null && !reach.has(a + ',' + b)) { occ[a][b] = null; dropped++; }
    }
    score += popped + dropped * 2;

    const left = occ.flat().filter(v => v != null).length;
    if (left === 0) return finish(true);
    if (occ[ROWS - 1].some(v => v != null) || (shots === 0)) return finish(false);
  }

  function step() {
    if (!shot || over) return;
    const pr = Math.floor(shot.y / s), pc = Math.floor(shot.x / s);
    shot.x += shot.vx;
    shot.y += shot.vy;
    if (shot.x < s / 2) { shot.x = s / 2; shot.vx = -shot.vx; }
    if (shot.x > cw - s / 2) { shot.x = cw - s / 2; shot.vx = -shot.vx; }

    const top = shot.y < s / 2;
    const r = Math.floor(shot.y / s), c = Math.floor(shot.x / s);
    const hit = !top && r < ROWS && occ[r][c] != null;
    if (top || hit) {
      if (top && occ[0][c] == null) land(0, c);
      else if (pr >= 0 && pr < ROWS && occ[pr][pc] == null) land(pr, pc);
      else shot = null;
    }
  }

  function ball(x, y, color) {
    ctx.beginPath();
    ctx.arc(x, y, s * 0.46, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.stroke();
  }

  function draw() {
    ctx.clearRect(0, 0, cw, ch);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < cfg.cols; c++) {
      const v = occ[r][c];
      if (v != null) ball((c + 0.5) * s, (r + 0.5) * s, COLORS[v]);
    }
    if (shot) ball(shot.x, shot.y, COLORS[shot.color]);
    ball(cw / 2, sy, COLORS[cur]);
    ball(cw / 2 + s * 1.2, sy, COLORS[nxt]);
    info.textContent = `Tirs ${shots} · Score ${score} · Touche l'écran pour tirer`;
  }

  cv.onpointerdown = e => {
    if (shot || over || shots <= 0) return;
    const rect = cv.getBoundingClientRect();
    const x = (e.clientX - rect.left) * cw / rect.width;
    const y = (e.clientY - rect.top) * ch / rect.height;
    const dx = x - cw / 2, dy = sy - y;
    if (dy <= s * 0.5) return;
    const a = Math.max(-1.3, Math.min(1.3, Math.atan2(dx, dy)));
    shot = { x: cw / 2, y: sy, vx: Math.sin(a) * SPEED, vy: -Math.cos(a) * SPEED, color: cur };
    cur = nxt;
    nxt = rc();
    shots--;
  };

  let raf;
  const tick = () => {
    step();
    draw();
    raf = requestAnimationFrame(tick);
  };
  onLeave(() => { cancelAnimationFrame(raf); over = true; });
  tick();
}

// ===== Jeu 4 : Tri (style jeu de tri de marchandises) =====
function tri(cfg, board, end) {
  const cols = Array.from({ length: cfg.cols }, () => []);
  const items = [];
  for (let k = 0; k < cfg.colors; k++) for (let i = 0; i < cfg.cap; i++) items.push(k);
  items.sort(() => Math.random() - 0.5);
  items.forEach((v, i) => cols[Math.floor(i / cfg.cap)].push(v));

  let sel = -1, moves = 0, over = false;

  const solved = () => cols.every(c =>
    c.length === 0 || (c.length === cfg.cap && c.every(v => v === c[0])));

  function tap(i) {
    if (over) return;
    if (sel < 0) {
      if (cols[i].length) { sel = i; draw(); }
      return;
    }
    if (sel === i) { sel = -1; draw(); return; }

    const from = cols[sel], to = cols[i];
    const canPour = to.length < cfg.cap &&
      (to.length === 0 || to[to.length - 1] === from[from.length - 1]);
    if (canPour) {
      to.push(from.pop());
      moves++;
      sel = -1;
      draw();
      if (solved()) { over = true; end(true, `En ${moves} coups`); }
    } else {
      sel = cols[i].length ? i : -1;
      draw();
    }
  }

  function draw() {
    board.innerHTML = `<div class="info">Coups ${moves}</div>
      <p class="hint">Chaque rayon doit contenir une seule couleur</p>
      <div class="tubes">${cols.map((c, i) =>
        `<button class="tube ${i === sel ? 'sel' : ''}" data-i="${i}">
           ${c.map(v => `<i style="background:${COLORS[v]}"></i>`).join('')}
         </button>`).join('')}</div>`;
    board.querySelectorAll('.tube').forEach(b => b.onclick = () => tap(+b.dataset.i));
  }

  draw();
}

// ===== Jeu 5 : Cuisine (style jeu de cuisine) =====
const INGR = [
  { e: '🍞', n: 'pain' },
  { e: '🥩', n: 'viande' },
  { e: '🥬', n: 'salade' },
  { e: '🧀', n: 'fromage' },
  { e: '🍅', n: 'tomate' },
];

function cook(cfg, board, end) {
  let served = 0, left = cfg.time, order = [], prog = 0, over = false;

  function newOrder() {
    order = Array.from({ length: 3 }, () => Math.floor(Math.random() * INGR.length));
    prog = 0;
  }
  newOrder();

  function draw() {
    board.innerHTML = `<div class="info">⏱ ${left}s · Commandes ${served}/${cfg.orders}</div>
      <div class="ticket">${order.map((v, i) =>
        `<span class="${i < prog ? 'done' : ''}">${INGR[v].e}</span>`).join('')}</div>
      <p class="hint">Touche les ingrédients dans l'ordre du ticket</p>
      <div class="pal">${INGR.map((x, i) =>
        `<button data-i="${i}">${x.e}<small>${x.n}</small></button>`).join('')}</div>`;
    board.querySelectorAll('.pal button').forEach(b => b.onclick = () => pick(+b.dataset.i));
  }

  function pick(i) {
    if (over) return;
    if (i === order[prog]) {
      prog++;
      if (prog === order.length) {
        served++;
        if (served >= cfg.orders) { over = true; end(true, `${served} commandes servies`); return; }
        newOrder();
      }
    } else {
      prog = 0;
    }
    draw();
  }

  const id = setInterval(() => {
    if (over) return;
    left--;
    if (left <= 0) { over = true; end(false, `${served}/${cfg.orders} commandes`); }
    else draw();
  }, 1000);
  onLeave(() => clearInterval(id));

  draw();
}

const GAME_FN = { candy, block, bubble, tri, cook };

showMenu();
