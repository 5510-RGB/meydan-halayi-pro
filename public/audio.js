/**
 * Meydan Halayı Pro — Otantik Anadolu & Doğu Halay Müzik Motoru
 * 4 Yöresel Halay Tarzı (Şewko, Reyhani, Cıda, Şemame) + Davul + Zurna + Erbane/Def + Bağlama
 * + Kendi MP3 Halay Listeni Yükleme Desteği ([H] Panelinden)
 */

(function () {
  let audioCtx = null;
  let masterGain = null;
  let droneOsc = null;
  let droneGain = null;
  let isEnabled = false;
  let tempoMultiplier = 1.0;
  let stepIndex = 0;
  let barCount = 0;
  let nextStepTime = 0;
  let schedulerTimer = null;

  // Özel MP3 çalma listesi (Kullanıcı kendi MP3'lerini yüklerse otomatik bu çalar)
  let customPlaylist = []; // [{ name, url }]
  let customTrackIdx = 0;
  let customAudioEl = null;
  let useCustomPlaylist = false;

  // ============================================================================
  // 5 OTANTİK TÜRK HALAY & HORON EZGİSİ (ŞEMMAME, ŞEVKO, HORON 7/8, REYHANİ, CIDA)
  // ============================================================================

  const NOTES = {
    A4: 440.00,
    Bb4: 466.16,
    B4: 493.88,
    C5: 523.25,
    Cs5: 554.37,
    D5: 587.33,
    Eb5: 622.25,
    E5: 659.25,
    F5: 698.46,
    Fs5: 739.99,
    G5: 783.99,
    A5: 880.00
  };

  const STYLES = {
    semame: {
      id: 'semame',
      label: '💃 Şemmame (Otantik Halay)',
      instrument: 'zurna',
      baseBpm: 124,
      droneFreq: 110.0, // A2
      // Gerçek Şemmame solfej melodisi: Do Re Mi Si Re Re | Do Do Si La | La Si Do Si La Do Si Si | Si Do Re Do Si Re | Do Do Si La | La Si Do Re Si Do La
      zurna: [
        NOTES.C5, NOTES.D5, NOTES.E5, NOTES.B4, NOTES.D5, NOTES.D5, NOTES.C5, NOTES.C5,
        NOTES.B4, NOTES.A4, null, NOTES.A4, NOTES.B4, NOTES.C5, NOTES.B4, NOTES.A4,
        NOTES.C5, NOTES.B4, NOTES.B4, null, NOTES.B4, NOTES.C5, NOTES.D5, NOTES.C5,
        NOTES.B4, NOTES.D5, NOTES.C5, NOTES.C5, NOTES.B4, NOTES.A4, NOTES.C5, NOTES.A4
      ],
      davul: ['D', 0, 'T', 'T', 'D', 0, 'T', 'd', 'D', 'T', 'T', 0, 'D', 'T', 'D', 'T'],
      erbane: [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0],
      sazChord: [220, 329.63, 440]
    },
    sewko: {
      id: 'sewko',
      label: '🔥 Şevko / Delilo',
      instrument: 'zurna',
      baseBpm: 116,
      droneFreq: 110.0, // A2
      zurna: [
        NOTES.E5, NOTES.E5, NOTES.F5, NOTES.E5, NOTES.D5, NOTES.E5, NOTES.D5, NOTES.C5,
        NOTES.D5, NOTES.D5, NOTES.E5, NOTES.D5, NOTES.C5, NOTES.Bb4, NOTES.A4, null,
        NOTES.C5, NOTES.D5, NOTES.E5, NOTES.F5, NOTES.E5, NOTES.D5, NOTES.C5, NOTES.D5,
        NOTES.C5, NOTES.Bb4, NOTES.A4, NOTES.Bb4, NOTES.A4, NOTES.A4, null, null
      ],
      davul: ['D', 0, 'T', 'T', 'D', 'T', 'D', 0, 'D', 'd', 'T', 'T', 'D', 0, 'T', 'T'],
      erbane: [1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 1, 1, 1, 0],
      sazChord: [220, 329.63, 440]
    },
    horon: {
      id: 'horon',
      label: '🌊 Karadeniz Horon (7/8 Kemençe)',
      instrument: 'kemence',
      baseBpm: 146,
      droneFreq: 146.83, // D3
      // Otantik 7/8 (3+2+2) Sıksara / Horon kemençe teması: Re Sol Re Sol Sol Fa Mi | Mi Fa Sol Re | Re La La Sol Sol Fa
      zurna: [
        NOTES.D5, NOTES.G5, NOTES.D5, NOTES.G5, NOTES.G5, NOTES.F5, NOTES.E5,
        NOTES.E5, NOTES.F5, NOTES.G5, NOTES.D5, NOTES.D5, NOTES.C5, NOTES.D5,
        NOTES.D5, NOTES.G5, NOTES.D5, NOTES.G5, NOTES.G5, NOTES.F5, NOTES.E5,
        NOTES.D5, NOTES.A5, NOTES.A5, NOTES.G5, NOTES.G5, NOTES.F5, NOTES.D5
      ],
      // 7/8 Aksak Horon Davul Kalıbı (D-T-T | D-T | D-T)
      davul: ['D', 'T', 'T', 'D', 'T', 'D', 'T', 'D', 'T', 'T', 'D', 'T', 'D', 'T'],
      erbane: [1, 1, 1, 1, 0, 1, 0, 1, 1, 1, 1, 0, 1, 0],
      sazChord: [293.66, 440, 587.33]
    },
    reyhani: {
      id: 'reyhani',
      label: '🪘 Reyhani (Mardin / Urfa)',
      instrument: 'zurna',
      baseBpm: 122,
      droneFreq: 146.83, // D3
      zurna: [
        NOTES.D5, NOTES.E5, NOTES.F5, NOTES.E5, NOTES.D5, NOTES.Cs5, NOTES.D5, NOTES.E5,
        NOTES.F5, NOTES.G5, NOTES.F5, NOTES.E5, NOTES.D5, NOTES.Cs5, NOTES.D5, null,
        NOTES.A5, NOTES.G5, NOTES.F5, NOTES.E5, NOTES.F5, NOTES.E5, NOTES.D5, NOTES.Cs5,
        NOTES.D5, NOTES.E5, NOTES.D5, NOTES.Cs5, NOTES.D5, NOTES.D5, null, null
      ],
      davul: ['D', 'T', 0, 'T', 'D', 0, 'T', 'T', 'D', 'T', 'd', 'T', 'D', 'T', 0, 'T'],
      erbane: [1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 0, 1],
      sazChord: [293.66, 440, 587.33]
    },
    cida: {
      id: 'cida',
      label: '⚡ Cıda / Hızlı Govend',
      instrument: 'zurna',
      baseBpm: 132,
      droneFreq: 110.0, // A2
      zurna: [
        NOTES.A5, NOTES.G5, NOTES.E5, NOTES.G5, NOTES.A5, NOTES.G5, NOTES.E5, NOTES.D5,
        NOTES.E5, NOTES.G5, NOTES.E5, NOTES.D5, NOTES.C5, NOTES.D5, NOTES.E5, null,
        NOTES.D5, NOTES.E5, NOTES.G5, NOTES.E5, NOTES.D5, NOTES.C5, NOTES.Bb4, NOTES.A4,
        NOTES.C5, NOTES.D5, NOTES.C5, NOTES.Bb4, NOTES.A4, NOTES.A4, null, null
      ],
      davul: ['D', 0, 'T', 'D', 'T', 'T', 'D', 'T', 'D', 0, 'T', 'D', 'D', 'T', 'T', 0],
      erbane: [1, 0, 1, 1, 1, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1, 1],
      sazChord: [220, 261.63, 329.63]
    }
  };

  const STYLE_ORDER = ['semame', 'sewko', 'horon', 'reyhani', 'cida'];
  let currentStyleId = 'semame';
  let autoRotateStyles = true;

  function getStyle() {
    return STYLES[currentStyleId] || STYLES.sewko;
  }

  function setStyle(styleId, manual = false) {
    if (styleId === 'auto') {
      autoRotateStyles = true;
      updateStyleUI();
      return;
    }
    if (!STYLES[styleId]) return;
    currentStyleId = styleId;
    if (manual) autoRotateStyles = false;
    if (droneOsc && audioCtx) {
      droneOsc.frequency.setTargetAtTime(STYLES[styleId].droneFreq, audioCtx.currentTime, 0.15);
    }
    updateStyleUI();
  }

  function updateStyleUI() {
    const sel = document.getElementById('sim-music-style');
    if (sel) {
      sel.value = autoRotateStyles ? 'auto' : currentStyleId;
    }
    const nowPlaying = document.getElementById('sim-now-playing');
    if (nowPlaying) {
      if (useCustomPlaylist && customPlaylist[customTrackIdx]) {
        nowPlaying.textContent = `🎵 Çalıyor (MP3): ${customPlaylist[customTrackIdx].name}`;
      } else {
        nowPlaying.textContent = `🎵 Çalıyor: ${getStyle().label}${autoRotateStyles ? ' (Otomatik Geçiş)' : ''}`;
      }
    }
  }

  // ============================================================================
  // WEB AUDIO MOTORU
  // ============================================================================

  function initContext() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return false;
      audioCtx = new AudioContextClass();

      const compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.14;

      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.6;
      masterGain.connect(compressor);
      compressor.connect(audioCtx.destination);

      audioCtx.onstatechange = () => {
        if (audioCtx && audioCtx.state === 'running' && isEnabled && !useCustomPlaylist) {
          nextStepTime = audioCtx.currentTime + 0.04;
          startDrone();
        }
        updateButtons();
      };
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().then(() => {
        if (isEnabled && !useCustomPlaylist) {
          nextStepTime = audioCtx.currentTime + 0.04;
          startDrone();
        }
        updateButtons();
      }).catch(() => {});
    }
    return true;
  }

  function startDrone() {
    if (!audioCtx || droneOsc || useCustomPlaylist) return;
    droneOsc = audioCtx.createOscillator();
    const filter = audioCtx.createBiquadFilter();
    droneGain = audioCtx.createGain();

    droneOsc.type = 'sawtooth';
    droneOsc.frequency.value = getStyle().droneFreq;
    filter.type = 'lowpass';
    filter.frequency.value = 280;
    droneGain.gain.value = 0.045;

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

  // 1) Derin Gümbürdeyen Köy Davulu (Tokmak)
  function playDavulDum(time, accent = 1.0) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(148, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.17);

    gain.gain.setValueAtTime(1.0 * accent, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.25);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(time);
    osc.stop(time + 0.27);

    const punch = audioCtx.createOscillator();
    const punchGain = audioCtx.createGain();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(260, time);
    punch.frequency.exponentialRampToValueAtTime(75, time + 0.04);
    punchGain.gain.setValueAtTime(0.38 * accent, time);
    punchGain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    punch.connect(punchGain);
    punchGain.connect(masterGain);
    punch.start(time);
    punch.stop(time + 0.05);
  }

  // 2) Keskin Çubuk (Tek)
  function playDavulTek(time) {
    const bufferSize = Math.floor(audioCtx.sampleRate * 0.05);
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.2));
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2600, time);
    filter.Q.setValueAtTime(2.2, time);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.58, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    noise.start(time);
  }

  // 3) Erbane / Def Halkaları (Şewko & Şemame'ye ruh katan ritmik şıngırtı)
  function playErbane(time) {
    const bufferSize = Math.floor(audioCtx.sampleRate * 0.045);
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;

    const hp = audioCtx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6200, time);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.16, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);

    noise.connect(hp);
    hp.connect(gain);
    gain.connect(masterGain);
    noise.start(time);
  }

  // 4) Ritmik Bağlama / Saz Tezenesi
  function playSazStrum(time, chord) {
    chord.forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const filter = audioCtx.createBiquadFilter();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time + idx * 0.008);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1900, time);
      filter.frequency.exponentialRampToValueAtTime(520, time + 0.14);

      gain.gain.setValueAtTime(0.08, time + idx * 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);
      osc.start(time + idx * 0.008);
      osc.stop(time + 0.18);
    });
  }

  // 5) Süslemeli & Trilli Yöresel Zurna
  function playZurnaNote(time, freq, duration, withOrnament = false) {
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const vibrato = audioCtx.createOscillator();
    const vibratoGain = audioCtx.createGain();
    const formant1 = audioCtx.createBiquadFilter();
    const formant2 = audioCtx.createBiquadFilter();
    const gain = audioCtx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'square';

    // Yöresel çarpma / süsleme notası (grace note)
    if (withOrnament) {
      osc1.frequency.setValueAtTime(freq * 1.06, time);
      osc1.frequency.exponentialRampToValueAtTime(freq, time + 0.035);
      osc2.frequency.setValueAtTime(freq * 1.063, time);
      osc2.frequency.exponentialRampToValueAtTime(freq * 1.003, time + 0.035);
    } else {
      osc1.frequency.setValueAtTime(freq * 0.988, time);
      osc1.frequency.exponentialRampToValueAtTime(freq, time + 0.02);
      osc2.frequency.setValueAtTime(freq * 1.003, time);
    }

    vibrato.frequency.setValueAtTime(7.2, time);
    vibratoGain.gain.setValueAtTime(7.5, time);
    vibrato.connect(vibratoGain);
    vibratoGain.connect(osc1.frequency);
    vibratoGain.connect(osc2.frequency);

    formant1.type = 'bandpass';
    formant1.frequency.setValueAtTime(1400, time);
    formant1.Q.setValueAtTime(2.4, time);

    formant2.type = 'peaking';
    formant2.frequency.setValueAtTime(2800, time);
    formant2.gain.setValueAtTime(6, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.24, time + 0.018);
    gain.gain.setValueAtTime(0.19, time + duration * 0.72);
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

  // 6) Karadeniz Kemençesi (Keskin yay çekişi + çift tel paralelliği)
  function playKemenceNote(time, freq, duration) {
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator(); // Paralel 4'lü dem teli (kemençe karakteri!)
    const filter = audioCtx.createBiquadFilter();
    const gain = audioCtx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 0.75, time); // Paralel 4'lü tel

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2200, time);
    filter.Q.setValueAtTime(1.8, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.24, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    const mix = audioCtx.createGain();
    mix.gain.value = 0.55;
    osc1.connect(mix);
    osc2.connect(mix);
    mix.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + duration + 0.02);
    osc2.stop(time + duration + 0.02);
  }

  function scheduler() {
    if (!isEnabled || useCustomPlaylist || !audioCtx || audioCtx.state !== 'running') return;
    const style = getStyle();
    const effectiveBpm = Math.min(250, style.baseBpm * Math.max(0.85, tempoMultiplier));
    const stepDur = 60 / effectiveBpm / 2;

    if (nextStepTime < audioCtx.currentTime - 0.2) {
      nextStepTime = audioCtx.currentTime + 0.04;
    }

    while (nextStepTime < audioCtx.currentTime + 0.14) {
      const dLen = style.davul.length;
      const zLen = style.zurna.length;
      const dIdx = stepIndex % dLen;
      const zIdx = stepIndex % zLen;

      const dHit = style.davul[dIdx];
      if (dHit === 'D') playDavulDum(nextStepTime, 1.0);
      else if (dHit === 'd') playDavulDum(nextStepTime, 0.65);
      else if (dHit === 'T') playDavulTek(nextStepTime);

      if (style.erbane[dIdx]) {
        playErbane(nextStepTime);
      }

      if (dIdx % 4 === 0 && style.instrument !== 'kemence') {
        playSazStrum(nextStepTime, style.sazChord);
      }

      const freq = style.zurna[zIdx];
      if (freq) {
        if (style.instrument === 'kemence') {
          playKemenceNote(nextStepTime, freq, stepDur * 0.9);
        } else {
          const ornament = zIdx % 4 === 0 || zIdx === 6 || zIdx === 22;
          playZurnaNote(nextStepTime, freq, stepDur * 0.92, ornament);
        }
      }

      nextStepTime += stepDur;
      stepIndex++;

      // Her 64 adımda otomatik mod açıksa bir sonraki Türk halay/horon ezgisine geç
      if (stepIndex % 64 === 0) {
        barCount++;
        if (autoRotateStyles && barCount % 2 === 0) {
          const nextIdx = (STYLE_ORDER.indexOf(currentStyleId) + 1) % STYLE_ORDER.length;
          currentStyleId = STYLE_ORDER[nextIdx];
          if (droneOsc) {
            droneOsc.frequency.setTargetAtTime(getStyle().droneFreq, nextStepTime, 0.15);
          }
          updateStyleUI();
        }
      }
    }
  }

  // ============================================================================
  // ÖZEL MP3 ÇALMA LİSTESİ (KULLANICI KENDİ ŞEWKO / REYHANİ / ŞEMAME MP3'ÜNÜ YÜKLEYEBİLİR)
  // ============================================================================

  function loadCustomFiles(fileList) {
    if (!fileList || fileList.length === 0) return;
    // Önceki URL'leri temizle
    customPlaylist.forEach((t) => URL.revokeObjectURL(t.url));
    customPlaylist = Array.from(fileList).map((f) => ({
      name: f.name.replace(/\.[^/.]+$/, ''),
      url: URL.createObjectURL(f)
    }));
    customTrackIdx = 0;
    useCustomPlaylist = true;
    stopDrone();

    if (!customAudioEl) {
      customAudioEl = new Audio();
      customAudioEl.addEventListener('ended', () => {
        if (customPlaylist.length === 0) return;
        customTrackIdx = (customTrackIdx + 1) % customPlaylist.length;
        playCurrentCustomTrack();
      });
    }

    isEnabled = true;
    initContext();
    playCurrentCustomTrack();
    updateButtons();
    updateStyleUI();
  }

  function playCurrentCustomTrack() {
    if (!customAudioEl || customPlaylist.length === 0) return;
    const track = customPlaylist[customTrackIdx];
    customAudioEl.src = track.url;
    customAudioEl.volume = 0.85;
    customAudioEl.playbackRate = Math.min(1.45, Math.max(0.95, 0.95 + (tempoMultiplier - 1) * 0.25));
    customAudioEl.play().catch(() => {});
    updateStyleUI();
  }

  function clearCustomPlaylist() {
    if (customAudioEl) {
      customAudioEl.pause();
      customAudioEl.src = '';
    }
    customPlaylist.forEach((t) => URL.revokeObjectURL(t.url));
    customPlaylist = [];
    useCustomPlaylist = false;
    if (isEnabled) {
      startMusic(true);
    }
    updateStyleUI();
  }

  function startMusic(fromUserGesture = false) {
    if (!initContext()) return;
    isEnabled = true;

    if (useCustomPlaylist && customAudioEl && customPlaylist.length > 0) {
      customAudioEl.play().catch(() => {});
    } else {
      nextStepTime = audioCtx.currentTime + 0.05;
      startDrone();
      if (fromUserGesture && audioCtx) {
        try {
          audioCtx.resume();
          playDavulDum(audioCtx.currentTime + 0.01, 0.9);
        } catch (_) {}
      }
      if (!schedulerTimer) {
        schedulerTimer = setInterval(scheduler, 35);
      }
    }
    updateButtons();
    updateStyleUI();
  }

  function stopMusic() {
    isEnabled = false;
    stopDrone();
    if (customAudioEl) customAudioEl.pause();
    if (schedulerTimer) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
    updateButtons();
  }

  function toggleAudio() {
    const actuallyRunning = useCustomPlaylist
      ? (isEnabled && customAudioEl && !customAudioEl.paused)
      : (isEnabled && audioCtx && audioCtx.state === 'running');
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
    const running = useCustomPlaylist
      ? (isEnabled && customAudioEl && !customAudioEl.paused)
      : (isEnabled && audioCtx && audioCtx.state === 'running');
    if (stageBtn) {
      stageBtn.textContent = running ? '🔊 Ses Açık (M)' : '🔇 Sesi Başlat (Tıkla)';
      stageBtn.classList.toggle('audio-on', running);
    }
    if (simBtn) {
      simBtn.textContent = running ? '🔇 Sesi Kapat' : '🔊 Halay Müziğini Başlat';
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
    setStyle,
    loadCustomFiles,
    clearCustomPlaylist,
    isEnabled: () => isEnabled,
    setTempoMultiplier: (m) => {
      tempoMultiplier = m;
      if (useCustomPlaylist && customAudioEl && !customAudioEl.paused) {
        customAudioEl.playbackRate = Math.min(1.45, Math.max(0.95, 0.95 + (m - 1) * 0.22));
      }
    },
    playJoin,
    playLike,
    playZilgit,
    playMoneyRain,
    playFirework,
    playZabitaSiren,
    playApplause,
    speakAgaAnnouncement
  };

  const stageBtn = document.getElementById('audio-toggle-btn');
  if (stageBtn) {
    stageBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleAudio();
    });
  }

  // Sunucudaki public/music/ klasöründe MP3 varsa otomatik yükle ve çal
  async function loadServerPlaylist() {
    try {
      const res = await fetch('/api/playlist');
      if (!res.ok) return;
      const data = await res.json();
      if (data.tracks && data.tracks.length > 0 && !useCustomPlaylist) {
        customPlaylist = data.tracks;
        customTrackIdx = 0;
        useCustomPlaylist = true;
        stopDrone();
        if (!customAudioEl) {
          customAudioEl = new Audio();
          customAudioEl.addEventListener('ended', () => {
            if (customPlaylist.length === 0) return;
            customTrackIdx = (customTrackIdx + 1) % customPlaylist.length;
            playCurrentCustomTrack();
          });
        }
        if (isEnabled) {
          playCurrentCustomTrack();
        }
        updateStyleUI();
        updateButtons();
      }
    } catch (_) {
      // Sunucuda özel MP3 yoksa dahili davul-zurna ile devam et
    }
  }

  window.addEventListener('load', () => {
    loadServerPlaylist().finally(() => {
      startMusic(false);
      setTimeout(updateButtons, 300);
      updateStyleUI();
    });
  });

  function unlockOnGesture() {
    const running = useCustomPlaylist
      ? (isEnabled && customAudioEl && !customAudioEl.paused)
      : (audioCtx && audioCtx.state === 'running');
    if (!running) {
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
