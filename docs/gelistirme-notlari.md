# Işık Açık

Arkadaşlarla pomodoro ve ders takip uygulaması. Tek bir Cloudflare Worker ve bir Durable Object (SQLite) ile çalışır.

## Dosyalar

| Dosya | Ne işe yarar |
|---|---|
| `src/worker.js` | Sunucu: hesaplar, gruplar, sayaç, sohbet, Moodle, raporlar, bildirimler |
| `src/index.html` | Sayfanın iskeleti |
| `src/style.css` | Görünüm ve animasyonlar |
| `src/app.js` | Tarayıcıda çalışan uygulama kodu |
| `src/sw.js.txt` | Servis çalışanı (bildirim ve çevrimdışı açılış) |
| `src/avatar.js` | Avatar çizimi: gözlük, şapka, boyunluk, pencere süsü |
| `src/avatarlar.json` | Her avatarın ölçüleri. `@fil.webp` gibi adlar `gorseller/avatarlar/` içindeki dosyayı gösterir |
| `gorseller/` | Simge ve avatar görselleri (`-uyku`: ışığı kapalıyken çizilen göz ve ağız) |
| `build.mjs` | Derleme betiği |
| `wrangler.jsonc` | Cloudflare ayarı |

## Çalıştırma

Node 22 gerekir.

    npm ci
    npm run dev       # bilgisayarında dener, http://localhost:8787
    npm run deploy    # yayınlar (önce: npx wrangler login)

Avatar görsellerini ya da `avatar.js` dosyasını değiştirirsen, yayınladıktan sonra `dist/isik-acik-avatarlar.txt` dosyasını sitenin `/avatar-yukle` sayfasından yeniden yükle. Sunucu yalnızca derlemedeki özeti tutan dosyayı kabul eder. Kendi bilgisayarında denerken de bir kez yüklemen gerekir.

## Gizli anahtarlar

Kodda ve ayarlarda gizli anahtar yok. Bildirim (VAPID) anahtarını sunucu ilk kullanımda kendisi üretir ve yalnızca Durable Object içinde saklar.
