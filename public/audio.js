/**
 * Meydan Halayı Pro — Web Audio API Prosedürel Davul-Zurna Sentezleyici & Efekt Motoru
 * Telif hakkı riski %0 — Halay hızına göre BPM dinamik olarak artar/azalır.
 */

(function () {
  let audioCtx = null;
  let masterGain = null;
  let isEnabled = false;
  let tempoMultiplier = 1.0;
  let stepIndex = 0;
  let nextStepTime = 0;
  let schedulerTimer = null;

  // Hicaz / Anadolu Halay makamı frekansları (Hz)
  const HICAZ_SCALE = [
    440.0,  // A4
    466.16, // Bb4
    554.37, // C#5
    587.33, // D5
    659.25, // E5
    698.46, // F5
    783.99, // G5
    880.0   // A5
  ];

  // 16 adımlık enerjik halay zurna ezgisi (-1 = sus)
  const ZURNA_PATTERN = [
    3, 3, 4, 3, 2, 3, 4, 5,
    4, 3, 2, 1, 2, 3, 0, -1,
    3, 4, 5, 6, 5, 4, 3, 2,
    3, 2, 1, 0, 2, 1, 0, -1
  ];

  // Davul vuruş kalıbı (D = Düm/Tokmak, T = Tek/Çubuk, 0 = sessiz)
  const DAVUL_PATTERN = [
    'D', 0, 'T', 'T', 'D', 0, 'T', 0,
    'D', 'D', 'T', 0, 'D', 'T', 'T', 0
  ];

  function initContext() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return false;
      audioCtx = new AudioContextClass();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.35;
      masterGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return true;
  }

  function playDavulDum(time) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, time);
    osc.frequency.exponentialRampToValueAtTime(48, time + 0.16);

    gain.gain.setValueAtTime(0.85, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(time);
    osc.stop(time + 0.24);
  }

  function playDavulTek(time) {
    // Çubuk vuruşu (filtreli kısa gürültü + tiz darbe)
    const bufferSize = Math.floor(audioCtx.sampleRate * 0.06);
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }

    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, time);
    filter.Q.setValueAtTime(1.8, time);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.45, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.06);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    noise.start(time);
  }

  function playZurnaNote(time, freq, duration) {
    const osc = audioCtx.createOscillator();
    const vibrato = audioCtx.createOscillator();
    const vibratoGain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();
    const gain = audioCtx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    // Hafif yöresel vibrato
    vibrato.frequency.setValueAtTime(7.5, time);
    vibratoGain.gain.setValueAtTime(7, time);
    vibrato.connect(vibratoGain);
    vibratoGain.connect(osc.frequency);

    // Kamışlı enstrüman formant filtresi
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1450, time);
    filter.Q.setValueAtTime(2.6, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.18, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    osc.start(time);
    vibrato.start(time);
    osc.stop(time + duration + 0.02);
    vibrato.stop(time + duration + 0.02);
  }

  function scheduler() {
    if (!isEnabled || !audioCtx) return;
    const baseBpm = 112;
    const effectiveBpm = Math.min(240, baseBpm * Math.max(0.85, tempoMultiplier));
    const stepDur = 60 / effectiveBpm / 2; // 8'lik nota adımı

    while (nextStepTime < audioCtx.currentTime + 0.14) {
      const dHit = DAVUL_PATTERN[stepIndex % DAVUL_PATTERN.length];
      if (dHit === 'D') playDavulDum(nextStepTime);
      else if (dHit === 'T') playDavulTek(nextStepTime);

      const noteIdx = ZURNA_PATTERN[stepIndex % ZURNA_PATTERN.length];
      if (noteIdx >= 0) {
        playZurnaNote(nextStepTime, HICAZ_SCALE[noteIdx], stepDur * 0.88);
      }

      nextStepTime += stepDur;
      stepIndex++;
    }
  }

  function startMusic() {
    if (!initContext()) return;
    isEnabled = true;
    nextStepTime = audioCtx.currentTime + 0.05;
    if (!schedulerTimer) {
      schedulerTimer = setInterval(scheduler, 40);
    }
    updateButtons();
  }

  function stopMusic() {
    isEnabled = false;
    if (schedulerTimer) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
    updateButtons();
  }

  function toggleAudio() {
    if (isEnabled) stopMusic();
    else startMusic();
    return isEnabled;
  }

  function updateButtons() {
    const stageBtn = document.getElementById('audio-toggle-btn');
    const simBtn = document.getElementById('btn-sim-audio');
    if (stageBtn) {
      stageBtn.textContent = isEnabled ? '🔊 Ses Açık (M)' : '🔇 Ses Kapalı (Tıkla Aç)';
      stageBtn.classList.toggle('audio-on', isEnabled);
    }
    if (simBtn) {
      simBtn.textContent = isEnabled ? '🔇 Sesi Kapat' : '🔊 Davul-Zurna Sesi Aç';
    }
  }

  // ============================================================================
  // PROSEDÜREL EFEKT SESLERİ (SFX)
  // ============================================================================

  function playJoin() {
    if (!isEnabled || !audioCtx) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(640, t + 0.12);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  function playLike() {
    if (!isEnabled || !audioCtx) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.08);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  // Tier 1: Zılgıt + Güçlü Davul Vuruşu
  function playZilgit() {
    if (!isEnabled || !audioCtx) return;
    const t = audioCtx.currentTime;
    playDavulDum(t);
    playDavulDum(t + 0.18);

    const osc = audioCtx.createOscillator();
    const lfo = audioCtx.createOscillator();
    const lfoGain = audioCtx.createGain();
    const gain = audioCtx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180, t);
    osc.frequency.linearRampToValueAtTime(1320, t + 0.35);
    osc.frequency.linearRampToValueAtTime(980, t + 0.7);

    // Hızlı zılgıt titremesi
    lfo.frequency.setValueAtTime(22, t);
    lfoGain.gain.setValueAtTime(110, t);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.32, t + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.72);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + 0.75);
    lfo.stop(t + 0.75);
  }

  // Tier 2: Para Yağmuru (Altın sikke tınıları)
  function playMoneyRain() {
    if (!isEnabled || !audioCtx) return;
    const notes = [1046.5, 1318.5, 1567.98, 2093.0];
    notes.forEach((freq, idx) => {
      const t = audioCtx.currentTime + idx * 0.08;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  // Tier 3: Havai Fişek Patlaması
  function playFirework() {
    if (!isEnabled || !audioCtx) return;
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
    filter.frequency.setValueAtTime(950, t);
    filter.frequency.exponentialRampToValueAtTime(180, t + 0.35);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    noise.start(t);
  }

  // Tier 4: Zabıta Sireni
  function playZabitaSiren() {
    if (!isEnabled || !audioCtx) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sawtooth';

    for (let i = 0; i < 6; i++) {
      const st = t + i * 0.45;
      osc.frequency.setValueAtTime(620, st);
      osc.frequency.linearRampToValueAtTime(1120, st + 0.22);
      osc.frequency.linearRampToValueAtTime(620, st + 0.44);
    }

    gain.gain.setValueAtTime(0.24, t);
    gain.gain.setValueAtTime(0.24, t + 2.5);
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

  // Kalabalık Alkış
  function playApplause() {
    if (!isEnabled || !audioCtx) return;
    for (let i = 0; i < 8; i++) {
      setTimeout(() => {
        if (isEnabled && audioCtx) playDavulTek(audioCtx.currentTime);
      }, i * 110 + Math.random() * 40);
    }
  }

  // Ağa Düğünü Türkçe TTS Anonsu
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
    } catch (_) {
      // TTS desteklenmiyorsa sessizce geç
    }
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
    stageBtn.addEventListener('click', () => {
      toggleAudio();
    });
  }
})();
