/**
 * Meydan Halayı Pro — Ana Sunucu, TikTok Live Bağlantı Yöneticisi & Ekonomi Motoru
 * Node.js (v18+), Express, Socket.io, tiktok-live-connector
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const {
  resolveGiftTier,
  parseFactionFromMessage,
  normalizeText,
  DEFAULT_FACTION,
  POPULAR_FACTIONS
} = require('./config/gifts');

// tiktok-live-connector v1 ve v2 uyumlu güvenli import
let TikTokConnectionClass = null;
try {
  const tiktokLib = require('tiktok-live-connector');
  TikTokConnectionClass = tiktokLib.TikTokLiveConnection || tiktokLib.WebcastPushConnection || null;
} catch (err) {
  console.warn('[TikTok] tiktok-live-connector henüz yüklenmemiş veya başlatılamadı:', err.message);
}

const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = 65;
const ENERGY_DECAY_PER_SEC = 1;
const PASSIVE_TIMEOUT_MS = 90 * 1000; // 90 saniye etkileşimsiz kalan ayrılır
const LIKE_GOAL_STEP = 5000;          // 5.000 beğeni -> 3X Çılgın Tempo
const FEVER_DURATION_MS = 20000;      // 20 saniye 3X hız

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

app.use(express.static(path.join(__dirname, 'public')));

// public/music/ klasöründeki tüm MP3/WAV/M4A halay şarkılarını otomatik listeler
const MUSIC_DIR = path.join(__dirname, 'public', 'music');
app.get('/api/playlist', (_req, res) => {
  try {
    if (!fs.existsSync(MUSIC_DIR)) return res.json({ tracks: [] });
    const files = fs.readdirSync(MUSIC_DIR)
      .filter((f) => /\.(mp3|wav|m4a|ogg)$/i.test(f))
      .sort()
      .map((f) => ({
        name: f.replace(/\.[^/.]+$/, ''),
        url: `/music/${encodeURIComponent(f)}`
      }));
    res.json({ tracks: files });
  } catch (_) {
    res.json({ tracks: [] });
  }
});

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    players: players.size,
    tiktok: tiktokState
  });
});

// ============================================================================
// OYUN DURUMU (STATE)
// ============================================================================

/** @type {Map<string, object>} userId -> player */
const players = new Map();

/** @type {Map<string, {code: string, name: string, primary: string, secondary: string, badge: string, score: number}>} */
const factionScores = new Map();

/** @type {Map<string, {userId: string, nickname: string, avatar: string, diamonds: number}>} */
const donorLeaderboard = new Map();

let halayBasiId = null;
let totalLikes = 0;
let goalLikes = 0;
let feverUntil = 0;
let speedBuffUntil = 0;
let activeSpeedMultiplier = 1.0;

const recentEvents = [];

const tiktokState = {
  connected: false,
  connecting: false,
  username: '',
  roomId: null,
  viewerCount: 0,
  lastError: null
};

let tiktokClient = null;
let reconnectTimer = null;
let manualDisconnect = false;
let botCounter = 1;

// ============================================================================
// YARDIMCI FONKSİYONLAR
// ============================================================================

function pushTicker(text, type = 'info') {
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text,
    type,
    ts: Date.now()
  };
  recentEvents.unshift(entry);
  if (recentEvents.length > 20) recentEvents.pop();
  io.emit('ticker:event', entry);
}

function addFactionScore(faction, points) {
  if (!faction || !faction.code) return;
  const existing = factionScores.get(faction.code) || {
    code: faction.code,
    name: faction.name,
    primary: faction.primary,
    secondary: faction.secondary,
    badge: faction.badge,
    score: 0
  };
  existing.score += points;
  factionScores.set(faction.code, existing);
}

function addDonorScore(user, diamonds) {
  const existing = donorLeaderboard.get(user.userId) || {
    userId: user.userId,
    nickname: user.nickname,
    avatar: user.avatar || '',
    diamonds: 0
  };
  existing.nickname = user.nickname || existing.nickname;
  if (user.avatar) existing.avatar = user.avatar;
  existing.diamonds += diamonds;
  donorLeaderboard.set(user.userId, existing);
}

function getTopFactions(limit = 3) {
  return Array.from(factionScores.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

function getTopDonors(limit = 3) {
  return Array.from(donorLeaderboard.values())
    .sort((a, b) => b.diamonds - a.diamonds)
    .slice(0, limit);
}

function emitLeaderboards() {
  io.emit('leaderboard:update', {
    factions: getTopFactions(3),
    donors: getTopDonors(3),
    playerCount: players.size,
    maxPlayers: MAX_PLAYERS,
    halayBasiId
  });
}

function emitGoalUpdate() {
  io.emit('goal:update', {
    goalLikes,
    goalTarget: LIKE_GOAL_STEP,
    totalLikes,
    feverActive: Date.now() < feverUntil,
    feverRemainingMs: Math.max(0, feverUntil - Date.now())
  });
}

function getSnapshot() {
  return {
    players: Array.from(players.values()),
    halayBasiId,
    factions: getTopFactions(3),
    donors: getTopDonors(3),
    playerCount: players.size,
    maxPlayers: MAX_PLAYERS,
    goalLikes,
    goalTarget: LIKE_GOAL_STEP,
    totalLikes,
    feverActive: Date.now() < feverUntil,
    feverRemainingMs: Math.max(0, feverUntil - Date.now()),
    recentEvents: recentEvents.slice(0, 8),
    tiktok: tiktokState
  };
}

// ============================================================================
// OYUNCU & EKONOMİ AKSİYONLARI
// ============================================================================

function ensurePlayerJoined({ userId, nickname, avatar = '', faction = null, isBot = false, silent = false }) {
  const now = Date.now();
  const id = String(userId);
  let player = players.get(id);

  if (player) {
    player.lastActiveAt = now;
    player.energy = Math.min(100, player.energy + 35);
    player.tired = false;
    if (avatar) player.avatar = avatar;
    if (faction && faction.code !== player.faction.code) {
      player.faction = faction;
      addFactionScore(faction, 5);
    }
    io.emit('player:update', player);
    emitLeaderboards();
    return player;
  }

  // Kapasite doluysa en eski pasif oyuncuyu (Halay Başı hariç) çıkar
  if (players.size >= MAX_PLAYERS) {
    let oldestId = null;
    let oldestTs = Infinity;
    for (const [pid, p] of players.entries()) {
      if (pid === halayBasiId) continue;
      if (p.lastActiveAt < oldestTs) {
        oldestTs = p.lastActiveAt;
        oldestId = pid;
      }
    }
    if (oldestId) {
      players.delete(oldestId);
      io.emit('player:leave', { userId: oldestId, reason: 'capacity' });
    }
  }

  const chosenFaction = faction || DEFAULT_FACTION;
  player = {
    userId: id,
    nickname: nickname || `Misafir_${id.slice(-4)}`,
    avatar: avatar || '',
    faction: chosenFaction,
    energy: 100,
    tired: false,
    isLeader: false,
    goldBuffUntil: 0,
    joinedAt: now,
    lastActiveAt: now,
    isBot
  };

  players.set(id, player);
  addFactionScore(chosenFaction, 10);

  io.emit('player:join', player);
  if (!silent) {
    pushTicker(`🕺 ${player.nickname} (${chosenFaction.badge}) halaya katıldı!`, 'join');
  }
  emitLeaderboards();
  return player;
}

function handleLikeEvent({ userId, nickname, avatar = '', likeCount = 1 }) {
  const now = Date.now();
  const count = Math.max(1, Number(likeCount) || 1);
  totalLikes += count;
  goalLikes += count;

  let player = players.get(String(userId));
  if (player) {
    player.energy = 100;
    player.tired = false;
    player.lastActiveAt = now;
    io.emit('player:like', {
      userId: player.userId,
      nickname: player.nickname,
      likeCount: count,
      energy: 100
    });
  } else {
    // Halayda olmasa bile ekranda beğeni efekti göster
    io.emit('player:like', {
      userId: String(userId),
      nickname: nickname || 'İzleyici',
      likeCount: count,
      energy: 100
    });
  }

  // Topluluk hedefi kontrolü (5.000 beğeni -> 3X Çılgın Tempo!)
  if (goalLikes >= LIKE_GOAL_STEP) {
    goalLikes = goalLikes % LIKE_GOAL_STEP;
    feverUntil = now + FEVER_DURATION_MS;
    // Herkesin enerjisini fulle
    for (const p of players.values()) {
      p.energy = 100;
      p.tired = false;
      p.lastActiveAt = now;
    }
    io.emit('fever:start', {
      durationMs: FEVER_DURATION_MS,
      speedMultiplier: 3.0
    });
    pushTicker('🔥 5.000 BEĞENİ HEDEFİ DOLDU! ÇILGIN TEMPO (3X HIZ) BAŞLADI!', 'fever');
  }

  emitGoalUpdate();
}

function handleGiftEvent({ userId, nickname, avatar = '', giftName = 'Gül', diamondCount = 1, repeatCount = 1 }) {
  const now = Date.now();
  const totalDiamonds = Math.max(1, (Number(diamondCount) || 1) * (Number(repeatCount) || 1));
  const tierConfig = resolveGiftTier(totalDiamonds);

  // Gönderen kişi halayda değilse otomatik ekle
  const existingPlayer = players.get(String(userId));
  const faction = existingPlayer ? existingPlayer.faction : POPULAR_FACTIONS[Math.floor(Math.random() * POPULAR_FACTIONS.length)];
  const player = ensurePlayerJoined({
    userId,
    nickname,
    avatar,
    faction,
    silent: true
  });

  player.energy = 100;
  player.tired = false;
  player.lastActiveAt = now;

  // Skor & Bağışçı tablosunu güncelle
  addFactionScore(player.faction, tierConfig.teamPoints);
  addDonorScore(player, totalDiamonds);

  // En çok toplam hediye atan kişi HALAY BAŞI olur (Taht Kavgası!)
  const topDonor = getTopDonors(1)[0];
  let previousLeaderName = null;
  let becameLeader = false;

  if (topDonor) {
    const newLeaderId = String(topDonor.userId);
    const prevLeader = halayBasiId ? players.get(halayBasiId) : null;

    if (halayBasiId !== newLeaderId) {
      if (prevLeader) {
        previousLeaderName = prevLeader.nickname;
        prevLeader.isLeader = false;
      }
      halayBasiId = newLeaderId;
      const newLeaderPlayer = players.get(newLeaderId);
      if (newLeaderPlayer) {
        newLeaderPlayer.isLeader = true;
        newLeaderPlayer.totalDiamonds = topDonor.diamonds;
      }
      becameLeader = (newLeaderId === player.userId);
    } else if (newLeaderId === player.userId) {
      player.isLeader = true;
      player.totalDiamonds = topDonor.diamonds;
      becameLeader = true;
    }
  }

  // Oyuncunun kendi toplam jetonunu güncelle
  const myDonorRecord = donorLeaderboard.get(player.userId);
  player.totalDiamonds = myDonorRecord ? myDonorRecord.diamonds : totalDiamonds;

  // Tier 2+: Takım arkadaşlarına Altın Yelek & 2X Buff
  if (tierConfig.tier >= 2) {
    const buffDuration = tierConfig.buffDurationMs || 15000;
    for (const p of players.values()) {
      if (p.faction.code === player.faction.code) {
        p.goldBuffUntil = Math.max(p.goldBuffUntil || 0, now + buffDuration);
        p.energy = 100;
        p.tired = false;
      }
    }
    speedBuffUntil = Math.max(speedBuffUntil, now + 12000);
    activeSpeedMultiplier = Math.max(activeSpeedMultiplier, tierConfig.speedMultiplier || 1.5);
  }

  let announcement = tierConfig.announcement(
    player.nickname,
    giftName,
    totalDiamonds,
    previousLeaderName
  );

  if (tierConfig.tier === 1 && !becameLeader && topDonor) {
    const needed = Math.max(1, topDonor.diamonds - player.totalDiamonds + 1);
    announcement = `🌹 ${player.nickname} +${totalDiamonds} Jeton attı! Ortaya Halay Başı olmak için ${needed} Jeton daha!`;
  } else if (becameLeader && previousLeaderName) {
    announcement = `👑 ${player.nickname} (${player.totalDiamonds} 💎), ${previousLeaderName}'nin elinden mendili kaptı ve ORTAYA ÇIKTI!`;
  }

  io.emit('gift:event', {
    tier: tierConfig.tier,
    tierName: tierConfig.name,
    userId: player.userId,
    nickname: player.nickname,
    avatar: player.avatar,
    faction: player.faction,
    giftName,
    diamonds: totalDiamonds,
    totalDiamonds: player.totalDiamonds,
    halayBasiId,
    topDonorDiamonds: topDonor ? topDonor.diamonds : totalDiamonds,
    becameLeader,
    previousLeaderName,
    announcement,
    sound: tierConfig.sound,
    config: {
      raidDurationMs: tierConfig.raidDurationMs || 0,
      agaBannerDelayMs: tierConfig.agaBannerDelayMs || 0,
      agaDurationMs:
        totalDiamonds >= (tierConfig.megaAgaThreshold || 5000)
          ? tierConfig.megaAgaDurationMs || 60000
          : tierConfig.agaDurationMs || 45000,
      billboardDurationMs: tierConfig.billboardDurationMs || 0,
      moneyRainDurationMs: tierConfig.moneyRainDurationMs || 0,
      fireworksDurationMs: tierConfig.fireworksDurationMs || 0,
      speedMultiplier: tierConfig.speedMultiplier || 1.2
    }
  });

  pushTicker(announcement, `tier${tierConfig.tier}`);
  emitLeaderboards();
}

function handleChatMessage({ userId, nickname, avatar = '', comment = '' }) {
  const norm = normalizeText(comment);
  if (!norm) return;

  // Yorum yapan HERKES halaya katılır; mesajda şehir/takım varsa yeleği o renge bürünür
  const faction = parseFactionFromMessage(comment);
  const existing = players.get(String(userId));
  ensurePlayerJoined({
    userId,
    nickname,
    avatar,
    faction: faction || (existing ? existing.faction : DEFAULT_FACTION)
  });
}

// ============================================================================
// PERİYODİK ENERJİ & PASİFLİK DÖNGÜSÜ (1 saniyede bir)
// ============================================================================

setInterval(() => {
  const now = Date.now();
  const energyUpdates = [];
  const leavingIds = [];

  for (const [id, p] of players.entries()) {
    // Enerji düşüşü (Halay Başı daha yavaş yorulur)
    const decay = p.isLeader ? 0.4 : ENERGY_DECAY_PER_SEC;
    if (p.energy > 0) {
      p.energy = Math.max(0, +(p.energy - decay).toFixed(1));
      if (p.energy <= 0 && !p.tired) {
        p.tired = true;
      }
      energyUpdates.push({ userId: id, energy: p.energy, tired: p.tired });
    }

    // 90 saniye boyunca etkileşim olmayan pasif karakter el sallayarak ayrılır
    // (Meydanda en az 8 kişi kalacak şekilde başlangıç botlarını korur)
    if (now - p.lastActiveAt >= PASSIVE_TIMEOUT_MS && id !== halayBasiId) {
      if (!p.isBot || players.size > 8) {
        leavingIds.push(id);
      } else {
        // Kalabalık düşükken bot enerjisini tazeleyip halaya devam etsin
        p.lastActiveAt = now;
        p.energy = 100;
        p.tired = false;
      }
    }
  }

  if (energyUpdates.length > 0) {
    io.emit('players:energy', energyUpdates);
  }

  if (leavingIds.length > 0) {
    for (const id of leavingIds) {
      const p = players.get(id);
      players.delete(id);
      io.emit('player:leave', { userId: id, nickname: p?.nickname, reason: 'passive' });
    }
    emitLeaderboards();
  }
}, 1000);

// ============================================================================
// TİKTOK LIVE BAĞLANTI KATMANI (AUTO-RECONNECT DESTEKLİ)
// ============================================================================

function cleanupTikTokClient() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (tiktokClient) {
    try {
      tiktokClient.removeAllListeners?.();
      tiktokClient.disconnect?.();
    } catch (_) {
      // ignore
    }
    tiktokClient = null;
  }
}

async function connectToTikTok(rawUsername) {
  const username = String(rawUsername || '').replace(/^@/, '').trim();
  if (!username) {
    tiktokState.lastError = 'Geçerli bir TikTok kullanıcı adı girin.';
    io.emit('tiktok:status', tiktokState);
    return;
  }

  if (!TikTokConnectionClass) {
    tiktokState.lastError = 'tiktok-live-connector modülü yüklü değil.';
    io.emit('tiktok:status', tiktokState);
    return;
  }

  manualDisconnect = false;
  cleanupTikTokClient();

  tiktokState.connecting = true;
  tiktokState.connected = false;
  tiktokState.username = username;
  tiktokState.lastError = null;
  io.emit('tiktok:status', tiktokState);

  try {
    const client = new TikTokConnectionClass(username, {
      processInitialData: false,
      enableExtendedGiftInfo: true,
      requestPollingIntervalMs: 1000
    });
    tiktokClient = client;

    // tiktok-live-connector v1 (flat) ve v2 (data.user / data.giftDetails) uyumlu veri çıkarıcılar
    function extractUser(data) {
      const u = data?.user || data || {};
      const userId = String(u.userId || u.uniqueId || data?.userId || data?.uniqueId || `u_${Date.now()}`);
      const nickname = u.nickname || u.uniqueId || data?.nickname || data?.uniqueId || 'Misafir';
      const avatar =
        u.profilePicture?.url?.[0] ||
        u.profilePicture?.urls?.[0] ||
        u.avatarThumb?.url?.[0] ||
        data?.profilePictureUrl ||
        '';
      return { userId, nickname, avatar };
    }

    function extractGift(data) {
      const details = data?.giftDetails || data?.extendedGiftInfo || {};
      const giftName =
        details.giftName ||
        details.name ||
        data?.giftName ||
        'Hediye';
      const diamondCount = Number(
        details.diamondCount ??
        details.diamond_count ??
        data?.diamondCount ??
        1
      ) || 1;
      const giftType = Number(
        details.giftType ??
        data?.giftType ??
        data?.gift?.gift_type ??
        0
      );
      const repeatCount = Number(data?.repeatCount || 1) || 1;
      const repeatEnd = Boolean(data?.repeatEnd);
      return { giftName, diamondCount, giftType, repeatCount, repeatEnd };
    }

    client.on('chat', (data) => {
      const user = extractUser(data);
      const comment = data?.comment || '';
      console.log(`[TikTok Chat] ${user.nickname}: ${comment}`);
      handleChatMessage({
        userId: user.userId,
        nickname: user.nickname,
        avatar: user.avatar,
        comment
      });
    });

    client.on('like', (data) => {
      const user = extractUser(data);
      handleLikeEvent({
        userId: user.userId,
        nickname: user.nickname,
        avatar: user.avatar,
        likeCount: Number(data?.likeCount || 1) || 1
      });
    });

    client.on('gift', (data) => {
      const gift = extractGift(data);
      // Streakable (ardışık) hediyelerde sadece seri bitince işle; seri dışı hediyeleri anında işle
      if (gift.giftType === 1 && !gift.repeatEnd) {
        return;
      }
      const user = extractUser(data);
      console.log(`[TikTok Gift] ${user.nickname}: ${gift.giftName} x${gift.repeatCount} (${gift.diamondCount}💎)`);
      handleGiftEvent({
        userId: user.userId,
        nickname: user.nickname,
        avatar: user.avatar,
        giftName: gift.giftName,
        diamondCount: gift.diamondCount,
        repeatCount: gift.repeatCount
      });
    });

    client.on('follow', (data) => {
      const user = extractUser(data);
      pushTicker(`⭐ ${user.nickname} yayını takip etti!`, 'follow');
      ensurePlayerJoined({
        userId: user.userId,
        nickname: user.nickname,
        avatar: user.avatar,
        faction: DEFAULT_FACTION,
        silent: true
      });
    });

    client.on('share', (data) => {
      const user = extractUser(data);
      pushTicker(`📢 ${user.nickname} yayını paylaştı!`, 'share');
    });

    client.on('roomUser', (data) => {
      if (typeof data.viewerCount === 'number') {
        tiktokState.viewerCount = data.viewerCount;
        io.emit('tiktok:status', tiktokState);
      }
    });

    client.on('disconnected', () => {
      tiktokState.connected = false;
      tiktokState.connecting = false;
      io.emit('tiktok:status', tiktokState);
      if (!manualDisconnect && tiktokState.username) {
        pushTicker(`⚠️ @${tiktokState.username} bağlantısı koptu, 5sn sonra yeniden bağlanılıyor...`, 'warn');
        reconnectTimer = setTimeout(() => {
          if (!manualDisconnect) connectToTikTok(tiktokState.username);
        }, 5000);
      }
    });

    client.on('streamEnd', () => {
      tiktokState.connected = false;
      tiktokState.connecting = false;
      tiktokState.lastError = 'Yayın sona erdi.';
      io.emit('tiktok:status', tiktokState);
      pushTicker(`📺 @${username} canlı yayını sona erdi.`, 'warn');
    });

    client.on('error', (err) => {
      console.error('[TikTok Error]', err?.message || err);
    });

    const state = await client.connect();
    tiktokState.connected = true;
    tiktokState.connecting = false;
    tiktokState.roomId = state?.roomId || null;
    tiktokState.lastError = null;
    io.emit('tiktok:status', tiktokState);
    pushTicker(`🟢 @${username} TikTok canlı yayınına bağlandı!`, 'system');
    console.log(`[TikTok] @${username} odasına bağlandı (Room ID: ${tiktokState.roomId})`);
  } catch (err) {
    tiktokState.connected = false;
    tiktokState.connecting = false;
    tiktokState.lastError = err?.message || 'Bağlantı kurulamadı (yayın kapalı olabilir).';
    io.emit('tiktok:status', tiktokState);
    console.warn(`[TikTok] @${username} bağlantı hatası:`, tiktokState.lastError);
  }
}

function disconnectFromTikTok() {
  manualDisconnect = true;
  cleanupTikTokClient();
  tiktokState.connected = false;
  tiktokState.connecting = false;
  tiktokState.roomId = null;
  tiktokState.lastError = null;
  io.emit('tiktok:status', tiktokState);
  pushTicker('🔴 TikTok canlı yayın bağlantısı kesildi.', 'system');
}

// ============================================================================
// SİMÜLATÖR YARDIMCILARI (YAYIN KAPALIYKEN TEST İÇİN)
// ============================================================================

const BOT_NAMES = [
  'UrfalıMaho', 'ElazığlıGakgo', 'CimbomluEfe', 'FenerliKaan', 'KartalYusuf',
  'KaradenizFırtına', 'AnkaralıNamık', 'İstanbulluBerk', 'DiyarbakırlıBaran',
  'AdanalıCengo', 'SivaslıYiğit', 'AntepBaklava', 'İzmirliSelin', 'MardinliAğa',
  'MalatyalıKayısı', 'HatayKünefe', 'BursalıTimsah', 'ErzurumluDadaş', 'VanlıKedi',
  'Zeynep_34', 'Mehmet_63', 'Ayşe_06', 'Emre_23', 'Caner_35', 'Fatma_01',
  'Hakan_58', 'Merve_21', 'Burak_27', 'Seda_61', 'Oğuz_44', 'Elif_47'
];

function createRandomBot(forcedFactionCode = null) {
  const num = botCounter++;
  const baseName = BOT_NAMES[(num - 1) % BOT_NAMES.length];
  const nickname = num <= BOT_NAMES.length ? baseName : `${baseName}${num}`;
  let faction = POPULAR_FACTIONS[Math.floor(Math.random() * POPULAR_FACTIONS.length)];
  if (forcedFactionCode) {
    const parsed = parseFactionFromMessage(forcedFactionCode);
    if (parsed) faction = parsed;
  }
  return ensurePlayerJoined({
    userId: `bot_${num}_${Date.now().toString(36)}`,
    nickname,
    avatar: '',
    faction,
    isBot: true
  });
}

function pickRandomOrNewBot() {
  const list = Array.from(players.values());
  if (list.length > 0 && Math.random() < 0.75) {
    return list[Math.floor(Math.random() * list.length)];
  }
  return createRandomBot();
}

// ============================================================================
// SOCKET.IO BAĞLANTILARI
// ============================================================================

io.on('connection', (socket) => {
  socket.emit('state:init', getSnapshot());

  socket.on('tiktok:connect', ({ username }) => {
    connectToTikTok(username);
  });

  socket.on('tiktok:disconnect', () => {
    disconnectFromTikTok();
  });

  socket.on('sim:action', (payload = {}) => {
    const { type, factionCode, count } = payload;

    switch (type) {
      case 'add_bot': {
        createRandomBot(factionCode || null);
        break;
      }
      case 'add_bulk_bots': {
        const total = Math.min(30, Number(count) || 20);
        for (let i = 0; i < total; i++) {
          setTimeout(() => createRandomBot(factionCode || null), i * 85);
        }
        break;
      }
      case 'like_rain': {
        const likes = Number(count) || 500;
        const bot = pickRandomOrNewBot();
        handleLikeEvent({
          userId: bot.userId,
          nickname: bot.nickname,
          likeCount: likes
        });
        // Rastgele 6 karakterin daha enerjisini yenile
        const all = Array.from(players.values());
        for (let i = 0; i < Math.min(6, all.length); i++) {
          const target = all[Math.floor(Math.random() * all.length)];
          target.energy = 100;
          target.tired = false;
          target.lastActiveAt = Date.now();
          io.emit('player:like', {
            userId: target.userId,
            nickname: target.nickname,
            likeCount: 25,
            energy: 100
          });
        }
        break;
      }
      case 'gift_tier1': {
        // Halay başı olmayan birini seç ki Taht Kavgası tetiklensin
        const candidates = Array.from(players.values()).filter((p) => p.userId !== halayBasiId);
        const sender = candidates.length > 0
          ? candidates[Math.floor(Math.random() * candidates.length)]
          : createRandomBot(factionCode || null);
        handleGiftEvent({
          userId: sender.userId,
          nickname: sender.nickname,
          avatar: sender.avatar,
          giftName: 'Gül',
          diamondCount: 1,
          repeatCount: 1
        });
        break;
      }
      case 'gift_tier2': {
        const sender = pickRandomOrNewBot();
        handleGiftEvent({
          userId: sender.userId,
          nickname: sender.nickname,
          avatar: sender.avatar,
          giftName: 'Dondurma',
          diamondCount: 15,
          repeatCount: 1
        });
        break;
      }
      case 'gift_tier3': {
        const sender = pickRandomOrNewBot();
        handleGiftEvent({
          userId: sender.userId,
          nickname: sender.nickname,
          avatar: sender.avatar,
          giftName: 'Para Tabancası',
          diamondCount: 150,
          repeatCount: 1
        });
        break;
      }
      case 'gift_tier4': {
        const sender = pickRandomOrNewBot();
        handleGiftEvent({
          userId: sender.userId,
          nickname: sender.nickname,
          avatar: sender.avatar,
          giftName: 'Galaksi',
          diamondCount: 1000,
          repeatCount: 1
        });
        break;
      }
      case 'gift_mega_aga': {
        const sender = pickRandomOrNewBot();
        handleGiftEvent({
          userId: sender.userId,
          nickname: sender.nickname,
          avatar: sender.avatar,
          giftName: 'Aslan',
          diamondCount: 5000,
          repeatCount: 1
        });
        break;
      }
      case 'rival_boost': {
        // Yapay rekabet: 2 büyük şehir/takım için hızlıca bot ve puan ekle
        const pair = payload.pair === 'teams' ? ['gs', 'fb'] : ['34', '06'];
        for (const code of pair) {
          for (let i = 0; i < 3; i++) {
            const b = createRandomBot(code);
            addFactionScore(b.faction, 40);
          }
        }
        pushTicker(`⚔️ BÜYÜK REKABET KIZIŞTI! (${pair[0].toUpperCase()} vs ${pair[1].toUpperCase()})`, 'fever');
        emitLeaderboards();
        break;
      }
      case 'clear_all': {
        players.clear();
        factionScores.clear();
        donorLeaderboard.clear();
        halayBasiId = null;
        goalLikes = 0;
        feverUntil = 0;
        io.emit('state:init', getSnapshot());
        pushTicker('🧹 Meydan temizlendi, yeni halay başlıyor!', 'system');
        break;
      }
      default:
        break;
    }
  });
});

// ============================================================================
// BAŞLANGIÇ CANLILIĞI (Yayın açılır açılmaz boş meydan görünmesin)
// ============================================================================

function seedInitialDancers() {
  if (players.size > 0) return;
  const starterFactions = ['63', '34', '06', 'gs', 'fb', 'bjk', '23', '21'];
  starterFactions.forEach((code, idx) => {
    const bot = createRandomBot(code);
    if (idx === 0) {
      halayBasiId = bot.userId;
      bot.isLeader = true;
    }
  });
  emitLeaderboards();
}

// ============================================================================
// SUNUCUYU BAŞLAT
// ============================================================================

seedInitialDancers();

server.listen(PORT, () => {
  console.log(`\n🔥 Meydan Halayı Pro çalışıyor: http://localhost:${PORT}`);
  console.log(`📺 TikTok LIVE Studio Browser Source: 1080x1920`);
  console.log(`🛠️  Geliştirici Simülatör Paneli için ekranda [H] tuşuna basın.\n`);
});
