// Demo modu: örnek aile/arkadaş verisi ve "canlı" hissi veren küçük olaylar.
import { PRAYERS, prayerWindow, currentPrayerIndex, timesFor, ymd, parseYmd, addDays } from './prayer.js';
import { BADGES, XP } from './data.js';

const PEOPLE = [
  { id: 'demo-anne', name: 'Annem', avatar: '🌸', rate: 1, streak: 12, xp: 860, tasks: ['kuran', 'zikir'], groups: ['g-aile'] },
  { id: 'demo-baba', name: 'Babam', avatar: '🌳', rate: 1, streak: 26, xp: 1720, tasks: ['kuran', 'spor'], groups: ['g-aile'] },
  { id: 'demo-zeynep', name: 'Zeynep', avatar: '🌙', rate: 0.7, streak: 3, xp: 310, tasks: ['kitap'], groups: ['g-aile', 'g-arkadas'] },
  { id: 'demo-emre', name: 'Emre', avatar: '🦅', rate: 0.6, streak: 0, xp: 150, tasks: ['spor'], groups: ['g-arkadas'] },
  { id: 'demo-selin', name: 'Selin', avatar: '🌻', rate: 0.85, streak: 5, xp: 420, tasks: ['kitap', 'su'], groups: ['g-arkadas'] },
];

const rnd = (a, b) => a + Math.random() * (b - a);

export async function seedDemo(store, uid, me, info) {
  const loc = { lat: me.lat, lng: me.lng };
  const todayD = parseYmd(info.day);
  const now = new Date();
  const feeds = { 'g-aile': [], 'g-arkadas': [] };
  const push = (groups, id, item) => groups.forEach((g) => feeds[g].push([id, item]));

  // --- benim geçmiş 9 günüm (takvim ve seri dolu görünsün)
  const stats = { prayers: 0, onTime: 0, sabahOnTime: 0, fullDays: 0 };
  let xp = 0;
  const fullDates = {};
  for (let i = 9; i >= 1; i--) {
    const dd = addDays(todayD, -i);
    const d = ymd(dd);
    const t = timesFor(dd, loc);
    const p = {};
    PRAYERS.forEach((pr, k) => {
      const full = i <= 4;
      if (!full && Math.random() < 0.35) return;
      const kaza = !full && pr.key === 'sabah' && Math.random() < 0.5;
      const w = prayerWindow(pr, { ...t, imsakNext: addDays(t.imsak, 1) });
      p[pr.key] = { s: kaza ? 'k' : 'v', t: (kaza ? w.end.getTime() + 3600e3 : w.start.getTime() + rnd(5, 25) * 60e3) };
      stats.prayers++; if (!kaza) stats.onTime++; if (!kaza && pr.key === 'sabah') stats.sabahOnTime++;
      xp += kaza ? XP.kaza : XP.onTime;
      void k;
    });
    const count = Object.keys(p).length;
    const full = count === 5;
    if (full) { fullDates[d] = true; stats.fullDays++; xp += XP.fullDay; }
    const tdone = {};
    for (const k of me.tasks) if (Math.random() < 0.55) { tdone[k] = true; stats[k] = (stats[k] || 0) + 1; xp += XP.task; }
    await store.setDoc(`users/${uid}/days/${d}`, { date: d, p, t: tdone, count, full }, false);
  }
  stats.bestStreak = 4;

  // --- diğer kişiler
  for (const pp of PEOPLE) {
    const fd = {};
    for (let i = 1; i <= pp.streak; i++) fd[ymd(addDays(todayD, -i))] = true;
    const p = {};
    PRAYERS.forEach((pr) => {
      const w = prayerWindow(pr, info.times);
      if (now < w.start) return;
      if (Math.random() > pp.rate) return;
      const endT = Math.min(w.end.getTime(), now.getTime());
      const at = w.start.getTime() + (endT - w.start.getTime()) * rnd(0.05, 0.5);
      p[pr.key] = { s: 'v', t: at };
      const reacts = {};
      PEOPLE.filter((o) => o.id !== pp.id && Math.random() < 0.4).forEach((o) => (reacts[o.id] = true));
      push(pp.groups, `${pp.id}_${info.day}_${pr.key}`, { uid: pp.id, at, type: 'prayer', key: pr.key, s: 'v', day: info.day, r: reacts });
    });
    const t = {};
    for (const k of pp.tasks) if (Math.random() < 0.6) {
      t[k] = true;
      push(pp.groups, `${pp.id}_${info.day}_t_${k}`, { uid: pp.id, at: now.getTime() - rnd(10, 200) * 60e3, type: 'task', key: k, day: info.day });
    }
    const count = Object.keys(p).length;
    await store.setDoc(`users/${pp.id}/days/${info.day}`, { date: info.day, p, t, count, full: count === 5 }, false);
    await store.setDoc(`users/${pp.id}`, {
      name: pp.name, avatar: pp.avatar, xp: pp.xp, fullDates: fd, groups: pp.groups, tasks: pp.tasks,
      stats: { prayers: Math.round(pp.xp / 9), onTime: Math.round(pp.xp / 10), bestStreak: pp.streak }, badges: {},
    }, false);
  }
  push(['g-aile'], 'demo-baba_badge_seri7', { uid: 'demo-baba', at: now.getTime() - 26 * 3600e3, type: 'badge', key: 'seri7', r: { 'demo-anne': true } });

  // --- gruplar
  await store.setDoc('groups/g-aile', { name: 'Ailem', code: 'AILE42', owner: 'demo-baba', members: [uid, 'demo-anne', 'demo-baba', 'demo-zeynep'], at: Date.now() }, false);
  await store.setDoc('groups/g-arkadas', { name: 'Arkadaşlar', code: 'DOST77', owner: 'demo-emre', members: [uid, 'demo-emre', 'demo-selin', 'demo-zeynep'], at: Date.now() }, false);

  // --- etkinlikler
  const dow = todayD.getDay();
  const friday = addDays(todayD, (5 - dow + 7) % 7);
  const sunday = addDays(todayD, (7 - dow) % 7 || 7);
  const evs = [
    ['g-aile', { title: 'Cuma akşamı aile sohbeti', date: ymd(friday), time: '21:00', em: '💬', note: 'Babamlarda', by: 'demo-baba' }],
    ['g-aile', { title: 'Aile hatmi: cüzleri paylaşalım', date: ymd(addDays(todayD, 3)), time: '', em: '📖', note: 'Herkes bir cüz alsın', by: 'demo-anne' }],
    ['g-arkadas', { title: 'Cemaatle sabah namazı + kahvaltı', date: ymd(sunday), time: '', em: '🕌', note: 'Mahalle camisinde buluşalım', by: 'demo-emre' }],
    ['g-arkadas', { title: 'Halı saha', date: ymd(addDays(todayD, 6)), time: '21:30', em: '🏃', note: '', by: 'demo-selin' }],
  ];
  for (const [g, e] of evs) await store.addDoc(`groups/${g}/events`, { ...e, at: Date.now() });

  for (const g in feeds) for (const [id, item] of feeds[g]) await store.setDoc(`groups/${g}/feed/${id}`, item, false);

  // --- en son ben (bu yazım uygulamayı başlatır)
  const meDoc = { ...me, xp, stats, fullDates, groups: ['g-aile', 'g-arkadas'], badges: {} };
  for (const b of BADGES) if ((b.val(stats, meDoc) || 0) >= b.goal) meDoc.badges[b.id] = Date.now() - 86400e3;
  await store.setDoc(`users/${uid}`, meDoc, false);
}

let started = false;
export function startDemoLife(store, getInfo, uid) {
  if (started) return;
  started = true;
  // 1) Zeynep şu anki vakti kılar
  setTimeout(async () => {
    const info = getInfo();
    const cur = currentPrayerIndex(info.times);
    if (cur < 0) return;
    const pr = PRAYERS[cur];
    const d = (await store.getDoc(`users/demo-zeynep/days/${info.day}`)) || {};
    if ((d.p || {})[pr.key]) return;
    const at = Date.now();
    const count = Object.keys(d.p || {}).length + 1;
    await store.setDoc(`users/demo-zeynep/days/${info.day}`, { date: info.day, p: { [pr.key]: { s: 'v', t: at } }, count, full: count === 5 });
    for (const g of ['g-aile', 'g-arkadas']) await store.setDoc(`groups/${g}/feed/demo-zeynep_${info.day}_${pr.key}`, { uid: 'demo-zeynep', at, type: 'prayer', key: pr.key, s: 'v', day: info.day }, false);
  }, 20000);
  // 2) Annem hatırlatma gönderir (vakti kılmadıysan)
  setTimeout(async () => {
    const info = getInfo();
    const cur = currentPrayerIndex(info.times);
    if (cur < 0) return;
    const d = (await store.getDoc(`users/${uid}/days/${info.day}`)) || {};
    if ((d.p || {})[PRAYERS[cur].key]) return;
    await store.addDoc(`users/${uid}/inbox`, { from: 'demo-anne', msg: 'Namaz vakti geldi, hadi! 🕌', at: Date.now(), read: false });
  }, 45000);
  // 3) Babam son paylaşımına "Kabul olsun" der
  setInterval(async () => {
    const list = await store.queryCol('groups/g-aile/feed', { where: [['uid', '==', uid]], orderBy: ['at', 'desc'], limit: 1 });
    const f = list[0];
    if (!f || (f.r || {})['demo-baba'] || Date.now() - f.at < 8000) return;
    await store.setDoc(`groups/g-aile/feed/${f.id}`, { r: { 'demo-baba': true } });
  }, 12000);
}
