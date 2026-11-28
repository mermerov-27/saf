// Namaz vakitleri: önce cihazda hesaplanır (Diyanet açıları + temkin), sonra
// internet varsa aladhan.com (method 13 = Diyanet) ile düzeltilip önbelleğe alınır.

export const PRAYERS = [
  { key: 'sabah', name: 'Sabah', ar: 'الفجر', start: 'imsak', end: 'gunes' },
  { key: 'ogle', name: 'Öğle', ar: 'الظهر', start: 'ogle', end: 'ikindi' },
  { key: 'ikindi', name: 'İkindi', ar: 'العصر', start: 'ikindi', end: 'aksam' },
  { key: 'aksam', name: 'Akşam', ar: 'المغرب', start: 'aksam', end: 'yatsi' },
  { key: 'yatsi', name: 'Yatsı', ar: 'العشاء', start: 'yatsi', end: 'imsakNext' },
];

export const CITIES = [
  ['Adana',37.00,35.32],['Adıyaman',37.76,38.28],['Afyonkarahisar',38.76,30.54],['Ağrı',39.72,43.05],
  ['Aksaray',38.37,34.03],['Amasya',40.65,35.83],['Ankara',39.93,32.86],['Antalya',36.89,30.71],
  ['Ardahan',41.11,42.70],['Artvin',41.18,41.82],['Aydın',37.85,27.84],['Balıkesir',39.65,27.88],
  ['Bartın',41.63,32.34],['Batman',37.89,41.13],['Bayburt',40.26,40.23],['Bilecik',40.14,29.98],
  ['Bingöl',38.88,40.50],['Bitlis',38.40,42.11],['Bolu',40.74,31.61],['Burdur',37.72,30.29],
  ['Bursa',40.19,29.06],['Çanakkale',40.15,26.41],['Çankırı',40.60,33.62],['Çorum',40.55,34.95],
  ['Denizli',37.78,29.09],['Diyarbakır',37.91,40.24],['Düzce',40.84,31.16],['Edirne',41.68,26.56],
  ['Elazığ',38.68,39.22],['Erzincan',39.75,39.49],['Erzurum',39.90,41.27],['Eskişehir',39.78,30.52],
  ['Gaziantep',37.07,37.38],['Giresun',40.91,38.39],['Gümüşhane',40.46,39.48],['Hakkari',37.58,43.74],
  ['Hatay',36.20,36.16],['Iğdır',39.92,44.04],['Isparta',37.76,30.55],['İstanbul',41.01,28.98],
  ['İzmir',38.42,27.14],['Kahramanmaraş',37.58,36.94],['Karabük',41.20,32.62],['Karaman',37.18,33.22],
  ['Kars',40.60,43.10],['Kastamonu',41.38,33.78],['Kayseri',38.73,35.49],['Kilis',36.72,37.12],
  ['Kırıkkale',39.85,33.51],['Kırklareli',41.73,27.22],['Kırşehir',39.15,34.16],['Kocaeli',40.77,29.92],
  ['Konya',37.87,32.48],['Kütahya',39.42,29.98],['Malatya',38.35,38.31],['Manisa',38.61,27.43],
  ['Mardin',37.31,40.74],['Mersin',36.81,34.64],['Muğla',37.22,28.36],['Muş',38.75,41.51],
  ['Nevşehir',38.62,34.71],['Niğde',37.97,34.68],['Ordu',40.98,37.88],['Osmaniye',37.07,36.25],
  ['Rize',41.03,40.52],['Sakarya',40.78,30.40],['Samsun',41.29,36.33],['Siirt',37.93,41.94],
  ['Sinop',42.03,35.15],['Sivas',39.75,37.02],['Şanlıurfa',37.17,38.79],['Şırnak',37.52,42.46],
  ['Tekirdağ',40.98,27.51],['Tokat',40.31,36.55],['Trabzon',41.00,39.72],['Tunceli',39.11,39.55],
  ['Uşak',38.68,29.41],['Van',38.49,43.38],['Yalova',40.66,29.27],['Yozgat',39.82,34.81],
  ['Zonguldak',41.45,31.79],
];

export function cityByName(n) {
  const c = CITIES.find((x) => x[0] === n);
  return c ? { name: c[0], lat: c[1], lng: c[2] } : null;
}

// ---- yardımcılar
const d2r = (d) => (d * Math.PI) / 180;
const r2d = (r) => (r * 180) / Math.PI;
const sin = (d) => Math.sin(d2r(d));
const cos = (d) => Math.cos(d2r(d));
const tan = (d) => Math.tan(d2r(d));
const asin = (x) => r2d(Math.asin(x));
const acos = (x) => r2d(Math.acos(Math.max(-1, Math.min(1, x))));
const atan2 = (y, x) => r2d(Math.atan2(y, x));
const acot = (x) => r2d(Math.atan(1 / x));
const fix = (a, b) => { a = a - b * Math.floor(a / b); return a < 0 ? a + b : a; };

function julian(y, m, d) {
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}
function sunPos(jd) {
  const D = jd - 2451545.0;
  const g = fix(357.529 + 0.98560028 * D, 360);
  const q = fix(280.459 + 0.98564736 * D, 360);
  const L = fix(q + 1.915 * sin(g) + 0.02 * sin(2 * g), 360);
  const e = 23.439 - 0.00000036 * D;
  const RA = atan2(cos(e) * sin(L), cos(L)) / 15;
  return { decl: asin(sin(e) * sin(L)), eqt: q / 15 - fix(RA, 24) };
}

function computeLocal(date, lat, lng, tz) {
  const jDate = julian(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lng / (15 * 24);
  const midDay = (t) => fix(12 - sunPos(jDate + t).eqt, 24);
  const angleTime = (angle, t, ccw) => {
    const decl = sunPos(jDate + t).decl;
    const noon = midDay(t);
    const v = (1 / 15) * acos((-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat)));
    return noon + (ccw ? -v : v);
  };
  const asrTime = (factor, t) => {
    const decl = sunPos(jDate + t).decl;
    const angle = -acot(factor + tan(Math.abs(lat - decl)));
    return angleTime(angle, t);
  };
  let t = { imsak: 5, gunes: 6, ogle: 12, ikindi: 13, aksam: 18, yatsi: 18 };
  for (let i = 0; i < 2; i++) {
    const p = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v / 24]));
    t = {
      imsak: angleTime(18, p.imsak, true),
      gunes: angleTime(0.833, p.gunes, true),
      ogle: midDay(p.ogle),
      ikindi: asrTime(1, p.ikindi),
      aksam: angleTime(0.833, p.aksam),
      yatsi: angleTime(17, p.yatsi),
    };
  }
  // Diyanet temkin (dakika)
  const temkin = { imsak: 0, gunes: -7, ogle: 5, ikindi: 4, aksam: 7, yatsi: 0 };
  const out = {};
  for (const k in t) {
    const h = t[k] + tz - lng / 15 + temkin[k] / 60;
    const ms = Math.round(h * 3600000);
    const base = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    // tz'yi cihazın saat dilimine çevir: base yerel gece yarısı; h = şehir saatine göre
    const deviceTz = -base.getTimezoneOffset() / 60;
    out[k] = new Date(base.getTime() + ms - (tz - deviceTz) * 3600000);
  }
  return out;
}

export const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

function cacheKey(lat, lng, day) { return `pt:${lat.toFixed(2)},${lng.toFixed(2)}:${day}`; }

function readCache(lat, lng, day) {
  try {
    const v = localStorage.getItem(cacheKey(lat, lng, day));
    if (!v) return null;
    const o = JSON.parse(v);
    for (const k in o) o[k] = new Date(o[k]);
    return o;
  } catch { return null; }
}

const pending = new Set();
async function refine(date, lat, lng, onUpdate) {
  const day = ymd(date);
  const key = cacheKey(lat, lng, day);
  if (pending.has(key)) return;
  pending.add(key);
  try {
    const dd = `${String(date.getDate()).padStart(2, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${date.getFullYear()}`;
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), 5000);
    const r = await fetch(`https://api.aladhan.com/v1/timings/${dd}?latitude=${lat}&longitude=${lng}&method=13`, { signal: ctl.signal });
    clearTimeout(to);
    if (!r.ok) return;
    const j = await r.json();
    const tm = j?.data?.timings;
    if (!tm) return;
    const map = { imsak: 'Fajr', gunes: 'Sunrise', ogle: 'Dhuhr', ikindi: 'Asr', aksam: 'Maghrib', yatsi: 'Isha' };
    const out = {};
    for (const k in map) {
      const [h, m] = String(tm[map[k]]).slice(0, 5).split(':').map(Number);
      if (Number.isNaN(h)) return;
      out[k] = new Date(date.getFullYear(), date.getMonth(), date.getDate(), h, m).toISOString();
    }
    localStorage.setItem(key, JSON.stringify(out));
    onUpdate && onUpdate();
  } catch { /* çevrimdışı: yerel hesap kullanılır */ }
}

export function timesFor(date, loc, onUpdate) {
  const lat = loc?.lat ?? 41.01, lng = loc?.lng ?? 28.98;
  const cached = readCache(lat, lng, ymd(date));
  if (cached) return cached;
  refine(date, lat, lng, onUpdate);
  return computeLocal(date, lat, lng, 3);
}

// "Namaz günü": imsaktan önce isek, hâlâ dünün yatsısı vaktindeyiz.
export function prayerDayInfo(loc, now = new Date(), onUpdate, tf = timesFor) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let t = tf(today, loc, onUpdate);
  let day = today;
  if (now < t.imsak) {
    day = addDays(today, -1);
    t = tf(day, loc, onUpdate);
  }
  const next = tf(addDays(day, 1), loc, onUpdate);
  t = { ...t, imsakNext: next.imsak };
  return { day: ymd(day), date: day, times: t };
}

// Sadece hesapla (ağ ve önbellek yok): bildirim sunucusu kullanır. Saat dilimi Türkiye (TZ=Europe/Istanbul).
export function localDayInfo(loc, now = new Date()) {
  return prayerDayInfo(loc, now, null, (d, l) => computeLocal(d, l?.lat ?? 41.01, l?.lng ?? 28.98, 3));
}

export function prayerWindow(p, times) {
  return { start: times[p.start], end: times[p.end] };
}

export function currentPrayerIndex(times, now = new Date()) {
  if (now >= times.imsak && now < times.gunes) return 0;
  if (now >= times.ogle && now < times.ikindi) return 1;
  if (now >= times.ikindi && now < times.aksam) return 2;
  if (now >= times.aksam && now < times.yatsi) return 3;
  if (now >= times.yatsi && now < times.imsakNext) return 4;
  return -1; // güneş ile öğle arası (kerahat/kuşluk)
}

export function nextEvent(times, now = new Date()) {
  const seq = [['imsak', 'Sabah'], ['gunes', 'Güneş'], ['ogle', 'Öğle'], ['ikindi', 'İkindi'], ['aksam', 'Akşam'], ['yatsi', 'Yatsı'], ['imsakNext', 'Sabah']];
  for (const [k, n] of seq) if (times[k] > now) return { key: k, name: n, at: times[k] };
  return null;
}

export const hhmm = (d) => d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '--:--';

export function fmtDur(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(m / 60), mm = m % 60;
  if (h === 0) return `${mm} dk`;
  return mm ? `${h} sa ${mm} dk` : `${h} sa`;
}

export function hijri(date) {
  try {
    return new Intl.DateTimeFormat('tr-TR-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' })
      .format(date).replace(/^\s*Hicri\s*/i, '').replace(/\s?(AH|Hicri|H\.?)$/i, '') + ' h.';
  } catch { return ''; }
}
