'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

// La paleta de colores (COLORS) la provee la skin activa: ver sección SKINS.

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[8,8,8],[8,0,8],[8,8,8]],                  // N (tuerca)
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 8) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  recordsOnClear(cleared);
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = Math.max(gameStartLevel, Math.floor(lines / 10) + 1);
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  // Delega en la skin activa (ver sección SKINS).
  activeSkin.drawBlock(context, x, y, COLORS[colorIndex], size, alpha ?? 1);
}

function drawGrid() {
  ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue('--grid-line').trim();
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  redrawForSkin(); // dibuja el tablero final (el loop corta antes de draw())
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
  recordsOnGameOver();
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    closePauseMenu();
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    openPauseMenu();
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  if (gameOver) return;
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  recordsOnInit();
  board = createBoard();
  score = 0;
  lines = 0;
  gameStartLevel = startLevel;
  level = gameStartLevel;
  paused = false;
  gameOver = false;
  dropInterval = Math.max(100, 1000 - (level - 1) * 90);
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  closePauseMenu();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (!recordsAllowGameKeys(e)) return;
  if (handlePauseKeys(e)) return;
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);

const themeToggle = document.getElementById('theme-toggle');
const toggleIcon = themeToggle.querySelector('.toggle-icon');
const toggleLabel = themeToggle.querySelector('.toggle-label');

function applyTheme(isLight) {
  if (isLight) {
    document.body.classList.add('light-mode');
    toggleIcon.textContent = '☀';
    toggleLabel.textContent = 'DARK';
  } else {
    document.body.classList.remove('light-mode');
    toggleIcon.textContent = '☾';
    toggleLabel.textContent = 'LIGHT';
  }
}

const savedTheme = localStorage.getItem('tetris-theme');
applyTheme(savedTheme === 'light');

themeToggle.addEventListener('click', () => {
  const isLight = !document.body.classList.contains('light-mode');
  applyTheme(isLight);
  localStorage.setItem('tetris-theme', isLight ? 'light' : 'dark');
});

// ==== MENU DE PAUSA ====
const MIN_START_LEVEL = 1;
const MAX_START_LEVEL = 10;
const START_LEVEL_KEY = 'tetris-start-level';
const RESUME_GRACE_MS = 150;

const pauseOverlay = document.getElementById('pause-overlay');
const pauseResumeBtn = document.getElementById('pause-resume-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const pauseControlsBtn = document.getElementById('pause-controls-btn');
const pauseControlsList = document.getElementById('pause-controls-list');
const pauseLevelControl = document.getElementById('pause-level');
const pauseLevelValue = document.getElementById('pause-level-value');
const pauseLevelDown = document.getElementById('pause-level-down');
const pauseLevelUp = document.getElementById('pause-level-up');
// Orden de navegación con ↑/↓
const pauseItems = [pauseResumeBtn, pauseRestartBtn, pauseControlsBtn, pauseLevelControl];

let startLevel = loadStartLevel(); // elegido en el menú; se aplica en la próxima partida
let gameStartLevel = startLevel;   // fijado por init(): nivel mínimo de la partida en curso
let resumeGuardUntil = 0;   // hasta este instante (ms) se ignoran las teclas de juego
let ignoreHeldKeys = false; // ignora la autorrepetición de teclas que venían apretadas desde el menú

function loadStartLevel() {
  let raw = null;
  try { raw = localStorage.getItem(START_LEVEL_KEY); } catch (_) { /* storage bloqueado */ }
  const n = Number(raw);
  return Number.isInteger(n) && n >= MIN_START_LEVEL && n <= MAX_START_LEVEL ? n : MIN_START_LEVEL;
}

function setStartLevel(n) {
  startLevel = Math.min(MAX_START_LEVEL, Math.max(MIN_START_LEVEL, n));
  try { localStorage.setItem(START_LEVEL_KEY, String(startLevel)); } catch (_) { /* storage bloqueado */ }
  renderStartLevel();
}

function renderStartLevel() {
  pauseLevelValue.textContent = startLevel;
  pauseLevelControl.setAttribute('aria-valuenow', String(startLevel));
  pauseLevelDown.disabled = startLevel <= MIN_START_LEVEL;
  pauseLevelUp.disabled = startLevel >= MAX_START_LEVEL;
}

function setControlsVisible(show) {
  pauseControlsList.hidden = !show;
  pauseControlsBtn.setAttribute('aria-expanded', String(show));
  pauseControlsBtn.textContent = show ? 'Ocultar controles' : 'Ver controles';
}

function openPauseMenu() {
  setControlsVisible(false);
  renderStartLevel();
  pauseOverlay.classList.remove('hidden');
  pauseResumeBtn.focus();
}

// Cierra el menú y arma la protección contra inputs accidentales al volver al juego.
function closePauseMenu() {
  pauseOverlay.classList.add('hidden');
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  resumeGuardUntil = performance.now() + RESUME_GRACE_MS;
  ignoreHeldKeys = true;
}

function movePauseFocus(delta) {
  const n = pauseItems.length;
  const i = pauseItems.findIndex(el => el.contains(document.activeElement));
  const target = i === -1 ? (delta > 0 ? 0 : n - 1) : (i + delta + n) % n;
  pauseItems[target].focus();
}

function handleMenuKey(e) {
  const active = document.activeElement;
  switch (e.code) {
    case 'ArrowUp':
      e.preventDefault();
      movePauseFocus(-1);
      break;
    case 'ArrowDown':
      e.preventDefault();
      movePauseFocus(1);
      break;
    case 'Tab': // el foco no sale del menú (es modal)
      e.preventDefault();
      movePauseFocus(e.shiftKey ? -1 : 1);
      break;
    case 'ArrowLeft':
    case 'ArrowRight':
      e.preventDefault();
      if (pauseLevelControl.contains(active)) {
        setStartLevel(startLevel + (e.code === 'ArrowRight' ? 1 : -1));
      }
      break;
    case 'Enter':
    case 'NumpadEnter':
    case 'Space':
      // Activamos nosotros el botón y cancelamos la acción nativa para que no se dispare dos veces.
      // Fuera del menú (p. ej. el toggle de tema clickeado con el mouse) se deja el comportamiento nativo.
      if (!pauseOverlay.contains(active)) break;
      e.preventDefault();
      if (!e.repeat && active instanceof HTMLButtonElement) active.click();
      break;
  }
}

// Devuelve true si la tecla fue consumida y el juego NO debe procesarla.
function handlePauseKeys(e) {
  if (e.code === 'KeyP' || e.code === 'Escape') {
    e.preventDefault();
    if (!e.repeat) togglePause();
    return true;
  }
  if (paused) {
    handleMenuKey(e);
    return true;
  }
  if (gameOver) return false;
  const inGrace = performance.now() < resumeGuardUntil;
  // Las repeticiones se ignoran hasta que llegue una pulsación nueva fuera de la ventana de gracia.
  if (e.repeat) return ignoreHeldKeys || inGrace;
  if (inGrace) return true;
  ignoreHeldKeys = false;
  return false;
}

// Evita que Space/Enter suelten un "click" nativo sobre un botón del menú en el keyup.
document.addEventListener('keyup', e => {
  if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') && pauseOverlay.contains(e.target)) {
    e.preventDefault();
  }
});

pauseResumeBtn.addEventListener('click', () => { if (paused) togglePause(); });
pauseRestartBtn.addEventListener('click', () => init()); // init() cierra el menú y aplica startLevel
pauseControlsBtn.addEventListener('click', () => setControlsVisible(pauseControlsList.hidden));
pauseLevelDown.addEventListener('click', () => setStartLevel(startLevel - 1));
pauseLevelUp.addEventListener('click', () => setStartLevel(startLevel + 1));

renderStartLevel();

// ==== RECORDS ====
const RECORDS_KEY = 'tetris-records';
const LAST_NAME_KEY = 'tetris-last-name';
const MAX_RECORDS = 5;
const NAME_MAX = 12;
const DEFAULT_NAME = 'Anónimo';

const startOverlay = document.getElementById('start-overlay');
const startRecordsTable = document.getElementById('start-records-table');
const startRecordsStats = document.getElementById('start-records-stats');
const playBtn = document.getElementById('play-btn');
const startClearBtn = document.getElementById('start-clear-btn');
const goRecords = document.getElementById('go-records');
const newRecordForm = document.getElementById('new-record-form');
const recordNameInput = document.getElementById('record-name');
const recordSaveBtn = document.getElementById('record-save-btn');
const goRecordsTable = document.getElementById('go-records-table');
const goRecordsStats = document.getElementById('go-records-stats');
const goClearBtn = document.getElementById('go-clear-btn');

let started = false;       // true desde que se tocó "Jugar" por primera vez
let combo = 0;             // bloqueos consecutivos que limpiaron líneas
let gameBestCombo = 0;     // mejor combo de la partida actual
let pendingRecord = null;  // { score, lines, level } que entra al top 5 y aún no se guardó
let highlightIndex = -1;   // fila a resaltar en la tabla (la recién guardada)
let nameInputArmed = true; // false hasta el primer keyup en el input (filtra teclas que venían apretadas)

function toCount(v) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function sanitizeRecord(s) {
  if (!s || typeof s !== 'object') return null;
  return {
    name: String(s.name ?? '').trim().slice(0, NAME_MAX) || DEFAULT_NAME,
    score: toCount(s.score),
    lines: toCount(s.lines),
    level: Math.max(1, toCount(s.level)),
    date: typeof s.date === 'string' ? s.date : '',
  };
}

// Lectura tolerante: JSON inválido, tipos incorrectos o campos faltantes => valores por defecto.
function loadRecords() {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(RECORDS_KEY)); } catch (_) { data = null; }
  if (!data || typeof data !== 'object') data = {};
  const scores = (Array.isArray(data.scores) ? data.scores : [])
    .map(sanitizeRecord)
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_RECORDS);
  return { scores, bestCombo: toCount(data.bestCombo), maxLines: toCount(data.maxLines) };
}

function saveRecords(rec) {
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(rec)); } catch (_) { /* storage lleno o bloqueado */ }
}

function qualifiesForTop(rec, s) {
  return s > 0 && (rec.scores.length < MAX_RECORDS || s > rec.scores[rec.scores.length - 1].score);
}

function formatRecordDate(iso) {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('es', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

function renderRecords(tableWrap, statsEl, rec, hi) {
  const table = document.createElement('table');
  table.className = 'records-table';
  const headRow = table.createTHead().insertRow();
  for (const h of ['#', 'Nombre', 'Puntos', 'Lín.', 'Niv.', 'Fecha']) {
    const th = document.createElement('th');
    th.textContent = h;
    headRow.appendChild(th);
  }
  const body = table.createTBody();
  if (!rec.scores.length) {
    const cell = body.insertRow().insertCell();
    cell.colSpan = 6;
    cell.className = 'records-empty';
    cell.textContent = 'Sin records todavía';
  }
  rec.scores.forEach((s, i) => {
    const row = body.insertRow();
    if (i === hi) row.className = 'records-highlight';
    for (const v of [i + 1, s.name, s.score.toLocaleString(), s.lines, s.level, formatRecordDate(s.date)]) {
      row.insertCell().textContent = v;
    }
  });
  tableWrap.replaceChildren(table);

  statsEl.replaceChildren();
  for (const [label, value] of [['Mejor combo:', rec.bestCombo], ['Líneas máximas:', rec.maxLines]]) {
    const span = document.createElement('span');
    span.textContent = label + ' ';
    const strong = document.createElement('strong');
    strong.textContent = value;
    span.appendChild(strong);
    statsEl.appendChild(span);
  }
}

function renderAllRecords() {
  const rec = loadRecords();
  renderRecords(startRecordsTable, startRecordsStats, rec, -1);
  renderRecords(goRecordsTable, goRecordsStats, rec, highlightIndex);
}

function readLastName() {
  try { return (localStorage.getItem(LAST_NAME_KEY) || '').slice(0, NAME_MAX); } catch (_) { return ''; }
}

// Hook en clearLines(): se llama en cada bloqueo con la cantidad de líneas limpiadas.
function recordsOnClear(cleared) {
  if (cleared > 0) {
    combo++;
    if (combo > gameBestCombo) gameBestCombo = combo;
  } else {
    combo = 0;
  }
}

// Hook en init(): arranca una partida nueva.
function recordsOnInit() {
  // Reiniciar sin tocar "Guardar" no pierde el récord: se guarda con el nombre del input (o "Anónimo").
  if (pendingRecord) savePendingRecord();
  started = true;
  combo = 0;
  gameBestCombo = 0;
  pendingRecord = null;
  highlightIndex = -1;
  startOverlay.classList.add('hidden');
  goRecords.hidden = true;
  newRecordForm.hidden = true;
  // Evita que Space/Enter vuelva a "clickear" el botón que inició la partida.
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
}

// Hook en endGame(): actualiza estadísticas y ofrece guardar si entra al top 5.
function recordsOnGameOver() {
  const rec = loadRecords();
  rec.bestCombo = Math.max(rec.bestCombo, gameBestCombo);
  rec.maxLines = Math.max(rec.maxLines, lines);
  saveRecords(rec);

  highlightIndex = -1;
  pendingRecord = qualifiesForTop(rec, score) ? { score, lines, level } : null;
  newRecordForm.hidden = !pendingRecord;
  goRecords.hidden = false;
  renderAllRecords();

  if (pendingRecord) {
    nameInputArmed = false;
    recordNameInput.value = readLastName();
    recordNameInput.focus();
    recordNameInput.select();
  }
}

function savePendingRecord() {
  if (!pendingRecord) return;
  const typed = recordNameInput.value.trim().slice(0, NAME_MAX);
  if (typed) {
    try { localStorage.setItem(LAST_NAME_KEY, typed); } catch (_) { /* ignorar */ }
  }
  const entry = { name: typed || DEFAULT_NAME, ...pendingRecord, date: new Date().toISOString() };
  const rec = loadRecords();
  rec.scores.push(entry);
  rec.scores.sort((a, b) => b.score - a.score); // estable: ante empate, el nuevo queda después
  rec.scores = rec.scores.slice(0, MAX_RECORDS);
  highlightIndex = rec.scores.indexOf(entry);
  saveRecords(rec);

  pendingRecord = null;
  newRecordForm.hidden = true;
  recordNameInput.blur();
  renderAllRecords();
}

function clearRecords() {
  if (!confirm('¿Borrar todos los records? Esta acción no se puede deshacer.')) return;
  try { localStorage.removeItem(RECORDS_KEY); } catch (_) { /* ignorar */ }
  highlightIndex = -1;
  renderAllRecords();
}

// Hook en el keydown global: sin partida iniciada o escribiendo en un campo, no hay teclas de juego.
function recordsAllowGameKeys(e) {
  if (!started) return false;
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return false;
  return true;
}

function showStartScreen() {
  started = false;
  board = createBoard();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();
  renderAllRecords();
  startOverlay.classList.remove('hidden');
  playBtn.focus();
}

recordNameInput.addEventListener('keydown', e => {
  // Si el jugador mantenía apretada una tecla (p. ej. Space) al perder, sus repeticiones no se escriben.
  if (!nameInputArmed && e.repeat) { e.preventDefault(); return; }
  if (e.key === 'Enter') { e.preventDefault(); savePendingRecord(); }
});
recordNameInput.addEventListener('keyup', () => { nameInputArmed = true; });
recordSaveBtn.addEventListener('click', savePendingRecord);
playBtn.addEventListener('click', init);
startClearBtn.addEventListener('click', clearRecords);
goClearBtn.addEventListener('click', clearRecords);
// En la pantalla de inicio no hay loop de dibujo: redibujar la grilla con los colores del tema nuevo.
themeToggle.addEventListener('click', () => {
  if (started) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();
});

// ==== SKINS ====
// Cada skin define su paleta (índices 1–8, el 0 es "vacío") y cómo se dibuja
// un bloque. Todas las funciones de dibujo usan save()/restore() para que
// globalAlpha (ghost) y shadowBlur (neón) no se filtren a la grilla ni a
// otros bloques.

const SKIN_STORAGE_KEY = 'tetris-skin';
const DEFAULT_SKIN = 'retro';

// Path de rectángulo redondeado: usa roundRect si existe, si no arcTo.
function roundRectPath(context, x, y, w, h, r) {
  context.beginPath();
  if (typeof context.roundRect === 'function') {
    context.roundRect(x, y, w, h, r);
    return;
  }
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

const SKINS = {
  retro: {
    colors: [
      null,
      '#4dd0e1', // I - cyan
      '#ffd54f', // O - yellow
      '#ba68c8', // T - purple
      '#81c784', // S - green
      '#e57373', // Z - red
      '#90caf9', // J - pale blue
      '#ffb74d', // L - orange
      '#9e9e9e', // N - tuerca (gris metálico)
    ],
    drawBlock(context, x, y, color, size, alpha) {
      context.save();
      context.globalAlpha = alpha;
      context.fillStyle = color;
      context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
      // highlight
      context.fillStyle = 'rgba(255,255,255,0.12)';
      context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
      context.restore();
    },
  },

  neon: {
    colors: [
      null,
      '#00f0ff', // I
      '#fff200', // O
      '#d000ff', // T
      '#39ff14', // S
      '#ff073a', // Z
      '#2979ff', // J
      '#ff8c00', // L
      '#e0e0e0', // N
    ],
    drawBlock(context, x, y, color, size, alpha) {
      const px = x * size + 2;
      const py = y * size + 2;
      const s = size - 4;
      context.save();
      context.globalAlpha = alpha;
      // relleno oscuro con un leve tinte del color
      context.fillStyle = '#05050a';
      context.fillRect(px, py, s, s);
      context.globalAlpha = alpha * 0.18;
      context.fillStyle = color;
      context.fillRect(px, py, s, s);
      // borde brillante con glow
      context.globalAlpha = alpha;
      context.shadowColor = color;
      context.shadowBlur = size * 0.4;
      context.strokeStyle = color;
      context.lineWidth = 2;
      context.strokeRect(px + 1, py + 1, s - 2, s - 2);
      context.shadowBlur = 0;
      context.restore();
    },
  },

  pastel: {
    colors: [
      null,
      '#a0e7e5', // I
      '#fff1a8', // O
      '#d7b8f3', // T
      '#b4f8c8', // S
      '#ffaebc', // Z
      '#a7c7e7', // J
      '#ffd6a5', // L
      '#cfd2d6', // N
    ],
    drawBlock(context, x, y, color, size, alpha) {
      const px = x * size + 2;
      const py = y * size + 2;
      const s = size - 4;
      context.save();
      context.globalAlpha = alpha;
      roundRectPath(context, px, py, s, s, size * 0.22);
      context.fillStyle = color;
      context.fill();
      context.strokeStyle = 'rgba(0,0,0,0.12)';
      context.lineWidth = 1;
      context.stroke();
      // brillo suave arriba
      roundRectPath(context, px + 4, py + 3, s - 8, size * 0.18, size * 0.09);
      context.fillStyle = 'rgba(255,255,255,0.45)';
      context.fill();
      context.restore();
    },
  },

  pixel: {
    colors: [
      null,
      '#3cbcfc', // I
      '#f8d038', // O
      '#b048f8', // T
      '#58d854', // S
      '#f83800', // Z
      '#0058f8', // J
      '#fc9838', // L
      '#a8a8a8', // N
    ],
    drawBlock(context, x, y, color, size, alpha) {
      const ox = x * size;
      const oy = y * size;
      const p = size / 6; // grilla de 6×6 "píxeles" por bloque
      const dot = (cx, cy, w = 1, h = 1) =>
        context.fillRect(Math.round(ox + cx * p), Math.round(oy + cy * p),
                         Math.ceil(w * p), Math.ceil(h * p));
      context.save();
      context.globalAlpha = alpha;
      context.fillStyle = color;
      context.fillRect(ox, oy, size, size);
      // bisel claro: arriba e izquierda
      context.fillStyle = 'rgba(255,255,255,0.45)';
      dot(0, 0, 6, 1);
      dot(0, 1, 1, 5);
      // bisel oscuro: abajo y derecha
      context.fillStyle = 'rgba(0,0,0,0.40)';
      dot(1, 5, 5, 1);
      dot(5, 1, 1, 4);
      // puntos de textura
      context.fillStyle = 'rgba(255,255,255,0.75)';
      dot(1, 1);
      context.fillStyle = 'rgba(0,0,0,0.25)';
      dot(3, 3);
      dot(4, 2);
      dot(2, 4);
      context.restore();
    },
  },
};

const skinSelect = document.getElementById('skin-select');
let activeSkin = SKINS[DEFAULT_SKIN];
let COLORS = activeSkin.colors;

function isValidSkin(name) {
  return typeof name === 'string' && Object.prototype.hasOwnProperty.call(SKINS, name);
}

// Activa una skin, actualiza la clase del body (fondo/grilla del canvas) y
// redibuja en caliente, aunque el juego esté en pausa o terminado.
function applySkin(name) {
  if (!isValidSkin(name)) name = DEFAULT_SKIN;
  activeSkin = SKINS[name];
  COLORS = activeSkin.colors;
  for (const key of Object.keys(SKINS))
    document.body.classList.toggle(`skin-${key}`, key === name);
  skinSelect.value = name;
  redrawForSkin();
  return name;
}

function redrawForSkin() {
  if (!board) return;
  if (gameOver || !current) {
    // En game over `current` es la pieza que chocó al spawnear: se dibuja
    // sólo el tablero para no mostrarla encimada sobre los bloques.
    // Sin `current` (pantalla de inicio) queda sólo la grilla del tablero vacío.
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawGrid();
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        drawBlock(ctx, c, r, board[r][c], BLOCK);
  } else {
    draw();
  }
  if (next) drawNext();
}

let savedSkin = null;
try { savedSkin = localStorage.getItem(SKIN_STORAGE_KEY); } catch (_) { /* sin storage */ }
applySkin(savedSkin);

skinSelect.addEventListener('change', () => {
  const name = applySkin(skinSelect.value);
  try { localStorage.setItem(SKIN_STORAGE_KEY, name); } catch (_) { /* sin storage */ }
  skinSelect.blur(); // que las flechas vuelvan al juego
});

// Si el select quedó enfocado sin cambiar (se abrió y cerró), las teclas del
// juego no deben cambiar la skin: se cancela su efecto en el select y se le
// saca el foco; el evento sigue burbujeando al handler del juego.
const SKIN_GAME_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyX', 'KeyP', 'Escape'];
skinSelect.addEventListener('keydown', e => {
  if (!SKIN_GAME_KEYS.includes(e.code)) return;
  e.preventDefault();
  skinSelect.blur();
});
// ==== /SKINS ====

showStartScreen();
