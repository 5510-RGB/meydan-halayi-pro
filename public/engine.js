/**
 * Meydan Halayı Pro — 60 FPS HTML5 Canvas Fizik, Karakter AI & Parçacık Motoru
 * Dikey 1080x1920 format (Orta Meydan: Y 320 - 1550)
 */

(function () {
  const STAGE_W = 1080;
  const STAGE_H = 1920;
  const CENTER_X = 540;
  const CENTER_Y = 950;
  const ORBIT_RX = 370;
  const ORBIT_RY = 345;

  const canvas = document.getElementById('halay-canvas');
  const ctx = canvas.getContext('2d');

  // Responsive sahne ölçeklendirme (1080x1920 -> her çözünürlükte kırpmasız tam ekran)
  const stageEl = document.getElementById('stage');
  function fitStage() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const sx = vw / STAGE_W;
    const sy = vh / STAGE_H;

    if (vh >= vw && Math.abs(sx - sy) / Math.max(sx, sy) < 0.18) {
      stageEl.style.transform = `translate(-50%, -50%) scale(${sx}, ${sy})`;
    } else {
      const s = Math.min(sx, sy);
      stageEl.style.transform = `translate(-50%, -50%) scale(${s})`;
    }
  }
  window.addEventListener('resize', fitStage);
  fitStage();

  // ============================================================================
  // AVATAR ÖNBELLEĞİ (ASLA KIRIK RESİM İKONU GÖSTERMEZ)
  // ============================================================================

  const avatarCache = new Map(); // url -> { img, loaded, failed }
  const AVATAR_COLORS = [
    '#e11d48', '#2563eb', '#16a34a', '#9333ea',
    '#ea580c', '#0891b2', '#ca8a04', '#4f46e5', '#db2777'
  ];

  function hashColor(str) {
    let h = 0;
    const s = String(str || 'X');
    for (let i = 0; i < s.length; i++) {
      h = (h * 31 + s.charCodeAt(i)) >>> 0;
    }
    return AVATAR_COLORS[h % AVATAR_COLORS.length];
  }

  function getInitials(name) {
    const clean = String(name || '?').replace(/[^a-zA-Z0-9ğüşıöçĞÜŞİÖÇ\s]/g, '').trim();
    if (!clean) return '?';
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  }

  function getAvatarEntry(url) {
    if (!url) return null;
    if (avatarCache.has(url)) return avatarCache.get(url);
    const entry = { img: new Image(), loaded: false, failed: false };
    entry.img.crossOrigin = 'anonymous';
    entry.img.onload = () => { entry.loaded = true; };
    entry.img.onerror = () => { entry.failed = true; };
    entry.img.src = url;
    avatarCache.set(url, entry);
    return entry;
  }

  function drawAvatarCircle(x, y, radius, avatarUrl, nickname, borderColor = '#fff', borderWidth = 3) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    const entry = getAvatarEntry(avatarUrl);
    if (entry && entry.loaded && !entry.failed) {
      ctx.drawImage(entry.img, x - radius, y - radius, radius * 2, radius * 2);
    } else {
      const bg = hashColor(nickname);
      ctx.fillStyle = bg;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(radius * 0.92)}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(getInitials(nickname), x, y + 1);
    }
    ctx.restore();

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.lineWidth = borderWidth;
    ctx.strokeStyle = borderColor;
    ctx.stroke();
  }

  // ============================================================================
  // OYUN & EFEKT DURUMU
  // ============================================================================

  /** @type {Array<object>} */
  let dancers = [];
  let halayBasiId = null;

  let orbitPhase = 0;
  let beatTime = 0;
  let speedMultiplier = 1.0;
  let targetSpeedMultiplier = 1.0;

  let feverUntil = 0;
  let speedBuffUntil = 0;
  let moneyRainUntil = 0;
  let fireworksUntil = 0;
  let zabitaRaidUntil = 0;
  let zabitaVipId = null;
  let zabitaVanX = -320;

  let billboard = null; // { nickname, avatar, faction, until }
  let flagBuff = null;  // { faction, until }
  let agaMode = null;   // { nickname, until, clapMode }

  let alertTimer = null;
  let agaBannerTimer = null;

  // Parçacık havuzları
  const particles = [];
  const embers = [];
  const floatingTexts = [];

  // Başlangıç ateş kıvılcımları
  for (let i = 0; i < 28; i++) {
    embers.push({
      x: CENTER_X + (Math.random() - 0.5) * 70,
      y: CENTER_Y + 30 - Math.random() * 140,
      vy: 25 + Math.random() * 45,
      vx: (Math.random() - 0.5) * 18,
      size: 2 + Math.random() * 3.5,
      alpha: Math.random()
    });
  }

  // ============================================================================
  // HUD ELEMENTLERİ
  // ============================================================================

  const fxOverlay = document.getElementById('fx-overlay');
  const agaBanner = document.getElementById('aga-banner');
  const agaBannerText = document.getElementById('aga-banner-text');
  const centerAlert = document.getElementById('center-alert');
  const centerAlertBadge = document.getElementById('center-alert-badge');
  const centerAlertText = document.getElementById('center-alert-text');
  const factionListEl = document.getElementById('faction-list');
  const donorListEl = document.getElementById('donor-list');
  const playerCounterEl = document.getElementById('player-counter');
  const goalBoxEl = document.getElementById('goal-box');
  const goalTitleEl = document.getElementById('goal-title');
  const goalCountEl = document.getElementById('goal-count');
  const goalFillEl = document.getElementById('goal-fill');
  const tickerListEl = document.getElementById('ticker-list');

  function showCenterAlert(badge, text, variant = '', durationMs = 4200) {
    centerAlertBadge.textContent = badge;
    centerAlertText.textContent = text;
    centerAlert.className = variant ? `alert-${variant}` : '';
    centerAlert.classList.remove('hidden');
    clearTimeout(alertTimer);
    alertTimer = setTimeout(() => {
      centerAlert.classList.add('hidden');
    }, durationMs);
  }

  function renderLeaderboards(data) {
    if (typeof data.playerCount === 'number') {
      playerCounterEl.textContent = `${data.playerCount} / ${data.maxPlayers || 65}`;
    }

    // Top 3 Şehir / Takım
    const factions = data.factions || [];
    if (factions.length === 0) {
      factionListEl.innerHTML = '<div class="empty-slot">Sohbete <b>halay 63</b> veya <b>halay gs</b> yaz!</div>';
    } else {
      const maxScore = Math.max(1, factions[0].score);
      factionListEl.innerHTML = factions
        .map((f, idx) => {
          const pct = Math.max(12, Math.round((f.score / maxScore) * 100));
          const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉';
          return `
            <div class="faction-item">
              <div class="faction-row-top">
                <span class="faction-name">
                  <span class="faction-rank">${medal}</span>
                  <span>${escapeHtml(f.badge || f.name)}</span>
                </span>
                <span class="faction-score">${f.score.toLocaleString('tr-TR')}</span>
              </div>
              <div class="faction-bar-track">
                <div class="faction-bar-fill" style="width:${pct}%; background: linear-gradient(90deg, ${f.primary}, ${f.secondary});"></div>
              </div>
            </div>
          `;
        })
        .join('');
    }

    // Top 3 Günün Ağaları
    const donors = data.donors || [];
    if (donors.length === 0) {
      donorListEl.innerHTML = '<div class="empty-slot">İlk hediyeyi at, tahta otur!</div>';
    } else {
      donorListEl.innerHTML = donors
        .map((d, idx) => {
          const medal = idx === 0 ? '👑' : idx === 1 ? '🥈' : '🥉';
          const initials = escapeHtml(getInitials(d.nickname));
          const avatarHtml = d.avatar
            ? `<img src="${escapeHtml(d.avatar)}" alt="" onerror="this.remove();" />`
            : initials;
          return `
            <div class="donor-item">
              <div class="donor-avatar" style="background:${hashColor(d.nickname)}">${avatarHtml}</div>
              <div class="donor-info">
                <div class="donor-name">${medal} ${escapeHtml(d.nickname)}</div>
                <div class="donor-coins">💎 ${d.diamonds.toLocaleString('tr-TR')} Jeton</div>
              </div>
            </div>
          `;
        })
        .join('');
    }
  }

  function renderGoal(data) {
    const target = data.goalTarget || 5000;
    const likes = data.goalLikes || 0;
    const pct = Math.min(100, (likes / target) * 100);
    goalFillEl.style.width = `${data.feverActive ? 100 : pct}%`;
    goalCountEl.textContent = `${likes.toLocaleString('tr-TR')} / ${target.toLocaleString('tr-TR')} ❤️`;
    if (data.feverActive) {
      goalBoxEl.classList.add('fever-mode');
      goalTitleEl.textContent = '🔥🔥 ÇILGIN TEMPO (3X HIZ) AKTİF! EKRANA ABANIN! 🔥🔥';
    } else {
      goalBoxEl.classList.remove('fever-mode');
      goalTitleEl.textContent = '🔥 5.000 Beğeniye Ulaşılınca ÇILGIN TEMPO (3X HIZ) Başlar!';
    }
  }

  function appendTicker(entry) {
    const div = document.createElement('div');
    div.className = `ticker-item ${entry.type || 'info'}`;
    div.textContent = entry.text;
    tickerListEl.prepend(div);
    while (tickerListEl.children.length > 4) {
      tickerListEl.removeChild(tickerListEl.lastChild);
    }
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ============================================================================
  // KARAKTER YÖNETİMİ & FİZİK
  // ============================================================================

  function createDancerObject(p) {
    return {
      userId: p.userId,
      nickname: p.nickname,
      avatar: p.avatar || '',
      faction: p.faction,
      energy: typeof p.energy === 'number' ? p.energy : 100,
      tired: Boolean(p.tired),
      isLeader: Boolean(p.isLeader),
      totalDiamonds: p.totalDiamonds || 0,
      goldBuffUntil: p.goldBuffUntil || 0,
      // Alt kapıdan koşarak giriş koordinatları
      x: CENTER_X + (Math.random() - 0.5) * 180,
      y: 1620,
      vx: 0,
      vy: 0,
      knockedUntil: 0,
      leaving: false,
      glowUntil: 0,
      scale: p.isLeader ? 1.45 : 1.0,
      bobOffset: Math.random() * Math.PI * 2
    };
  }

  function syncPlayerJoin(p) {
    const existing = dancers.find((d) => d.userId === p.userId);
    if (existing) {
      existing.faction = p.faction;
      existing.energy = p.energy;
      existing.tired = p.tired;
      existing.leaving = false;
      existing.glowUntil = Date.now() + 1800;
      return;
    }
    const d = createDancerObject(p);
    d.glowUntil = Date.now() + 2000;
    dancers.push(d);
    if (window.HalayAudio) window.HalayAudio.playJoin();
  }

  function promoteHalayBasi(userId) {
    halayBasiId = userId;
    const idx = dancers.findIndex((d) => d.userId === userId);
    if (idx >= 0) {
      const [leader] = dancers.splice(idx, 1);
      dancers.forEach((d) => { d.isLeader = false; });
      leader.isLeader = true;
      leader.energy = 100;
      leader.tired = false;
      leader.knockedUntil = 0;
      dancers.unshift(leader);
    }
  }

  function spawnFloatingText(x, y, text, color = '#fef08a') {
    floatingTexts.push({ x, y, text, color, life: 1.0, vy: -55 });
  }

  function spawnHeartBurst(x, y, count = 6) {
    for (let i = 0; i < count; i++) {
      particles.push({
        type: 'heart',
        x: x + (Math.random() - 0.5) * 36,
        y: y - 20,
        vx: (Math.random() - 0.5) * 70,
        vy: -70 - Math.random() * 80,
        size: 16 + Math.random() * 10,
        life: 1.0,
        decay: 0.75 + Math.random() * 0.4
      });
    }
  }

  function spawnMoneyAndConfetti(count = 6) {
    const confettiColors = ['#facc15', '#ec4899', '#22d3ee', '#4ade80', '#f97316', '#ffffff'];
    for (let i = 0; i < count; i++) {
      const isMoney = Math.random() < 0.45;
      particles.push({
        type: isMoney ? 'money' : 'confetti',
        x: 60 + Math.random() * (STAGE_W - 120),
        y: 260 - Math.random() * 120,
        vx: (Math.random() - 0.5) * 90,
        vy: 140 + Math.random() * 190,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 8,
        size: isMoney ? 28 : 12 + Math.random() * 8,
        color: confettiColors[Math.floor(Math.random() * confettiColors.length)],
        life: 1.0,
        decay: 0.14
      });
    }
  }

  function spawnFireworkExplosion() {
    const cx = 180 + Math.random() * (STAGE_W - 360);
    const cy = 380 + Math.random() * 520;
    const hue = Math.floor(Math.random() * 360);
    const count = 34;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.15;
      const spd = 90 + Math.random() * 210;
      particles.push({
        type: 'spark',
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 4 + Math.random() * 4,
        color: `hsl(${hue + (Math.random() * 40 - 20)}, 100%, 65%)`,
        life: 1.0,
        decay: 0.7 + Math.random() * 0.4
      });
    }
    if (window.HalayAudio) window.HalayAudio.playFirework();
  }

  function triggerZabitaRaid(vipUserId, nickname, config) {
    const now = Date.now();
    const raidMs = config.raidDurationMs || 8000;
    const bannerDelay = config.agaBannerDelayMs || 5000;
    const agaMs = config.agaDurationMs || 45000;

    zabitaRaidUntil = now + raidMs;
    zabitaVipId = vipUserId;
    zabitaVanX = -320;

    // Hediye atan kişi hariç herkesi kenarlara savur!
    for (const d of dancers) {
      if (d.userId === vipUserId) {
        d.knockedUntil = 0;
        d.energy = 100;
        d.tired = false;
        continue;
      }
      const dx = d.x - CENTER_X;
      const dy = d.y - CENTER_Y;
      const dist = Math.hypot(dx, dy) || 1;
      d.vx = (dx / dist) * (520 + Math.random() * 260);
      d.vy = (dy / dist) * (440 + Math.random() * 240);
      d.knockedUntil = now + raidMs;
    }

    fxOverlay.classList.remove('aga-gold-active');
    fxOverlay.classList.add('siren-active');
    showCenterAlert('🚨 ZABITA & MUHTAR BASKINI', `DAĞILIN ULAN! ${nickname} MEYDANI DEVİRDİ!`, 'raid', 5000);

    if (window.HalayAudio) window.HalayAudio.playZabitaSiren();

    // 5 saniye sonra ekran altın rengine dönsün ve Ağa Düğünü başlasın
    clearTimeout(agaBannerTimer);
    agaBannerTimer = setTimeout(() => {
      fxOverlay.classList.remove('siren-active');
      fxOverlay.classList.add('aga-gold-active');
      agaBannerText.textContent = `${nickname} AĞA'NIN DÜĞÜNÜ`;
      agaBanner.classList.remove('hidden');
      agaMode = {
        nickname,
        vipUserId,
        until: Date.now() + agaMs
      };
      if (window.HalayAudio) {
        window.HalayAudio.speakAgaAnnouncement(nickname);
        window.HalayAudio.playApplause();
      }
    }, bannerDelay);
  }

  // ============================================================================
  // SOCKET.IO EVENT DİNLEYİCİLERİ
  // ============================================================================

  const socket = io();
  window.HalaySocket = socket;

  socket.on('state:init', (snap) => {
    dancers = (snap.players || []).map((p, idx) => {
      const d = createDancerObject(p);
      // İlk yüklemede doğrudan yörüngeye yerleştir
      const ang = (idx / Math.max(1, snap.players.length)) * Math.PI * 2;
      d.x = CENTER_X + Math.cos(ang) * ORBIT_RX;
      d.y = CENTER_Y + Math.sin(ang) * ORBIT_RY;
      return d;
    });
    halayBasiId = snap.halayBasiId || null;
    if (halayBasiId) promoteHalayBasi(halayBasiId);

    renderLeaderboards(snap);
    renderGoal(snap);
    tickerListEl.innerHTML = '';
    (snap.recentEvents || []).slice().reverse().forEach(appendTicker);

    if (window.HalaySimulator && snap.tiktok) {
      window.HalaySimulator.updateTikTokStatus(snap.tiktok);
    }
  });

  socket.on('player:join', (p) => {
    syncPlayerJoin(p);
  });

  socket.on('player:update', (p) => {
    const d = dancers.find((x) => x.userId === p.userId);
    if (d) {
      d.faction = p.faction;
      d.energy = p.energy;
      d.tired = p.tired;
      d.glowUntil = Date.now() + 1400;
    }
  });

  socket.on('player:leave', ({ userId }) => {
    const d = dancers.find((x) => x.userId === userId);
    if (d) {
      d.leaving = true;
      spawnFloatingText(d.x, d.y - 60, '👋 Görüşürüz!', '#cbd5e1');
    }
  });

  socket.on('players:energy', (updates) => {
    for (const u of updates) {
      const d = dancers.find((x) => x.userId === u.userId);
      if (d) {
        d.energy = u.energy;
        d.tired = u.tired;
      }
    }
  });

  socket.on('player:like', (data) => {
    const d = dancers.find((x) => x.userId === data.userId);
    if (d) {
      d.energy = 100;
      d.tired = false;
      d.glowUntil = Date.now() + 1800;
      spawnHeartBurst(d.x, d.y, Math.min(10, Math.max(3, Math.ceil(data.likeCount / 20))));
      spawnFloatingText(d.x, d.y - 75, `+${data.likeCount} ❤️`, '#f472b6');
    } else {
      spawnHeartBurst(CENTER_X + (Math.random() - 0.5) * 420, CENTER_Y + 260, 5);
    }
    if (window.HalayAudio) window.HalayAudio.playLike();
  });

  socket.on('fever:start', ({ durationMs }) => {
    feverUntil = Date.now() + (durationMs || 20000);
    for (const d of dancers) {
      d.energy = 100;
      d.tired = false;
      d.glowUntil = feverUntil;
    }
    showCenterAlert('🔥 TOPLULUK HEDEFİ DOLDU', 'ÇILGIN TEMPO (3X HIZ) BAŞLADI!', 'fever', 4500);
    if (window.HalayAudio) window.HalayAudio.playZilgit();
  });

  socket.on('gift:event', (ev) => {
    const now = Date.now();
    // Gönderen henüz listeye düşmediyse ekle
    if (!dancers.some((d) => d.userId === ev.userId)) {
      syncPlayerJoin({
        userId: ev.userId,
        nickname: ev.nickname,
        avatar: ev.avatar,
        faction: ev.faction,
        energy: 100,
        tired: false,
        isLeader: ev.halayBasiId === ev.userId,
        totalDiamonds: ev.totalDiamonds || ev.diamonds
      });
    } else {
      const senderDancer = dancers.find((d) => d.userId === ev.userId);
      if (senderDancer) {
        senderDancer.totalDiamonds = ev.totalDiamonds || (senderDancer.totalDiamonds + ev.diamonds);
      }
    }

    // Sadece en çok hediye atan (sunucudan gelen halayBasiId) ortaya Halay Başı olarak çıkar
    if (ev.halayBasiId) {
      promoteHalayBasi(ev.halayBasiId);
      const leaderObj = dancers.find((d) => d.userId === ev.halayBasiId);
      if (leaderObj && ev.topDonorDiamonds) {
        leaderObj.totalDiamonds = ev.topDonorDiamonds;
      }
    }

    if (ev.tier === 1) {
      showCenterAlert('🌹 TAHT KAVGASI', ev.announcement, '', 3600);
      const leader = dancers.find((d) => d.userId === ev.userId);
      if (leader) {
        leader.glowUntil = now + 4000;
        spawnHeartBurst(leader.x, leader.y, 12);
      }
      if (window.HalayAudio) window.HalayAudio.playZilgit();
    } else if (ev.tier === 2) {
      moneyRainUntil = Math.max(moneyRainUntil, now + (ev.config.moneyRainDurationMs || 10000));
      speedBuffUntil = Math.max(speedBuffUntil, now + 12000);
      flagBuff = { faction: ev.faction, until: now + 15000 };
      for (const d of dancers) {
        if (d.faction && ev.faction && d.faction.code === ev.faction.code) {
          d.goldBuffUntil = now + 15000;
        }
      }
      showCenterAlert('💸 PARA YAĞMURU & +100 PUAN', ev.announcement, '', 4000);
      if (window.HalayAudio) window.HalayAudio.playMoneyRain();
    } else if (ev.tier === 3) {
      fireworksUntil = Math.max(fireworksUntil, now + (ev.config.fireworksDurationMs || 14000));
      moneyRainUntil = Math.max(moneyRainUntil, now + 10000);
      speedBuffUntil = Math.max(speedBuffUntil, now + 15000);
      flagBuff = { faction: ev.faction, until: now + 25000 };
      billboard = {
        nickname: ev.nickname,
        avatar: ev.avatar,
        faction: ev.faction,
        giftName: ev.giftName,
        diamonds: ev.diamonds,
        until: now + (ev.config.billboardDurationMs || 30000)
      };
      showCenterAlert('🎆 VIP KONVOY & HAVAİ FİŞEK', ev.announcement, '', 4500);
      spawnFireworkExplosion();
      setTimeout(spawnFireworkExplosion, 350);
    } else if (ev.tier >= 4) {
      fireworksUntil = Math.max(fireworksUntil, now + 16000);
      moneyRainUntil = Math.max(moneyRainUntil, now + 15000);
      flagBuff = { faction: ev.faction, until: now + 45000 };
      billboard = {
        nickname: ev.nickname,
        avatar: ev.avatar,
        faction: ev.faction,
        giftName: ev.giftName,
        diamonds: ev.diamonds,
        until: now + 30000
      };
      triggerZabitaRaid(ev.userId, ev.nickname, ev.config || {});
    }
  });

  socket.on('leaderboard:update', renderLeaderboards);
  socket.on('goal:update', renderGoal);
  socket.on('ticker:event', appendTicker);

  // ============================================================================
  // SAHNE ÇİZİM FONKSİYONLARI (KÖY MEYDANI, DAVULCU-ZURNACI, HALAY ZİNCİRİ)
  // ============================================================================

  function drawVillageSquare(now) {
    // Gece şenlik arka planı
    const skyGrad = ctx.createLinearGradient(0, 0, 0, STAGE_H);
    skyGrad.addColorStop(0, '#0c061c');
    skyGrad.addColorStop(0.22, '#1a0f33');
    skyGrad.addColorStop(0.55, '#221536');
    skyGrad.addColorStop(1, '#0d0718');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    // Perspektifli taş döşeme meydan elipsi
    ctx.save();
    const stoneGrad = ctx.createRadialGradient(CENTER_X, CENTER_Y, 60, CENTER_X, CENTER_Y, 520);
    stoneGrad.addColorStop(0, '#4a3728');
    stoneGrad.addColorStop(0.55, '#332524');
    stoneGrad.addColorStop(0.88, '#231926');
    stoneGrad.addColorStop(1, 'rgba(18, 12, 28, 0)');
    ctx.fillStyle = stoneGrad;
    ctx.beginPath();
    ctx.ellipse(CENTER_X, CENTER_Y, 515, 480, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eş merkezli taş döşeme halkaları
    ctx.strokeStyle = 'rgba(255, 215, 130, 0.10)';
    ctx.lineWidth = 2;
    for (let r = 1; r <= 5; r++) {
      ctx.beginPath();
      ctx.ellipse(CENTER_X, CENTER_Y, r * 92, r * 84, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Halay yörünge ışık çemberi
    ctx.strokeStyle = now < feverUntil
      ? 'rgba(250, 204, 21, 0.45)'
      : 'rgba(255, 212, 71, 0.18)';
    ctx.lineWidth = now < feverUntil ? 6 : 3;
    ctx.setLineDash([16, 14]);
    ctx.beginPath();
    ctx.ellipse(CENTER_X, CENTER_Y, ORBIT_RX, ORBIT_RY, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Işıklandırılmış düğün flamaları (Üst kemer)
    drawWeddingFlags(now);
  }

  function drawWeddingFlags(now) {
    const flagColors = ['#ef4444', '#facc15', '#3b82f6', '#22c55e', '#ec4899', '#f97316'];
    const strands = [
      { x1: 20, y1: 335, x2: 1060, y2: 335, sag: 65 },
      { x1: 40, y1: 425, x2: 1040, y2: 425, sag: 50 }
    ];

    strands.forEach((s, si) => {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 235, 160, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.quadraticCurveTo(STAGE_W / 2, s.y1 + s.sag, s.x2, s.y2);
      ctx.stroke();

      const count = 15;
      for (let i = 1; i < count; i++) {
        const t = i / count;
        const x = s.x1 + (s.x2 - s.x1) * t;
        const y = (1 - t) * (1 - t) * s.y1 + 2 * (1 - t) * t * (s.y1 + s.sag) + t * t * s.y2;
        const sway = Math.sin(now * 0.004 + i + si) * 4;

        // Üçgen flama
        ctx.fillStyle = flagColors[(i + si * 2) % flagColors.length];
        ctx.beginPath();
        ctx.moveTo(x - 14, y);
        ctx.lineTo(x + 14, y);
        ctx.lineTo(x + sway, y + 28);
        ctx.closePath();
        ctx.fill();

        // Sıcak ampul ışığı
        const bulbPulse = 0.65 + 0.35 * Math.sin(now * 0.008 + i * 0.9);
        ctx.fillStyle = `rgba(255, 240, 160, ${bulbPulse})`;
        ctx.beginPath();
        ctx.arc(x, y + 2, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  }

  function drawFirePitAndMusicians(now, dt) {
    const bounce = Math.abs(Math.sin(beatTime * Math.PI)) * 12;

    // Ateş çukuru sıcak ışık halesi
    const fireGlow = ctx.createRadialGradient(CENTER_X, CENTER_Y + 25, 10, CENTER_X, CENTER_Y + 25, 145);
    fireGlow.addColorStop(0, 'rgba(255, 140, 20, 0.55)');
    fireGlow.addColorStop(0.6, 'rgba(239, 68, 68, 0.16)');
    fireGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = fireGlow;
    ctx.beginPath();
    ctx.arc(CENTER_X, CENTER_Y + 25, 145, 0, Math.PI * 2);
    ctx.fill();

    // Taş çember (Ateş çukuru)
    ctx.fillStyle = '#44403c';
    ctx.beginPath();
    ctx.ellipse(CENTER_X, CENTER_Y + 42, 54, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#78716c';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Odunlar
    ctx.strokeStyle = '#5c3a21';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(CENTER_X - 28, CENTER_Y + 46);
    ctx.lineTo(CENTER_X + 28, CENTER_Y + 34);
    ctx.moveTo(CENTER_X + 26, CENTER_Y + 48);
    ctx.lineTo(CENTER_X - 26, CENTER_Y + 34);
    ctx.stroke();

    // Alev katmanları
    const f1 = Math.sin(now * 0.015) * 7;
    const f2 = Math.cos(now * 0.019) * 6;
    drawFlame(CENTER_X, CENTER_Y + 38, 34, 68 + f1, '#ef4444');
    drawFlame(CENTER_X + f2 * 0.5, CENTER_Y + 40, 22, 50 - f1 * 0.6, '#f97316');
    drawFlame(CENTER_X, CENTER_Y + 42, 12, 30 + f2 * 0.4, '#fef08a');

    // Yükselen ateş kıvılcımları
    for (const e of embers) {
      e.y -= e.vy * dt;
      e.x += (e.vx + Math.sin(now * 0.006 + e.y * 0.05) * 14) * dt;
      e.alpha -= 0.45 * dt;
      if (e.alpha <= 0 || e.y < CENTER_Y - 120) {
        e.x = CENTER_X + (Math.random() - 0.5) * 50;
        e.y = CENTER_Y + 30;
        e.alpha = 0.8 + Math.random() * 0.2;
      }
      ctx.fillStyle = `rgba(255, 200, 80, ${Math.max(0, e.alpha)})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Aktif takım/şehir bayrağı (Tier 2+ hediyelerde davulcu-zurnacı açar)
    if (flagBuff && now < flagBuff.until) {
      const fx = CENTER_X;
      const fy = CENTER_Y - 105;
      ctx.save();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(fx, fy + 65);
      ctx.lineTo(fx, fy - 42);
      ctx.stroke();

      const wave = Math.sin(now * 0.01) * 7;
      ctx.fillStyle = flagBuff.faction.primary;
      ctx.beginPath();
      ctx.moveTo(fx, fy - 42);
      ctx.quadraticCurveTo(fx + 55, fy - 52 + wave, fx + 115, fy - 38 - wave);
      ctx.lineTo(fx + 115, fy + 4 - wave);
      ctx.quadraticCurveTo(fx + 55, fy - 8 + wave, fx, fy + 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = flagBuff.faction.secondary;
      ctx.font = '900 17px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(flagBuff.faction.code, fx + 58, fy - 14);
      ctx.restore();
    }

    // Davulcu (Sol) ve Zurnacı (Sağ)
    drawMusician(CENTER_X - 96, CENTER_Y - 12 - bounce, 'davul', now);
    drawMusician(CENTER_X + 96, CENTER_Y - 12 - bounce * 0.85, 'zurna', now);

    // Zurnadan çıkan uçuşan müzik notaları
    if (Math.random() < 0.06) {
      particles.push({
        type: 'note',
        x: CENTER_X + 60 + (Math.random() - 0.5) * 30,
        y: CENTER_Y - 45,
        vx: (Math.random() - 0.5) * 35,
        vy: -55 - Math.random() * 30,
        size: 22 + Math.random() * 8,
        color: Math.random() < 0.5 ? '#facc15' : '#38bdf8',
        life: 1.0,
        decay: 0.65
      });
    }
  }

  function drawFlame(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.quadraticCurveTo(x - w * 0.35, y - h * 0.65, x, y - h);
    ctx.quadraticCurveTo(x + w * 0.35, y - h * 0.65, x + w / 2, y);
    ctx.closePath();
    ctx.fill();
  }

  function drawMusician(x, y, role, now) {
    ctx.save();
    ctx.translate(x, y);

    // Gölge
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 44, 24, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Gövde (Yöresel yelek)
    ctx.fillStyle = role === 'davul' ? '#b91c1c' : '#1d4ed8';
    ctx.beginPath();
    ctx.roundRect(-18, -4, 36, 38, 10);
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Kafa
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(0, -20, 15, 0, Math.PI * 2);
    ctx.fill();

    // Fes / Şapka
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(-13, -38, 26, 12);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-13, -29, 26, 3);

    // Bıyık
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-8, -15);
    ctx.quadraticCurveTo(0, -19, 8, -15);
    ctx.stroke();

    if (role === 'davul') {
      // Büyük Davul
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(14, 14, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(14, 14, 16, 0, Math.PI * 2);
      ctx.fill();

      // Tokmak vuruş animasyonu
      const hit = Math.sin(beatTime * Math.PI * 2) * 0.6;
      ctx.save();
      ctx.translate(28, 2);
      ctx.rotate(-0.6 + hit);
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-22, 16);
      ctx.stroke();
      ctx.restore();
    } else {
      // Zurna
      const tilt = Math.sin(now * 0.012) * 0.14;
      ctx.save();
      ctx.translate(-8, -14);
      ctx.rotate(tilt);
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.lineTo(-42, -9);
      ctx.lineTo(-42, 9);
      ctx.lineTo(0, 3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  function drawVipBillboard(now) {
    if (!billboard || now >= billboard.until) return;

    const bw = 310;
    const bh = 225;
    const bx = CENTER_X - bw / 2;
    const by = 480;

    ctx.save();
    // Parlayan altın çerçeve
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 28;
    ctx.fillStyle = 'rgba(17, 10, 32, 0.92)';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 22);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Üst etiket
    ctx.fillStyle = '#facc15';
    ctx.font = '900 18px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🌟 VIP SAHNE EKRANI 🌟', CENTER_X, by + 28);

    // Avatar
    drawAvatarCircle(CENTER_X, by + 100, 50, billboard.avatar, billboard.nickname, '#facc15', 4);

    // İsim & Hediye
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 24px "Segoe UI", sans-serif';
    ctx.fillText(billboard.nickname.slice(0, 16), CENTER_X, by + 178);

    ctx.fillStyle = '#fde047';
    ctx.font = '800 17px "Segoe UI", sans-serif';
    ctx.fillText(`${billboard.giftName} • 💎 ${billboard.diamonds}`, CENTER_X, by + 206);
    ctx.restore();
  }

  function drawZabitaVan(now, dt) {
    if (now >= zabitaRaidUntil) return;
    zabitaVanX += 310 * dt;
    if (zabitaVanX > STAGE_W + 260) zabitaVanX = -260;

    const vx = zabitaVanX;
    const vy = CENTER_Y + 205;

    ctx.save();
    ctx.translate(vx, vy);

    // Gölge
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 48, 118, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Minibüs gövdesi
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(-115, -48, 230, 88, 18);
    ctx.fill();
    ctx.stroke();

    // Lacivert şerit
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(-112, -4, 224, 24);

    // ZABITA yazısı
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🚨 ZABITA 🚨', 0, 15);

    // Ön cam
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.roundRect(52, -38, 52, 30, 6);
    ctx.fill();

    // Tepe lambası (kırmızı / mavi yanıp söner)
    const redOn = Math.floor(now / 120) % 2 === 0;
    ctx.fillStyle = redOn ? '#ef4444' : '#3b82f6';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.roundRect(-24, -64, 48, 16, 6);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Tekerlekler
    [-68, 68].forEach((wx) => {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(wx, 42, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(wx, 42, 9, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  }

  function drawDancers(now, dt) {
    const count = dancers.length;
    if (count === 0) return;

    const inRaid = now < zabitaRaidUntil;
    const inAgaClap = agaMode && now < agaMode.until;

    // 1) Hedef pozisyonları güncelle (Halay Başı ORTADA altın sahnede, diğerleri etrafında elips halayda!)
    const ringDancers = dancers.filter((d) => !d.isLeader && !d.leaving);
    const ringCount = Math.max(1, ringDancers.length);
    let ringIdx = 0;

    for (let i = dancers.length - 1; i >= 0; i--) {
      const d = dancers[i];

      if (d.leaving) {
        d.y += 260 * dt;
        d.x += (CENTER_X - d.x) * 1.5 * dt;
        if (d.y > STAGE_H + 120) {
          dancers.splice(i, 1);
        }
        continue;
      }

      if (now < d.knockedUntil) {
        // Zabıta baskınında savrulma fiziği
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vx *= 0.92;
        d.vy *= 0.92;
        d.x = Math.max(55, Math.min(STAGE_W - 55, d.x));
        d.y = Math.max(360, Math.min(1510, d.y));
        continue;
      }

      // En çok hediye atan HALAY BAŞI veya Zabıta baskınındaki VIP kişi MEYDANIN ORTASINDA!
      if (d.isLeader || (inRaid && d.userId === zabitaVipId)) {
        const tx = CENTER_X + Math.sin(beatTime * Math.PI * 0.5) * 26;
        const ty = CENTER_Y + 150;
        d.x += (tx - d.x) * Math.min(1, dt * 6);
        d.y += (ty - d.y) * Math.min(1, dt * 6);
        const targetLeaderScale = inRaid && d.userId === zabitaVipId ? 1.65 : 1.5;
        d.scale += (targetLeaderScale - d.scale) * Math.min(1, dt * 6);
        continue;
      }

      // Diğer tüm oyuncular Halay Başının etrafında el ele tutuşabilecek mesafede halay çeker
      const dynamicRx = Math.min(ORBIT_RX, Math.max(225, 160 + ringCount * 11));
      const dynamicRy = Math.min(ORBIT_RY, Math.max(210, 150 + ringCount * 10));
      const angleStep = (Math.PI * 2) / ringCount;
      const angle = orbitPhase - ringIdx * angleStep;
      const ringFactor = ringCount > 34 && ringIdx % 2 === 1 ? 0.8 : 1.0;
      const tx = CENTER_X + Math.cos(angle) * dynamicRx * ringFactor;
      const ty = CENTER_Y + Math.sin(angle) * dynamicRy * ringFactor;
      ringIdx++;

      d.x += (tx - d.x) * Math.min(1, dt * 5.5);
      d.y += (ty - d.y) * Math.min(1, dt * 5.5);

      const desiredScale = ringCount > 40 ? 0.85 : 1.0;
      d.scale += (desiredScale - d.scale) * Math.min(1, dt * 6);
    }

    // Ortadaki Halay Başı için altın spot podyum halkası
    const centerLeader = dancers.find((d) => d.isLeader && !d.leaving);
    if (centerLeader) {
      ctx.save();
      const pulse = 1 + Math.sin(now * 0.006) * 0.07;
      const spotGrad = ctx.createRadialGradient(
        centerLeader.x, centerLeader.y + 42, 8,
        centerLeader.x, centerLeader.y + 42, 90 * pulse
      );
      spotGrad.addColorStop(0, 'rgba(250, 204, 21, 0.55)');
      spotGrad.addColorStop(0.6, 'rgba(245, 158, 11, 0.22)');
      spotGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = spotGrad;
      ctx.beginPath();
      ctx.ellipse(centerLeader.x, centerLeader.y + 42, 92 * pulse, 36 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(centerLeader.x, centerLeader.y + 42, 62 * pulse, 23 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2) Omuz hizasında kalkık dirsekler & kenetli el ele tutuşma bağı (Halay zinciri)
    if (!inRaid && ringDancers.length >= 2) {
      ctx.save();
      const armPump = Math.sin(beatTime * Math.PI * 2) * 10;
      for (let i = 0; i < ringDancers.length; i++) {
        const a = ringDancers[i];
        const b = ringDancers[(i + 1) % ringDancers.length];
        if (a.leaving || b.leaving || a.tired || b.tired) continue;
        if (now < a.knockedUntil || now < b.knockedUntil) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) > 520) continue;

        const aBounce = Math.abs(Math.sin(beatTime * Math.PI + a.bobOffset)) * 16;
        const bBounce = Math.abs(Math.sin(beatTime * Math.PI + b.bobOffset)) * 16;
        const ax = a.x;
        const ay = a.y - aBounce - 4;
        const bx = b.x;
        const by = b.y - bBounce - 4;

        // İki oyuncunun ortasında yukarı kalkık kenetlenen eller
        const handX = (ax + bx) / 2;
        const handY = (ay + by) / 2 - 22 - armPump;

        // Kolların dış konturu (koyu gölge hattı, net görünürlük)
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
        ctx.lineWidth = 12;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(handX, handY);
        ctx.lineTo(bx, by);
        ctx.stroke();

        // Beyaz gömlek kolları
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 7.5;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(handX, handY);
        ctx.lineTo(bx, by);
        ctx.stroke();

        // Kenetlenen eller (ten rengi, sıcak konturlu)
        ctx.fillStyle = '#fdba74';
        ctx.strokeStyle = '#9a3412';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(handX, handY, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3) Y eksenine göre derinlik sıralaması (öndekiler üstte çizilir)
    const sorted = dancers.slice().sort((a, b) => a.y - b.y);
    for (const d of sorted) {
      drawSingleDancer(d, now, inAgaClap);
    }
  }

  function drawSingleDancer(d, now, inAgaClap) {
    const knocked = now < d.knockedUntil;
    const goldBuff = now < (d.goldBuffUntil || 0);
    const isGlowing = now < (d.glowUntil || 0);
    const s = (d.scale || 1.0) * 1.18; // Mobilde çok daha net ve canlı görünüm

    // Ritim zıplaması, omuz titretmesi ve halay salınımı
    const activeDance = !d.tired && !knocked;
    const stepBounce = activeDance ? Math.abs(Math.sin(beatTime * Math.PI + d.bobOffset)) * 16 : 0;
    const sway = activeDance ? Math.sin(beatTime * Math.PI + d.bobOffset) * 0.11 : 0;
    const legPhase = activeDance ? Math.sin(beatTime * Math.PI * 2 + d.bobOffset) : 0;

    ctx.save();
    ctx.translate(d.x, d.y - stepBounce);
    ctx.scale(s, s);
    if (knocked) {
      ctx.rotate(Math.PI * 0.45);
    } else {
      ctx.rotate(sway);
    }

    // Zemin gölgesi
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 44 + stepBounce * 0.45, 25, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Halay Başı / Altın Yelek / Beğeni ışık halesi
    if (d.isLeader || goldBuff || isGlowing) {
      ctx.save();
      const auraColor = d.isLeader ? '#facc15' : goldBuff ? '#fbbf24' : '#f472b6';
      ctx.strokeStyle = auraColor;
      ctx.lineWidth = d.isLeader ? 4 : 3;
      ctx.shadowColor = auraColor;
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.ellipse(0, 2, 34, 44, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // ---- ŞALVAR & YEMENİ AYAKKABILAR ----
    const leftFootY = d.tired ? 34 : 38 - Math.max(0, legPhase) * 9;
    const rightFootY = d.tired ? 34 : 38 - Math.max(0, -legPhase) * 9;
    const leftFootX = d.tired ? -14 : -10 - Math.max(0, legPhase) * 4;
    const rightFootX = d.tired ? 14 : 10 + Math.max(0, -legPhase) * 4;

    // Koyu şalvar (bol paçalı yöresel pantolon)
    ctx.fillStyle = '#1e1b2e';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-16, 16);
    ctx.quadraticCurveTo(-20, 29, leftFootX - 4, leftFootY - 3);
    ctx.lineTo(leftFootX + 6, leftFootY - 3);
    ctx.quadraticCurveTo(0, 27, rightFootX - 6, rightFootY - 3);
    ctx.lineTo(rightFootX + 4, rightFootY - 3);
    ctx.quadraticCurveTo(20, 29, 16, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Kırmızı/altın yemeni ayakkabılar
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.ellipse(leftFootX, leftFootY, 8, 4.5, -0.15, 0, Math.PI * 2);
    ctx.ellipse(rightFootX, rightFootY, 8, 4.5, 0.15, 0, Math.PI * 2);
    ctx.fill();

    // ---- BEYAZ GÖMLEK & İŞLEMELİ CEPKEN YELEK ----
    const vestColor = goldBuff ? '#f59e0b' : (d.faction?.primary || '#dc2626');
    const trimColor = goldBuff ? '#fef08a' : (d.faction?.secondary || '#facc15');

    // Beyaz gömlek omuzları ve gövdesi
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.roundRect(-20, -9, 40, 27, 10);
    ctx.fill();

    // Yöresel Yelek (Sol ve sağ kanat, ortası V yakalı işlemeli)
    ctx.fillStyle = vestColor;
    ctx.beginPath();
    ctx.roundRect(-18, -9, 36, 26, 8);
    ctx.fill();

    // Ortadaki beyaz gömlek V yakası
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-6, -9);
    ctx.lineTo(6, -9);
    ctx.lineTo(0, 8);
    ctx.closePath();
    ctx.fill();

    // Yelek altın sırma kenar şeridi
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-18, -9, 36, 26, 8);
    ctx.stroke();

    // Bel Kuşağı (renkli yöresel kuşak)
    ctx.fillStyle = trimColor;
    ctx.beginPath();
    ctx.roundRect(-18, 13, 36, 6.5, 3);
    ctx.fill();

    // Kollar (Ağa düğününde alkış, normalde kalkık halay kolları)
    const armLift = activeDance ? Math.sin(beatTime * Math.PI * 2 + d.bobOffset) * 5 : 0;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    if (inAgaClap && !d.isLeader && !knocked) {
      const clap = Math.abs(Math.sin(now * 0.018 + d.bobOffset)) * 9;
      ctx.beginPath();
      ctx.moveTo(-18, -2);
      ctx.lineTo(-9 + clap, -12);
      ctx.moveTo(18, -2);
      ctx.lineTo(9 - clap, -12);
      ctx.stroke();
    } else if (!d.tired) {
      ctx.beginPath();
      ctx.moveTo(-18, -3);
      ctx.lineTo(-26, -15 - armLift);
      ctx.moveTo(18, -3);
      ctx.lineTo(26, -15 - armLift);
      ctx.stroke();
      // Eller
      ctx.fillStyle = '#fdba74';
      ctx.beginPath();
      ctx.arc(-26, -15 - armLift, 4.5, 0, Math.PI * 2);
      ctx.arc(26, -15 - armLift, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // ---- KAFA (PROFİL FOTOĞRAFI / PARLAK BAŞ HARF AVATARI) ----
    const headY = d.tired ? -16 : -27;
    drawAvatarCircle(
      0,
      headY,
      21,
      d.avatar,
      d.nickname,
      d.isLeader ? '#facc15' : trimColor,
      d.isLeader ? 4 : 2.8
    );

    // Halay Başı: Geleneksel Fes + Altın Taç + Işıklı İpek Mendil
    if (d.isLeader) {
      // Kırmızı Fes
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.moveTo(-14, headY - 19);
      ctx.lineTo(-11, headY - 34);
      ctx.lineTo(11, headY - 34);
      ctx.lineTo(14, headY - 19);
      ctx.closePath();
      ctx.fill();

      // Sallanan siyah püskül
      const tassel = Math.sin(now * 0.014) * 5;
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, headY - 34);
      ctx.quadraticCurveTo(14, headY - 30, 16 + tassel, headY - 17);
      ctx.stroke();

      // Altın Taç şeridi
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-15, headY - 18);
      ctx.lineTo(-17, headY - 29);
      ctx.lineTo(-6, headY - 23);
      ctx.lineTo(0, headY - 33);
      ctx.lineTo(6, headY - 23);
      ctx.lineTo(17, headY - 29);
      ctx.lineTo(15, headY - 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Dev Işıklı İpek Mendil (sağ elde dalgalanır)
      const w1 = Math.sin(now * 0.016) * 16;
      const w2 = Math.cos(now * 0.016) * 12;
      ctx.save();
      ctx.translate(26, -16 - armLift);
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = 24;
      const mendilGrad = ctx.createLinearGradient(0, 0, 44, 18);
      mendilGrad.addColorStop(0, '#ffffff');
      mendilGrad.addColorStop(0.5, '#fef08a');
      mendilGrad.addColorStop(1, '#f59e0b');
      ctx.fillStyle = mendilGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(16, -24 + w1, 38, -14 + w2, 48, 8 + w1);
      ctx.bezierCurveTo(32, 24 + w2, 14, 20 + w1 * 0.4, 0, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Savrulmuşsa dönen baş dönmesi yıldızları
    if (knocked) {
      ctx.fillStyle = '#facc15';
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💫', Math.cos(now * 0.01) * 18, headY - 28);
    }

    ctx.restore();

    // ---- Etiketler (Döndürülmemiş, net okunaklı) ----
    const topY = d.y - stepBounce - 56 * s;

    // Şehir / Takım Rozeti (Halay Başı için özel altın taç rozeti)
    if (d.isLeader) {
      ctx.save();
      ctx.font = '900 15px "Segoe UI", sans-serif';
      const crownLabel = d.totalDiamonds > 0
        ? `👑 HALAY BAŞI • 💎 ${d.totalDiamonds}`
        : '👑 HALAY BAŞI';
      const tw = ctx.measureText(crownLabel).width + 18;
      ctx.fillStyle = '#b45309';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(d.x - tw / 2, topY - 24, tw, 22, 11);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(crownLabel, d.x, topY - 13);
      ctx.restore();
    } else if (d.faction && d.faction.code) {
      ctx.save();
      ctx.font = '800 13px "Segoe UI", sans-serif';
      const badgeText = d.faction.code;
      const tw = ctx.measureText(badgeText).width + 14;
      ctx.fillStyle = d.faction.primary;
      ctx.strokeStyle = d.faction.secondary;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(d.x - tw / 2, topY - 20, tw, 18, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, d.x, topY - 11);
      ctx.restore();
    }

    // İsim etiketi
    ctx.save();
    ctx.font = d.isLeader ? '900 17px "Segoe UI", sans-serif' : '700 14px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    const shortName = d.nickname.length > 12 ? d.nickname.slice(0, 11) + '…' : d.nickname;
    const nw = ctx.measureText(shortName).width + 12;
    ctx.beginPath();
    ctx.roundRect(d.x - nw / 2, topY + 1, nw, 19, 6);
    ctx.fill();
    ctx.fillStyle = d.isLeader ? '#fef08a' : '#ffffff';
    ctx.fillText(shortName, d.x, topY + 15);
    ctx.restore();

    // Enerji Barı (ayak altında)
    const barW = 44;
    const barY = d.y + 45 * s;
    ctx.fillStyle = 'rgba(0,0,0,0.68)';
    ctx.fillRect(d.x - barW / 2, barY, barW, 5);
    const pct = Math.max(0, Math.min(1, d.energy / 100));
    ctx.fillStyle = pct > 0.45 ? '#4ade80' : pct > 0.2 ? '#facc15' : '#ef4444';
    ctx.fillRect(d.x - barW / 2, barY, barW * pct, 5);

    // Yorulma balonu
    if (d.tired && !knocked) {
      const pulse = 1 + Math.sin(now * 0.008) * 0.05;
      ctx.save();
      ctx.translate(d.x, topY - 34);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(220, 38, 38, 0.92)';
      ctx.beginPath();
      ctx.roundRect(-78, -14, 156, 24, 12);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 13px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💤 Yoruldum! Beğeni at!', 0, 2);
      ctx.restore();
    }
  }

  function updateAndDrawParticles(now, dt) {
    // Para & Konfeti Yağmuru üretici
    if (now < moneyRainUntil) {
      if (Math.random() < 0.7) spawnMoneyAndConfetti(3);
    }

    // Havai Fişek üretici
    if (now < fireworksUntil) {
      if (Math.random() < 0.08) spawnFireworkExplosion();
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= p.decay * dt;
      if (p.life <= 0 || p.y > STAGE_H + 50) {
        particles.splice(i, 1);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.type === 'spark') {
        p.vy += 220 * dt;
        p.vx *= 0.98;
      } else if (p.type === 'confetti' || p.type === 'money') {
        p.rot += p.vrot * dt;
        p.x += Math.sin(now * 0.005 + p.rot) * 28 * dt;
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      if (p.type === 'heart') {
        ctx.font = `${p.size}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('❤️', p.x, p.y);
      } else if (p.type === 'note') {
        ctx.font = `900 ${p.size}px sans-serif`;
        ctx.fillStyle = p.color;
        ctx.textAlign = 'center';
        ctx.fillText('🎵', p.x, p.y);
      } else if (p.type === 'money') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.font = `${p.size}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('💵', 0, 0);
      } else if (p.type === 'confetti') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      } else if (p.type === 'spark') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Uçan yazılar
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const f = floatingTexts[i];
      f.y += f.vy * dt;
      f.life -= 0.75 * dt;
      if (f.life <= 0) {
        floatingTexts.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.life);
      ctx.font = '900 22px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = f.color;
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 4;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  // ============================================================================
  // ANA 60 FPS RENDER DÖNGÜSÜ
  // ============================================================================

  let lastFrameTs = performance.now();

  function frame(ts) {
    const dt = Math.min(0.05, (ts - lastFrameTs) / 1000);
    lastFrameTs = ts;
    const now = Date.now();

    // Dinamik hız & BPM hesapla
    if (now < feverUntil) {
      targetSpeedMultiplier = 3.0;
    } else if (now < speedBuffUntil) {
      targetSpeedMultiplier = 1.6;
    } else {
      targetSpeedMultiplier = 1.0 + Math.min(0.35, dancers.length * 0.006);
    }
    speedMultiplier += (targetSpeedMultiplier - speedMultiplier) * Math.min(1, dt * 3);

    // Web Audio BPM senkronizasyonu
    if (window.HalayAudio) {
      window.HalayAudio.setTempoMultiplier(speedMultiplier);
    }

    // Zabıta & Ağa modu bitiş kontrolü
    if (now >= zabitaRaidUntil && fxOverlay.classList.contains('siren-active')) {
      fxOverlay.classList.remove('siren-active');
    }
    if (agaMode && now >= agaMode.until) {
      agaMode = null;
      agaBanner.classList.add('hidden');
      fxOverlay.classList.remove('aga-gold-active');
    }

    orbitPhase += 0.42 * speedMultiplier * dt;
    beatTime += 2.1 * speedMultiplier * dt;

    // Katmanları çiz
    drawVillageSquare(now);
    drawFirePitAndMusicians(now, dt);
    drawDancers(now, dt);
    drawVipBillboard(now);
    drawZabitaVan(now, dt);
    updateAndDrawParticles(now, dt);

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
