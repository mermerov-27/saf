import { PRAYERS, CITIES, cityByName, prayerDayInfo, prayerWindow, currentPrayerIndex, nextEvent, hhmm, fmtDur, hijri, ymd, parseYmd, addDays, timesFor } from './prayer.js';
import { sfx, buzz, unlockAudio, setSoundEnabled } from './sound.js';
import { burst, confetti, floatText } from './fx.js';
import { createStore } from './store.js';
import { TASKS, STD_TASKS, LEGACY_TASKS, UNITS, QUICK, TASK_EMOJIS, MAX_CUSTOM, AVATARS, LEVELS, levelOf, XP, BADGES, OLD_BADGES, NUDGES, EVENT_TYPES, MONTHS, DAYS, DOW, NOTIF_TYPES, NOTIF_DEFAULTS, NOTIF_QUIET, NOTIF_DAILY_MAX } from './data.js';
import { seedDemo, startDemoLife } from './demo.js';

// ================= yardımcılar
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* izin yok */ } },
};
const app = $('#app');
const nav = $('#nav');

function ago(ms) {
  const d = (Date.now() - ms) / 60000;
  if (d < 1) return 'şimdi';
  if (d < 60) return `${Math.floor(d)} dk önce`;
  if (d < 60 * 24) return `${Math.floor(d / 60)} sa önce`;
  if (d < 60 * 48) return 'dün';
  return `${Math.floor(d / 1440)} gün önce`;
}
function longDate(d) { return `${d.getDate()} ${MONTHS[d.getMonth()]} ${DAYS[d.getDay()]}`; }
function genCode() { const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; return Array.from({ length: 6 }, () => a[Math.floor(Math.random() * a.length)]).join(''); }

function star8Points(cx, cy, R, inner = 0.765) {
  const pts = [];
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI / 8) * i - Math.PI / 2;
    const r = i % 2 === 0 ? R : R * inner;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return pts.join(' ');
}
const medalSvg = (size = 70) => `<svg viewBox="0 0 70 70" width="${size}" height="${size}" aria-hidden="true">
  <polygon points="${star8Points(35, 35, 34)}" fill="url(#gGold)"/>
  <polygon points="${star8Points(35, 35, 27.5)}" fill="none" stroke="#FFF4D2" stroke-opacity=".7" stroke-width="1.2"/>
  <circle cx="35" cy="35" r="20" fill="#0E4D3C"/></svg>`;

const ARCH = 'M5 56 V24 C5 13 14 6 24 2 C34 6 43 13 43 24 V56 Z';
const archSvg = () => `<svg class="arch" viewBox="0 0 48 58" aria-hidden="true">
  <path class="fill" d="${ARCH}" fill="url(#gArch)"/>
  <path class="frame" d="${ARCH}"/>
  <polygon class="star" points="${star8Points(24, 34, 9)}"/></svg>`;

// ================= durum
const S = {
  store: null, uid: null, me: null, info: null, tab: 'home',
  profiles: {}, days: {}, groups: {}, feed: {}, inbox: [], monthDays: {}, events: {},
  selGroup: ls.get('saf:group') || null,
  calMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  calSel: null, prevLevel: null, booted: false, seenInbox: Date.now(),
  unlocking: new Set(), installEvt: null,
};
const subs = new Map();
function sub(key, fn) { if (!subs.has(key)) subs.set(key, fn()); }
function unsub(prefix) { for (const [k, u] of subs) if (k.startsWith(prefix)) { try { u(); } catch { /* */ } subs.delete(k); } }
let ops;

let rq = 0;
function schedule() { if (!rq) rq = requestAnimationFrame(() => { rq = 0; render(); }); }

const loc = () => (S.me?.lat ? { lat: S.me.lat, lng: S.me.lng } : cityByName('İstanbul'));
function refreshInfo() {
  const prev = S.info?.day;
  S.info = prayerDayInfo(loc(), new Date(), () => { refreshInfo(); schedule(); });
  if (prev && prev !== S.info.day) { unsub('day:'); watchDays(); }
}

function streakOf(u, day = S.info?.day) {
  const fd = u?.fullDates || {};
  if (!day) return 0;
  let d = parseYmd(day);
  if (!fd[ymd(d)]) d = addDays(d, -1);
  let n = 0;
  while (fd[ymd(d)]) { n++; d = addDays(d, -1); }
  return n;
}
const stat = (k, u = S.me) => (u?.stats?.[k] || 0);

// ================= başlatma
async function boot() {
  try { S.store = await createStore(); }
  catch (e) {
    console.error(e);
    app.innerHTML = `<div class="auth"><div class="brand"><h1>Saf</h1><p>Sunucuya bağlanılamadı. İnternet bağlantını kontrol edip tekrar dene.</p></div><button class="btn block" onclick="location.reload()">Tekrar dene</button></div>`;
    return;
  }
  ops = S.store.ops;
  window.__saf = S;
  S.store.onAuth((u) => {
    if (!u) { teardown(); renderAuth(); return; }
    if (S.uid === u.uid) return;
    S.uid = u.uid;
    start();
  });
  document.addEventListener('pointerdown', unlockAudio, { once: true });
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.installEvt = e; });
  try {
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  } catch { /* desteklenmiyor */ }
}

function teardown() { unsub(''); S.uid = null; S.me = null; S.booted = false; nav.hidden = true; }

function start() {
  app.innerHTML = '<div class="auth"><div class="brand"><h1>Saf</h1><p>Hazırlanıyor…</p></div></div>';
  sub('me', () => S.store.watchDoc(`users/${S.uid}`, onMe));
}

async function onMe(me) {
  if (!me || !me.name) { S.me = me; renderOnboarding(); return; }
  const first = !S.me || !S.booted;
  if (me.tasksV !== 2) {
    // Yan görev revizyonu: eski görevler (spor, su…) listeden kalkar, 3 standart görev herkese açılır.
    const custom = (me.tasks || []).filter((k) => me.customTasks?.[k]);
    me.tasks = [...STD_TASKS, ...custom];
    me.tasksV = 2;
    S.store.setDoc(`users/${S.uid}`, { tasks: me.tasks, tasksV: 2 }).catch(() => {});
  }
  S.me = me;
  setSoundEnabled(me.sound !== false);
  S.profiles[S.uid] = me;
  if (first) {
    S.booted = true;
    refreshInfo();
    watchAll();
    loadPush();
    nav.hidden = false;
    scrollTo(0, 0);
    S.prevLevel = levelOf(me.xp).i;
    setInterval(() => { refreshInfo(); if (S.tab === 'home') updateHome(); }, 15000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { refreshInfo(); schedule(); } });
    const invited = location.search.includes('katil');
    handleInviteLink();
    if (S.store.mode === 'live' && !(me.groups || []).length && !invited) {
      setTimeout(() => toast('Cemaat sekmesinden grup kur ya da davet koduyla katıl', '🤝'), 1500);
    }
    if (S.store.mode === 'demo') startDemoLife(S.store, () => S.info, S.uid);
  } else {
    const lv = levelOf(me.xp).i;
    if (lv > S.prevLevel) celebrate({ kind: 'level', level: LEVELS[lv] });
    S.prevLevel = lv;
  }
  // seri rekoru
  const st = streakOf(me);
  if (st > stat('bestStreak', me)) S.store.setDoc(`users/${S.uid}`, { stats: { bestStreak: st } });
  checkBadges(me);
  syncPush();
  watchGroups();
  schedule();
}

function watchAll() {
  watchDays();
  sub('inbox', () => S.store.watchCol(`users/${S.uid}/inbox`, { orderBy: ['at', 'desc'], limit: 20 }, (list) => {
    const fresh = list.filter((m) => !m.read && m.at > S.seenInbox);
    if (fresh.length) {
      S.seenInbox = Math.max(...fresh.map((m) => m.at));
      const m = fresh[0];
      const p = S.profiles[m.from];
      toast(`${p?.name || 'Biri'}: ${m.msg}`, p?.avatar || '🔔');
      sfx.nudge(); buzz([60, 80, 60]);
    }
    S.inbox = list;
    schedule();
  }));
  watchMonth();
}

function watchDays() {
  const day = S.info.day;
  const uids = new Set([S.uid]);
  for (const g of Object.values(S.groups)) (g.members || []).forEach((u) => uids.add(u));
  for (const u of uids) {
    sub(`day:${day}:${u}`, () => S.store.watchDoc(`users/${u}/days/${day}`, (d) => { S.days[u] = d || {}; schedule(); }));
    if (u !== S.uid) sub(`prof:${u}`, () => S.store.watchDoc(`users/${u}`, (d) => { if (d) S.profiles[u] = d; schedule(); }));
  }
}

function watchGroups() {
  const gids = S.me.groups || [];
  for (const k of [...subs.keys()]) if (k.startsWith('grp:') && !gids.includes(k.slice(4))) { unsub(k); delete S.groups[k.slice(4)]; }
  for (const gid of gids) {
    sub(`grp:${gid}`, () => S.store.watchDoc(`groups/${gid}`, (g) => {
      if (!g) { delete S.groups[gid]; schedule(); return; }
      S.groups[gid] = { id: gid, ...g };
      watchDays();
      schedule();
    }));
    sub(`feed:${gid}`, () => S.store.watchCol(`groups/${gid}/feed`, { orderBy: ['at', 'desc'], limit: 30 }, (l) => { S.feed[gid] = l; schedule(); }));
  }
  if (!S.selGroup || !gids.includes(S.selGroup)) S.selGroup = gids[0] || null;
  watchEvents();
}

function monthRange() {
  const m = S.calMonth;
  const start = ymd(new Date(m.getFullYear(), m.getMonth(), 1));
  const end = ymd(new Date(m.getFullYear(), m.getMonth() + 1, 0));
  return { start, end };
}
function watchMonth() {
  unsub('month:');
  const { start, end } = monthRange();
  sub(`month:${start}`, () => S.store.watchCol(`users/${S.uid}/days`, { where: [['date', '>=', start], ['date', '<=', end]] }, (l) => {
    S.monthDays = Object.fromEntries(l.map((d) => [d.date, d]));
    schedule();
  }));
}
function watchEvents() {
  unsub('ev:');
  const { start, end } = monthRange();
  const today = ymd(new Date());
  const from = start < today ? start : today;
  const until = ymd(addDays(new Date(), 45)) > end ? ymd(addDays(new Date(), 45)) : end;
  for (const gid of S.me?.groups || []) {
    sub(`ev:${gid}`, () => S.store.watchCol(`groups/${gid}/events`, { where: [['date', '>=', from], ['date', '<=', until]] }, (l) => {
      S.events[gid] = l.map((e) => ({ ...e, gid }));
      schedule();
    }));
  }
}

// ================= ekranlar
function render() {
  if (!S.booted) return;
  for (const b of $$('button', nav)) b.classList.toggle('on', b.dataset.tab === S.tab);
  const unread = S.inbox.filter((m) => !m.read).length;
  const pb = $('[data-tab="people"]', nav);
  $('.ndot', pb)?.remove();
  if (S.tab !== 'people' && hasNewFeed()) pb.insertAdjacentHTML('beforeend', '<span class="ndot"></span>');
  let scr = $(`.screen[data-s="${S.tab}"]`);
  if (!scr) {
    $$('.screen').forEach((x) => x.remove());
    if (!$('.screen')) app.innerHTML = '';
    scr = document.createElement('section');
    scr.className = 'screen on';
    scr.dataset.s = S.tab;
    app.appendChild(scr);
    S.homeBuiltFor = null;
  }
  if (S.tab === 'home') renderHome(scr, unread);
  else if (S.tab === 'people') renderPeople(scr);
  else if (S.tab === 'calendar') renderCalendar(scr);
  else renderProfile(scr);
}

function hasNewFeed() {
  const seen = +ls.get('saf:feedSeen') || 0;
  return Object.values(S.feed).some((l) => l.some((f) => f.uid !== S.uid && f.at > seen));
}

nav.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]');
  if (!b || b.dataset.tab === S.tab) return;
  sfx.tap();
  S.tab = b.dataset.tab;
  if (S.tab === 'people') ls.set('saf:feedSeen', Date.now());
  $$('.screen').forEach((x) => x.remove());
  scrollTo(0, 0);
  render();
});

// ---------------- BUGÜN
const SKY = {
  night: ['#0A2A24', '#123F36', '#1F5B4B'],
  dawn: ['#173F45', '#4D6F6B', '#D8B488'],
  morning: ['#4F9A86', '#97C7B2', '#EAE0C0'],
  noon: ['#2F8A6E', '#79BDA2', '#E6E3C6'],
  afternoon: ['#5E8C66', '#BFA866', '#EBD6A2'],
  sunset: ['#2C3955', '#77546A', '#D08F6E'],
};
function skyPhase(t, now) {
  if (now < t.imsak || now >= t.yatsi) return 'night';
  if (now < t.gunes) return 'dawn';
  if (now < t.ogle) return 'morning';
  if (now < t.ikindi) return 'noon';
  if (now < t.aksam) return 'afternoon';
  return 'sunset';
}

const SKYLINE = `<svg class="skyline" viewBox="0 0 400 90" aria-hidden="true"><g fill="var(--bg)">
<rect x="0" y="82" width="400" height="9"/>
<rect x="0" y="66" width="72" height="24"/><path d="M14 66a10 10 0 0 1 20 0z"/><path d="M40 66a7 7 0 0 1 14 0z"/>
<rect x="56" y="34" width="6" height="40"/><path d="M54.5 34L59 20l4.5 14z"/><rect x="53" y="46" width="12" height="3"/>
<rect x="114" y="58" width="172" height="32"/><path d="M114 60q24-26 48 0z"/><path d="M238 60q24-26 48 0z"/>
<rect x="150" y="51" width="100" height="9"/><path d="M146 54c0-40 108-40 108 0z"/>
<rect x="199" y="14" width="2" height="12"/><circle cx="200" cy="12" r="2.6"/>
<rect x="96" y="18" width="9" height="72"/><path d="M94.5 18L100.5 0l6 18z"/><rect x="92" y="34" width="17" height="4" rx="1"/><rect x="92" y="54" width="17" height="4" rx="1"/>
<rect x="295" y="18" width="9" height="72"/><path d="M293.5 18L299.5 0l6 18z"/><rect x="291" y="34" width="17" height="4" rx="1"/><rect x="291" y="54" width="17" height="4" rx="1"/>
<rect x="322" y="62" width="78" height="28"/><path d="M350 62a12 12 0 0 1 24 0z"/><rect x="384" y="40" width="5" height="30"/><path d="M382.5 40l4-12 4 12z"/>
</g></svg>`;

function renderHome(scr, unread) {
  const key = S.info.day + ':' + JSON.stringify([S.me.tasks, S.me.taskPrefs, S.me.customTasks]);
  if (S.homeBuiltFor !== key) {
    S.homeBuiltFor = key;
    const stars = Array.from({ length: 34 }, () => `<i style="left:${Math.random() * 100}%;top:${Math.random() * 70}%;animation-delay:${Math.random() * 3}s;opacity:${0.3 + Math.random() * 0.7}"></i>`).join('');
    scr.innerHTML = `
      <header class="sky" id="sky">
        <div class="stars">${stars}</div>
        <div class="orb" id="orb"></div>
        <div class="sky-top">
          <div class="sky-date"><b id="dToday"></b><span id="dHijri"></span></div>
          <button class="icon-btn" id="inboxBtn" aria-label="Mesajlar">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>
          </button>
        </div>
        <div class="sky-now"><div class="label" id="nowLabel"></div><div class="vakit" id="nowName"></div><div class="count" id="nowCount"></div></div>
        ${SKYLINE}
      </header>
      <div class="progress-strip">
        <svg class="ring" viewBox="0 0 64 64" aria-hidden="true"><circle class="bg" cx="32" cy="32" r="27"/><circle class="fg" id="ringFg" cx="32" cy="32" r="27" stroke-dasharray="169.6" stroke-dashoffset="169.6"/><text id="ringTxt" x="32" y="39" text-anchor="middle">0</text></svg>
        <div class="strip-text"><b id="stripTitle"></b><div class="chip-row" id="stripChips"></div></div>
      </div>
      ${S.store.mode === 'demo' ? '<div class="demo-banner"><span>🧪</span><span>Demo modundasın: aile ve arkadaşlar örnek kişiler, veriler sadece bu cihazda.</span></div>' : ''}
      <div class="prayers" id="prayers">
        ${PRAYERS.map((p) => `
          <button class="prow" data-p="${p.key}">
            ${archSvg()}
            <span><span class="pname">${p.name}<span class="ar" lang="ar">${p.ar}</span></span><span class="psub" data-sub></span></span>
            <span><span class="ptime" data-time></span><span class="pstate" data-state></span></span>
            <span class="cta">Kıldım</span>
            <span class="shine"></span>
          </button>`).join('')}
      </div>
      <div id="pushAsk"></div>
      <div class="section">
        <div class="section-head"><h2>Yan görevler</h2><button class="link" id="editTasks">Düzenle</button></div>
        <div class="tasks" id="tasks">
          ${activeTasks().map(taskBtn).join('')}
          <button class="task add" id="addTask">＋ Görev ekle</button>
        </div>
      </div>
      <div style="height:20px"></div>`;
    $('#prayers', scr).addEventListener('click', onPrayerTap);
    $('#tasks', scr).addEventListener('click', onTaskTap);
    $('#editTasks', scr).onclick = openTasksSheet;
    $('#inboxBtn', scr).onclick = openInbox;
    $('#pushAsk', scr).onclick = (e) => {
      const b = e.target.closest('[data-pa]');
      if (!b) return;
      if (b.dataset.pa === 'later') { ls.set('saf:pushAsk', Date.now()); sfx.tap(); schedule(); }
      else openNotifSheet();
    };
    $('#stripChips', scr).onclick = (e) => { if (e.target.closest('[data-journey]')) openJourney(); };
  }
  updateHome(unread);
}

function updateHome(unread = S.inbox.filter((m) => !m.read).length) {
  const scr = $('.screen[data-s="home"]');
  if (!scr || !S.info) return;
  const now = new Date();
  const t = S.info.times;
  const day = S.days[S.uid] || {};
  const done = day.p || {};
  const ph = skyPhase(t, now);
  const sky = $('#sky', scr);
  const c = SKY[ph];
  sky.style.background = `linear-gradient(180deg, ${c[0]}, ${c[1]} 62%, ${c[2]})`;
  sky.classList.toggle('night', ph === 'night' || ph === 'sunset' || ph === 'dawn');
  const orb = $('#orb', scr);
  if (now >= t.gunes && now < t.aksam) {
    const f = (now - t.gunes) / (t.aksam - t.gunes);
    orb.className = 'orb sun';
    orb.style.left = `${54 + f * 36}%`;
    orb.style.top = `${215 - Math.sin(f * Math.PI) * 95}px`;
  } else {
    orb.className = 'orb moon';
    orb.style.left = '74%';
    orb.style.top = '78px';
  }
  $('#dToday', scr).textContent = longDate(parseYmd(S.info.day));
  $('#dHijri', scr).textContent = `${hijri(parseYmd(S.info.day))} · ${S.me.city || 'İstanbul'}`;
  const ib = $('#inboxBtn', scr);
  $('.dot-count', ib)?.remove();
  if (unread) ib.insertAdjacentHTML('beforeend', `<span class="dot-count">${unread}</span>`);

  const cur = currentPrayerIndex(t, now);
  const nx = nextEvent(t, now);
  const nl = $('#nowLabel', scr), nn = $('#nowName', scr), nc = $('#nowCount', scr);
  if (cur >= 0) {
    const p = PRAYERS[cur];
    const w = prayerWindow(p, t);
    nl.textContent = 'Şu an';
    nn.innerHTML = `${p.name}<span class="ar" lang="ar">${p.ar}</span>`;
    nc.innerHTML = done[p.key]
      ? `Kıldın, Allah kabul etsin. Sıradaki: ${esc(nx?.name || '')} ${hhmm(nx?.at)}`
      : `Vaktin çıkmasına <b>${fmtDur(w.end - now)}</b>`;
  } else {
    nl.textContent = 'Kuşluk vakti';
    nn.innerHTML = `Öğle<span class="ar" lang="ar">الظهر</span>`;
    nc.innerHTML = `Öğle vaktine <b>${fmtDur(t.ogle - now)}</b>`;
  }

  // vakit satırları
  for (const p of PRAYERS) {
    const row = $(`.prow[data-p="${p.key}"]`, scr);
    const w = prayerWindow(p, t);
    const m = done[p.key];
    const st = m ? (m.s === 'v' ? 'done' : 'done kaza') : now < w.start ? 'future' : now < w.end ? 'now' : 'missed';
    const wasDone = row.classList.contains('done');
    row.className = 'prow ' + st + (row.classList.contains('pop') ? ' pop' : '');
    if (!wasDone && m && row.dataset.anim === '1') { row.classList.add('pop'); row.dataset.anim = ''; setTimeout(() => row.classList.remove('pop'), 900); }
    $('[data-time]', row).textContent = hhmm(w.start);
    const sub = $('[data-sub]', row), state = $('[data-state]', row);
    if (m) { sub.textContent = `${hhmm(new Date(m.t))}'de kıldın`; state.textContent = m.s === 'v' ? 'Vaktinde ✓' : 'Kaza ✓'; }
    else if (st === 'future') { sub.textContent = 'Vakti henüz girmedi'; state.textContent = `${fmtDur(w.start - now)} sonra`; }
    else if (st === 'now') { sub.textContent = `Çıkmasına ${fmtDur(w.end - now)}`; state.textContent = 'Şimdi'; }
    else { sub.textContent = 'Dokun, kaza olarak işaretle'; state.textContent = 'Vakti çıktı'; }
    row.setAttribute('aria-label', `${p.name} namazı, ${state.textContent}`);
  }
  const n = Object.keys(done).length;
  $('#ringFg', scr).setAttribute('stroke-dashoffset', (169.6 * (1 - n / 5)).toFixed(1));
  $('#ringTxt', scr).textContent = `${n}/5`;
  $('#stripTitle', scr).textContent = n === 5 ? 'Maşallah, bugün tamam!' : n === 0 ? 'Güne bir vakitle başla' : `${5 - n} vakit kaldı`;
  const lv = levelOf(S.me.xp);
  const sk = streakOf(S.me);
  $('#stripChips', scr).innerHTML = `<span class="pill fire">🔥 ${sk} gün seri</span><button class="pill gold" data-journey aria-label="Seviye yolculuğunu aç">${lv.em} ${esc(lv.name)} · ${fmtXp(S.me.xp)} XP ›</button>`;

  const pa = pushAskHtml();
  const pab = $('#pushAsk', scr);
  if (pab.dataset.h !== pa) { pab.dataset.h = pa; pab.innerHTML = pa; }

  const tdone = day.t || {}, amts = day.a || {};
  const capLeft = XP.taskCap - taskXpToday(day);
  for (const el of $$('.task[data-t]', scr)) {
    const k = el.dataset.t;
    const c = taskCfg(k);
    if (!c) continue;
    const on = !!tdone[k];
    const n = amts[k] || 0;
    const hasGoal = !!(c.unit && c.goal);
    const reached = on && hasGoal && n >= c.goal;
    el.classList.toggle('done', on);
    el.classList.toggle('goal', reached);
    let tx;
    if (on) tx = !c.unit ? 'Tamamlandı ✓' : hasGoal ? (reached ? `${n} ${c.unit} · Hedef tamam ✓` : `${n}/${c.goal} ${c.unit}`) : `${n} ${c.unit} ✓`;
    else tx = (hasGoal ? `Hedef ${c.goal} ${c.unit} · ` : '') + (capLeft > 0 ? `+${XP.task} XP` : 'Kaydedilir');
    $('[data-tx]', el).textContent = tx;
    const bar = $('[data-bar]', el);
    bar.hidden = !hasGoal;
    if (hasGoal) bar.style.setProperty('--w', `${Math.min(100, (100 * n) / c.goal)}%`);
  }
}

function onPrayerTap(e) {
  const row = e.target.closest('.prow');
  if (!row) return;
  const p = PRAYERS.find((x) => x.key === row.dataset.p);
  const w = prayerWindow(p, S.info.times);
  const now = new Date();
  const m = (S.days[S.uid]?.p || {})[p.key];
  if (m) { openUndoSheet(p, m); return; }
  if (now < w.start) {
    sfx.tap(); buzz(15);
    toast(`${p.name} vakti ${hhmm(w.start)}'de girecek`, '⏳');
    return;
  }
  row.dataset.anim = '1';
  markPrayer(p, row, e);
}

async function markPrayer(p, row, e) {
  const now = new Date();
  const w = prayerWindow(p, S.info.times);
  const s = now < w.end ? 'v' : 'k';
  const day = S.info.day;
  const cur = S.days[S.uid] || {};
  const doneMap = { ...(cur.p || {}), [p.key]: { s, t: now.getTime() } };
  const count = Object.keys(doneMap).length;
  const full = count === 5;
  const gain = (s === 'v' ? XP.onTime : XP.kaza) + (full ? XP.fullDay : 0);
  // anında arayüz
  S.days[S.uid] = { ...cur, p: doneMap, count, full };
  updateHome();
  const r = row.getBoundingClientRect();
  const x = e?.clientX || r.left + 30, y = e?.clientY || r.top + r.height / 2;
  burst(r.left + 36, r.top + r.height / 2, { n: s === 'v' ? 30 : 16 });
  floatText(x, y - 10, `+${s === 'v' ? XP.onTime : XP.kaza} XP`);
  s === 'v' ? sfx.prayer() : sfx.kaza();
  buzz([25, 40, 35]);

  await S.store.setDoc(`users/${S.uid}/days/${day}`, { date: day, p: { [p.key]: { s, t: now.getTime() } }, count, full });
  await S.store.setDoc(`users/${S.uid}`, {
    xp: ops.inc(gain),
    stats: {
      prayers: ops.inc(1), onTime: ops.inc(s === 'v' ? 1 : 0),
      sabahOnTime: ops.inc(p.key === 'sabah' && s === 'v' ? 1 : 0), fullDays: ops.inc(full ? 1 : 0),
    },
    ...(full ? { fullDates: { [day]: true } } : {}),
  });
  post(`${S.uid}_${day}_${p.key}`, { type: 'prayer', key: p.key, s, day });
  if (full) {
    post(`${S.uid}_${day}_full`, { type: 'full', day });
    setTimeout(() => celebrate({ kind: 'full' }), 650);
  }
}

function openUndoSheet(p, m) {
  sfx.tap();
  const sh = sheet(`<h2>${p.name} namazı</h2>
    <p class="muted">${hhmm(new Date(m.t))}'de ${m.s === 'v' ? 'vaktinde' : 'kaza olarak'} işaretledin.</p>
    <button class="btn block" data-close>Tamam</button>
    <div style="height:10px"></div>
    <button class="btn danger block" id="undo">Yanlışlıkla işaretledim, kaldır</button>`);
  $('#undo', sh).onclick = async () => { close(sh); await unmarkPrayer(p, m); };
}

async function unmarkPrayer(p, m) {
  const day = S.info.day;
  const cur = S.days[S.uid] || {};
  const wasFull = !!cur.full;
  const doneMap = { ...(cur.p || {}) }; delete doneMap[p.key];
  const count = Object.keys(doneMap).length;
  const loss = (m.s === 'v' ? XP.onTime : XP.kaza) + (wasFull ? XP.fullDay : 0);
  S.days[S.uid] = { ...cur, p: doneMap, count, full: false };
  updateHome();
  sfx.undo();
  await S.store.setDoc(`users/${S.uid}/days/${day}`, { p: { [p.key]: ops.del() }, count, full: false });
  await S.store.setDoc(`users/${S.uid}`, {
    xp: ops.inc(-loss),
    stats: {
      prayers: ops.inc(-1), onTime: ops.inc(m.s === 'v' ? -1 : 0),
      sabahOnTime: ops.inc(p.key === 'sabah' && m.s === 'v' ? -1 : 0), fullDays: ops.inc(wasFull ? -1 : 0),
    },
    ...(wasFull ? { fullDates: { [day]: ops.del() } } : {}),
  });
  unpost(`${S.uid}_${day}_${p.key}`);
  if (wasFull) unpost(`${S.uid}_${day}_full`);
}

// ---------------- YAN GÖREVLER
// Bir görevin geçerli ayarı: standart (TASKS + kullanıcının taskPrefs ayarı), kişisel (customTasks) ya da eski (LEGACY_TASKS).
function taskCfg(k, u = S.me) {
  if (TASKS[k]) {
    const pr = u?.taskPrefs?.[k] || {};
    return { key: k, std: true, ...TASKS[k], unit: pr.unit ?? TASKS[k].unit, goal: pr.goal || 0, share: pr.share !== false };
  }
  const c = u?.customTasks?.[k];
  if (c) return { key: k, std: false, em: c.em || '⭐', name: c.name, label: c.name, unit: c.unit || '', goal: c.goal || 0, share: c.share !== false, archived: !!c.archived };
  if (LEGACY_TASKS[k]) return { key: k, std: false, legacy: true, ...LEGACY_TASKS[k], unit: '', goal: 0, share: true };
  return null;
}
function activeTasks(u = S.me) {
  return (u?.tasks || []).filter((k) => { const c = taskCfg(k, u); return c && !c.legacy && !c.archived; });
}
// Başkasının ekranında, paylaşıma kapalı görevler gösterilmez.
function taskVisible(k, uid, u) { return uid === S.uid || taskCfg(k, u)?.share !== false; }
// Bugün yan görevlerden kazanılan XP. Eski kayıtlarda (x alanı yoksa) her görev 5 XP sayılır.
function taskXpToday(d) { return Object.keys(d.t || {}).reduce((a, k) => a + ((d.x || {})[k] ?? XP.task), 0); }
const customIds = () => Object.entries(S.me.customTasks || {}).filter(([, c]) => !c.archived).map(([id]) => id);
const clampN = (x, min = 0) => Math.max(min, Math.min(9999, Math.round(x) || 0));

function taskBtn(k) {
  const c = taskCfg(k);
  return `<button class="task" data-t="${esc(k)}"><span class="em">${esc(c.em)}</span><span><span class="tl">${esc(c.std ? c.label : c.name)}</span><span class="tx" data-tx></span></span><i class="tbar" data-bar hidden></i></button>`;
}

function onTaskTap(e) {
  const el = e.target.closest('.task');
  if (!el) return;
  if (el.id === 'addTask') { sfx.tap(); openTasksSheet(); return; }
  const k = el.dataset.t;
  const c = taskCfg(k);
  if (!c) return;
  const on = !!((S.days[S.uid] || {}).t || {})[k];
  if (!c.unit) setTask(k, !on, 0, el);
  else { sfx.tap(); openAmountSheet(k, el); }
}

// Görevi işaretler, miktarını günceller ya da işareti kaldırır. XP, istatistik ve akış burada güncellenir.
async function setTask(k, on, n, el) {
  const c = taskCfg(k);
  const day = S.info.day;
  const cur = S.days[S.uid] || {};
  const wasOn = !!(cur.t || {})[k];
  if (!on && !wasOn) return;
  const oldN = (cur.a || {})[k] || 0;
  const oldGain = wasOn ? ((cur.x || {})[k] ?? XP.task) : 0;
  const gain = on ? (wasOn ? oldGain : Math.max(0, Math.min(XP.task, XP.taskCap - taskXpToday(cur)))) : 0;
  const amt = on && c.unit ? n : 0;

  const nt = { ...(cur.t || {}) }, na = { ...(cur.a || {}) }, nx = { ...(cur.x || {}) };
  if (on) { nt[k] = true; nx[k] = gain; if (amt) na[k] = amt; else delete na[k]; }
  else { delete nt[k]; delete na[k]; delete nx[k]; }
  S.days[S.uid] = { ...cur, t: nt, a: na, x: nx };
  updateHome();

  // his: ses, parçacık, yazı
  const reached = on && c.unit && c.goal && amt >= c.goal && !(wasOn && oldN >= c.goal);
  if (on && el && (!wasOn || reached)) {
    const r = el.getBoundingClientRect();
    if (reached) {
      burst(r.left + 30, r.top + r.height / 2, { n: 30, power: 6 });
      floatText(r.left + r.width / 2, r.top, 'Hedef tamam!');
      sfx.prayer(); buzz([20, 40, 40]);
      el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    } else {
      burst(r.left + 30, r.top + r.height / 2, { n: 16, colors: ['#17805F', '#4FAE8C', '#C9A14A'], power: 5 });
      floatText(r.left + r.width / 2, r.top, gain ? `+${gain} XP` : '✓', 'green');
      sfx.task(); buzz(20);
    }
    if (!wasOn && !gain) toast(`Bugünkü yan görev puan sınırı doldu (${XP.taskCap} XP). Görevlerin yine kaydediliyor.`, '✨');
  } else if (on) sfx.tap();
  else sfx.undo();

  await S.store.setDoc(`users/${S.uid}/days/${day}`, on
    ? { date: day, t: { [k]: true }, x: { [k]: gain }, a: { [k]: amt ? amt : ops.del() } }
    : { date: day, t: { [k]: ops.del() }, x: { [k]: ops.del() }, a: { [k]: ops.del() } });
  const dXp = on ? (wasOn ? 0 : gain) : -oldGain;
  const dCount = on ? (wasOn ? 0 : 1) : -1;
  const dAmt = amt - oldN;
  const upd = { stats: {} };
  if (dXp) upd.xp = ops.inc(dXp);
  if (dCount) upd.stats[k] = ops.inc(dCount);
  if (dAmt) upd.stats.amt = { [k]: ops.inc(dAmt) };
  if (dXp || dCount || dAmt) await S.store.setDoc(`users/${S.uid}`, upd);

  const fid = `${S.uid}_${day}_t_${k}`;
  const extra = amt ? { amt, unit: c.unit } : {};
  if (!on || !c.share) { if (wasOn) unpost(fid); }
  else if (!wasOn) post(fid, { type: 'task', key: k, day, name: c.name, em: c.em, ...extra });
  else if (amt !== oldN) for (const gid of S.me.groups || []) S.store.setDoc(`groups/${gid}/feed/${fid}`, extra).catch(() => {});
}

// Birimli görevlerde miktar penceresi: − / + düğmeleri, hızlı seçimler, hedef çubuğu.
function openAmountSheet(k, el) {
  const c = taskCfg(k);
  const cur = S.days[S.uid] || {};
  const wasOn = !!(cur.t || {})[k];
  const quick = [...new Set([...(QUICK[c.unit] || [1, 5, 10]), ...(c.goal ? [c.goal] : [])])].sort((a, b) => a - b);
  let n = wasOn ? ((cur.a || {})[k] || 1) : (c.goal || quick[0]);
  const sh = sheet(`
    <div class="amt-head"><span class="em">${esc(c.em)}</span><div><h2>${esc(c.name)}</h2>
      <div class="small muted">${c.goal ? `Günlük hedefin: ${c.goal} ${esc(c.unit)}` : 'Bugün ne kadar yaptın?'}</div></div></div>
    <div class="stepper">
      <button class="stp" data-d="-1" aria-label="Azalt">−</button>
      <label class="amt"><input id="amtIn" type="number" inputmode="numeric" min="1" max="9999" value="${n}" aria-label="Miktar"><span>${esc(c.unit)}</span></label>
      <button class="stp" data-d="1" aria-label="Artır">+</button>
    </div>
    <div class="opts quick">${quick.map((q) => `<button class="opt" data-q="${q}">${q} ${esc(c.unit)}</button>`).join('')}</div>
    ${c.goal ? '<div class="amt-bar"><i id="amtBar"></i></div><div class="small muted" id="amtHint" style="text-align:center"></div>' : ''}
    <div style="height:16px"></div>
    <button class="btn block" id="amtOk">${wasOn ? 'Güncelle' : 'Kaydet'}</button>
    ${wasOn ? '<div style="height:10px"></div><button class="btn ghost block" id="amtDel">İşareti kaldır</button>' : ''}`);
  const inp = $('#amtIn', sh);
  const sync = (fromInput) => {
    if (!fromInput) inp.value = n;
    for (const b of $$('[data-q]', sh)) b.classList.toggle('on', +b.dataset.q === n);
    if (c.goal) {
      $('#amtBar', sh).style.width = `${Math.min(100, (100 * n) / c.goal)}%`;
      $('#amtHint', sh).textContent = n >= c.goal ? 'Hedefe ulaştın, maşallah! 🎯' : `Hedefe ${c.goal - n} ${c.unit} kaldı`;
    }
  };
  sync();
  sh.addEventListener('click', (e) => {
    const d = e.target.closest('[data-d]'), q = e.target.closest('[data-q]');
    if (d) { n = clampN(n + +d.dataset.d, 1); sfx.tap(); buzz(8); sync(); }
    else if (q) { n = +q.dataset.q; sfx.tap(); sync(); }
  });
  inp.oninput = () => { n = clampN(parseInt(inp.value, 10)); sync(true); };
  inp.onkeydown = (e) => { if (e.key === 'Enter') $('#amtOk', sh).click(); };
  $('#amtOk', sh).onclick = () => {
    n = clampN(parseInt(inp.value, 10));
    if (n < 1) { inp.focus(); return; }
    close(sh);
    setTask(k, true, n, el);
  };
  const del = $('#amtDel', sh);
  if (del) del.onclick = () => { close(sh); setTask(k, false, 0, el); };
}

function saveMe(patch) {
  S.homeBuiltFor = null; schedule();
  return S.store.setDoc(`users/${S.uid}`, patch).catch((e) => { console.warn(e); toast('Kaydedilemedi, internet bağlantını kontrol et', '⚠️'); });
}

// Görev listesi: standartları aç/kapat, ayarla; kişisel görev ekle, düzenle, sil.
function openTasksSheet() {
  const sh = sheet(`<h2>Yan görevlerim</h2>
    <p class="muted small">Her görev günde +${XP.task} XP kazandırır. Yan görevlerden günde en fazla ${XP.taskCap} XP gelir, namaz hep önde.</p>
    <div id="tlist"></div>`);
  const meta = (c) => [
    c.unit ? (c.goal ? `Hedef ${c.goal} ${c.unit}` : `Birim: ${c.unit}`) : 'Tek dokunuş',
    c.share ? 'Grupta paylaşılır' : 'Sadece sen görürsün',
  ].join(' · ');
  const row = (k, on) => {
    const c = taskCfg(k);
    return `<div class="setrow trow"><button class="trow-main" data-edit="${esc(k)}"><span class="em">${esc(c.em)}</span>
      <span><b>${esc(c.name)}</b><span class="small muted">${esc(meta(c))}</span></span></button>
      ${c.std ? `<button class="switch ${on ? 'on' : ''}" data-tog="${esc(k)}" role="switch" aria-checked="${on}" aria-label="${esc(c.name)} Bugün ekranında görünsün"></button>` : `<button class="sv" data-edit="${esc(k)}" aria-label="Düzenle">›</button>`}</div>`;
  };
  const draw = () => {
    const act = new Set(S.me.tasks || []);
    const cs = customIds();
    $('#tlist', sh).innerHTML = `
      <h3 class="tgroup">Standart görevler</h3>
      <div class="settings flush">${STD_TASKS.map((k) => row(k, act.has(k))).join('')}</div>
      <div class="tgroup-head"><h3 class="tgroup">Kendi görevlerin</h3><span class="small muted">${cs.length}/${MAX_CUSTOM}</span></div>
      <div class="settings flush">${cs.map((k) => row(k, true)).join('') || '<div class="setrow small muted">Koşu, su içmek, nefes egzersizi… Kendi rutinini ekle.</div>'}</div>
      <div style="height:14px"></div>
      ${cs.length < MAX_CUSTOM ? '<button class="btn block" data-new>＋ Yeni görev ekle</button>' : `<p class="small muted">En fazla ${MAX_CUSTOM} kişisel görev ekleyebilirsin. Yer açmak için birini silebilirsin.</p>`}`;
  };
  draw();
  sh.addEventListener('click', (e) => {
    const tog = e.target.closest('[data-tog]'), ed = e.target.closest('[data-edit]'), nw = e.target.closest('[data-new]');
    if (tog) {
      const k = tog.dataset.tog;
      const set = new Set(S.me.tasks || []);
      set.has(k) ? set.delete(k) : set.add(k);
      const tasks = [...STD_TASKS.filter((x) => set.has(x)), ...(S.me.tasks || []).filter((x) => !TASKS[x] && set.has(x))];
      S.me.tasks = tasks;
      saveMe({ tasks });
      sfx.tap(); draw();
    } else if (ed) { sfx.tap(); openTaskForm(ed.dataset.edit, draw); }
    else if (nw) { sfx.tap(); openTaskForm(null, draw); }
  });
}

function openTaskForm(k, after) {
  const isNew = !k;
  const c = k ? taskCfg(k) : { std: false, em: TASK_EMOJIS[0], name: '', unit: '', goal: 0, share: true };
  let em = c.em;
  let unit = UNITS.some(([u]) => u === c.unit) ? c.unit : '*';
  const sh = sheet(`<h2>${isNew ? 'Yeni görev' : `${esc(c.em)} ${esc(c.name)}`}</h2>
    ${c.std ? '<p class="muted small">Standart görevin birimini, hedefini ve paylaşımını değiştirebilirsin.</p>' : `
    <label class="field"><span>Görev adı</span><input id="tn" maxlength="24" value="${esc(c.name)}" placeholder="Örn. Koşu, Su içmek, Nefes egzersizi"></label>
    <div class="field"><span>Simge</span><div class="opts" id="tem">${TASK_EMOJIS.map((x) => `<button class="opt em ${x === em ? 'on' : ''}" data-e="${x}">${x}</button>`).join('')}</div></div>`}
    <div class="field"><span>Birim</span>
      <div class="opts" id="tun">${UNITS.map(([u, l]) => `<button class="opt ${u === unit ? 'on' : ''}" data-u="${u}">${l}</button>`).join('')}<button class="opt ${unit === '*' ? 'on' : ''}" data-u="*">Kendin yaz</button></div>
      <input id="tuc" maxlength="12" placeholder="Örn. bardak, km, tur" value="${unit === '*' ? esc(c.unit) : ''}" style="margin-top:8px" ${unit === '*' ? '' : 'hidden'}>
      <div class="small muted" id="tunHint" style="margin-top:6px"></div></div>
    <label class="field" id="tgf"><span>Günlük hedef (isteğe bağlı)</span><input id="tg" type="number" inputmode="numeric" min="0" max="9999" value="${c.goal || ''}" placeholder="Boş bırakabilirsin"></label>
    <button class="setrow trow-share" id="tsh"><span><b>Grupta paylaş</b><br><span class="small muted">Kapalıysa bu görevi sadece sen görürsün</span></span><span class="switch ${c.share ? 'on' : ''}"></span></button>
    <div style="height:16px"></div>
    <button class="btn block" id="tok">${isNew ? 'Görevi ekle' : 'Kaydet'}</button>
    ${!isNew && !c.std ? '<div style="height:10px"></div><button class="btn ghost block" id="tdel" style="color:var(--rose)">Görevi sil</button>' : ''}`);
  const syncUnit = () => {
    for (const b of $$('#tun .opt', sh)) b.classList.toggle('on', b.dataset.u === unit);
    $('#tuc', sh).hidden = unit !== '*';
    $('#tgf', sh).hidden = unit === '';
    $('#tunHint', sh).textContent = unit === '' ? 'Bugün ekranında tek dokunuşla "yaptım" olarak işaretlenir.' : 'İşaretlerken ne kadar yaptığını yazarsın.';
  };
  syncUnit();
  $('#tun', sh).onclick = (e) => {
    const b = e.target.closest('[data-u]'); if (!b) return;
    unit = b.dataset.u; sfx.tap(); syncUnit();
    if (unit === '*') $('#tuc', sh).focus();
  };
  const tem = $('#tem', sh);
  if (tem) tem.onclick = (e) => {
    const b = e.target.closest('[data-e]'); if (!b) return;
    em = b.dataset.e; $$('.opt', tem).forEach((x) => x.classList.toggle('on', x === b)); sfx.tap();
  };
  $('#tsh', sh).onclick = () => { $('#tsh .switch', sh).classList.toggle('on'); sfx.tap(); };
  $('#tok', sh).onclick = () => {
    const name = c.std ? c.name : $('#tn', sh).value.trim();
    if (!name) { $('#tn', sh).focus(); return; }
    const u = unit === '*' ? $('#tuc', sh).value.trim().toLocaleLowerCase('tr') : unit;
    if (unit === '*' && !u) { $('#tuc', sh).focus(); return; }
    const goal = u ? clampN(parseInt($('#tg', sh).value, 10)) : 0;
    const share = $('#tsh .switch', sh).classList.contains('on');
    if (c.std) {
      const pr = { unit: u, goal, share };
      S.me.taskPrefs = { ...(S.me.taskPrefs || {}), [k]: pr };
      saveMe({ taskPrefs: { [k]: pr } });
    } else {
      if (isNew && customIds().length >= MAX_CUSTOM) { toast(`En fazla ${MAX_CUSTOM} kişisel görev ekleyebilirsin`, '✋'); return; }
      const id = k || 'c_' + Math.random().toString(36).slice(2, 9);
      const def = { name, em, unit: u, goal, share };
      S.me.customTasks = { ...(S.me.customTasks || {}), [id]: { ...(S.me.customTasks?.[id] || {}), ...def } };
      const patch = { customTasks: { [id]: def } };
      if (isNew) { S.me.tasks = [...(S.me.tasks || []), id]; patch.tasks = S.me.tasks; }
      saveMe(patch);
    }
    close(sh);
    sfx.task();
    toast(isNew ? `"${name}" görevi eklendi` : 'Kaydedildi', isNew ? em : '✓');
    after?.();
  };
  const del = $('#tdel', sh);
  if (del) del.onclick = () => {
    close(sh);
    confirmSheet(`"${c.name}" görevi silinsin mi? Geçmiş kayıtların takvimde kalır.`, 'Sil', () => {
      S.me.customTasks = { ...S.me.customTasks, [k]: { ...S.me.customTasks[k], archived: true } };
      S.me.tasks = (S.me.tasks || []).filter((x) => x !== k);
      saveMe({ customTasks: { [k]: { archived: true } }, tasks: S.me.tasks });
      toast('Görev silindi', '🗑️');
      after?.();
    });
  };
}

// ---------------- SEVİYE YOLCULUĞU
const fmtXp = (n) => Number(n || 0).toLocaleString('tr-TR');
function journeyPeople() {
  const uids = new Set([S.uid]);
  for (const g of Object.values(S.groups)) (g.members || []).forEach((u) => uids.add(u));
  return [...uids].map((u) => ({ u, p: u === S.uid ? S.me : S.profiles[u] })).filter((x) => x.p?.name);
}

// Tohumdan asırlık çınara uzanan yol. Cemaattekiler bulundukları durakta avatarlarıyla görünür.
function openJourney(focus = S.uid) {
  sfx.tap();
  const me = S.me;
  const xp = me.xp || 0;
  const lv = levelOf(xp);
  const top = LEVELS[LEVELS.length - 1];
  const total = Math.min(100, Math.round((100 * xp) / top.xp));
  const byLv = {};
  for (const x of journeyPeople()) (byLv[levelOf(x.p.xp).i] ||= []).push(x);
  const fp = focus === S.uid ? me : S.profiles[focus];
  const focusLv = levelOf(fp?.xp).i;

  const stops = LEVELS.map((L, i) => ({ L, i })).reverse().map(({ L, i }) => {
    const st = i < lv.i ? 'past' : i === lv.i ? 'cur' : 'lock';
    const ppl = (byLv[i] || []).sort((a, b) => (a.u === S.uid ? -1 : b.u === S.uid ? 1 : (b.p.xp || 0) - (a.p.xp || 0)));
    const av = ppl.slice(0, 5).map((x) => `<span class="javatar ${x.u === S.uid ? 'me' : ''} ${x.u === focus && focus !== S.uid ? 'focus' : ''}" title="${esc(x.p.name)}">${esc(x.p.avatar || '🙂')}</span>`).join('')
      + (ppl.length > 5 ? `<span class="javatar more">+${ppl.length - 5}</span>` : '');
    const names = ppl.slice(0, 3).map((x) => (x.u === S.uid ? 'Sen' : esc(x.p.name))).join(', ') + (ppl.length > 3 ? ` ve ${ppl.length - 3} kişi` : '');
    const info = st === 'past' ? 'Geçildi ✓'
      : st === 'cur' ? (lv.next ? `Buradasın · ${fmtXp(lv.next.xp - xp)} XP kaldı` : 'Zirvedesin, maşallah!')
      : `🔒 ${fmtXp(L.xp - xp)} XP sonra`;
    return `<div class="jstop ${st} ${i % 2 ? 'r' : 'l'}" data-i="${i}">
      <div class="jnode"><span class="medal">${medalSvg(st === 'cur' ? 80 : 62)}<span class="me">${L.em}</span></span>${st === 'cur' ? '<span class="jring"></span>' : ''}</div>
      <div class="jlabel"><span class="jlv">Seviye ${i + 1}</span><b>${esc(L.name)}</b><span class="jxp">${i === 0 ? 'Başlangıç' : `${fmtXp(L.xp)} XP`}</span><span class="jinfo">${info}</span>
        ${av ? `<div class="jppl">${av}</div><div class="jnames">${names}</div>` : ''}</div>
    </div>`;
  }).join('');

  const sh = sheet(`
    <h2>Yolculuğun</h2>
    <p class="muted small" style="margin-top:-6px">Tohumdan asırlık çınara, her vakit bir adım.</p>
    <div class="jsum">
      <span class="medal">${medalSvg(64)}<span class="me">${lv.em}</span></span>
      <div><div class="small" style="opacity:.8">Seviye ${lv.n}/${LEVELS.length}</div><b class="jsum-name">${esc(lv.name)}</b>
        <div class="lvl-bar"><i style="width:${Math.round(lv.pct * 100)}%"></i></div>
        <div class="small">${lv.next ? `${fmtXp(xp)} / ${fmtXp(lv.next.xp)} XP · ${esc(lv.next.name)} seviyesine ${fmtXp(lv.next.xp - xp)} XP kaldı` : `${fmtXp(xp)} XP · En yüksek seviyedesin`}</div></div>
    </div>
    <div class="jtotal"><span>Asırlık çınara yolculuğun</span><b>%${total}</b></div>
    <div class="jpath" id="jpath"><svg class="jsvg" id="jsvg" aria-hidden="true"></svg>${stops}</div>
    <p class="small muted" style="text-align:center;margin:4px 0 18px">${Object.keys(byLv).length > 1 || (byLv[lv.i] || []).length > 1 ? 'Avatarlar, cemaatindekilerin yolculukta nerede olduğunu gösterir.' : 'Bir gruba katıldığında cemaatindekileri de bu yolda görürsün.'}</p>
    <h3 style="margin:0 0 8px">XP nasıl kazanılır?</h3>
    <div class="settings flush jhow">
      <div class="setrow"><span>🕌 Vaktinde kılınan namaz</span><b>+${XP.onTime}</b></div>
      <div class="setrow"><span>⏳ Kaza namaz</span><b>+${XP.kaza}</b></div>
      <div class="setrow"><span>✨ Tam gün (5 vakit)</span><b>+${XP.fullDay}</b></div>
      <div class="setrow"><span>📖 Yan görev <span class="small muted">(günde en fazla ${XP.taskCap})</span></span><b>+${XP.task}</b></div>
    </div>
    <p class="small muted" style="margin:10px 0 0">Düzenli bir kullanıcı günde 60-100 XP toplar ve asırlık çınara yaklaşık bir yılda ulaşır.</p>`);
  sh.classList.add('tall');

  // Yolu duraklar yerleştikten sonra çiz: kesik çizgili tüm yol + altın renkli kat edilen kısım.
  requestAnimationFrame(() => {
    const path = $('#jpath', sh), svg = $('#jsvg', sh);
    if (!path) return;
    const box = path.getBoundingClientRect();
    const pts = LEVELS.map((_, i) => {
      const r = $(`.jstop[data-i="${i}"] .jnode`, sh).getBoundingClientRect();
      return [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top];
    });
    const seg = (a, b) => { const my = (a[1] + b[1]) / 2; return ` C ${a[0]} ${my}, ${b[0]} ${my}, ${b[0]} ${b[1]}`; };
    const build = (n) => pts.slice(0, n).reduce((d, p, i) => (i ? d + seg(pts[i - 1], p) : `M ${p[0]} ${p[1]}`), '');
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    svg.setAttribute('width', box.width); svg.setAttribute('height', box.height);
    const upto = Math.min(LEVELS.length, lv.i + 2);
    svg.innerHTML = `<path class="jroad" d="${build(LEVELS.length)}"/><path class="jdone" id="jdone" d="${build(upto)}"/>`;
    const done = $('#jdone', svg);
    const full = done.getTotalLength();
    let len = full;
    if (lv.next) {
      const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      tmp.setAttribute('d', build(lv.i + 1)); svg.appendChild(tmp);
      const a = lv.i ? tmp.getTotalLength() : 0;
      tmp.remove();
      len = a + (full - a) * lv.pct;
    }
    done.style.strokeDasharray = `${len} ${full + 10}`;
    done.style.strokeDashoffset = len;
    requestAnimationFrame(() => { done.style.transition = 'stroke-dashoffset 1.4s cubic-bezier(.3,.8,.3,1) .2s'; done.style.strokeDashoffset = 0; });
    const fr = $(`.jstop[data-i="${focusLv}"]`, sh).getBoundingClientRect(), sr = sh.getBoundingClientRect();
    sh.scrollTop += fr.top - sr.top - sh.clientHeight / 2 + fr.height / 2;
  });
}

// ---------------- BİLDİRİMLER
// Bu cihazın bildirim adresi (jeton) push/{uid}.devices altında durur; ayarlar push/{uid}.prefs ve .quiet.
// Bildirimleri GitHub Actions'ta 10 dakikada bir çalışan notifier/index.mjs gönderir.
function devId() {
  let d = ls.get('saf:dev');
  if (!d) { d = Math.random().toString(36).slice(2, 12); ls.set('saf:dev', d); }
  return d;
}
function pushEnv() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  let state;
  if (S.store.mode !== 'live') state = 'demo';
  else if (ios && !standalone) state = 'ios-install';
  else if (!supported) state = ios ? 'ios-old' : 'unsupported';
  else if (Notification.permission === 'denied') state = 'denied';
  else if (Notification.permission === 'granted' && S.push?.devices?.[devId()]) state = 'on';
  else state = 'off';
  return { ios, standalone, state };
}
const pushBase = () => ({ name: S.me.name, lat: S.me.lat || 41.01, lng: S.me.lng || 28.98, groups: S.me.groups || [] });

// Açılışta bir kez okunur (1 okuma). İzin verilmiş cihazın jetonu tazelenir.
async function loadPush() {
  if (S.store.mode !== 'live') return;
  S.push = (await S.store.getDoc(`push/${S.uid}`).catch(() => null)) || null;
  S.pushLoaded = true;
  if (S.push?.devices?.[devId()] && pushEnv().state === 'on') enablePush(true).catch((e) => console.warn('push', e));
  else syncPush();
  schedule();
}
// İsim, şehir ya da gruplar değiştiyse bildirim kaydını güncelle (sunucu bunları kullanır).
function syncPush() {
  if (!S.push || !S.me) return;
  const b = pushBase();
  if (S.push.name === b.name && S.push.lat === b.lat && S.push.lng === b.lng && JSON.stringify(S.push.groups || []) === JSON.stringify(b.groups)) return;
  Object.assign(S.push, b);
  S.store.setDoc(`push/${S.uid}`, b).catch(() => {});
}
async function enablePush(silent) {
  const cfg = await import('./firebase-config.js');
  if (!cfg.vapidKey) throw new Error('vapid');
  if (!silent && (await Notification.requestPermission()) !== 'granted') return false;
  const reg = await navigator.serviceWorker.register('sw.js');
  await navigator.serviceWorker.ready;
  const token = await S.store.pushToken(cfg.vapidKey, reg);
  if (!token) throw new Error('token');
  const id = devId();
  const old = S.push?.devices?.[id];
  if (silent && old?.t === token && Date.now() - (old.at || 0) < 7 * 864e5) { syncPush(); return true; }
  const dev = { t: token, at: Date.now(), p: pushEnv().ios ? 'ios' : /Android/.test(navigator.userAgent) ? 'android' : 'web' };
  const data = { ...pushBase(), devices: { [id]: dev } };
  if (!S.push?.prefs) Object.assign(data, { prefs: { ...NOTIF_DEFAULTS }, quiet: { ...NOTIF_QUIET } });
  await S.store.setDoc(`push/${S.uid}`, data);
  S.push = { ...(S.push || {}), ...data, devices: { ...(S.push?.devices || {}), [id]: dev } };
  return true;
}
async function disablePush() {
  const id = devId();
  await S.store.setDoc(`push/${S.uid}`, { devices: { [id]: ops.del() } });
  if (S.push?.devices) delete S.push.devices[id];
  S.store.pushDelete?.();
}

function openNotifSheet() {
  const sh = sheet('<h2>Bildirimler</h2><div id="nbody"></div>');
  const card = (cls, title, html) => `<div class="ncard ${cls}"><b>${title}</b>${html}</div>`;
  const draw = () => {
    const env = pushEnv();
    const prefs = { ...NOTIF_DEFAULTS, ...(S.push?.prefs || {}) };
    const quiet = { ...NOTIF_QUIET, ...(S.push?.quiet || {}) };
    const head = {
      demo: card('', '🧪 Demo modunda bildirim yok', '<p>Bildirimler gerçek hesapla giriş yapınca çalışır.</p>'),
      'ios-install': card('warn', '📱 iPhone\'da önce ana ekrana ekle', `<p>iPhone'da bildirimler sadece ana ekrana eklenmiş uygulamada çalışır.</p>
        <ol><li>Safari'de alttaki <b>Paylaş</b> düğmesine (yukarı oklu kare) dokun.</li><li><b>Ana Ekrana Ekle</b>'yi seç.</li><li>Ana ekrandaki <b>Saf</b> simgesinden aç ve buraya tekrar gel.</li></ol>
        <p class="small muted">iOS 16.4 ya da daha yeni bir sürüm gerekir.</p>`),
      'ios-old': card('warn', '⚠️ iOS sürümün eski', '<p>Bildirimler için iPhone\'unu iOS 16.4 ya da daha yeni bir sürüme güncelle (Ayarlar → Genel → Yazılım Güncelleme).</p>'),
      unsupported: card('warn', '⚠️ Bu tarayıcı bildirim desteklemiyor', '<p>Android\'de Chrome ile açmayı dene.</p>'),
      denied: card('warn', '🔕 Bildirim izni kapalı', '<p>Telefon bu site için bildirimleri engellemiş. Tarayıcının site ayarlarından bildirimlere izin verip uygulamayı yeniden aç.</p>'),
      off: card('', '🔔 Bu cihazda bildirimler kapalı', `<p>Namazını işaretlemediysen vaktin çıkmasına yaklaşık 45 dakika kala hatırlatalım. Açtıktan sonra hangi bildirimleri alacağını seçebilirsin.</p>
        <button class="btn block" data-act="on">Bildirimleri aç</button>`),
      on: card('ok', '✓ Bu cihaz bildirim alıyor', `<div class="row2" style="margin-top:10px"><button class="btn ghost" data-act="test">Deneme bildirimi</button><button class="btn ghost" data-act="off">Bu cihazda kapat</button></div>`),
    }[env.state];
    const groups = [...new Set(NOTIF_TYPES.map((t) => t.grp))];
    const hourOpts = (v) => Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${h === v ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('');
    $('#nbody', sh).innerHTML = head + (S.push && env.state !== 'demo' ? `
      ${groups.map((g) => `<h3 class="tgroup">${g}</h3><div class="settings flush">${NOTIF_TYPES.filter((t) => t.grp === g).map((t) => `
        <button class="setrow nrow" data-pref="${t.id}"><span class="nem">${t.em}</span><span class="ntx"><b>${esc(t.name)}</b><span class="small muted">${esc(t.desc)}</span></span>
        <span class="switch ${prefs[t.id] ? 'on' : ''}" role="switch" aria-checked="${!!prefs[t.id]}"></span></button>`).join('')}</div>`).join('')}
      <h3 class="tgroup">Sessiz saatler</h3>
      <div class="settings flush"><div class="setrow"><span>Bu saatler arasında bildirim gelmez</span>
        <span class="quiet"><select id="qf" aria-label="Başlangıç">${hourOpts(quiet.from)}</select> – <select id="qt" aria-label="Bitiş">${hourOpts(quiet.to)}</select></span></div></div>
      <p class="small muted" style="margin:10px 2px 0">Sabah namazı uyarısı, vakti güneş doğarken bittiği için sessiz saatlerde de gelir. Aile hatırlatmaları dışında günde en fazla ${NOTIF_DAILY_MAX} bildirim gelir. Bildirimler birkaç dakika gecikebilir.</p>` : '');
    const qf = $('#qf', sh), qt = $('#qt', sh);
    if (qf) qf.onchange = qt.onchange = () => {
      const q = { from: +qf.value, to: +qt.value };
      S.push.quiet = q;
      S.store.setDoc(`push/${S.uid}`, { quiet: q }).catch(() => toast('Kaydedilemedi', '⚠️'));
    };
  };
  draw();
  sh.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-act]'), pf = e.target.closest('[data-pref]');
    if (pf) {
      const id = pf.dataset.pref;
      const v = !({ ...NOTIF_DEFAULTS, ...(S.push.prefs || {}) })[id];
      S.push.prefs = { ...(S.push.prefs || {}), [id]: v };
      $('.switch', pf).classList.toggle('on', v);
      $('.switch', pf).setAttribute('aria-checked', v);
      sfx.tap();
      S.store.setDoc(`push/${S.uid}`, { prefs: { [id]: v } }).catch(() => toast('Kaydedilemedi', '⚠️'));
      return;
    }
    if (!a) return;
    if (a.dataset.act === 'on') {
      a.disabled = true; a.textContent = 'Açılıyor…';
      try {
        if (await enablePush(false)) { sfx.task(); toast('Bildirimler açıldı', '🔔'); }
        else toast('Bildirim izni verilmedi', '🔕');
      } catch (err) {
        console.warn(err);
        toast(err.message === 'vapid' ? 'Bildirim kurulumu henüz tamamlanmadı' : 'Bildirimler açılamadı, biraz sonra tekrar dene', '⚠️');
      }
      draw(); schedule();
    } else if (a.dataset.act === 'test') {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification('🕌 Öğle namazı', { body: 'Deneme: Kıldın mı? Vaktin çıkmasına 45 dk kaldı.', icon: 'icons/icon-192.png', tag: 'deneme' });
      toast('Deneme bildirimi gösterildi', '🔔');
    } else if (a.dataset.act === 'off') {
      await disablePush().catch(() => {});
      sfx.undo(); toast('Bu cihazda bildirimler kapatıldı', '🔕');
      draw(); schedule();
    }
  });
}

// Bugün ekranında bir kez sorulur; "Sonra" denirse 7 gün sonra tekrar.
function pushAskHtml() {
  if (!S.pushLoaded) return '';
  const st = pushEnv().state;
  if (st !== 'off' && st !== 'ios-install') return '';
  if (Date.now() - (+ls.get('saf:pushAsk') || 0) < 7 * 864e5) return '';
  return `<div class="pushask"><span class="pa-em">🔔</span><div><b>Vakit çıkmadan seni uyaralım mı?</b>
    <span class="small">${st === 'ios-install' ? 'iPhone\'da bildirim için önce uygulamayı ana ekrana eklemen gerekiyor. Nasıl yapılacağını gösterelim.' : 'Namazını işaretlemediysen vaktin çıkmasına 45 dk kala hatırlatırız.'}</span>
    <div class="pa-btns"><button class="btn" data-pa="open">${st === 'ios-install' ? 'Nasıl yapılır?' : 'Bildirimleri aç'}</button><button class="link" data-pa="later">Sonra</button></div></div></div>`;
}

// ---------------- AKIŞ
function post(id, data) {
  for (const gid of S.me.groups || []) S.store.setDoc(`groups/${gid}/feed/${id}`, { uid: S.uid, at: Date.now(), ...data }, false).catch(() => {});
}
function unpost(id) {
  for (const gid of S.me.groups || []) S.store.deleteDoc(`groups/${gid}/feed/${id}`).catch(() => {});
}
function feedText(f) {
  const name = `<b>${esc(f.uid === S.uid ? S.me.name : S.profiles[f.uid]?.name || 'Biri')}</b>`;
  const P = PRAYERS.find((p) => p.key === f.key);
  switch (f.type) {
    case 'prayer': return f.s === 'v' ? `${name} ${P.name.toLocaleLowerCase('tr')} namazını vaktinde kıldı` : `${name} ${P.name.toLocaleLowerCase('tr')} namazını kaza etti`;
    case 'full': return `${name} bugün 5 vaktin tamamını kıldı 🕌`;
    case 'task': {
      const c = taskCfg(f.key, f.uid === S.uid ? S.me : S.profiles[f.uid]);
      const em = esc(f.em || c?.em || '');
      const base = TASKS[f.key] || LEGACY_TASKS[f.key];
      if (base) return `${name} ${f.amt ? `${f.amt} ${esc(f.unit)} ` : ''}${base.past} ${em}`;
      return `${name} <b>${esc(f.name || c?.name || 'bir')}</b> görevini tamamladı${f.amt ? ` · ${f.amt} ${esc(f.unit)}` : ''} ${em}`;
    }
    case 'badge': { const b = BADGES.find((x) => x.id === f.key) || OLD_BADGES.find((x) => x.id === f.key); return `${name} "${esc(b?.name)}" rozetini kazandı ${b?.em || '🏅'}`; }
    case 'level': return `${name} seviye atladı: ${esc(f.name)} ${f.em || ''}`;
    case 'event': return `${name} takvime "${esc(f.title)}" ekledi 📅`;
    case 'join': return `${name} gruba katıldı 👋`;
    default: return name;
  }
}

// ---------------- CEMAAT
function renderPeople(scr) {
  const gids = S.me.groups || [];
  const g = S.groups[S.selGroup];
  const now = new Date();
  const cur = currentPrayerIndex(S.info.times, now);
  let body = '';
  if (!gids.length) {
    body = `<div class="empty"><div class="big">🤝</div><h3>Henüz bir grubun yok</h3><p>Ailen için bir grup kur ya da sana gönderilen davet koduyla katıl.</p>
      <button class="btn" data-act="newGroup">Grup kur</button> <button class="btn ghost" data-act="joinGroup">Koda katıl</button></div>`;
  } else if (g) {
    const members = (g.members || []).map((u) => ({ u, p: S.profiles[u], d: S.days[u] || {} }))
      .sort((a, b) => (a.u === S.uid ? -1 : b.u === S.uid ? 1 : (b.d.count || 0) - (a.d.count || 0)));
    const feed = (S.feed[g.id] || []).filter((f) => S.profiles[f.uid] || f.uid === S.uid);
    body = `
      <div class="invite"><div><div class="small" style="opacity:.8">Davet kodu</div><div class="code">${esc(g.code)}</div></div><button data-act="share">Davet et</button></div>
      <div class="members">${members.map(({ u, p, d }) => {
        const lv = levelOf(p?.xp);
        const arches = PRAYERS.map((pr, i) => { const m = (d.p || {})[pr.key]; return `<span class="${m ? m.s : ''} ${!m && i === cur ? 'cur' : ''}" title="${pr.name}"></span>`; }).join('');
        const tasks = Object.keys(d.t || {}).filter((k) => taskVisible(k, u, p)).map((k) => esc(taskCfg(k, p)?.em || '')).join('');
        return `<button class="mrow" data-u="${esc(u)}">
          <span class="avatar">${esc(p?.avatar || '🙂')}<span class="lvl">${lv.n}</span></span>
          <span><span class="mname">${esc(p?.name || '…')} ${u === S.uid ? '<span class="me">(sen)</span>' : ''}</span><span class="mlvl">${lv.em} ${esc(lv.name)}</span>
            <span class="marches" aria-label="${d.count || 0} vakit">${arches}</span><span class="mtasks">${tasks}</span></span>
          <span class="mside"><span class="streak">🔥 ${streakOf(p)}</span><br><span class="small muted">${d.count || 0}/5</span></span>
        </button>`;
      }).join('')}</div>
      <div class="section"><div class="section-head"><h2>Akış</h2><span class="small muted">${esc(g.name)}</span></div>
      <div class="feed">${feed.length ? feed.map((f) => {
        const p = f.uid === S.uid ? S.me : S.profiles[f.uid];
        const rs = Object.keys(f.r || {});
        const mine = rs.includes(S.uid);
        const label = ['prayer', 'full'].includes(f.type) ? '🤲 Kabul olsun' : '👏 Tebrikler';
        return `<div class="fitem ${f.type === 'full' || f.type === 'badge' ? 'big' : ''}">
          <span class="avatar">${esc(p?.avatar || '🙂')}</span>
          <div><div class="ft">${feedText(f)}</div><div class="fmeta">${ago(f.at)}</div>
          ${f.uid === S.uid ? (rs.length ? `<span class="react on" aria-label="${rs.length} kişi">🤲 ${rs.length}</span>` : '') : `<button class="react ${mine ? 'on' : ''}" data-react="${esc(f.id)}">${label}${rs.length ? ' · ' + rs.length : ''}</button>`}
          </div></div>`;
      }).join('') : '<div class="empty small">Akış boş. İlk vakti işaretleyen sen ol!</div>'}</div></div>`;
  }
  scr.innerHTML = `
    <div class="top-bar"><h1>Cemaat</h1>${gids.length ? '<button class="btn ghost" data-act="groupMenu" style="padding:8px 14px">＋ Grup</button>' : ''}</div>
    ${gids.length ? `<div class="groups">${gids.map((id) => `<button class="gchip ${id === S.selGroup ? 'on' : ''}" data-g="${esc(id)}">${esc(S.groups[id]?.name || '…')}</button>`).join('')}</div>` : ''}
    ${body}<div style="height:24px"></div>`;
  scr.onclick = async (e) => {
    const t = e.target.closest('[data-g],[data-u],[data-react],[data-act]');
    if (!t) return;
    if (t.dataset.g) { S.selGroup = t.dataset.g; ls.set('saf:group', S.selGroup); sfx.tap(); render(); }
    else if (t.dataset.u) openMember(t.dataset.u);
    else if (t.dataset.react) react(g.id, t.dataset.react, t);
    else if (t.dataset.act === 'share') shareInvite(g);
    else if (t.dataset.act === 'newGroup') openNewGroup();
    else if (t.dataset.act === 'joinGroup') openJoinGroup();
    else if (t.dataset.act === 'groupMenu') openGroupMenu();
  };
}

async function react(gid, fid, el) {
  const f = (S.feed[gid] || []).find((x) => x.id === fid);
  if (!f) return;
  const on = !(f.r || {})[S.uid];
  if (on) {
    const r = el.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, { n: 14, power: 4 });
    sfx.task(); buzz(15);
  }
  await S.store.setDoc(`groups/${gid}/feed/${fid}`, { r: { [S.uid]: on ? true : ops.del() } });
  if (on) await S.store.setDoc(`users/${S.uid}`, { stats: { kudos: ops.inc(1) } });
}

function openMember(u) {
  sfx.tap();
  const p = u === S.uid ? S.me : S.profiles[u];
  const d = S.days[u] || {};
  const lv = levelOf(p?.xp);
  const rows = PRAYERS.map((pr) => {
    const m = (d.p || {})[pr.key];
    return `<div class="setrow"><span><b>${pr.name}</b></span><span class="sv">${m ? (m.s === 'v' ? `✓ Vaktinde · ${hhmm(new Date(m.t))}` : `✓ Kaza · ${hhmm(new Date(m.t))}`) : '—'}</span></div>`;
  }).join('');
  const tasks = Object.keys(d.t || {}).filter((k) => taskVisible(k, u, p)).map((k) => {
    const c = taskCfg(k, p);
    const n = (d.a || {})[k];
    return `${c?.em || ''} ${c?.name || ''}${n && c?.unit ? ` ${n} ${c.unit}` : ''}`;
  }).join(' · ') || 'Henüz yok';
  const sh = sheet(`
    <div style="display:flex;gap:14px;align-items:center;margin-bottom:14px">
      <span class="avatar lg">${esc(p?.avatar)}</span>
      <div><h2 style="margin:0">${esc(p?.name)}</h2><div class="muted">${lv.em} ${esc(lv.name)} · ${fmtXp(p?.xp)} XP · 🔥 ${streakOf(p)} gün</div></div>
    </div>
    <button class="mlvl-card" data-journey>
      <span class="small">Seviye ${lv.n}/${LEVELS.length}${lv.next ? ` · ${esc(lv.next.name)} seviyesine ${fmtXp(lv.next.xp - (p?.xp || 0))} XP` : ' · Zirvede'}</span>
      <span class="lvl-bar"><i style="width:${Math.round(lv.pct * 100)}%"></i></span>
      <span class="small"><b>Yolculuktaki yerini gör ›</b></span>
    </button>
    <div class="settings">${rows}<div class="setrow"><span><b>Yan görevler</b></span><span class="sv">${esc(tasks)}</span></div></div>
    ${u !== S.uid ? `<h3 style="margin:18px 0 8px">Hatırlat ya da moral ver</h3>
    <div class="msg-list">${NUDGES.map((n, i) => `<button class="opt" data-n="${i}" style="text-align:left">${esc(n)}</button>`).join('')}</div>` : ''}
  `);
  sh.addEventListener('click', async (e) => {
    if (e.target.closest('[data-journey]')) { close(sh); openJourney(u); return; }
    const b = e.target.closest('[data-n]');
    if (!b) return;
    const k = `saf:nudge:${u}`;
    const last = +ls.get(k) || 0;
    if (Date.now() - last < 10 * 60000) { toast('Az önce hatırlattın. Biraz bekle, sonra tekrar dene.', '⏳'); return; }
    ls.set(k, Date.now());
    close(sh);
    await S.store.addDoc(`users/${u}/inbox`, { from: S.uid, msg: NUDGES[+b.dataset.n], at: Date.now(), read: false });
    await S.store.setDoc(`users/${S.uid}`, { stats: { nudges: ops.inc(1) } });
    sfx.nudge(); buzz(30);
    toast(`${p?.name || 'Kişi'} kişisine gönderildi`, '🔔');
  });
}

function openInbox() {
  sfx.tap();
  const list = S.inbox;
  const sh = sheet(`<h2>Mesajlar</h2>${list.length ? `<div class="msg-list">${list.map((m) => {
    const p = S.profiles[m.from];
    return `<div class="msg ${m.read ? '' : 'unread'}"><span class="avatar">${esc(p?.avatar || '🔔')}</span><div><b>${esc(p?.name || 'Biri')}</b><div>${esc(m.msg)}</div><div class="small muted">${ago(m.at)}</div></div></div>`;
  }).join('')}</div>` : '<div class="empty"><div class="big">🔔</div><p>Henüz mesaj yok. Cemaatinden biri sana hatırlatma gönderdiğinde burada görünür.</p></div>'}`);
  for (const m of list.filter((x) => !x.read)) S.store.setDoc(`users/${S.uid}/inbox/${m.id}`, { read: true });
  return sh;
}

// ---------------- GRUPLAR
function openGroupMenu() {
  const sh = sheet(`<h2>Grup</h2><button class="btn block" data-a="new">Yeni grup kur</button><div style="height:10px"></div>
    <button class="btn ghost block" data-a="join">Davet koduyla katıl</button>`);
  sh.onclick = (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; close(sh); a === 'new' ? openNewGroup() : openJoinGroup(); };
}
function openNewGroup() {
  const sh = sheet(`<h2>Yeni grup</h2>
    <label class="field"><span>Grup adı</span><input id="gname" maxlength="30" placeholder="Örn. Ailem, Mahalle gençleri"></label>
    <button class="btn block" id="gok">Grubu kur</button>`);
  const inp = $('#gname', sh); setTimeout(() => inp.focus(), 300);
  $('#gok', sh).onclick = async () => {
    const name = inp.value.trim();
    if (!name) { inp.focus(); return; }
    $('#gok', sh).disabled = true;
    const code = genCode();
    const id = await S.store.addDoc('groups', { name, code, owner: S.uid, members: [S.uid], at: Date.now() });
    await S.store.setDoc(`users/${S.uid}`, { groups: ops.union(id) });
    S.selGroup = id; ls.set('saf:group', id);
    close(sh);
    toast(`"${name}" kuruldu. Davet kodu: ${code}`, '🎉');
    sfx.badge();
    S.tab = 'people'; $$('.screen').forEach((x) => x.remove()); schedule();
  };
}
function openJoinGroup(prefill = '') {
  const sh = sheet(`<h2>Gruba katıl</h2>
    <label class="field"><span>Davet kodu</span><input id="gcode" maxlength="6" placeholder="6 harfli kod" style="text-transform:uppercase;letter-spacing:.2em;font-weight:800" value="${esc(prefill)}"></label>
    <div class="err small" id="gerr" style="color:var(--rose);min-height:1.2em"></div>
    <button class="btn block" id="gok">Katıl</button>`);
  const inp = $('#gcode', sh); setTimeout(() => inp.focus(), 300);
  $('#gok', sh).onclick = async () => {
    const ok = await joinByCode(inp.value, $('#gerr', sh));
    if (ok) close(sh);
  };
}
async function joinByCode(raw, errEl) {
  const code = String(raw || '').trim().toUpperCase();
  if (code.length !== 6) { if (errEl) errEl.textContent = 'Kod 6 karakter olmalı.'; return false; }
  const found = await S.store.queryCol('groups', { where: [['code', '==', code]], limit: 1 });
  if (!found.length) { if (errEl) errEl.textContent = 'Bu koda ait grup bulunamadı. Kodu kontrol et.'; return false; }
  const g = found[0];
  if ((S.me.groups || []).includes(g.id)) { toast(`Zaten "${g.name}" grubundasın`, '👍'); S.selGroup = g.id; return true; }
  await S.store.setDoc(`groups/${g.id}`, { members: ops.union(S.uid) });
  await S.store.setDoc(`users/${S.uid}`, { groups: ops.union(g.id) });
  await S.store.setDoc(`groups/${g.id}/feed/${S.uid}_join`, { uid: S.uid, at: Date.now(), type: 'join' }, false);
  S.selGroup = g.id; ls.set('saf:group', g.id);
  toast(`"${g.name}" grubuna katıldın`, '🤝');
  sfx.badge();
  S.tab = 'people'; $$('.screen').forEach((x) => x.remove()); schedule();
  return true;
}
async function leaveGroup(gid) {
  await S.store.setDoc(`groups/${gid}`, { members: ops.remove(S.uid) });
  await S.store.setDoc(`users/${S.uid}`, { groups: ops.remove(gid) });
  toast('Gruptan ayrıldın', '👋');
}
function handleInviteLink() {
  const code = new URLSearchParams(location.search).get('katil');
  if (!code) return;
  history.replaceState(null, '', location.pathname);
  setTimeout(() => openJoinGroup(code.toUpperCase()), 600);
}
async function shareInvite(g) {
  const url = `${location.origin}${location.pathname}?katil=${g.code}`;
  const text = `"${g.name}" grubuma katıl, namazlarımızı birlikte takip edelim 🕌\nDavet kodu: ${g.code}\n${url}`;
  if (navigator.share) { try { await navigator.share({ title: 'Saf', text }); return; } catch { /* iptal */ } }
  const sh = sheet(`<h2>Davet et</h2><p class="muted">Kodu ya da bağlantıyı ailene ve arkadaşlarına gönder.</p>
    <div class="invite" style="margin:0 0 12px"><div class="code">${esc(g.code)}</div></div>
    <a class="btn block gold" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">WhatsApp ile gönder</a>
    <div style="height:10px"></div><button class="btn ghost block" id="cp">Bağlantıyı kopyala</button>`);
  $('#cp', sh).onclick = async () => { try { await navigator.clipboard.writeText(text); toast('Kopyalandı', '📋'); } catch { toast(url, '🔗'); } };
}

// ---------------- TAKVİM
function renderCalendar(scr) {
  const m = S.calMonth;
  const y = m.getFullYear(), mo = m.getMonth();
  const first = new Date(y, mo, 1);
  const lead = (first.getDay() + 6) % 7;
  const nDays = new Date(y, mo + 1, 0).getDate();
  const todayY = ymd(new Date());
  if (!S.calSel) S.calSel = S.info.day;
  const allEv = Object.values(S.events).flat();
  const evBy = {};
  for (const e of allEv) (evBy[e.date] ||= []).push(e);
  let cells = DOW.map((d) => `<div class="dow">${d}</div>`).join('');
  for (let i = 0; i < lead; i++) cells += '<div class="cday out"></div>';
  for (let d = 1; d <= nDays; d++) {
    const key = ymd(new Date(y, mo, d));
    const dd = S.monthDays[key] || (key === S.info.day ? S.days[S.uid] : null) || {};
    const pm = dd.p || {};
    const dots = PRAYERS.map((p) => `<i class="${pm[p.key] ? (pm[p.key].s === 'v' ? 'on' : 'k') : ''}"></i>`).join('');
    const ev = evBy[key] || [];
    cells += `<button class="cday ${key === todayY ? 'today' : ''} ${key === S.calSel ? 'sel' : ''} ${dd.full ? 'full' : ''}" data-d="${key}" aria-label="${d} ${MONTHS[mo]}, ${dd.count || 0} vakit${ev.length ? ', ' + ev.length + ' etkinlik' : ''}">
      <span class="n">${d}</span><span class="pd">${dots}</span>${ev.length ? `<span class="evdot">${ev.slice(0, 3).map(() => '<i></i>').join('')}</span>` : ''}</button>`;
  }
  const sel = parseYmd(S.calSel);
  const sd = S.monthDays[S.calSel] || (S.calSel === S.info.day ? S.days[S.uid] : null) || {};
  const selEv = (evBy[S.calSel] || []).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  const upcoming = allEv.filter((e) => e.date >= todayY).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).slice(0, 6);
  const evHtml = (e) => `<div class="ev"><span class="eic">${esc(e.em || '⭐')}</span><div><div class="et">${esc(e.title)}</div>
      <div class="es">${e.date !== S.calSel ? esc(longDate(parseYmd(e.date))) + ' · ' : ''}${e.time ? esc(e.time) + ' · ' : ''}${esc(S.groups[e.gid]?.name || '')}${e.note ? ' · ' + esc(e.note) : ''}</div></div>
      ${e.by === S.uid ? `<button class="del" data-del="${esc(e.gid)}/${esc(e.id)}">Sil</button>` : '<span></span>'}</div>`;
  const pt = timesFor(sel, loc());
  scr.innerHTML = `
    <div class="top-bar"><h1>Takvim</h1><button class="btn" data-act="addEv" style="padding:9px 14px">＋ Etkinlik</button></div>
    <div class="cal-head"><h2>${MONTHS[mo]} ${y}</h2><div class="cal-nav"><button data-m="-1" aria-label="Önceki ay">‹</button><button data-m="1" aria-label="Sonraki ay">›</button></div></div>
    <div class="cal">${cells}</div>
    <div class="cal-legend"><span><i style="background:var(--z6)"></i>Vaktinde</span><span><i style="background:var(--amber)"></i>Kaza</span><span><i style="background:#FFF4D6;border:1px solid var(--gold)"></i>Tam gün</span><span><i style="background:var(--gold);border-radius:50%"></i>Etkinlik</span></div>
    <div class="day-panel">
      <h3>${esc(longDate(sel))}</h3><div class="small muted">${esc(hijri(sel))} · İmsak ${hhmm(pt.imsak)} · Akşam ${hhmm(pt.aksam)}</div>
      <div class="marches" style="margin:10px 0 4px">${PRAYERS.map((p) => { const x = (sd.p || {})[p.key]; return `<span class="${x ? x.s : ''}" title="${p.name}"></span>`; }).join('')}<span style="border:0;width:auto;height:auto" class="small muted">&nbsp;${sd.count || 0}/5 vakit ${Object.keys(sd.t || {}).map((k) => esc(taskCfg(k)?.em || '')).join('')}</span></div>
      <div class="evlist">${selEv.map(evHtml).join('') || '<div class="small muted">Bu günde etkinlik yok.</div>'}</div>
      <div style="height:10px"></div><button class="btn ghost block" data-act="addEv">Bu güne etkinlik ekle</button>
    </div>
    <div class="section"><div class="section-head"><h2>Yaklaşan</h2></div>
      <div class="evlist pad">${upcoming.map(evHtml).join('') || '<div class="empty small">Yaklaşan etkinlik yok. Hatim, sohbet ya da aile yemeği planla.</div>'}</div></div>
    <div style="height:24px"></div>`;
  scr.onclick = async (e) => {
    const t = e.target.closest('[data-d],[data-m],[data-act],[data-del]');
    if (!t) return;
    if (t.dataset.d) { S.calSel = t.dataset.d; sfx.tap(); render(); }
    else if (t.dataset.m) {
      S.calMonth = new Date(y, mo + +t.dataset.m, 1);
      S.calSel = ymd(S.calMonth);
      watchMonth(); watchEvents(); sfx.tap(); render();
    } else if (t.dataset.act === 'addEv') openEventForm(S.calSel);
    else if (t.dataset.del) {
      const [gid, id] = t.dataset.del.split('/');
      confirmSheet('Etkinlik silinsin mi?', 'Sil', async () => { await S.store.deleteDoc(`groups/${gid}/events/${id}`); S.store.deleteDoc(`groups/${gid}/feed/${S.uid}_ev_${id}`).catch(() => {}); toast('Etkinlik silindi', '🗑️'); });
    }
  };
}

function openEventForm(date) {
  const gids = S.me.groups || [];
  if (!gids.length) { toast('Etkinlik eklemek için önce bir gruba katıl', '🤝'); return; }
  let em = EVENT_TYPES[0][0];
  const sh = sheet(`<h2>Yeni etkinlik</h2>
    <label class="field"><span>Başlık</span><input id="et" maxlength="50" placeholder="Örn. Cuma akşamı aile sohbeti"></label>
    <div class="field"><span>Tür</span><div class="opts" id="etype">${EVENT_TYPES.map(([e, n], i) => `<button class="opt ${i === 0 ? 'on' : ''}" data-e="${e}">${e} ${n}</button>`).join('')}</div></div>
    <div class="row2"><label class="field"><span>Tarih</span><input id="ed" type="date" value="${esc(date)}"></label>
    <label class="field"><span>Saat (isteğe bağlı)</span><input id="eh" type="time"></label></div>
    <label class="field"><span>Grup</span><select id="eg">${gids.map((g) => `<option value="${esc(g)}" ${g === S.selGroup ? 'selected' : ''}>${esc(S.groups[g]?.name || g)}</option>`).join('')}</select></label>
    <label class="field"><span>Not (isteğe bağlı)</span><input id="en" maxlength="80" placeholder="Örn. Herkes bir cüz okusun"></label>
    <button class="btn block" id="esave">Takvime ekle</button>`);
  $('#etype', sh).onclick = (e) => { const b = e.target.closest('.opt'); if (!b) return; $$('.opt', $('#etype', sh)).forEach((x) => x.classList.remove('on')); b.classList.add('on'); em = b.dataset.e; sfx.tap(); };
  $('#esave', sh).onclick = async () => {
    const title = $('#et', sh).value.trim();
    const d = $('#ed', sh).value;
    if (!title) { $('#et', sh).focus(); return; }
    if (!d) { $('#ed', sh).focus(); return; }
    const gid = $('#eg', sh).value;
    $('#esave', sh).disabled = true;
    const eid = await S.store.addDoc(`groups/${gid}/events`, { title, date: d, time: $('#eh', sh).value || '', em, note: $('#en', sh).value.trim(), by: S.uid, at: Date.now() });
    S.store.setDoc(`groups/${gid}/feed/${S.uid}_ev_${eid}`, { uid: S.uid, at: Date.now(), type: 'event', title }, false);
    close(sh);
    S.calSel = d;
    const dd = parseYmd(d);
    if (dd.getMonth() !== S.calMonth.getMonth() || dd.getFullYear() !== S.calMonth.getFullYear()) { S.calMonth = new Date(dd.getFullYear(), dd.getMonth(), 1); watchMonth(); watchEvents(); }
    sfx.task();
    toast('Etkinlik takvime eklendi', '📅');
  };
}

// ---------------- PROFİL / ROZETLER
function renderProfile(scr) {
  const me = S.me;
  const lv = levelOf(me.xp);
  const st = me.stats || {};
  const sk = streakOf(me);
  const onTimePct = st.prayers ? Math.round((100 * (st.onTime || 0)) / st.prayers) : 0;
  const unlocked = BADGES.filter((b) => (me.badges || {})[b.id]).length;
  const taskSum = [...STD_TASKS, ...Object.keys(LEGACY_TASKS), ...Object.keys(me.customTasks || {})].reduce((a, k) => a + (st[k] || 0), 0);
  scr.innerHTML = `
    <div class="profile-head"><span class="avatar lg">${esc(me.avatar)}</span><div><h1>${esc(me.name)}</h1><div class="muted">${esc(me.city || 'İstanbul')}${S.store.mode === 'demo' ? ' · demo' : ''}</div></div></div>
    <button class="lvl-card" data-journey>
      <div class="small" style="opacity:.8">Seviye ${lv.n}/${LEVELS.length}</div>
      <div class="lname">${lv.em} ${esc(lv.name)}</div>
      <div class="lvl-bar"><i style="width:${Math.round(lv.pct * 100)}%"></i></div>
      <div class="small">${lv.next ? `${fmtXp(me.xp)} / ${fmtXp(lv.next.xp)} XP · ${esc(lv.next.name)} seviyesine ${fmtXp(lv.next.xp - (me.xp || 0))} XP kaldı` : `${fmtXp(me.xp)} XP · En yüksek seviyedesin`}</div>
      <div class="lvl-go">Yolculuğu gör ›</div>
    </button>
    <div class="stats">
      <div class="stat"><b>${st.prayers || 0}</b><span>Toplam vakit</span></div>
      <div class="stat"><b>%${onTimePct}</b><span>Vaktinde kılınan</span></div>
      <div class="stat"><b>🔥 ${sk}</b><span>Güncel seri (gün)</span></div>
      <div class="stat"><b>${Math.max(st.bestStreak || 0, sk)}</b><span>En uzun seri</span></div>
      <div class="stat"><b>${st.fullDays || 0}</b><span>Tam gün</span></div>
      <div class="stat"><b>${taskSum}</b><span>Yan görev</span></div>
    </div>
    <div class="section"><div class="section-head"><h2>Rozetler</h2><span class="small muted">${unlocked}/${BADGES.length} açıldı</span></div>
    <div class="badges">${BADGES.map((b) => {
      const got = (me.badges || {})[b.id];
      const v = Math.min(b.goal, Math.max(0, b.val(st, me) || 0));
      return `<button class="badge ${got ? '' : 'locked'}" data-b="${b.id}"><span class="medal">${medalSvg()}<span class="me">${b.em}</span></span>
        <span class="bn">${esc(b.name)}</span>${got ? '' : `<span class="mini-bar"><i style="width:${(100 * v) / b.goal}%"></i></span><span class="bp">${v}/${b.goal}</span>`}</button>`;
    }).join('')}</div></div>
    <div class="section"><div class="section-head"><h2>Ayarlar</h2></div>
    <div class="settings">
      <button class="setrow" data-s="name"><span>Adın ve simgen</span><span class="sv">${esc(me.avatar)} ${esc(me.name)} ›</span></button>
      <button class="setrow" data-s="city"><span>Şehir (namaz vakitleri)</span><span class="sv">${esc(me.city || 'İstanbul')} ›</span></button>
      <button class="setrow" data-s="tasks"><span>Yan görevlerim</span><span class="sv">${activeTasks().map((k) => esc(taskCfg(k).em)).join(' ')} ›</span></button>
      <button class="setrow" data-s="groups"><span>Gruplarım</span><span class="sv">${(me.groups || []).length} grup ›</span></button>
      <button class="setrow" data-s="notif"><span>Bildirimler</span><span class="sv">${S.store.mode !== 'live' ? 'Demo' : pushEnv().state === 'on' ? 'Açık' : 'Kapalı'} ›</span></button>
      <button class="setrow" data-s="sound"><span>Sesler</span><span class="switch ${me.sound !== false ? 'on' : ''}" role="switch" aria-checked="${me.sound !== false}"></span></button>
      <button class="setrow" data-s="install"><span>Telefonuna uygulama olarak ekle</span><span class="sv">›</span></button>
      <button class="setrow" data-s="out"><span style="color:var(--rose)">${S.store.mode === 'demo' ? 'Demo verilerini sıfırla' : 'Çıkış yap'}</span><span></span></button>
    </div></div><div style="height:24px"></div>`;
  scr.onclick = (e) => {
    if (e.target.closest('[data-journey]')) { openJourney(); return; }
    const b = e.target.closest('[data-b]');
    if (b) {
      const bd = BADGES.find((x) => x.id === b.dataset.b);
      const got = (me.badges || {})[bd.id];
      sfx.tap();
      sheet(`<div style="text-align:center"><div class="medal" style="width:110px;height:110px;margin:0 auto;${got ? '' : 'filter:grayscale(1);opacity:.45'}">${medalSvg(110)}<span class="me" style="font-size:2.6rem">${bd.em}</span></div>
        <h2 style="margin-top:8px">${esc(bd.name)}</h2><p class="muted">${esc(bd.desc)}</p>
        <p><b>${got ? `${new Date(got).toLocaleDateString('tr-TR')} tarihinde kazandın` : `İlerleme: ${Math.min(bd.goal, bd.val(st, me) || 0)}/${bd.goal}`}</b></p>
        <button class="btn block" data-close>Tamam</button></div>`);
      return;
    }
    const s = e.target.closest('[data-s]')?.dataset.s;
    if (!s) return;
    sfx.tap();
    if (s === 'name') openNameSheet();
    else if (s === 'city') openCitySheet();
    else if (s === 'tasks') openTasksSheet();
    else if (s === 'groups') openGroupsSheet();
    else if (s === 'notif') openNotifSheet();
    else if (s === 'sound') { const v = me.sound === false; setSoundEnabled(v); S.store.setDoc(`users/${S.uid}`, { sound: v }); if (v) sfx.prayer(); }
    else if (s === 'install') openInstallSheet();
    else if (s === 'out') confirmSheet(S.store.mode === 'demo' ? 'Demo verileri silinip baştan başlansın mı?' : 'Çıkış yapılsın mı?', S.store.mode === 'demo' ? 'Sıfırla' : 'Çıkış yap', () => S.store.signOut());
  };
}

function avatarPicker(cur) {
  return `<div class="opts" id="avs">${AVATARS.map((a) => `<button class="opt em ${a === cur ? 'on' : ''}" data-a="${a}">${a}</button>`).join('')}</div>`;
}
function bindAvatarPicker(root, cb) {
  $('#avs', root).onclick = (e) => { const b = e.target.closest('[data-a]'); if (!b) return; $$('#avs .opt', root).forEach((x) => x.classList.remove('on')); b.classList.add('on'); cb(b.dataset.a); sfx.tap(); };
}
function openNameSheet() {
  let av = S.me.avatar;
  const sh = sheet(`<h2>Adın ve simgen</h2><label class="field"><span>Adın (cemaatin seni böyle görür)</span><input id="nm" maxlength="24" value="${esc(S.me.name)}"></label>
    <div class="field"><span>Simgen</span>${avatarPicker(av)}</div><button class="btn block" id="ok">Kaydet</button>`);
  bindAvatarPicker(sh, (a) => (av = a));
  $('#ok', sh).onclick = async () => { const n = $('#nm', sh).value.trim(); if (!n) return; close(sh); await S.store.setDoc(`users/${S.uid}`, { name: n, avatar: av }); };
}
function citySelect(cur) {
  return `<select id="city">${CITIES.map(([n]) => `<option ${n === cur ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
}
function openCitySheet() {
  const sh = sheet(`<h2>Şehir</h2><p class="muted small">Namaz vakitleri Diyanet hesabına göre bu şehre göre gösterilir.</p>
    <label class="field"><span>İl</span>${citySelect(S.me.city || 'İstanbul')}</label>
    <button class="btn ghost block" id="geo">📍 Konumumu kullan</button><div style="height:10px"></div>
    <button class="btn block" id="ok">Kaydet</button>`);
  let coords = null;
  $('#geo', sh).onclick = () => {
    if (!navigator.geolocation) { toast('Bu cihaz konum vermiyor', '📍'); return; }
    $('#geo', sh).textContent = 'Konum alınıyor…';
    navigator.geolocation.getCurrentPosition((p) => {
      coords = { lat: +p.coords.latitude.toFixed(3), lng: +p.coords.longitude.toFixed(3) };
      let best = CITIES[0], bd = 1e9;
      for (const c of CITIES) { const d = (c[1] - coords.lat) ** 2 + (c[2] - coords.lng) ** 2; if (d < bd) { bd = d; best = c; } }
      $('#city', sh).value = best[0];
      $('#geo', sh).textContent = `📍 Konum alındı (${best[0]} yakını)`;
    }, () => { $('#geo', sh).textContent = '📍 Konum izni verilmedi'; }, { timeout: 8000 });
  };
  $('#ok', sh).onclick = async () => {
    const name = $('#city', sh).value;
    const c = coords || cityByName(name);
    close(sh);
    await S.store.setDoc(`users/${S.uid}`, { city: name, lat: c.lat, lng: c.lng });
    refreshInfo(); S.homeBuiltFor = null; schedule();
  };
}
function openGroupsSheet() {
  const gids = S.me.groups || [];
  const sh = sheet(`<h2>Gruplarım</h2><div class="settings">${gids.map((g) => `<div class="setrow"><span><b>${esc(S.groups[g]?.name || '…')}</b><br><span class="small muted">Kod: ${esc(S.groups[g]?.code || '')} · ${(S.groups[g]?.members || []).length} kişi</span></span><button class="del" data-leave="${esc(g)}" style="color:var(--rose);font-weight:700">Ayrıl</button></div>`).join('') || '<div class="setrow">Henüz grup yok</div>'}</div>
    <div style="height:14px"></div><button class="btn block" data-a="new">Yeni grup kur</button><div style="height:10px"></div><button class="btn ghost block" data-a="join">Koda katıl</button>`);
  sh.onclick = (e) => {
    const l = e.target.closest('[data-leave]');
    if (l) { close(sh); confirmSheet(`"${S.groups[l.dataset.leave]?.name}" grubundan ayrılmak istiyor musun?`, 'Ayrıl', () => leaveGroup(l.dataset.leave)); return; }
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; close(sh); a === 'new' ? openNewGroup() : openJoinGroup();
  };
}
function openInstallSheet() {
  const sh = sheet(`<h2>Telefonuna ekle</h2>
    ${S.installEvt ? '<button class="btn block gold" id="inst">Uygulamayı yükle</button><div style="height:14px"></div>' : ''}
    <h3>iPhone (Safari)</h3><p class="muted">Alttaki <b>Paylaş</b> düğmesine dokun, ardından <b>Ana Ekrana Ekle</b>'yi seç.</p>
    <h3>Android (Chrome)</h3><p class="muted">Sağ üstteki <b>⋮</b> menüsüne dokun, ardından <b>Ana ekrana ekle</b> ya da <b>Uygulamayı yükle</b>'yi seç.</p>
    <button class="btn ghost block" data-close>Tamam</button>`);
  const b = $('#inst', sh);
  if (b) b.onclick = async () => { S.installEvt.prompt(); await S.installEvt.userChoice; S.installEvt = null; close(sh); };
}

// ================= ROZET KONTROLÜ & KUTLAMALAR
function checkBadges(me) {
  const st = { ...(me.stats || {}) };
  st.bestStreak = Math.max(st.bestStreak || 0, streakOf(me));
  for (const b of BADGES) {
    if ((me.badges || {})[b.id] || S.unlocking.has(b.id)) continue;
    if ((b.val(st, me) || 0) >= b.goal) {
      S.unlocking.add(b.id);
      S.store.setDoc(`users/${S.uid}`, { badges: { [b.id]: Date.now() } });
      post(`${S.uid}_badge_${b.id}`, { type: 'badge', key: b.id });
      celebrate({ kind: 'badge', badge: b });
    }
  }
}

const cq = [];
let cOpen = false;
function celebrate(c) { cq.push(c); if (!cOpen) nextCelebration(); }
function nextCelebration() {
  const c = cq.shift();
  if (!c) { cOpen = false; return; }
  cOpen = true;
  const el = document.createElement('div');
  el.className = 'celebrate';
  el.setAttribute('role', 'dialog');
  let inner = '';
  if (c.kind === 'full') {
    const sk = streakOf(S.me);
    inner = `<div class="arches-big">${PRAYERS.map((_, i) => `<span style="animation-delay:${0.1 + i * 0.12}s"></span>`).join('')}</div>
      <h2>Maşallah!</h2><p>Bugün 5 vaktin tamamını kıldın. Allah kabul etsin.</p>
      <p><b>+${XP.fullDay} XP tam gün ödülü</b>${sk > 1 ? ` · 🔥 ${sk} günlük seri` : ''}</p>
      <button class="btn gold">Elhamdülillah</button>`;
    sfx.fullDay(); buzz([40, 60, 40, 60, 120]);
    setTimeout(() => confetti(), 150);
  } else if (c.kind === 'badge') {
    inner = `<div class="small" style="opacity:.8;animation:rise .6s backwards">Yeni rozet</div>
      <div class="big-medal">${medalSvg(160)}<span class="me">${c.badge.em}</span></div>
      <h2>${esc(c.badge.name)}</h2><p>${esc(c.badge.desc)}</p><button class="btn gold">Harika</button>`;
    sfx.badge(); buzz([30, 50, 80]);
    setTimeout(() => confetti({ n: 90 }), 200);
  } else if (c.kind === 'level') {
    inner = `<div class="small" style="opacity:.8">Seviye atladın</div>
      <div class="big-medal">${medalSvg(160)}<span class="me">${c.level.em}</span></div>
      <h2>${esc(c.level.name)}</h2><p>Emeklerin büyüyor. Böyle devam!</p><button class="btn gold">Yolculuğu gör</button>`;
    sfx.levelUp(); buzz([30, 50, 80]);
    setTimeout(() => confetti({ n: 110 }), 200);
    post(`${S.uid}_level_${c.level.xp}`, { type: 'level', name: c.level.name, em: c.level.em });
  }
  el.innerHTML = `<div class="rays"></div><div class="inner">${inner}</div>`;
  document.body.appendChild(el);
  const done = () => { el.remove(); if (c.kind === 'level' && !cq.length) setTimeout(() => openJourney(), 250); else setTimeout(nextCelebration, 250); };
  $('.btn', el).onclick = done;
  setTimeout(() => $('.btn', el)?.focus(), 400);
}

// ================= ORTAK ARAYÜZ PARÇALARI
function sheet(html) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  document.body.appendChild(wrap);
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-close]')) close(wrap); });
  const onKey = (e) => { if (e.key === 'Escape') close(wrap); };
  document.addEventListener('keydown', onKey);
  wrap._off = () => document.removeEventListener('keydown', onKey);
  return $('.sheet', wrap);
}
function close(sh) { const w = sh.closest ? sh.closest('.sheet-wrap') || sh : sh; w._off?.(); w.remove(); }
function confirmSheet(msg, okText, fn) {
  const sh = sheet(`<h2>${esc(msg)}</h2><div class="row2"><button class="btn ghost" data-close>Vazgeç</button><button class="btn" id="cok" style="background:var(--rose)">${esc(okText)}</button></div>`);
  $('#cok', sh).onclick = () => { close(sh); fn(); };
  return false;
}
let toastT;
function toast(msg, em = '✨') {
  $('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span class="te">${esc(em)}</span><span>${esc(msg)}</span>`;
  document.body.appendChild(el);
  clearTimeout(toastT);
  toastT = setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, 3200);
}

// ================= GİRİŞ & İLK KURULUM
const AUTH_ERR = {
  'auth/invalid-email': 'E-posta adresi geçersiz.',
  'auth/missing-password': 'Şifreni yaz.',
  'auth/weak-password': 'Şifre en az 6 karakter olmalı.',
  'auth/email-already-in-use': 'Bu e-posta ile zaten hesap var. Giriş yapmayı dene.',
  'auth/invalid-credential': 'E-posta ya da şifre hatalı.',
  'auth/wrong-password': 'E-posta ya da şifre hatalı.',
  'auth/user-not-found': 'Bu e-posta ile kayıtlı hesap yok.',
  'auth/too-many-requests': 'Çok fazla deneme yapıldı. Biraz sonra tekrar dene.',
  'auth/network-request-failed': 'İnternet bağlantısı yok gibi görünüyor.',
  'auth/unauthorized-domain': 'Bu site adresi Firebase\'de yetkilendirilmemiş (kurulum adımını kontrol et).',
};
function renderAuth() {
  nav.hidden = true;
  let mode = 'in';
  app.innerHTML = `<div class="auth">
    <div class="brand"><div class="medal" style="width:84px;height:84px;margin:0 auto 10px">${medalSvg(84)}<span class="me" style="font-size:2rem">🕌</span></div><h1>Saf</h1><p>Ailen ve dostlarınla birlikte, vaktinde.</p></div>
    <label class="field"><span>E-posta</span><input id="em" type="email" autocomplete="email" inputmode="email"></label>
    <label class="field"><span>Şifre</span><input id="pw" type="password" autocomplete="current-password"></label>
    <div class="err" id="err"></div>
    <button class="btn block" id="go">Giriş yap</button>
    <div style="height:10px"></div>
    <button class="btn ghost block" id="sw">Hesabım yok, kayıt ol</button>
    <div class="divider">ya da</div>
    <button class="btn ghost block" id="gg">Google ile devam et</button>
    <div style="height:14px"></div><button class="link" id="fp" style="display:block;margin:0 auto">Şifremi unuttum</button>
  </div>`;
  const err = $('#err');
  const fail = (e) => { err.textContent = AUTH_ERR[e?.code] || 'Bir sorun oldu: ' + (e?.code || e?.message || ''); $('#go').disabled = false; };
  $('#sw').onclick = () => {
    mode = mode === 'in' ? 'up' : 'in';
    $('#go').textContent = mode === 'in' ? 'Giriş yap' : 'Kayıt ol';
    $('#sw').textContent = mode === 'in' ? 'Hesabım yok, kayıt ol' : 'Zaten hesabım var, giriş yap';
    $('#pw').autocomplete = mode === 'in' ? 'current-password' : 'new-password';
    err.textContent = '';
  };
  $('#go').onclick = async () => {
    err.textContent = ''; $('#go').disabled = true;
    const e = $('#em').value.trim(), p = $('#pw').value;
    try { mode === 'in' ? await S.store.signIn(e, p) : await S.store.signUp(e, p); } catch (x) { fail(x); }
  };
  $('#pw').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#go').click(); });
  $('#gg').onclick = async () => { err.textContent = ''; try { await S.store.signInGoogle(); } catch (x) { fail(x); } };
  $('#fp').onclick = async () => {
    const e = $('#em').value.trim();
    if (!e) { err.textContent = 'Önce e-posta adresini yaz.'; $('#em').focus(); return; }
    try { await S.store.resetPw(e); err.style.color = 'var(--z6)'; err.textContent = 'Şifre sıfırlama bağlantısı e-postana gönderildi.'; } catch (x) { fail(x); }
  };
}

function renderOnboarding() {
  nav.hidden = true;
  let av = AVATARS[0];
  const tasks = new Set(STD_TASKS);
  app.innerHTML = `<div class="auth">
    <div class="brand"><h1>Hoş geldin</h1><p>Seni cemaatine tanıtalım.</p></div>
    <label class="field"><span>Adın</span><input id="nm" maxlength="24" placeholder="Örn. Ahmet, Annem, Zeynep abla" autocomplete="given-name"></label>
    <div class="field"><span>Simgeni seç</span>${avatarPicker(av)}</div>
    <label class="field"><span>Şehrin (namaz vakitleri için)</span>${citySelect('İstanbul')}</label>
    <div class="field"><span>Yan görevler</span><div class="opts" id="topts">${Object.entries(TASKS).map(([k, t]) => `<button class="opt ${tasks.has(k) ? 'on' : ''}" data-k="${k}">${t.em} ${t.name}</button>`).join('')}</div>
      <p class="small muted" style="margin:8px 0 0">Koşu, su içmek gibi kendi görevlerini sonra Bugün ekranından ekleyebilirsin.</p></div>
    <div class="err" id="err"></div>
    <button class="btn block" id="go">Başlayalım</button>
  </div>`;
  bindAvatarPicker(app, (a) => (av = a));
  $('#topts').onclick = (e) => { const b = e.target.closest('.opt'); if (!b) return; b.classList.toggle('on'); sfx.tap(); };
  $('#go').onclick = async () => {
    const name = $('#nm').value.trim();
    if (!name) { $('#err').textContent = 'Adını yaz, cemaatin seni tanısın.'; $('#nm').focus(); return; }
    $('#go').disabled = true;
    unlockAudio();
    const city = $('#city').value;
    const c = cityByName(city);
    const doc = {
      name, avatar: av, city, lat: c.lat, lng: c.lng,
      tasks: $$('#topts .opt.on').map((b) => b.dataset.k), tasksV: 2,
      xp: 0, stats: {}, fullDates: {}, badges: {}, groups: [], sound: true, createdAt: Date.now(),
    };
    if (S.store.mode === 'demo') await seedDemo(S.store, S.uid, doc, prayerDayInfo(c));
    else await S.store.setDoc(`users/${S.uid}`, doc, false);
    sfx.prayer();
  };
}

boot();
