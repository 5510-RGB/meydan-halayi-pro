/**
 * Meydan Halayı Pro — Hediye (Jeton) Kademe Tablosu & Şehir/Takım Konfigürasyonu
 * Gelen hediyenin diamondCount (jeton) değerine göre otomatik tier belirler.
 */

const GIFT_TIERS = [
  {
    tier: 4,
    id: 'tier4',
    name: 'Zabıta Baskını & Ağa Düğünü',
    minDiamonds: 500,
    maxDiamonds: Infinity,
    teamPoints: 500,
    raidDurationMs: 8000,
    agaBannerDelayMs: 5000,
    agaDurationMs: 45000,
    megaAgaThreshold: 5000,
    megaAgaDurationMs: 60000,
    speedMultiplier: 1.8,
    sound: 'zabita_raid',
    sampleGifts: ['Galaksi', 'Spor Araba', 'Aslan', 'Evren'],
    announcement: (user, giftName, diamonds) =>
      diamonds >= 5000
        ? `👑 ${user} AĞA'NIN DÜĞÜNÜ BAŞLADI! (${giftName} - ${diamonds} Jeton)`
        : `🚨 ZABITA BASKINI! ${user} meydanı dağıttı! (${giftName} - ${diamonds} Jeton)`
  },
  {
    tier: 3,
    id: 'tier3',
    name: 'VIP Konvoy & Havai Fişek Gösterisi',
    minDiamonds: 50,
    maxDiamonds: 499,
    teamPoints: 250,
    fireworksDurationMs: 14000,
    billboardDurationMs: 30000,
    moneyRainDurationMs: 10000,
    speedMultiplier: 1.65,
    sound: 'fireworks',
    sampleGifts: ['Para Tabancası', 'Corgi', 'Güneş Gözlüğü', 'Konfeti'],
    announcement: (user, giftName, diamonds) =>
      `🎆 VIP GÖSTERİ! ${user} havai fişek patlattı ve dev ekrana çıktı! (${giftName} - ${diamonds} Jeton)`
  },
  {
    tier: 2,
    id: 'tier2',
    name: 'Para Yağmuru & Takım Buffı',
    minDiamonds: 5,
    maxDiamonds: 49,
    teamPoints: 100,
    moneyRainDurationMs: 10000,
    buffDurationMs: 15000,
    speedMultiplier: 1.5,
    sound: 'money_rain',
    sampleGifts: ['Dondurma', 'Kalp', 'Parmak Kalp', 'TikTok'],
    announcement: (user, giftName, diamonds) =>
      `💸 PARA YAĞMURU! ${user} meydana para saçtı, takımına +100 puan! (${giftName} - ${diamonds} Jeton)`
  },
  {
    tier: 1,
    id: 'tier1',
    name: 'Halay Başı Taht Savaşı',
    minDiamonds: 1,
    maxDiamonds: 4,
    teamPoints: 25,
    leaderScale: 1.45,
    speedMultiplier: 1.2,
    sound: 'zilgit',
    sampleGifts: ['Gül', 'TikTok', 'GG'],
    announcement: (user, giftName, diamonds, previousLeader) =>
      previousLeader && previousLeader !== user
        ? `😱 ${user}, ${previousLeader}'nin elinden mendili kaptı!`
        : `👑 ${user} altın mendili kaptı ve HALAY BAŞI oldu!`
  }
];

/**
 * Verilen jeton (diamondCount) değerine göre uygun kademeyi döndürür.
 * @param {number} diamondCount
 * @returns {object}
 */
function resolveGiftTier(diamondCount) {
  const diamonds = Math.max(1, Number(diamondCount) || 1);
  for (const cfg of GIFT_TIERS) {
    if (diamonds >= cfg.minDiamonds && diamonds <= cfg.maxDiamonds) {
      return cfg;
    }
  }
  return GIFT_TIERS[GIFT_TIERS.length - 1];
}

/**
 * Futbol Takımları ve Özel Semt/Yöre Kodları
 */
const TEAMS = {
  gs: { code: 'GS', name: 'Galatasaray', primary: '#A90432', secondary: '#FDB912', badge: '🦁 GS' },
  galatasaray: { code: 'GS', name: 'Galatasaray', primary: '#A90432', secondary: '#FDB912', badge: '🦁 GS' },
  cimbom: { code: 'GS', name: 'Galatasaray', primary: '#A90432', secondary: '#FDB912', badge: '🦁 GS' },
  fb: { code: 'FB', name: 'Fenerbahçe', primary: '#00205B', secondary: '#FFED00', badge: '🐤 FB' },
  fenerbahce: { code: 'FB', name: 'Fenerbahçe', primary: '#00205B', secondary: '#FFED00', badge: '🐤 FB' },
  fener: { code: 'FB', name: 'Fenerbahçe', primary: '#00205B', secondary: '#FFED00', badge: '🐤 FB' },
  bjk: { code: 'BJK', name: 'Beşiktaş', primary: '#111111', secondary: '#FFFFFF', badge: '🦅 BJK' },
  besiktas: { code: 'BJK', name: 'Beşiktaş', primary: '#111111', secondary: '#FFFFFF', badge: '🦅 BJK' },
  kartal: { code: 'BJK', name: 'Beşiktaş', primary: '#111111', secondary: '#FFFFFF', badge: '🦅 BJK' },
  ts: { code: 'TS', name: 'Trabzonspor', primary: '#8B0029', secondary: '#00AEEF', badge: '⚓ TS' },
  trabzon: { code: 'TS', name: 'Trabzonspor', primary: '#8B0029', secondary: '#00AEEF', badge: '⚓ TS' },
  trabzonspor: { code: 'TS', name: 'Trabzonspor', primary: '#8B0029', secondary: '#00AEEF', badge: '⚓ TS' },
  ads: { code: 'ADS', name: 'Adana Demir', primary: '#005BAC', secondary: '#6EC1E4', badge: '⚡ ADS' },
  goztepe: { code: 'GÖZ', name: 'Göztepe', primary: '#D91A21', secondary: '#FFD100', badge: '🔥 GÖZ' },
  bursa: { code: 'BRS', name: 'Bursaspor', primary: '#008B45', secondary: '#FFFFFF', badge: '🐊 BRS' },
  urfa: { code: '63', name: '63 Şanlıurfa', primary: '#D97706', secondary: '#FEF08A', badge: '🌶️ 63 URFA' },
  sanliurfa: { code: '63', name: '63 Şanlıurfa', primary: '#D97706', secondary: '#FEF08A', badge: '🌶️ 63 URFA' },
  elazig: { code: '23', name: '23 Elazığ', primary: '#7F1D1D', secondary: '#F8FAFC', badge: '🪘 23 ELAZIĞ' },
  diyarbakir: { code: '21', name: '21 Diyarbakır', primary: '#15803D', secondary: '#EF4444', badge: '🍉 21 AMED' },
  amed: { code: '21', name: '21 Diyarbakır', primary: '#15803D', secondary: '#EF4444', badge: '🍉 21 AMED' },
  antep: { code: '27', name: '27 Gaziantep', primary: '#DC2626', secondary: '#111827', badge: '🥙 27 ANTEP' },
  sivas: { code: '58', name: '58 Sivas', primary: '#DC2626', secondary: '#FFFFFF', badge: '🐺 58 SİVAS' },
  erzurum: { code: '25', name: '25 Erzurum', primary: '#1D4ED8', secondary: '#E0F2FE', badge: '❄️ 25 ERZURUM' },
  istanbul: { code: '34', name: '34 İstanbul', primary: '#4F46E5', secondary: '#FDE047', badge: '🌉 34 İST' },
  ankara: { code: '06', name: '06 Ankara', primary: '#0284C7', secondary: '#FACC15', badge: '🏛️ 06 ANK' },
  izmir: { code: '35', name: '35 İzmir', primary: '#0EA5E9', secondary: '#FFFFFF', badge: '🌊 35 İZMİR' },
  adana: { code: '01', name: '01 Adana', primary: '#EA580C', secondary: '#FEF08A', badge: '☀️ 01 ADANA' },
  mardin: { code: '47', name: '47 Mardin', primary: '#B45309', secondary: '#FDE68A', badge: '🏰 47 MARDİN' },
  van: { code: '65', name: '65 Van', primary: '#0F766E', secondary: '#CCFBF1', badge: '🐱 65 VAN' },
  malatya: { code: '44', name: '44 Malatya', primary: '#F59E0B', secondary: '#1F2937', badge: '🍑 44 MALATYA' },
  hatay: { code: '31', name: '31 Hatay', primary: '#991B1B', secondary: '#FDE047', badge: '🔥 31 HATAY' },
  maras: { code: '46', name: '46 K.Maraş', primary: '#B91C1C', secondary: '#FFFFFF', badge: '🍦 46 MARAŞ' }
};

/**
 * 81 İl Plaka Listesi
 */
const CITIES = {
  '01': 'Adana', '02': 'Adıyaman', '03': 'Afyon', '04': 'Ağrı', '05': 'Amasya',
  '06': 'Ankara', '07': 'Antalya', '08': 'Artvin', '09': 'Aydın', '10': 'Balıkesir',
  '11': 'Bilecik', '12': 'Bingöl', '13': 'Bitlis', '14': 'Bolu', '15': 'Burdur',
  '16': 'Bursa', '17': 'Çanakkale', '18': 'Çankırı', '19': 'Çorum', '20': 'Denizli',
  '21': 'Diyarbakır', '22': 'Edirne', '23': 'Elazığ', '24': 'Erzincan', '25': 'Erzurum',
  '26': 'Eskişehir', '27': 'Gaziantep', '28': 'Giresun', '29': 'Gümüşhane', '30': 'Hakkari',
  '31': 'Hatay', '32': 'Isparta', '33': 'Mersin', '34': 'İstanbul', '35': 'İzmir',
  '36': 'Kars', '37': 'Kastamonu', '38': 'Kayseri', '39': 'Kırklareli', '40': 'Kırşehir',
  '41': 'Kocaeli', '42': 'Konya', '43': 'Kütahya', '44': 'Malatya', '45': 'Manisa',
  '46': 'K.Maraş', '47': 'Mardin', '48': 'Muğla', '49': 'Muş', '50': 'Nevşehir',
  '51': 'Niğde', '52': 'Ordu', '53': 'Rize', '54': 'Sakarya', '55': 'Samsun',
  '56': 'Siirt', '57': 'Sinop', '58': 'Sivas', '59': 'Tekirdağ', '60': 'Tokat',
  '61': 'Trabzon', '62': 'Tunceli', '63': 'Şanlıurfa', '64': 'Uşak', '65': 'Van',
  '66': 'Yozgat', '67': 'Zonguldak', '68': 'Aksaray', '69': 'Bayburt', '70': 'Karaman',
  '71': 'Kırıkkale', '72': 'Batman', '73': 'Şırnak', '74': 'Bartın', '75': 'Ardahan',
  '76': 'Iğdır', '77': 'Yalova', '78': 'Karabük', '79': 'Kilis', '80': 'Osmaniye',
  '81': 'Düzce'
};

const CITY_PALETTE = [
  ['#E11D48', '#FDE047'],
  ['#2563EB', '#E0F2FE'],
  ['#16A34A', '#FEF08A'],
  ['#9333EA', '#F5D0FE'],
  ['#EA580C', '#FFEDD5'],
  ['#0891B2', '#CFFAFE'],
  ['#B91C1C', '#FFFFFF'],
  ['#CA8A04', '#1F2937'],
  ['#4F46E5', '#C7D2FE'],
  ['#0D9488', '#FEF08A']
];

/**
 * Türkçe karakterleri normalize eder.
 */
function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .trim();
}

/**
 * Sohbet mesajından şehir plakası (01-81) veya takım kodunu ayrıştırır.
 * @param {string} message
 * @returns {{code: string, name: string, primary: string, secondary: string, badge: string} | null}
 */
function parseFactionFromMessage(message) {
  const norm = normalizeText(message);
  if (!norm) return null;

  const tokens = norm.split(/[\s,.\-!@#]+/).filter(Boolean);

  // Önce takım / bilinen şehir anahtar kelimelerini ara
  for (const token of tokens) {
    if (TEAMS[token]) {
      return { ...TEAMS[token] };
    }
  }

  // Sonra 01-81 plaka kodu ara (tek haneli "6" gibi yazımları da "06"ya çevir)
  for (const token of tokens) {
    if (/^\d{1,2}$/.test(token)) {
      const padded = token.padStart(2, '0');
      if (CITIES[padded]) {
        const idx = parseInt(padded, 10) % CITY_PALETTE.length;
        const [primary, secondary] = CITY_PALETTE[idx];
        return {
          code: padded,
          name: `${padded} ${CITIES[padded]}`,
          primary,
          secondary,
          badge: `🚩 ${padded} ${CITIES[padded].toUpperCase()}`
        };
      }
    }
  }

  // Şehir isimleri doğrudan geçmiş mi kontrol et
  for (const [plate, cityName] of Object.entries(CITIES)) {
    const normCity = normalizeText(cityName);
    if (tokens.includes(normCity)) {
      const idx = parseInt(plate, 10) % CITY_PALETTE.length;
      const [primary, secondary] = CITY_PALETTE[idx];
      return {
        code: plate,
        name: `${plate} ${cityName}`,
        primary,
        secondary,
        badge: `🚩 ${plate} ${cityName.toUpperCase()}`
      };
    }
  }

  return null;
}

const DEFAULT_FACTION = {
  code: 'MEYDAN',
  name: 'Meydan Ekibi',
  primary: '#DC2626',
  secondary: '#FACC15',
  badge: '🔥 MEYDAN'
};

const POPULAR_FACTIONS = [
  TEAMS.gs,
  TEAMS.fb,
  TEAMS.bjk,
  TEAMS.ts,
  TEAMS.urfa,
  TEAMS.elazig,
  TEAMS.istanbul,
  TEAMS.ankara,
  TEAMS.diyarbakir,
  TEAMS.adana,
  TEAMS.izmir,
  TEAMS.sivas
];

module.exports = {
  GIFT_TIERS,
  TEAMS,
  CITIES,
  DEFAULT_FACTION,
  POPULAR_FACTIONS,
  resolveGiftTier,
  parseFactionFromMessage,
  normalizeText
};
