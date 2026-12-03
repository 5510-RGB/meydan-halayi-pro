/**
 * Meydan Halayı Pro — Zengin Prosedürel Davul-Zurna Sentezleyici & Efekt Motoru
 * Telif hakkı riski %0 — TikTok LIVE Studio Browser Source'ta otomatik başlar.
 */

(function () {
  let audioCtx = null;
  let masterGain = null;
  let droneOsc = null;
  let droneGain = null;
  let isEnabled = false;
  let tempoMultiplier = 1.0;
  let stepIndex = 0;
  let nextStepTime = 0;
  let schedulerTimer = null;

  // Anadolu Halay / Hicaz Makamı (D karar — parlak ve enerjik)
  const SCALE = [
    293.66, // 0: D4
    311.13, // 1: Eb4
    369.99, // 2: F#4
    392.00, // 3: G4
    440.00, // 4: A4
    466.16, // 5: Bb4
    554.37, // 6: C#5
    587.33, // 7: D5
    622.25, // 8: Eb5
    739.99, // 9: F#5
    783.99  // 10: G5
  ];

  // 32 adımlık coşkulu halay zurna ezgisi (-1 = nefes/sus)
  const ZURNA_PATTERN = [
    7, 7, 8, 7, 6, 7, 8, 7,
    6, 5, 4, 5, 6, 7, 4, -1,
    7, 8, 9, 10, 9, 8, 7, 6,
    7, 6, 5, 4, 5, 4, 3, -1
  ];

  // Otantik 2/4 Halay Davul Ritmi (D = Güçlü Düm, d = Yumuşak Düm, T = Keskin Çubuk/Tek)
  const DAVUL_PATTERN = [
    'D', 0, 'T', 'T', 'D', 'T', 'd', 0,
    'D', 'd', 'T', 0, 'D', 'T', 'T', 'T'
  ];

  function initContext() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return false;
      audioCtx = new AudioContextClass();

      // Master compressor (yayında ses patlamasını önler, dolgun ses verir)
      const compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.15;

      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.58;
      masterGain.connect(compressor);
      compressor.connect(audioCtx.destination);

      audioCtx.onstatechange = () => {
        if (audioCtx && audioCtx.state === 'running' && isEnabled) {
          nextStepTime = audioCtx.currentTime + 0.04;
          startDrone();
        }
        updateButtons();
      };
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().then(() => {
        if (isEnabled) {
          nextStepTime = audioCtx.currentTime + 0.04;
          startDrone();
        }
        updateButtons();
      }).catch(() => {});
    }
    return true;
  }

  function startDrone() {
    if (!audioCtx || droneOsc) return;
    droneOsc = audioCtx.createOscillator();
    const filter = audioCtx.createBiquadFilter();
    droneGain = audioCtx.createGain();

    droneOsc.type = 'sawtooth';
    droneOsc.frequency.value = 146.83; // D3 dem sesi
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    droneGain.gain.value = 0.055;

    droneOsc.connect(filter);
    filter.connect(droneGain);
    droneGain.connect(masterGain);
    droneOsc.start();
  }

  function stopDrone() {
    if (droneOsc) {
      try { droneOsc.stop(); } catch (_) {}
      droneOsc.disconnect();
      droneOsc = null;
    }
    if (droneGain) {
      droneGain.disconnect();
      droneGain = null;
    }
  }

  function playDavulDum(time, accent = 1.0) {
    // Tokmak gövdesi (derin bas vuruş)
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(52, time + 0.16);

    gain.gain.setValueAtTime(0.95 * accent, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(time);
    osc.stop(time + 0.26);

    // Deri çarpma vuruşu (attack punch)
    const clickOsc = audioCtx.createOscillator();
    const clickGain = audioCtx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(240, time);
    clickOsc.frequency.exponentialRampToValueAtTime(80, time + 0.04);
    clickGain.gain.setValueAtTime(0.35 * accent, time);
    clickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    clickOsc.connect(clickGain);
    clickGain.connect(masterGain);
    clickOsc.start(time);
    clickOsc.stop(time + 0.05);
  }

  function playDavulTek(time) {
    // İnce çubuk (keskin tiz ritim)
    const bufferSize = Math.floor(audioCtx.sampleRate * 0.055);
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.22));
    }

    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, time);
    filter.Q.setValueAtTime(2.0, time);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.55, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.055);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    noise.start(time);
  }

  function playZurnaNote(time, freq, duration) {
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const vibrato = audioCtx.createOscillator();
    const vibratoGain = audioCtx.createGain();
    const formant1 = audioCtx.createBiquadFilter();
    const formant2 = audioCtx.createBiquadFilter();
    const gain = audioCtx.createGain();

    // Çift kamışlı zurna tınısı (hafif detune + oktav parlaklığı)
    osc1.type = 'sawtooth';
    osc2.type = 'square';
    osc1.frequency.setValueAtTime(freq * 0.992, time);
    osc1.frequency.exponentialRampToValueAtTime(freq, time + 0.025); // yöresel kaydırma
    osc2.frequency.setValueAtTime(freq * 1.003, time);

    vibrato.frequency.setValueAtTime(6.8, time);
    vibratoGain.gain.setValueAtTime(6.5, time);
    vibrato.connect(vibratoGain);
    vibratoGain.connect(osc1.frequency);
    vibratoGain.connect(osc2.frequency);

    formant1.type = 'bandpass';
    formant1.frequency.setValueAtTime(1350, time);
    formant1.Q.setValueAtTime(2.2, time);

    formant2.type = 'peaking';
    formant2.frequency.setValueAtTime(2600, time);
    formant2.gain.setValueAtTime(5, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.22, time + 0.02);
    gain.gain.setValueAtTime(0.18, time + duration * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    const mix = audioCtx.createGain();
    mix.gain.value = 0.5;
    osc1.connect(mix);
    osc2.connect(mix);
    mix.connect(formant1);
    formant1.connect(formant2);
    formant2.connect(gain);
    gain.connect(masterGain);

    osc1.start(time);
    osc2.start(time);
    vibrato.start(time);
    osc1.stop(time + duration + 0.02);
    osc2.stop(time + duration + 0.02);
    vibrato.stop(time + duration + 0.02);
  }

  function scheduler() {
    if (!isEnabled || !audioCtx || audioCtx.state !== 'running') return;
    const baseBpm = 118;
    const effectiveBpm = Math.min(240, baseBpm * Math.max(0.85, tempoMultiplier));
    const stepDur = 60 / effectiveBpm / 2;

    if (nextStepTime < audioCtx.currentTime - 0.2) {
      nextStepTime = audioCtx.currentTime + 0.04;
    }

    while (nextStepTime < audioCtx.currentTime + 0.14) {
      const dHit = DAVUL_PATTERN[stepIndex % DAVUL_PATTERN.length];
      if (dHit === 'D') playDavulDum(nextStepTime, 1.0);
      else if (dHit === 'd') playDavulDum(nextStepTime, 0.65);
      else if (dHit === 'T') playDavulTek(nextStepTime);

      const noteIdx = ZURNA_PATTERN[stepIndex % ZURNA_PATTERN.length];
      if (noteIdx >= 0) {
        playZurnaNote(nextStepTime, SCALE[noteIdx], stepDur * 0.9);
      }

      nextStepTime += stepDur;
      stepIndex++;
    }
  }

  function startMusic(fromUserGesture = false) {
    if (!initContext()) return;
    isEnabled = true;
    nextStepTime = audioCtx.currentTime + 0.05;
    startDrone();
    // Safari'de ses donanımını uyandırmak için kullanıcı tıklaması içinde anında ilk vuruşu çal
    if (fromUserGesture && audioCtx) {
      try {
        audioCtx.resume();
        playDavulDum(audioCtx.currentTime + 0.01, 0.9);
      } catch (_) {}
    }
    if (!schedulerTimer) {
      schedulerTimer = setInterval(scheduler, 35);
    }
    updateButtons();
  }

  function stopMusic() {
    isEnabled = false;
    stopDrone();
    if (schedulerTimer) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
    updateButtons();
  }

  function toggleAudio() {
    const actuallyRunning = isEnabled && audioCtx && audioCtx.state === 'running';
    if (actuallyRunning) {
      stopMusic();
    } else {
      startMusic(true);
    }
    return isEnabled;
  }

  function updateButtons() {
    const stageBtn = document.getElementById('audio-toggle-btn');
    const simBtn = document.getElementById('btn-sim-audio');
    const running = isEnabled && audioCtx && audioCtx.state === 'running';
    if (stageBtn) {
      stageBtn.textContent = running ? '🔊 Ses Açık (M)' : '🔇 Sesi Başlat (Tıkla)';
      stageBtn.classList.toggle('audio-on', running);
    }
    if (simBtn) {
      simBtn.textContent = isEnabled ? '🔇 Sesi Kapat' : '🔊 Davul-Zurna Sesi Aç';
    }
  }

  // ============================================================================
  // PROSEDÜREL EFEKT SESLERİ (SFX)
  // ============================================================================

  function playJoin() {
    if (!isEnabled || !audioCtx || audioCtx.state !== 'running') return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(680, t + 0.12);
    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  function playLike() {
    if (!isEnabled || !audioCtx || audioCtx.state !== 'running') return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(560, t);
    osc.frequency.exponentialRampToValueAtTime(920, t + 0.08);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  function playZilgit() {
    if (!isEnabled || !audioCtx || audioCtx.state !== 'running') return;
    const t = audioCtx.currentTime;
    playDavulDum(t, 1.2);
    playDavulDum(t + 0.16, 1.1);

    const osc = audioCtx.createOscillator();
    const lfo = audioCtx.createOscillator();
    const lfoGain = audioCtx.createGain();
    const gain = audioCtx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180, t);
    osc.frequency.linearRampToValueAtTime(1340, t + 0.35);
    osc.frequency.linearRampToValueAtTime(980, t + 0.72);

    lfo.frequency.setValueAtTime(24, t);
    lfoGain.gain.setValueAtTime(115, t);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.35, t + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.74);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + 0.76);
    lfo.stop(t + 0.76);
  }

  function playMoneyRain() {
    if (!isEnabled || !audioCtx || audioCtx.state !== 'running') return;
    const notes = [1046.5, 1318.5, 1567.98, 2093.0];
    notes.forEach((freq, idx) => {
      const t = audioCtx.currentTime + idx * 0.08;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  function playFirework() {
    if (!isEnabled || !audioCtx || audioCtx.state !== 'running') return;
    const t = audioCtx.currentTime;
    const bufferSize = Math.floor(audioCtx.sampleRate * 0.35);
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.22));
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(980, t);
    filter.frequency.exponentialRampToValueAtTime(160, t + 0.35);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.55, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    noise.start(t);
  }

  function playZabitaSiren() {
    if (!isEnabled || !audioCtx || audioCtx.state !== 'running') return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sawtooth';

    for (let i = 0; i < 6; i++) {
      const st = t + i * 0.45;
      osc.frequency.setValueAtTime(620, st);
      osc.frequency.linearRampToValueAtTime(1140, st + 0.22);
      osc.frequency.linearRampToValueAtTime(620, st + 0.44);
    }

    gain.gain.setValueAtTime(0.28, t);
    gain.gain.setValueAtTime(0.28, t + 2.5);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 2.8);

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, t);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    osc.start(t);
    osc.stop(t + 2.85);
  }

  function playApplause() {
    if (!isEnabled || !audioCtx || audioCtx.state !== 'running') return;
    for (let i = 0; i < 8; i++) {
      setTimeout(() => {
        if (isEnabled && audioCtx && audioCtx.state === 'running') playDavulTek(audioCtx.currentTime);
      }, i * 110 + Math.random() * 40);
    }
  }

  function speakAgaAnnouncement(nickname) {
    if (!isEnabled) return;
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(
          `Dikkat! Meydanın yeni ağası ${nickname}! ${nickname} Ağanın düğünü başladı, alkışlar!`
        );
        utter.lang = 'tr-TR';
        utter.rate = 1.02;
        utter.pitch = 1.0;
        window.speechSynthesis.speak(utter);
      }
    } catch (_) {}
  }

  window.HalayAudio = {
    toggleAudio,
    startMusic,
    stopMusic,
    isEnabled: () => isEnabled,
    setTempoMultiplier: (m) => { tempoMultiplier = m; },
    playJoin,
    playLike,
    playZilgit,
    playMoneyRain,
    playFirework,
    playZabitaSiren,
    playApplause,
    speakAgaAnnouncement
  };

  // Sahnedeki mini ses butonunu bağla
  const stageBtn = document.getElementById('audio-toggle-btn');
  if (stageBtn) {
    stageBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleAudio();
    });
  }

  // TikTok LIVE Studio Browser Source'ta otomatik başlatmayı dene + ilk tıklamada kilidi aç
  function tryAutoStart() {
    startMusic();
    setTimeout(updateButtons, 300);
  }

  window.addEventListener('load', tryAutoStart);

  function unlockOnGesture() {
    if (!audioCtx || audioCtx.state !== 'running') {
      startMusic(true);
    } else {
      window.removeEventListener('click', unlockOnGesture);
      window.removeEventListener('touchstart', unlockOnGesture);
      window.removeEventListener('keydown', unlockOnGesture);
    }
  }
  window.addEventListener('click', unlockOnGesture);
  window.addEventListener('touchstart', unlockOnGesture);
  window.addEventListener('keydown', unlockOnGesture);
})();
