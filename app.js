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
// Bonbons : goals = objectifs du niveau (score, ou nombre de bonbons d'une couleur).
const LEVELS = {
  candy: [
    { size: 7, colors: 4, moves: 20, goals: [{ t: 'score', n: 500 }] },
    { size: 7, colors: 4, moves: 20, goals: [{ t: 'col', c: 0, n: 15 }] },
    { size: 7, colors: 5, moves: 22, goals: [{ t: 'col', c: 1, n: 20 }, { t: 'col', c: 2, n: 20 }] },
    { size: 8, colors: 5, moves: 24, goals: [{ t: 'score', n: 1200 }] },
    { size: 8, colors: 5, moves: 24, goals: [{ t: 'col', c: 3, n: 25 }, { t: 'col', c: 4, n: 20 }] },
    { size: 8, colors: 5, moves: 22, goals: [{ t: 'score', n: 1500 }, { t: 'col', c: 0, n: 20 }] },
    { size: 8, colors: 6, moves: 26, goals: [{ t: 'col', c: 5, n: 30 }, { t: 'score', n: 1800 }] },
    { size: 8, colors: 6, moves: 25, goals: [{ t: 'col', c: 2, n: 35 }, { t: 'col', c: 4, n: 30 }] },
  ],
  block: [{ pieces: 3, target: 6 }],
  bubble: [{ cols: 8, rows: 4, colors: 4, shots: 25 }],
  tri: [{ cols: 6, colors: 4, cap: 4 }],
  cook: [{ orders: 4, time: 90 }],
};

const SAVE_KEY = 'jeux-maman-v1';
let save = JSON.parse(localStorage.getItem(SAVE_KEY) || '{"unlocked":{},"stars":{}}');
save.stars = save.stars || {};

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
  const stars = (save.stars[g] || {});
  $app.innerHTML = `<div class="top"><button class="back">←</button><h2>${GAMES[g].emoji} ${GAMES[g].name}</h2></div>
    <div class="menu">${LEVELS[g].map((_, i) => {
      const n = i + 1;
      const st = stars[n] || 0;
      return `<button class="card" data-n="${n}" ${n > unlocked ? 'disabled' : ''}>
        Niveau ${n}<small>${n > unlocked ? '🔒' : '★'.repeat(st) + '☆'.repeat(3 - st)}</small></button>`;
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
  const end = (won, text, stars) => endLevel(g, n, won, text, stars);
  GAME_FN[g](LEVELS[g][n - 1], board, end);
}

function endLevel(g, n, won, text, stars = 0) {
  leaveGame();
  if (won) {
    save.unlocked[g] = Math.max(save.unlocked[g] || 1, n + 1);
    save.stars[g] = save.stars[g] || {};
    save.stars[g][n] = Math.max(save.stars[g][n] || 0, stars);
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  }
  const o = $app.querySelector('#over');
  if (!o) return;
  o.classList.remove('hidden');
  o.innerHTML = `<div class="box">
      <p>${won ? '🎉 Bravo !' : 'Perdu…'}<br>${text}</p>
      ${won ? `<div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>` : ''}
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
// Une case contient { c: couleur, t: type spécial ou null }
// Types : 'h' rayure horizontale (vide sa ligne), 'v' rayure verticale (vide sa colonne),
//         'w' bonbon emballé (explose en 3x3), 'b' bombe colorée (supprime une couleur)
function candy(cfg, board, end) {
  const S = cfg.size;
  let score = 0, moves = cfg.moves, sel = null, over = false;
  const goalProg = cfg.goals.map(() => 0);
  const rnd = () => Math.floor(Math.random() * cfg.colors);
  const inb = (r, c) => r >= 0 && c >= 0 && r < S && c < S;

  // Plateau initial sans alignement
  const g = [];
  for (let r = 0; r < S; r++) {
    g.push([]);
    for (let c = 0; c < S; c++) {
      let v;
      do {
        v = rnd();
      } while ((c > 1 && g[r][c - 1].c === v && g[r][c - 2].c === v) ||
               (r > 1 && g[r - 1][c].c === v && g[r - 2][c].c === v));
      g[r].push({ c: v, t: null });
    }
  }

  // Alignements de 3 ou plus, horizontaux et verticaux
  function findRuns() {
    const runs = [];
    for (let r = 0; r < S; r++) {
      let c = 0;
      while (c < S) {
        let e = c;
        while (e + 1 < S && g[r][e + 1].c === g[r][c].c) e++;
        if (e - c + 1 >= 3) {
          const cells = [];
          for (let k = c; k <= e; k++) cells.push([r, k]);
          runs.push({ cells, dir: 'h' });
        }
        c = e + 1;
      }
    }
    for (let c = 0; c < S; c++) {
      let r = 0;
      while (r < S) {
        let e = r;
        while (e + 1 < S && g[e + 1][c].c === g[r][c].c) e++;
        if (e - r + 1 >= 3) {
          const cells = [];
          for (let k = r; k <= e; k++) cells.push([k, c]);
          runs.push({ cells, dir: 'v' });
        }
        r = e + 1;
      }
    }
    return runs;
  }

  // Un coup (échange) est valide s'il crée un alignement ou s'il bouge un spécial
  function isValid(a, b, r, c) {
    const x = g[a][b], y = g[r][c];
    g[a][b] = y; g[r][c] = x;
    const ok = findRuns().length > 0 || !!(x.t || y.t);
    g[a][b] = x; g[r][c] = y;
    return ok;
  }

  function hasMove() {
    for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) {
      if (c + 1 < S && isValid(r, c, r, c + 1)) return true;
      if (r + 1 < S && isValid(r, c, r + 1, c)) return true;
    }
    return false;
  }

  // Mélange le plateau si aucun coup n'est possible
  function reshuffle() {
    const all = [];
    g.forEach(row => row.forEach(x => all.push(x)));
    for (let tries = 0; tries < 300; tries++) {
      all.sort(() => Math.random() - 0.5);
      let k = 0;
      for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) g[r][c] = all[k++];
      if (!findRuns().length && hasMove()) return;
    }
  }

  // Résout les alignements et les spéciaux, puis fait tomber les bonbons
  function resolve(swapped) {
    // couleur visée par une bombe échangée : celle de l'autre bonbon, -1 = tout le plateau
    let bombColor = null;
    if (swapped) {
      const P = g[swapped[0][0]][swapped[0][1]], Q = g[swapped[1][0]][swapped[1][1]];
      if (P.t === 'b' && Q.t === 'b') bombColor = -1;
      else if (P.t === 'b') bombColor = Q.c;
      else if (Q.t === 'b') bombColor = P.c;
    }

    let first = true, chain = 0;
    let sw = swapped;
    while (true) {
      const runs = findRuns();
      const swSpecial = sw && sw.some(([r, c]) => g[r][c].t);
      if (!runs.length && !swSpecial) break;
      chain++;
      if (chain > 60) break;

      const clear = new Map();          // cases à vider
      const spots = new Map();          // cases où un nouveau spécial apparaît
      const key = (r, c) => r * S + c;

      // 1) alignements -> cases à vider
      runs.forEach(run => run.cells.forEach(([r, c]) => clear.set(key(r, c), [r, c])));

      // 2) création de spéciaux, seulement sur le coup joué par le joueur
      if (first && sw) {
        const inSwap = (r, c) => sw.some(([a, b]) => a === r && b === c);
        // intersection horizontale + verticale -> bonbon emballé
        const hRuns = runs.filter(x => x.dir === 'h' && x.cells.length >= 3);
        const vRuns = runs.filter(x => x.dir === 'v' && x.cells.length >= 3);
        const crossed = [];
        hRuns.forEach(h => vRuns.forEach(v => {
          const cell = h.cells.find(([r, c]) => v.cells.some(([a, b]) => a === r && b === c));
          if (cell) crossed.push(cell);
        }));
        crossed.forEach(cell => spots.set(key(cell[0], cell[1]), 'w'));

        runs.forEach(run => {
          const n = run.cells.length;
          if (n < 4) return;
          let spot = run.cells.find(([r, c]) => inSwap(r, c)) || run.cells[Math.floor(n / 2)];
          if (spots.has(key(spot[0], spot[1]))) return;
          let t;
          if (n >= 5) t = 'b';
          else t = run.dir === 'h' ? 'v' : 'h'; // 4 alignés -> rayure perpendiculaire
          spots.set(key(spot[0], spot[1]), t);
        });
      }

      // 3) effets des spéciaux (ceux échangés ou emportés par un alignement)
      const queue = [];
      clear.forEach(([r, c]) => { if (g[r][c].t) queue.push([r, c]); });
      if (sw) sw.forEach(([r, c]) => {
        if (g[r][c].t && !clear.has(key(r, c))) { clear.set(key(r, c), [r, c]); queue.push([r, c]); }
      });
      const done = new Set();
      for (let qi = 0; qi < queue.length; qi++) {
        const [r, c] = queue[qi];
        const k = key(r, c);
        if (done.has(k)) continue;
        done.add(k);
        const sp = g[r][c];
        const effect = [];
        if (sp.t === 'h') for (let cc = 0; cc < S; cc++) effect.push([r, cc]);
        if (sp.t === 'v') for (let rr = 0; rr < S; rr++) effect.push([rr, c]);
        if (sp.t === 'w') for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) effect.push([r + dr, c + dc]);
        if (sp.t === 'b') {
          const col = bombColor !== null ? bombColor : rnd();
          for (let a = 0; a < S; a++) for (let b = 0; b < S; b++) {
            if (col < 0 || g[a][b].c === col) effect.push([a, b]);
          }
        }
        effect.forEach(([a, b]) => {
          if (!inb(a, b)) return;
          const kk = key(a, b);
          if (!clear.has(kk)) {
            clear.set(kk, [a, b]);
            if (g[a][b].t) queue.push([a, b]);
          }
        });
      }

      // 4) les cases qui deviennent des spéciaux ne sont pas vidées
      spots.forEach((t, k) => clear.delete(k));

      // 5) score et objectifs
      clear.forEach(([r, c]) => {
        score += 10;
        cfg.goals.forEach((go, i) => { if (go.t === 'col' && go.c === g[r][c].c) goalProg[i]++; });
      });
      clear.forEach(([r, c]) => g[r][c] = null);
      spots.forEach((t, k) => {
        const r = Math.floor(k / S), c = k % S;
        g[r][c] = { c: g[r][c].c, t };
        score += 20;
      });

      // 6) gravité + nouveaux bonbons
      for (let c = 0; c < S; c++) {
        const col = [];
        for (let r = S - 1; r >= 0; r--) if (g[r][c]) col.push(g[r][c]);
        for (let r = S - 1; r >= 0; r--) g[r][c] = col.length ? col.shift() : { c: rnd(), t: null };
      }

      first = false;
      sw = null;
    }
  }

  function trySwap(a, b, r, c) {
    if (!isValid(a, b, r, c)) return false;
    const x = g[a][b], y = g[r][c];
    g[a][b] = y; g[r][c] = x;
    moves--;
    resolve([[a, b], [r, c]]);
    return true;
  }

  function endCheck() {
    const done = cfg.goals.every((go, i) => go.t === 'score' ? score >= go.n : goalProg[i] >= go.n);
    if (done) {
      over = true;
      const stars = moves >= cfg.moves * 0.4 ? 3 : moves > 0 ? 2 : 1;
      end(true, `Score : ${score}`, stars);
      return true;
    }
    if (moves <= 0) {
      over = true;
      end(false, `Score : ${score}`, 0);
      return true;
    }
    if (!hasMove()) reshuffle();
    return false;
  }

  function goalText() {
    return cfg.goals.map((go, i) => go.t === 'score'
      ? `Score ${Math.min(score, go.n)}/${go.n}`
      : `<span style="color:${COLORS[go.c]}">●</span> ${Math.min(goalProg[i], go.n)}/${go.n}`
    ).join(' · ');
  }

  function draw() {
    board.innerHTML = `<div class="info">Coups ${moves}</div>
      <div class="goals">${goalText()}</div>
      <div class="cgrid" style="grid-template-columns:repeat(${S},1fr)">
        ${g.map((row, r) => row.map((x, c) => {
          const isSel = sel && sel[0] === r && sel[1] === c;
          const style = x.t === 'b' ? '' : `background-color:${COLORS[x.c]}`;
          return `<div class="cell ${isSel ? 'sel' : ''}" data-r="${r}" data-c="${c}">
            <i class="${x.t ? 'sp-' + x.t : ''}" style="${style}"></i></div>`;
        }).join('')).join('')}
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
      trySwap(a, b, r, c);
      draw();
      endCheck();
      if (!over) draw();
    } else {
      sel = [r, c];
      draw();
    }
  }

  if (!hasMove()) reshuffle();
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
  const ROWS = 12;               // la ligne 11 doit rester libre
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
    end(won, `Score : ${score}`, 0);
  }

  function land(r, c) {
    occ[r][c] = shot.color;
    shot = null;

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
    if (occ[ROWS - 1].some(v => v != null) || shots === 0) return finish(false);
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
      if (solved()) { over = true; end(true, `En ${moves} coups`, 0); }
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
        if (served >= cfg.orders) { over = true; end(true, `${served} commandes servies`, 0); return; }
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
    if (left <= 0) { over = true; end(false, `${served}/${cfg.orders} commandes`, 0); }
    else draw();
  }, 1000);
  onLeave(() => clearInterval(id));

  draw();
}

const GAME_FN = { candy, block, bubble, tri, cook };

showMenu();
