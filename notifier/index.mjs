// Saf bildirim nöbetçisi. GitHub Actions'ta 10 dakikada bir çalışır (.github/workflows/bildirimler.yml).
// push/{uid} kayıtlarını okur, kime ne gideceğine plan.mjs karar verir, Firebase Cloud Messaging ile gönderir.
// Ortam değişkenleri:
//   FIREBASE_SERVICE_ACCOUNT  Firebase hizmet hesabı anahtarı (JSON). GitHub Secrets'ta durur, asla depoya yazılmaz.
//   DRY_RUN=1                 Gönderme ve yazma yapma, sadece ne yapılacağını yazdır.
//   NOW                       Test için zamanı değiştir (örn. 2026-11-28T15:00:00+03:00).
//   TZ=Europe/Istanbul        Namaz vakitleri Türkiye saatine göre hesaplanır.
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { planFor } from './plan.mjs';
import { localDayInfo } from '../js/prayer.js';

const APP_URL = process.env.APP_URL || 'https://mermerov-27.github.io/saf/';
const DRY = process.env.DRY_RUN === '1' || process.env.DRY_RUN === 'true';
const now = process.env.NOW ? new Date(process.env.NOW) : new Date();

let sa = null;
try { sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || 'null'); } catch { sa = null; }
if (!sa) {
  // Anahtar henüz eklenmediyse hata vermeden çık (her 10 dakikada bir hata e-postası gelmesin).
  console.log('FIREBASE_SERVICE_ACCOUNT tanımlı değil; bildirim gönderilmedi.');
  process.exit(0);
}
initializeApp({ credential: cert(sa) });
const db = getFirestore();
const fcm = getMessaging();

// Aynı turda birden çok kullanıcının istediği sorguları bir kez yap (okuma tasarrufu).
const names = new Map();
const feeds = new Map();
const events = new Map();
async function nameOf(uid) {
  if (!names.has(uid)) names.set(uid, db.doc(`users/${uid}`).get().then((s) => s.get('name') || 'Biri').catch(() => 'Biri'));
  return names.get(uid);
}
function feedSince(gid, since) {
  if (!feeds.has(gid)) {
    feeds.set(gid, db.collection(`groups/${gid}/feed`).where('at', '>', +now - 40 * 60000).orderBy('at').limit(30).get()
      .then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() }))).catch(() => []));
  }
  return feeds.get(gid).then((l) => l.filter((f) => f.at > since));
}
function eventsOn(gid, day) {
  const k = `${gid}:${day}`;
  if (!events.has(k)) {
    events.set(k, db.collection(`groups/${gid}/events`).where('date', '==', day).get()
      .then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() }))).catch(() => []));
  }
  return events.get(k);
}

let total = 0, users = 0;
const snap = await db.collection('push').get();
for (const doc of snap.docs) {
  const uid = doc.id, P = doc.data();
  const devices = Object.entries(P.devices || {}).filter(([, d]) => d?.t);
  if (!devices.length) continue;
  users++;
  try {
    let dayDoc, userDoc;
    const io = {
      day: async () => (dayDoc ??= (await db.doc(`users/${uid}/days/${io.dayId}`).get()).data() || {}),
      user: async () => (userDoc ??= (await db.doc(`users/${uid}`).get()).data() || {}),
      inboxSince: async (since) => (await db.collection(`users/${uid}/inbox`).where('at', '>', since).orderBy('at').limit(10).get()).docs.map((d) => ({ id: d.id, ...d.data() })),
      feedSince, eventsOn, nameOf,
      days: async (ids) => (await db.getAll(...ids.map((id) => db.doc(`users/${uid}/days/${id}`)))).map((s) => s.data() || {}),
    };
    // planFor namaz gününü hesaplar; günlük belge kimliği için aynısını önceden belirle
    io.dayId = localDayInfo({ lat: P.lat ?? 41.01, lng: P.lng ?? 28.98 }, now).day;

    const { notes, update } = await planFor(uid, P, now, io);
    const dead = new Set();
    for (const n of notes) {
      total++;
      console.log(`${uid.slice(0, 6)}… ${n.key}: ${n.title} | ${n.body}`);
      if (DRY) continue;
      for (const [id, d] of devices) {
        if (dead.has(id)) continue;
        try {
          await fcm.send({
            token: d.t,
            data: { title: n.title, body: n.body, tag: n.tag, url: APP_URL },
            webpush: { headers: { Urgency: 'high', TTL: '3600' }, fcmOptions: { link: APP_URL } },
          });
        } catch (e) {
          const code = e?.errorInfo?.code || e?.code || '';
          console.warn(`  gönderilemedi (${id}): ${code}`);
          if (code.includes('registration-token-not-registered') || code.includes('invalid-registration-token') || code.includes('invalid-argument')) dead.add(id);
        }
      }
    }
    for (const id of dead) update[`devices.${id}`] = FieldValue.delete();
    if (Object.keys(update).length && !DRY) await doc.ref.update(update);
  } catch (e) {
    console.error(`${uid.slice(0, 6)}… hata: ${e.message}`);
  }
}
console.log(`${now.toISOString()} · ${users} kullanıcı · ${total} bildirim${DRY ? ' (deneme, gönderilmedi)' : ''}`);
