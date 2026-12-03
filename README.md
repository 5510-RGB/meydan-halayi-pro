# 🪘 Meydan Halayı Pro — TikTok Live Interactive Monetization Engine

TikTok canlı yayınlarında (9:16 dikey format, **1080x1920**) 7/24 otonom çalışan; izleyicilerin etkileşimini, şehir/takım aidiyetini, taht kavgasını ve hediye (jeton) dönüşümünü maksimize etmek için geliştirilmiş gerçek zamanlı çok oyunculu yayın oyunu.

---

## 🚀 Hızlı Kurulum

```bash
cd meydan-halayi-pro
npm install
npm start
```

Tarayıcıda açın: **http://localhost:3000**

---

## 🛠️ Geliştirici Simülatör Paneli (`H` Tuşu)

Ekranda **`H`** tuşuna basarak gizli kontrol panelini açıp kapatabilirsiniz (yayın sırasında kapalı tutarak tertemiz 1080x1920 görünüm elde edersiniz):

- **TikTok Canlı Yayın Bağlantısı**: `@kullaniciadi` yazıp **Bağlan** butonuna tıklayın (bağlantı koparsa 5 saniyede bir otomatik yeniden bağlanır).
- **Bot Ekle (+1)** & **Toplu Bot Ekle (+20)**: İlk 5 dakika kuralı için meydanı anında doldurun.
- **Beğeni Yağmuru (+500)**: Enerji yenileme ve 5.000 Beğeni **ÇILGIN TEMPO (3X HIZ)** hedefini test edin.
- **Tier 1 Gül (Halay Başı)**: Taht kavgasını, altın tacı, ışıklı mendili ve zılgıt efektini test edin.
- **Tier 2 Para Yağmuru**: +100 takım puanı, altın yelek buffı ve para/konfeti yağmurunu test edin.
- **Tier 3 Havai Fişek**: Havai fişek gösterisi ve 30 saniyelik VIP Sahne Billboard'unu test edin.
- **Tier 4 Zabıta Baskını**: Sirenler, Zabıta minibüsü, savrulma fiziği ve Ağa Düğünü'nü test edin.
- **`M` Tuşu**: Telifsiz Web Audio API davul-zurna ritmini ve efekt seslerini açar/kapatır.

---

## 📺 TikTok LIVE Studio Ayarları

1. TikTok LIVE Studio'da yeni bir **Bağlantı (Browser Source)** kaynağı ekleyin.
2. URL olarak `http://localhost:3000` (veya Render.com deploy URL'inizi) girin.
3. Çözünürlüğü **Genişlik: `1080`**, **Yükseklik: `1920`** olarak ayarlayın.
4. Ses ayarlarından **Sistem Sesi / Browser Source Sesi** açık, mikrofonunuz kapalı olsun.
5. Tarayıcı kaynağında etkileşime girip sağ alttaki ses butonuna tıklayarak (veya `M` tuşuyla) dinamik BPM davul-zurnayı başlatın.

---

## 💰 Gelir Optimizasyonu (Monetization) Kontrol Listesi

1. **İlk 5 Dakika Kuralı**: Yayını açtığınız anda `H` tuşuna basıp **Toplu Bot Ekle (+20)** ile meydanı canlandırın. Dolu ve hareketli meydan, Keşfet'ten gelen izleyicilerin yayında kalma süresini ve yorum oranını 3 kat artırır.
2. **Yapay Rekabet Yaratma**: Yorumlar yavaşladığında paneldeki **⚔️ Yapay Rekabet** butonunu kullanarak liderlik tablosunu kızıştırın; izleyiciler kendi şehir/takımlarını öne geçirmek için `halay 63`, `halay gs` yazmaya ve hediye atmaya başlar.
3. **Taht Kavgası (FOMO)**: Biri 1 jetonluk Gül attığında Halay Başı olur; ikinci kişi Gül attığında ekranda *"😱 [YeniKişi], [EskiKişi]'nin elinden mendili kaptı!"* anonsu çıkarak 1 jetonluk mendil savaşını tetikler.

---

## ☁️ Render.com Deploy

- **Build Command**: `npm install`
- **Start Command**: `npm start`
- Sunucu otomatik olarak `process.env.PORT` değişkenini kullanır.
