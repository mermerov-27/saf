# Saf: Birlikte, vaktinde

Aile ve arkadaşların birbirini motive ettiği bir namaz ve rutin takip uygulaması. Strava tarzında bir "ibadet sosyal medyası". Ana amaç 5 vakit namaz takibi. Kuran, kitap, spor gibi yan görevler isteğe bağlı.

## Kullanıcıyla çalışma kuralları
- Kullanıcı (Ömer) **kod bilmiyor**. Her şeyi **Türkçe**, sade ve adım adım anlat. Teknik terim kullanırsan ne anlama geldiğini söyle.
- Proje talimatı: "Adım adım düşün, takıldığın yerde bana sor ve önerilerini göster."
- Büyük ya da geri alınması zor kararlarda önce seçenekleri ve önerini sun, onay al.
- Kullanıcının gerçek verisine (Firestore'daki namaz kayıtları) test için dokunma. Gerekirse yan görev gibi geri alınabilen şeylerle test et.
- Görsel kalite ve "işaretleme hissi" çok önemli. Kullanıcı, namazını kılan kişinin uygulamaya girip işaretlemek için can atmasını istiyor: ses, animasyon, rozet, kutlama.

## Canlı ortam
- **Adres:** https://mermerov-27.github.io/saf/
- **Yayın:** GitHub Pages, `main` dalının kök klasöründen. Derleme adımı yok: düz HTML, CSS ve JS (ES modülleri). `main`'e gönderilen her değişiklik 1-2 dakikada yayına girer.
- **Firebase projesi:** `saf-uygulama-56f77` (Spark, ücretsiz plan).
  - Authentication: e-posta/şifre ve Google açık.
  - Yetkili alan adları: mermerov-27.github.io (eski saf-ailem.netlify.app de listede duruyor).
  - Firestore: konum eur3, kurallar `firestore.rules` dosyasında. Kurallar konsola **elle** yapıştırılarak yayınlanır; bu dosyayı değiştirirsen kullanıcıya Firebase Console → Firestore → Rules'a yapıştırmasını söyle.
- **Netlify kullanılmıyor:** Kullanıcının internet bağlantısı `*.netlify.app` adreslerinin hiçbirine ulaşamıyor (muhtemelen sağlayıcı engeli). `*.github.io` ve `*.web.app` adresleri açılıyor. Bu yüzden barındırma GitHub Pages'e taşındı.
- **İlk grup:** "Ailem", davet kodu `2BF2JV`. Uygulama henüz kimseyle paylaşılmadı; kullanıcı önce revizeler yapmak istiyor.

## Dosyalar
- `index.html`: Kabuk sayfa. Alt menü ve SVG gradient tanımları burada.
- `styles.css`: Tüm görünüm. Renkler en üstteki `:root` değişkenlerinde.
- `js/app.js`: Ana uygulama. Ekranlar (Bugün, Cemaat, Takvim, Rozetler), işaretleme, kutlamalar, giriş ve ilk kurulum ekranları.
- `js/prayer.js`: Namaz vakitleri.
  - 81 il koordinatı burada.
  - Diyanet yöntemi: imsak 18°, yatsı 17°, temkin (güneş -7, öğle +5, ikindi +4, akşam +7 dk).
  - İnternet varsa aladhan.com (method 13) ile düzeltir ve önbelleğe alır.
  - "Namaz günü" kuralı: imsaktan önce isek hâlâ dünün yatsısı geçerli.
- `js/store.js`: Veri katmanı. `LocalAdapter` demo modu (localStorage), `FirebaseAdapter` canlı mod (Firebase JS SDK 10.12.2, gstatic CDN'den). Ayar varsa canlı moda geçer. Firebase yüklenemezse demoya **düşmez**, hata ekranı gösterir.
- `js/firebase-config.js`: Firebase web ayarları (herkese açık olması normal).
- `js/data.js`: Yan görevler (standart, eski, birimler, emoji listesi), avatarlar, seviyeler, XP değerleri, 16 rozet, hatırlatma mesajları, etkinlik türleri, Türkçe ay ve gün adları.
- `js/sound.js`: Tüm sesler Web Audio ile cihazda üretilir (ses dosyası yok). Ayrıca titreşim.
- `js/fx.js`: Altın sekiz köşeli yıldız parçacıkları, konfeti, "+10 XP" yazısı.
- `js/demo.js`: Demo modu için örnek aile verisi. Canlıda kullanılmıyor.
- `sw.js`: Service worker (çevrimdışı açılış). **Dosya değiştirdiğinde `CACHE` sürümünü artır** (şu an `saf-v7`). Bildirimleri gösteren `push` ve `notificationclick` olayları da burada.
- `manifest.webmanifest`, `icons/`: Ana ekrana ekleme (PWA).
- `firestore.rules`: Firestore güvenlik kuralları (konsoldakinin kopyası).
- `notifier/`: Bildirim nöbetçisi (Node, firebase-admin). `plan.mjs` kime hangi bildirimin gideceğine karar verir (veritabanına dokunmaz, sahte veriyle test edilebilir), `index.mjs` okur, gönderir, kaydeder. `js/prayer.js` ve `js/data.js` dosyalarını doğrudan kullanır.
- `.github/workflows/bildirimler.yml`: Nöbetçiyi 10 dakikada bir çalıştırır (TZ=Europe/Istanbul). Elle çalıştırınca varsayılan "sadece dene" modudur (göndermez).
- Firebase kurulum rehberi ve proje kararları claude.ai'daki "RUTİN UYGULAMASI" projesinde de duruyor.

## Veri modeli (Firestore)
- `users/{uid}`: name, avatar, city, lat, lng, tasks[] (Bugün ekranında görünen görevler, sıralı), tasksV (2 = yan görev revizyonu yapıldı), taskPrefs{kuran|hadis|kitap: {unit, goal, share}}, customTasks{c_xxx: {name, em, unit, goal, share, archived}}, groups[], xp, stats{prayers, onTime, sabahOnTime, fullDays, bestStreak, kudos, nudges, kuran, hadis, kitap, c_xxx, amt{taskKey: toplam miktar}, …}, fullDates{YYYY-MM-DD: true}, badges{id: ms}, sound.
- `users/{uid}/days/{YYYY-MM-DD}`: date, p{sabah|ogle|ikindi|aksam|yatsi: {s: 'v'|'k', t: ms}}, t{taskKey: true}, a{taskKey: miktar}, x{taskKey: verilen XP}, count, full.
- `users/{uid}/inbox/{id}`: from, msg, at, read (hatırlatmalar).
- `push/{uid}`: name, lat, lng, groups[] (uygulama eşitler), devices{cihazId: {t: FCM jetonu, at, p: ios|android|web}}, prefs{bildirim türü: bool}, quiet{from, to}, sent{day, k{anahtar: ms}} (aynı bildirim iki kez gitmesin), lastInbox, lastFeed{gid: ms}, hinted{rozetId: true}. Sadece sahibi okur ve yazar; nöbetçi yönetici anahtarıyla erişir.
- `groups/{gid}`: name, code (6 harf), owner, members[], at.
- `groups/{gid}/feed/{id}`: uid, at, type (prayer|full|task|badge|level|event|join), key, s, day, r{uid: true} ("Kabul olsun" tepkileri). Görev kayıtlarında ayrıca name, em, amt, unit. Kimlikler sabit: `${uid}_${day}_${key}`, `${uid}_ev_${eventId}` …
- `groups/{gid}/events/{id}`: title, date, time, em, note, by, at.
- Bileşik indeks gerektiren sorgu kullanılmıyor; öyle kalmalı.

## Oyunlaştırma
- **XP:** vaktinde 10, kaza 5, tam gün +25, yan görev 5. Yan görevlerden günde en fazla 25 XP (`XP.taskCap`); sınırdan sonra işaretlenen görev kaydedilir ama 0 XP alır.
- **Yan görevler:** 3 standart görev (Kuran: sayfa, Hadis: adet, Kitap: sayfa) herkese açık gelir, gizlenebilir. Birimi, hedefi ve paylaşımı değiştirilebilir. En fazla 8 kişisel görev eklenebilir (birim: yok, sayfa, dakika, adet, kez ya da kullanıcının yazdığı). Birimsiz görev tek dokunuşla, birimli görev miktar penceresiyle işaretlenir. Hedefe ulaşınca kart altın olur. Paylaşıma kapalı görev akışa düşmez ve başkalarının ekranında gösterilmez. Silinen kişisel görev `archived: true` olur, geçmiş kayıtları bozulmasın diye tanımı silinmez. Eski görevler (spor, zikir, iyilik, su) `LEGACY_TASKS` içinde sadece geçmiş kayıtlar için duruyor. "Dinç beden" rozeti kalktı, yerine "Hadis dostu" geldi.
- **Seviyeler (10 aşama):** Tohum (0) → Filiz (100) → Fidan (300) → Genç ağaç (700) → Ağaç (1500) → Çiçekli ağaç (3000) → Meyveli ağaç (5000) → Ulu ağaç (8000) → Çınar (12000) → Asırlık çınar (18000). Düzenli kullanımla son aşama 8-12 ay sürer.
- **Yolculuk ekranı** (`openJourney`): Tohumdan asırlık çınara kıvrılan yol; geçilen duraklar altın, bulunulan durak parlayan halkalı. Cemaatteki herkes bulunduğu durakta avatarıyla görünür. Bugün ekranındaki seviye etiketinden, profildeki seviye kartından, kişi penceresinden ve seviye atlama kutlamasından açılır. Cemaat listesinde isim altında seviye adı yazar.
- **Seri:** Üst üste 5 vakit tamamlanan günler.
- **Vakit kuralları:** Vakti girmemiş namaz işaretlenemez. Vakit içinde işaretlenirse "vaktinde", sonra işaretlenirse "kaza" sayılır. Sabahın vakti güneşte biter.

## Bildirimler
- **Altyapı:** Firebase Cloud Messaging (ücretsiz) + GitHub Actions nöbetçisi (ücretsiz, Spark planında Cloud Functions olmadığı için). Zamanlama 5-15 dk kayabilir. Depo 60 gün değişmezse GitHub zamanlamayı durdurur.
- **Gizli anahtar:** `FIREBASE_SERVICE_ACCOUNT` GitHub Secrets'ta durur. Asla depoya ya da sohbete yazılmaz. Yoksa nöbetçi sessizce çıkar.
- **Web Push anahtarı:** `js/firebase-config.js` → `vapidKey` (herkese açık, eklendi). Boşsa "Bildirimleri aç" düğmesi "kurulum tamamlanmadı" der.
- **Türler** (`NOTIF_TYPES`, data.js): Varsayılan açık olan sadece "Vakit çıkmadan uyarı". Diğerleri (vakit girdi, seri tehlikede, aile hatırlatmaları, cemaat haberleri, etkinlik, akşam görev özeti, rozete az kaldı, haftalık özet, cuma) kullanıcı açarsa çalışır.
- **Kurallar:** Vakit uyarısı sadece işaretlenmemiş namaza, vaktin çıkmasına ~50-12 dk kala gider. Yatsı uyarısı 21:30'dan önce gitmez. Sessiz saatler varsayılan 23-07, sabah uyarısı hariç. Aile hatırlatmaları dışında günde en fazla 6 bildirim.
- **iPhone:** Sadece iOS 16.4+ ve ana ekrana eklenmiş uygulamada çalışır; uygulama bunu algılayıp yönlendirir.
- **Okuma bütçesi (Spark: günde 50.000 okuma):** Nöbetçi her turda push koleksiyonunu (kişi sayısı kadar) okur, diğer belgeleri sadece gerekince okur. Uygulamada akış 30, mesaj kutusu 20 kayıtla sınırlı.

## Tasarım
- **Renkler:** zümrüt yeşili (#0E4D3C, #17805F), krem parşömen (#F5EFDF), tezhip altını (#C9A14A), kaza için kehribar (#D08A2E).
- **Yazı tipleri:** Alegreya (başlıklar), Alegreya Sans (arayüz), Amiri (Arapça vakit adları).
- **Bugün ekranı:** Günün saatine göre renk değiştiren gökyüzü ve krem cami silueti. Vakitler mihrap kemeri şeklinde; işaretlenince altınla dolar ve içinde 8 köşeli yıldız belirir.

## Test
- Yerelde: `python3 -m http.server` ile aç. `js/firebase-config.js` null yapılırsa demo moduyla Firebase olmadan denenebilir. Bunu canlıya gönderme!
- Mobil görünüm için 390×844 ekran boyutunda kontrol et.

## Sonraki revizyon fikirleri
Push bildirimleri, geçmiş günlere kaza işaretleme, okunan miktar özetleri ve hatim ilerleme çubuğu (miktarlar `stats.amt` ve `days.a` içinde zaten kaydediliyor), haftalık grup sıralaması, kandil ve dini günler. Kullanıcı ayrıca kendi revize listesini getirecek.
