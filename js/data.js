// Uygulamanın sabit içerikleri: görevler, rozetler, seviyeler, mesajlar.

// Standart yan görevler. Herkese varsayılan olarak açık gelir; kullanıcı gizleyebilir,
// birimini, hedefini ve paylaşımını değiştirebilir (users/{uid}.taskPrefs).
export const TASKS = {
  kuran: { em: '📖', name: 'Kuran', label: 'Kuran okudum', past: 'Kuran okudu', unit: 'sayfa' },
  hadis: { em: '📜', name: 'Hadis', label: 'Hadis okudum', past: 'hadis okudu', unit: 'adet' },
  kitap: { em: '📚', name: 'Kitap', label: 'Kitap okudum', past: 'kitap okudu', unit: 'sayfa' },
};
export const STD_TASKS = Object.keys(TASKS);

// Artık seçilemeyen eski görevler: sadece geçmiş kayıtlar düzgün görünsün diye duruyor.
export const LEGACY_TASKS = {
  spor: { em: '🏃', name: 'Spor', label: 'Spor yaptım', past: 'spor yaptı' },
  zikir: { em: '📿', name: 'Zikir', label: 'Zikir çektim', past: 'zikir çekti' },
  iyilik: { em: '🤲', name: 'İyilik', label: 'Bir iyilik yaptım', past: 'bir iyilik yaptı' },
  su: { em: '💧', name: 'Su', label: 'Yeterince su içtim', past: 'yeterince su içti' },
};

// Görev birimleri. '' = birim yok (tek dokunuşla "yaptım"). Listede olmayan bir metin = kullanıcının kendi yazdığı birim.
export const UNITS = [['', 'Birim yok'], ['sayfa', 'Sayfa'], ['dakika', 'Dakika'], ['adet', 'Adet'], ['kez', 'Kez']];
export const QUICK = { sayfa: [5, 10, 20], dakika: [10, 20, 30], adet: [1, 3, 5], kez: [10, 33, 100] };
export const TASK_EMOJIS = ['🏃', '🚶', '💪', '🧘', '🚴', '🏊', '💧', '🥗', '😴', '🌅', '📿', '🤲', '✍️', '🧠', '🎯', '🌱', '📵', '🧹', '❤️', '⭐'];
export const MAX_CUSTOM = 8;

export const AVATARS = ['🌙', '🌿', '🌸', '🦁', '🕊️', '🌳', '⭐', '🌹', '🐎', '🦅', '🌻', '🐢', '🍁', '🦋', '🐝', '🌾'];

// 10 aşamalı yolculuk: düzenli kullanımla son aşamaya yaklaşık 8-12 ayda ulaşılır.
export const LEVELS = [
  { xp: 0, name: 'Tohum', em: '🌰' },
  { xp: 100, name: 'Filiz', em: '🌱' },
  { xp: 300, name: 'Fidan', em: '🪴' },
  { xp: 700, name: 'Genç ağaç', em: '🌿' },
  { xp: 1500, name: 'Ağaç', em: '🌳' },
  { xp: 3000, name: 'Çiçekli ağaç', em: '🌸' },
  { xp: 5000, name: 'Meyveli ağaç', em: '🍎' },
  { xp: 8000, name: 'Ulu ağaç', em: '🌲' },
  { xp: 12000, name: 'Çınar', em: '🍁' },
  { xp: 18000, name: 'Asırlık çınar', em: '🏛️' },
];

export function levelOf(xp = 0) {
  let i = 0;
  for (let k = 0; k < LEVELS.length; k++) if (xp >= LEVELS[k].xp) i = k;
  const cur = LEVELS[i], next = LEVELS[i + 1];
  return { i, n: i + 1, ...cur, next, pct: next ? (xp - cur.xp) / (next.xp - cur.xp) : 1 };
}

export const XP = { onTime: 10, kaza: 5, fullDay: 25, task: 5, taskCap: 25 }; // taskCap: yan görevlerden günde en fazla

export const BADGES = [
  { id: 'ilk', em: '🌱', name: 'İlk adım', desc: 'İlk namazını işaretle', goal: 1, val: (s) => s.prayers },
  { id: 'tamgun', em: '🕌', name: 'Tam gün', desc: 'Bir günde 5 vakti tamamla', goal: 1, val: (s) => s.fullDays },
  { id: 'cemaat', em: '🤝', name: 'Cemaat', desc: 'Bir gruba katıl ya da grup kur', goal: 1, val: (s, me) => (me.groups || []).length },
  { id: 'sabah7', em: '🌅', name: 'Sabah yıldızı', desc: '7 sabah namazını vaktinde kıl', goal: 7, val: (s) => s.sabahOnTime },
  { id: 'seri7', em: '🔥', name: 'Yedi gün', desc: '7 gün üst üste 5 vakit', goal: 7, val: (s) => s.bestStreak },
  { id: 'gonul', em: '💚', name: 'Gönül dostu', desc: 'Arkadaşlarına 10 kez "Kabul olsun" de', goal: 10, val: (s) => s.kudos },
  { id: 'kuran10', em: '📖', name: 'Kuran dostu', desc: '10 gün Kuran oku', goal: 10, val: (s) => s.kuran },
  { id: 'kitap10', em: '📚', name: 'Kitap kurdu', desc: '10 gün kitap oku', goal: 10, val: (s) => s.kitap },
  { id: 'hadis10', em: '📜', name: 'Hadis dostu', desc: '10 gün hadis oku', goal: 10, val: (s) => s.hadis },
  { id: 'hatir', em: '🔔', name: 'Hatırlatıcı', desc: '5 kez hatırlatma gönder', goal: 5, val: (s) => s.nudges },
  { id: 'vakit50', em: '⏳', name: 'Vakit bekçisi', desc: '50 namazı vaktinde kıl', goal: 50, val: (s) => s.onTime },
  { id: 'yuz', em: '💯', name: 'Yüz vakit', desc: 'Toplam 100 vakit kıl', goal: 100, val: (s) => s.prayers },
  { id: 'seri30', em: '🌙', name: 'Bir ay', desc: '30 gün üst üste 5 vakit', goal: 30, val: (s) => s.bestStreak },
  { id: 'sabah30', em: '🌄', name: 'Seher vakti', desc: '30 sabah namazını vaktinde kıl', goal: 30, val: (s) => s.sabahOnTime },
  { id: 'seri40', em: '✨', name: 'Kırk gün', desc: '40 gün üst üste 5 vakit', goal: 40, val: (s) => s.bestStreak },
  { id: 'bin', em: '🏛️', name: 'Bin vakit', desc: 'Toplam 1000 vakit kıl', goal: 1000, val: (s) => s.prayers },
];

// Kaldırılan rozetler: akışta eski kayıtlar düzgün görünsün diye.
export const OLD_BADGES = [
  { id: 'spor10', em: '💪', name: 'Dinç beden' },
];

export const NUDGES = [
  'Namaz vakti geldi, hadi! 🕌',
  'Seni saflarda bekliyoruz 🤲',
  'Bugün Kuran okudun mu? 📖',
  'Serini bozma, az kaldı! 🔥',
  'Seni düşündüm, Allah kabul etsin 💚',
];

export const EVENT_TYPES = [
  ['🕌', 'Cemaat'], ['📖', 'Hatim'], ['💬', 'Sohbet'], ['🍽️', 'Yemek'], ['🏃', 'Spor'], ['⭐', 'Diğer'],
];

export const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
export const DOW = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

// Bildirim türleri. def: varsayılan olarak açık mı. Sunucu (notifier/) da bu listeyi kullanır.
export const NOTIF_TYPES = [
  { id: 'vakit', grp: 'Namaz', em: '🕌', name: 'Vakit çıkmadan uyarı', desc: 'Namazı işaretlemediysen, vaktin çıkmasına yaklaşık 45 dk kala', def: true },
  { id: 'girdi', grp: 'Namaz', em: '🌅', name: 'Vakit girdi', desc: 'Her namaz vakti girdiğinde' },
  { id: 'seri', grp: 'Namaz', em: '🔥', name: 'Seri tehlikede', desc: 'Akşam, günün vakitleri eksikse ve serin bozulmak üzereyse' },
  { id: 'nudge', grp: 'Cemaat', em: '🔔', name: 'Aile hatırlatmaları', desc: 'Biri sana "Hatırlat" mesajı gönderdiğinde' },
  { id: 'cemaat', grp: 'Cemaat', em: '🤲', name: 'Cemaat haberleri', desc: 'Cemaatinden biri 5 vaktin tamamını kıldığında' },
  { id: 'etkinlik', grp: 'Cemaat', em: '📅', name: 'Etkinlik hatırlatması', desc: 'Takvimdeki etkinlikten 1 saat önce' },
  { id: 'gorev', grp: 'Gelişim', em: '📖', name: 'Akşam yan görev özeti', desc: 'Saat 21:00 civarı, tamamlanmamış görevler için tek bildirim' },
  { id: 'rozet', grp: 'Gelişim', em: '🏅', name: 'Rozete az kaldı', desc: 'Bir rozete tek adım kaldığında' },
  { id: 'hafta', grp: 'Gelişim', em: '📊', name: 'Haftalık özet', desc: 'Pazar akşamı haftanın özeti' },
  { id: 'cuma', grp: 'Özel günler', em: '🕋', name: 'Cuma hatırlatması', desc: 'Cuma sabahı "Hayırlı cumalar"' },
];
export const NOTIF_DEFAULTS = Object.fromEntries(NOTIF_TYPES.map((t) => [t.id, !!t.def]));
export const NOTIF_QUIET = { from: 23, to: 7 }; // sessiz saatler (saat)
export const NOTIF_DAILY_MAX = 6; // aile hatırlatmaları hariç günde en fazla
