/**
 * Meydan Halayı Pro — Geliştirici Simülatör Paneli ([H] Tuşu ile Açılır/Kapanır)
 * Canlı TikTok bağlantısı + tüm monetization senaryolarını tek tıkla test etme modülü.
 */

(function () {
  const panel = document.getElementById('sim-panel');
  const closeBtn = document.getElementById('sim-close-btn');
  const usernameInput = document.getElementById('tiktok-username-input');
  const connectBtn = document.getElementById('btn-tiktok-connect');
  const disconnectBtn = document.getElementById('btn-tiktok-disconnect');
  const statusText = document.getElementById('tiktok-status-text');
  const livePill = document.getElementById('live-pill');
  const factionSelect = document.getElementById('sim-faction-select');

  const btnBot1 = document.getElementById('btn-bot-1');
  const btnBot20 = document.getElementById('btn-bot-20');
  const btnLike500 = document.getElementById('btn-like-500');
  const btnRivalBoost = document.getElementById('btn-rival-boost');
  const btnTier1 = document.getElementById('btn-tier-1');
  const btnTier2 = document.getElementById('btn-tier-2');
  const btnTier3 = document.getElementById('btn-tier-3');
  const btnTier4 = document.getElementById('btn-tier-4');
  const btnMegaAga = document.getElementById('btn-mega-aga');
  const btnSimAudio = document.getElementById('btn-sim-audio');
  const btnSimClear = document.getElementById('btn-sim-clear');
  const musicStyleSelect = document.getElementById('sim-music-style');
  const mp3Input = document.getElementById('sim-mp3-input');
  const mp3ClearBtn = document.getElementById('btn-mp3-clear');

  if (musicStyleSelect) {
    musicStyleSelect.addEventListener('change', () => {
      if (window.HalayAudio) {
        window.HalayAudio.setStyle(musicStyleSelect.value, musicStyleSelect.value !== 'auto');
      }
    });
  }

  if (mp3Input) {
    mp3Input.addEventListener('change', () => {
      if (window.HalayAudio && mp3Input.files && mp3Input.files.length > 0) {
        window.HalayAudio.loadCustomFiles(mp3Input.files);
      }
    });
  }

  if (mp3ClearBtn) {
    mp3ClearBtn.addEventListener('click', () => {
      if (mp3Input) mp3Input.value = '';
      if (window.HalayAudio) window.HalayAudio.clearCustomPlaylist();
    });
  }

  function togglePanel() {
    panel.classList.toggle('hidden');
  }

  // [H] tuşu ile paneli aç/kapat, [M] tuşu ile sesi aç/kapat
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

    if (e.key === 'h' || e.key === 'H') {
      e.preventDefault();
      togglePanel();
    } else if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      if (window.HalayAudio) window.HalayAudio.toggleAudio();
    }
  });

  closeBtn.addEventListener('click', togglePanel);

  function emitSim(type, extra = {}) {
    if (!window.HalaySocket) return;
    window.HalaySocket.emit('sim:action', {
      type,
      factionCode: factionSelect.value || null,
      ...extra
    });
  }

  // Simülasyon Butonları
  btnBot1.addEventListener('click', () => emitSim('add_bot'));
  btnBot20.addEventListener('click', () => emitSim('add_bulk_bots', { count: 20 }));
  btnLike500.addEventListener('click', () => emitSim('like_rain', { count: 500 }));
  btnRivalBoost.addEventListener('click', () => emitSim('rival_boost', { pair: Math.random() < 0.5 ? 'cities' : 'teams' }));
  btnTier1.addEventListener('click', () => emitSim('gift_tier1'));
  btnTier2.addEventListener('click', () => emitSim('gift_tier2'));
  btnTier3.addEventListener('click', () => emitSim('gift_tier3'));
  btnTier4.addEventListener('click', () => emitSim('gift_tier4'));
  btnMegaAga.addEventListener('click', () => emitSim('gift_mega_aga'));
  btnSimClear.addEventListener('click', () => emitSim('clear_all'));

  btnSimAudio.addEventListener('click', () => {
    if (window.HalayAudio) window.HalayAudio.toggleAudio();
  });

  // Canlı TikTok Bağlantı İşlemleri
  connectBtn.addEventListener('click', () => {
    const username = usernameInput.value.trim();
    if (!username) {
      statusText.textContent = 'Lütfen geçerli bir TikTok kullanıcı adı yazın.';
      statusText.className = 'sim-status err';
      return;
    }
    if (window.HalaySocket) {
      window.HalaySocket.emit('tiktok:connect', { username });
    }
  });

  usernameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') connectBtn.click();
  });

  disconnectBtn.addEventListener('click', () => {
    if (window.HalaySocket) {
      window.HalaySocket.emit('tiktok:disconnect');
    }
  });

  function updateTikTokStatus(st) {
    if (!st) return;
    if (st.username && !usernameInput.value) {
      usernameInput.value = st.username;
    }

    if (st.connecting) {
      statusText.textContent = `Bağlanılıyor: @${st.username}...`;
      statusText.className = 'sim-status';
      connectBtn.disabled = true;
      disconnectBtn.classList.remove('hidden');
      livePill.textContent = 'BAĞLANIYOR';
      livePill.classList.remove('is-live');
    } else if (st.connected) {
      const viewers = st.viewerCount ? ` • 👁️ ${st.viewerCount}` : '';
      statusText.textContent = `🟢 Canlı Bağlı: @${st.username}${viewers}`;
      statusText.className = 'sim-status ok';
      connectBtn.disabled = false;
      connectBtn.classList.add('hidden');
      disconnectBtn.classList.remove('hidden');
      livePill.textContent = 'CANLI';
      livePill.classList.add('is-live');
    } else {
      statusText.textContent = st.lastError
        ? `🔴 Hata: ${st.lastError}`
        : 'Durum: Bağlı değil (Simülasyon Modu)';
      statusText.className = st.lastError ? 'sim-status err' : 'sim-status';
      connectBtn.disabled = false;
      connectBtn.classList.remove('hidden');
      disconnectBtn.classList.add('hidden');
      livePill.textContent = 'DEMO';
      livePill.classList.remove('is-live');
    }
  }

  if (window.HalaySocket) {
    window.HalaySocket.on('tiktok:status', updateTikTokStatus);
  }

  window.HalaySimulator = {
    togglePanel,
    updateTikTokStatus
  };
})();
