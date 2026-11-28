// Bildirim planlayıcı: bir kullanıcının bildirim kaydına ve şu ana bakarak hangi bildirimlerin gideceğine karar verir.
// Ağ ve veritabanı işi yapmaz; gereken verileri "io" üzerinden ister. Böylece sahte verilerle test edilebilir.
import { PRAYERS, localDayInfo, ymd, parseYmd, addDays, hhmm } from '../js/prayer.js';
import { TASKS, BADGES, NOTIF_DEFAULTS, NOTIF_QUIET, NOTIF_DAILY_MAX } from '../js/data.js';

const MIN = 60000;
const at = (date, h, m = 0) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), h, m);
const within = (now, a, b) => now >= a && now < b;

export function inQuiet(now, q) {
  const h = now.getHours();
  if (q.from === q.to) return false;
  return q.from > q.to ? h >= q.from || h < q.to : h >= q.from && h < q.to;
}

function streakBefore(fullDates = {}, day) {
  let d = addDays(parseYmd(day), -1), n = 0;
  while (fullDates[ymd(d)]) { n++; d = addDays(d, -1); }
  return n;
}

function taskList(u) {
  return (u.tasks || []).map((k) => {
    if (TASKS[k]) {
      const pr = u.taskPrefs?.[k] || {};
      return { k, em: TASKS[k].em, name: TASKS[k].name, unit: pr.unit ?? TASKS[k].unit, goal: pr.goal || 0 };
    }
    const c = u.customTasks?.[k];
    return c && !c.archived ? { k, em: c.em || '⭐', name: c.name, unit: c.unit || '', goal: c.goal || 0 } : null;
  }).filter(Boolean);
}

/**
 * @param uid kullanıcı
 * @param P push/{uid} belgesi
 * @param now şimdiki zaman (Date, TZ=Europe/Istanbul)
 * @param io { day(), user(), inboxSince(ms), feedSince(gid, ms), eventsOn(gid, day), days(ids[]), nameOf(uid) }
 * @returns { notes: [{key, title, body, tag}], update: {...} }
 */
export async function planFor(uid, P, now, io) {
  const prefs = { ...NOTIF_DEFAULTS, ...(P.prefs || {}) };
  const quiet = { ...NOTIF_QUIET, ...(P.quiet || {}) };
  const loc = { lat: P.lat ?? 41.01, lng: P.lng ?? 28.98 };
  const info = localDayInfo(loc, now);
  const t = info.times, day = info.day, date = info.date;
  const sent = P.sent?.day === day ? { ...(P.sent.k || {}) } : {};
  const hinted = { ...(P.hinted || {}) };
  const quietNow = inQuiet(now, quiet);
  const notes = [];
  const update = {};
  const add = (key, title, body, force = false) => {
    if (sent[key] || notes.some((n) => n.key === key)) return;
    if (quietNow && !force) return;
    notes.push({ key, title, body, tag: key.split(':')[0] });
  };

  // 1) Vakit çıkmadan uyarı (sadece işaretlenmemişse). Yatsı: akşam 21:30'dan önce değil, yatmadan önce.
  if (prefs.vakit) {
    for (const p of PRAYERS) {
      const key = `vakit:${p.key}`;
      if (sent[key]) continue;
      const start = t[p.start], end = t[p.end];
      let from, to;
      if (p.key === 'yatsi') {
        from = new Date(Math.max(+start + 30 * MIN, +at(date, 21, 30)));
        to = new Date(+from + 45 * MIN);
      } else {
        from = new Date(Math.max(+start, +end - 50 * MIN));
        to = new Date(+end - 12 * MIN);
      }
      if (!within(now, from, to)) continue;
      const d = await io.day();
      if (d.p?.[p.key]) continue;
      const left = Math.round((end - now) / MIN);
      const body = p.key === 'yatsi' ? 'Yatsı namazını kıldın mı? Yatmadan önce kılmayı unutma 🌙'
        : p.key === 'sabah' ? `Sabah namazını kıldın mı? Güneşin doğmasına ${left} dk kaldı.`
        : `Kıldın mı? Vaktin çıkmasına ${left} dk kaldı.`;
      add(key, `🕌 ${p.name} namazı`, body, p.key === 'sabah');
    }
  }

  // 2) Vakit girdi
  if (prefs.girdi) {
    for (const p of PRAYERS) {
      const start = t[p.start];
      if (!within(now, start, new Date(+start + 25 * MIN))) continue;
      add(`girdi:${p.key}`, `🌅 ${p.name} vakti girdi`, `${p.name} vakti ${hhmm(start)} itibarıyla girdi. Haydi namaza 🕌`);
    }
  }

  // 3) Seri tehlikede (21:00-22:30)
  if (prefs.seri && within(now, at(date, 21), at(date, 22, 30)) && !sent.seri) {
    const d = await io.day();
    const count = Object.keys(d.p || {}).length;
    if (count < 5) {
      const u = await io.user();
      const streak = streakBefore(u.fullDates, day);
      if (streak >= 2) add('seri', `🔥 ${streak} günlük serin tehlikede!`, `Bugün ${5 - count} vakit kaldı. Serini devam ettirmek için hepsini işaretle.`);
    }
  }

  // 4) Akşam yan görev özeti (21:00-21:45)
  if (prefs.gorev && within(now, at(date, 21), at(date, 21, 45)) && !sent.gorev) {
    const u = await io.user();
    const d = await io.day();
    const pend = taskList(u).filter((c) => !d.t?.[c.k] || (c.unit && c.goal && (d.a?.[c.k] || 0) < c.goal)).map((c) => {
      const n = d.a?.[c.k] || 0;
      if (c.unit && c.goal) return `${c.em} ${c.name} ${n ? `${n}/${c.goal}` : c.goal} ${c.unit}`;
      return `${c.em} ${c.name}`;
    });
    if (pend.length) add('gorev', '📋 Bugünün yan görevleri', `${pend.slice(0, 2).join(', ')}${pend.length > 2 ? ` ve ${pend.length - 2} görev daha` : ''} seni bekliyor.`);
  }

  // 5) Aile hatırlatmaları (Hatırlat düğmesiyle gelen mesajlar). Günlük sınıra dahil değil.
  if (prefs.nudge) {
    const since = Math.max(P.lastInbox || 0, +now - 30 * MIN);
    const msgs = (await io.inboxSince(since)).filter((m) => !m.read && m.from !== uid);
    if (msgs.length) {
      update.lastInbox = Math.max(...msgs.map((m) => m.at));
      if (!quietNow) for (const m of msgs.slice(0, 3)) notes.push({ key: `nudge:${m.id}`, title: `🔔 ${await io.nameOf(m.from)}`, body: String(m.msg || ''), tag: `nudge-${m.id}`, nudge: true });
    }
  }

  // 6) Cemaat haberleri: biri tam gün yaptığında
  if (prefs.cemaat && (P.groups || []).length) {
    const lastFeed = { ...(P.lastFeed || {}) };
    let moved = false;
    for (const gid of P.groups) {
      const since = Math.max(lastFeed[gid] || 0, +now - 40 * MIN);
      const items = await io.feedSince(gid, since);
      if (!items.length) continue;
      lastFeed[gid] = Math.max(...items.map((f) => f.at));
      moved = true;
      for (const f of items.filter((x) => x.type === 'full' && x.uid !== uid)) {
        const name = await io.nameOf(f.uid);
        add(`cem:${f.uid}`, '🤲 Cemaatinden haber', `${name} bugün 5 vaktin tamamını kıldı. "Kabul olsun" de!`);
      }
    }
    if (moved) update.lastFeed = lastFeed;
  }

  // 7) Etkinlik hatırlatması: saatliyse 1 saat önce, saatsizse sabah 09:00
  if (prefs.etkinlik && (P.groups || []).length && within(now, at(date, 8), at(date, 23))) {
    for (const gid of P.groups) {
      for (const ev of await io.eventsOn(gid, ymd(now))) {
        const key = `ev:${ev.id}`;
        if (ev.time) {
          const [h, m] = ev.time.split(':').map(Number);
          const evAt = at(now, h, m);
          if (within(now, new Date(+evAt - 75 * MIN), new Date(+evAt - 30 * MIN))) add(key, `📅 ${ev.title}`, `${ev.time}'de başlıyor${ev.note ? ` · ${ev.note}` : ''}.`);
        } else if (within(now, at(now, 9), at(now, 9, 50))) add(key, `📅 Bugün: ${ev.title}`, ev.note || 'Takvimindeki etkinliği unutma.');
      }
    }
  }

  // 8) Rozete az kaldı (19:30-20:30, her rozet için bir kez)
  if (prefs.rozet && within(now, at(date, 19, 30), at(date, 20, 30)) && !sent.rozet) {
    const u = await io.user();
    const st = { ...(u.stats || {}) };
    const b = BADGES.find((x) => !(u.badges || {})[x.id] && !hinted[x.id] && x.goal > 1 && x.goal - (x.val(st, u) || 0) === 1);
    if (b) {
      add('rozet', `🏅 "${b.name}" rozetine 1 adım kaldı`, b.desc);
      if (notes.some((n) => n.key === 'rozet')) { hinted[b.id] = true; update.hinted = hinted; }
    }
  }

  // 9) Haftalık özet (pazar 20:00-21:00)
  if (prefs.hafta && now.getDay() === 0 && within(now, at(now, 20), at(now, 21)) && !sent.hafta) {
    const ids = Array.from({ length: 7 }, (_, i) => ymd(addDays(parseYmd(day), -i)));
    const ds = await io.days(ids);
    const vakit = ds.reduce((a, d) => a + Object.keys(d.p || {}).length, 0);
    const full = ds.filter((d) => d.full).length;
    const kuran = ds.reduce((a, d) => a + (d.a?.kuran || 0), 0);
    add('hafta', '📊 Haftalık özetin', `Bu hafta ${vakit}/35 vakit kıldın, ${full} tam gün${kuran ? `, ${kuran} sayfa Kuran` : ''}. Allah kabul etsin 🤲`);
  }

  // 10) Cuma (09:30-10:30)
  if (prefs.cuma && now.getDay() === 5 && within(now, at(now, 9, 30), at(now, 10, 30))) {
    add('cuma', '🕋 Hayırlı cumalar', 'Kehf suresini okumayı ve cuma namazını unutma.');
  }

  // Günlük sınır (aile hatırlatmaları hariç)
  const used = Object.keys(sent).filter((k) => !k.startsWith('nudge:')).length;
  let room = Math.max(0, NOTIF_DAILY_MAX - used);
  const out = notes.filter((n) => n.nudge || room-- > 0);
  if (out.length) {
    for (const n of out) sent[n.key] = +now;
    update.sent = { day, k: sent };
  }
  return { notes: out, update };
}
