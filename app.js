'use strict';

const STORAGE_KEY = 'morning-bell-alarms';

let alarms = load();
let ringingId = null;
let audioCtx = null;
let ringSources = [];

// ── DOM refs ──────────────────────────────────────────────────────────────────
const currentTimeEl = document.getElementById('currentTime');
const currentDateEl = document.getElementById('currentDate');
const alarmTimeInput = document.getElementById('alarmTime');
const alarmLabelInput = document.getElementById('alarmLabel');
const addAlarmBtn    = document.getElementById('addAlarmBtn');
const alarmList      = document.getElementById('alarmList');
const ringModal      = document.getElementById('ringModal');
const ringLabelEl    = document.getElementById('ringLabel');
const ringTimeEl     = document.getElementById('ringTime');
const dismissBtn     = document.getElementById('dismissBtn');

// ── Clock ─────────────────────────────────────────────────────────────────────
function tick() {
  const now = new Date();
  const hh  = String(now.getHours()).padStart(2, '0');
  const mm  = String(now.getMinutes()).padStart(2, '0');
  const ss  = String(now.getSeconds()).padStart(2, '0');
  currentTimeEl.textContent = `${hh}:${mm}:${ss}`;

  const dateStr = now.toLocaleDateString('ja-JP', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'short',
  });
  currentDateEl.textContent = dateStr;

  checkAlarms(now);
}

setInterval(tick, 500);
tick();

// ── Alarm check ───────────────────────────────────────────────────────────────
function checkAlarms(now) {
  if (ringingId !== null) return;

  const hhmm = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
  const triggered = alarms.find(
    a => a.enabled && a.time === hhmm && now.getSeconds() < 30
  );
  if (triggered) ring(triggered);
}

// ── Ring ──────────────────────────────────────────────────────────────────────
function ring(alarm) {
  ringingId = alarm.id;
  ringLabelEl.textContent = alarm.label || '';
  ringTimeEl.textContent  = alarm.time;
  ringModal.classList.remove('hidden');
  playRingTone();
}

function dismiss() {
  stopRingTone();
  ringModal.classList.add('hidden');
  ringingId = null;
}

dismissBtn.addEventListener('click', dismiss);

// ── Audio (Web Audio API) ─────────────────────────────────────────────────────
function getAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

function beep(ctx, freq, startTime, duration, gain = 0.3) {
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();
  osc.connect(vol);
  vol.connect(ctx.destination);
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, startTime);
  vol.gain.setValueAtTime(gain, startTime);
  vol.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.05);
  ringSources.push(osc);
}

function playRingTone() {
  const ctx   = getAudioCtx();
  const t     = ctx.currentTime;
  const notes = [880, 1100, 880, 1100];
  const gap   = 0.25;

  function scheduleCycle(offset) {
    notes.forEach((freq, i) => beep(ctx, freq, t + offset + i * gap, gap * 0.8));
  }

  for (let cycle = 0; cycle < 8; cycle++) scheduleCycle(cycle * notes.length * gap + 0.1);
}

function stopRingTone() {
  ringSources.forEach(s => { try { s.stop(); } catch (_) {} });
  ringSources = [];
}

// ── Add alarm ─────────────────────────────────────────────────────────────────
addAlarmBtn.addEventListener('click', () => {
  const time = alarmTimeInput.value;
  if (!time) {
    alarmTimeInput.focus();
    return;
  }
  const label = alarmLabelInput.value.trim();
  const alarm = { id: Date.now(), time, label, enabled: true };
  alarms.push(alarm);
  alarms.sort((a, b) => a.time.localeCompare(b.time));
  save();
  render();
  alarmTimeInput.value  = '';
  alarmLabelInput.value = '';
});

// ── Render ────────────────────────────────────────────────────────────────────
function render() {
  if (alarms.length === 0) {
    alarmList.innerHTML = '<li class="empty-state">アラームがありません</li>';
    return;
  }

  alarmList.innerHTML = '';
  alarms.forEach(alarm => {
    const li = document.createElement('li');
    li.className = `alarm-item${alarm.enabled ? ' active' : ' disabled'}`;
    li.innerHTML = `
      <div class="alarm-info">
        <div class="alarm-time-display">${alarm.time}</div>
        ${alarm.label ? `<div class="alarm-label-display">${escHtml(alarm.label)}</div>` : ''}
      </div>
      <div class="alarm-actions">
        <button class="btn btn-toggle${alarm.enabled ? ' active' : ''}"
                data-id="${alarm.id}" data-action="toggle">
          ${alarm.enabled ? 'ON' : 'OFF'}
        </button>
        <button class="btn btn-danger" data-id="${alarm.id}" data-action="delete">削除</button>
      </div>
    `;
    alarmList.appendChild(li);
  });
}

alarmList.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const id     = Number(btn.dataset.id);
  const action = btn.dataset.action;
  if (action === 'delete') {
    alarms = alarms.filter(a => a.id !== id);
  } else if (action === 'toggle') {
    const alarm = alarms.find(a => a.id === id);
    if (alarm) alarm.enabled = !alarm.enabled;
  }
  save();
  render();
});

// ── Persistence ───────────────────────────────────────────────────────────────
function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(alarms)); }
function load() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch { return []; }
}

// ── Util ──────────────────────────────────────────────────────────────────────
function escHtml(str) {
  return str.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

render();
