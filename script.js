// ---------- Storage helpers ----------
const STORAGE_KEY = 'focusboard.tasks.v1';
const SESSION_KEY = 'focusboard.sessions.v1';
const THEME_KEY = 'focusboard.theme.v1';
const SOUND_KEY = 'focusboard.sound.v1';

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : { todo: [], doing: [], done: [] };
  } catch {
    return { todo: [], doing: [], done: [] };
  }
}

function saveTasks(tasks) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function loadSessionCount() {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return 0;
  const { date, count } = JSON.parse(raw);
  const today = new Date().toDateString();
  return date === today ? count : 0;
}

function saveSessionCount(count) {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ date: new Date().toDateString(), count }));
}

// ---------- Theme ----------
const themeBtn = document.getElementById('themeBtn');
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  themeBtn.textContent = theme === 'dark' ? '☀️' : '🌙';
}
let savedTheme = localStorage.getItem(THEME_KEY);
if (!savedTheme) {
  savedTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
applyTheme(savedTheme);
themeBtn.addEventListener('click', () => {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  localStorage.setItem(THEME_KEY, next);
});

// ---------- Task board ----------
let tasks = loadTasks();
let activeTaskId = null;

const lists = {
  todo: document.getElementById('list-todo'),
  doing: document.getElementById('list-doing'),
  done: document.getElementById('list-done'),
};
const counts = {
  todo: document.getElementById('count-todo'),
  doing: document.getElementById('count-doing'),
  done: document.getElementById('count-done'),
};

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function renderTasks() {
  for (const status of ['todo', 'doing', 'done']) {
    const list = lists[status];
    list.innerHTML = '';
    counts[status].textContent = tasks[status].length;
    for (const task of tasks[status]) {
      list.appendChild(buildTaskCard(task, status));
    }
  }
  updateActiveTaskLabel();
}

function buildTaskCard(task, status) {
  const card = document.createElement('div');
  card.className = 'task-card';
  card.draggable = true;
  card.dataset.id = task.id;
  if (task.id === activeTaskId) card.classList.add('focused');

  const textSpan = document.createElement('span');
  textSpan.className = 'task-text';
  textSpan.textContent = task.text;

  const actions = document.createElement('div');
  actions.className = 'task-actions';

  const focusBtn = document.createElement('button');
  focusBtn.title = 'Focus this task in the timer';
  focusBtn.textContent = task.id === activeTaskId ? '★' : '☆';
  focusBtn.addEventListener('click', () => {
    activeTaskId = task.id === activeTaskId ? null : task.id;
    renderTasks();
  });

  const delBtn = document.createElement('button');
  delBtn.title = 'Delete task';
  delBtn.textContent = '✕';
  delBtn.addEventListener('click', () => {
    tasks[status] = tasks[status].filter(t => t.id !== task.id);
    if (activeTaskId === task.id) activeTaskId = null;
    saveTasks(tasks);
    renderTasks();
  });

  actions.appendChild(focusBtn);
  actions.appendChild(delBtn);
  card.appendChild(textSpan);
  card.appendChild(actions);

  card.addEventListener('dragstart', () => {
    card.classList.add('dragging');
    card.dataset.fromStatus = status;
  });
  card.addEventListener('dragend', () => card.classList.remove('dragging'));

  return card;
}

function updateActiveTaskLabel() {
  const label = document.getElementById('activeTaskLabel');
  if (!activeTaskId) { label.textContent = ''; return; }
  for (const status of ['todo', 'doing', 'done']) {
    const t = tasks[status].find(t => t.id === activeTaskId);
    if (t) { label.textContent = t.text; return; }
  }
  label.textContent = '';
}

document.querySelectorAll('.add-task-form').forEach(form => {
  form.addEventListener('submit', e => {
    e.preventDefault();
    const input = form.querySelector('input');
    const text = input.value.trim();
    if (!text) return;
    const status = form.dataset.status;
    tasks[status].push({ id: uid(), text });
    saveTasks(tasks);
    input.value = '';
    renderTasks();
  });
});

document.querySelectorAll('.task-list').forEach(list => {
  list.addEventListener('dragover', e => {
    e.preventDefault();
    list.classList.add('drag-over');
  });
  list.addEventListener('dragleave', () => list.classList.remove('drag-over'));
  list.addEventListener('drop', e => {
    e.preventDefault();
    list.classList.remove('drag-over');
    const dragging = document.querySelector('.task-card.dragging');
    if (!dragging) return;
    const id = dragging.dataset.id;
    const fromStatus = dragging.dataset.fromStatus;
    const toStatus = list.id.replace('list-', '');
    if (fromStatus === toStatus) return;
    const idx = tasks[fromStatus].findIndex(t => t.id === id);
    if (idx === -1) return;
    const [task] = tasks[fromStatus].splice(idx, 1);
    tasks[toStatus].push(task);
    saveTasks(tasks);
    renderTasks();
  });
});

renderTasks();

// ---------- Timer ----------
const DURATIONS = { work: 25 * 60, short: 5 * 60, long: 15 * 60 };
const MODE_COLORS = { work: '--work-color', short: '--short-color', long: '--long-color' };

let mode = 'work';
let secondsLeft = DURATIONS[mode];
let timerId = null;
let running = false;

const timeLeftEl = document.getElementById('timeLeft');
const startPauseBtn = document.getElementById('startPauseBtn');
const resetBtn = document.getElementById('resetBtn');
const skipBtn = document.getElementById('skipBtn');
const sessionCountEl = document.getElementById('sessionCount');
const ring = document.querySelector('.progress-ring__fg');
const RING_CIRCUMFERENCE = 2 * Math.PI * 108;
ring.style.strokeDasharray = RING_CIRCUMFERENCE;

let sessionCount = loadSessionCount();
sessionCountEl.textContent = sessionCount;

function formatTime(s) {
  const m = Math.floor(s / 60).toString().padStart(2, '0');
  const sec = (s % 60).toString().padStart(2, '0');
  return `${m}:${sec}`;
}

function updateDisplay() {
  timeLeftEl.textContent = formatTime(secondsLeft);
  const fraction = secondsLeft / DURATIONS[mode];
  ring.style.strokeDashoffset = RING_CIRCUMFERENCE * (1 - fraction);
  const color = getComputedStyle(document.documentElement).getPropertyValue(MODE_COLORS[mode]).trim();
  ring.style.stroke = color;
  document.title = `${formatTime(secondsLeft)} — ${mode === 'work' ? 'Focus' : 'Break'}`;
}

function setMode(newMode, resetTimer = true) {
  mode = newMode;
  document.querySelectorAll('.mode-tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.mode === mode);
  });
  if (resetTimer) {
    pauseTimer();
    secondsLeft = DURATIONS[mode];
  }
  updateDisplay();
}

function tick() {
  secondsLeft--;
  if (secondsLeft <= 0) {
    finishSession();
    return;
  }
  updateDisplay();
}

function finishSession() {
  pauseTimer();
  playSound();
  notify();
  if (mode === 'work') {
    sessionCount++;
    saveSessionCount(sessionCount);
    sessionCountEl.textContent = sessionCount;
    const nextMode = sessionCount % 4 === 0 ? 'long' : 'short';
    setMode(nextMode);
  } else {
    setMode('work');
  }
}

function startTimer() {
  if (running) return;
  running = true;
  startPauseBtn.textContent = 'Pause';
  timerId = setInterval(tick, 1000);
  if (Notification && Notification.permission === 'default') {
    Notification.requestPermission();
  }
}

function pauseTimer() {
  running = false;
  startPauseBtn.textContent = 'Start';
  clearInterval(timerId);
  timerId = null;
}

function resetTimer() {
  pauseTimer();
  secondsLeft = DURATIONS[mode];
  updateDisplay();
}

// ---------- Sound settings ----------
function loadSoundSettings() {
  try {
    const raw = localStorage.getItem(SOUND_KEY);
    return raw ? JSON.parse(raw) : { sound: 'bell', volume: 70, muted: false };
  } catch {
    return { sound: 'bell', volume: 70, muted: false };
  }
}

function saveSoundSettings() {
  localStorage.setItem(SOUND_KEY, JSON.stringify(soundSettings));
}

let soundSettings = loadSoundSettings();

const soundBtn = document.getElementById('soundBtn');
const soundPanel = document.getElementById('soundPanel');
const soundSelect = document.getElementById('soundSelect');
const volumeSlider = document.getElementById('volumeSlider');
const muteCheckbox = document.getElementById('muteCheckbox');
const testSoundBtn = document.getElementById('testSoundBtn');

soundSelect.value = soundSettings.sound;
volumeSlider.value = soundSettings.volume;
muteCheckbox.checked = soundSettings.muted;
updateSoundBtnIcon();

soundBtn.addEventListener('click', () => soundPanel.classList.toggle('hidden'));
document.addEventListener('click', e => {
  if (!soundPanel.contains(e.target) && e.target !== soundBtn) {
    soundPanel.classList.add('hidden');
  }
});

soundSelect.addEventListener('change', () => {
  soundSettings.sound = soundSelect.value;
  saveSoundSettings();
});

volumeSlider.addEventListener('input', () => {
  soundSettings.volume = Number(volumeSlider.value);
  saveSoundSettings();
  updateSoundBtnIcon();
});

muteCheckbox.addEventListener('change', () => {
  soundSettings.muted = muteCheckbox.checked;
  saveSoundSettings();
  updateSoundBtnIcon();
});

testSoundBtn.addEventListener('click', () => playSound(true));

function updateSoundBtnIcon() {
  soundBtn.textContent = (soundSettings.muted || soundSettings.volume === 0) ? '🔇' : '🔊';
}

function playSound(forcePlay = false) {
  if (!forcePlay && (soundSettings.muted || soundSettings.sound === 'none')) return;
  if (forcePlay && soundSettings.sound === 'none') return;

  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const peakGain = 0.3 * (soundSettings.volume / 100);
  if (peakGain <= 0) return;

  function tone(freq, startOffset, duration, type = 'sine') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = freq;
    const startTime = ctx.currentTime + startOffset;
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
  }

  switch (soundSettings.sound) {
    case 'bell':
      tone(880, 0, 0.6);
      break;
    case 'chime':
      tone(659, 0, 0.35);
      tone(988, 0.18, 0.5);
      break;
    case 'digital':
      tone(1200, 0, 0.1, 'square');
      tone(1200, 0.15, 0.1, 'square');
      tone(1200, 0.3, 0.15, 'square');
      break;
  }
}

function notify() {
  const label = mode === 'work' ? 'Work session done — take a break!' : 'Break over — back to focus.';
  if (window.Notification && Notification.permission === 'granted') {
    new Notification('Focus Board', { body: label });
  }
}

startPauseBtn.addEventListener('click', () => running ? pauseTimer() : startTimer());
resetBtn.addEventListener('click', resetTimer);
skipBtn.addEventListener('click', finishSession);

document.querySelectorAll('.mode-tab').forEach(tab => {
  tab.addEventListener('click', () => setMode(tab.dataset.mode));
});

updateDisplay();
