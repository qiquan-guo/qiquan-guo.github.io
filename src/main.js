// ============ hero canvas: noisy vs denoised waveform ============
(function heroWave() {
  const cv = document.getElementById('heroCanvas');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w = 0, h = 0, t = 0, raf;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = cv.clientWidth; h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  // pseudo-random deterministic noise
  function n(i, s) {
    const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453;
    return x - Math.floor(x);
  }
  // speech-like envelope: bursts with pauses
  function envelope(x) {
    const u = x / w;
    const seg = Math.sin(u * Math.PI * 3.2) * 0.5 + 0.5;
    const gate = seg > 0.42 ? 1 : 0.08;
    const fine = 0.6 + 0.4 * Math.sin(u * 47 + 1.3);
    return gate * fine;
  }

  function draw() {
    t += 0.016;
    ctx.clearRect(0, 0, w, h);
    const mid = h / 2;
    const step = Math.max(2, Math.floor(w / 320));

    // center line
    ctx.strokeStyle = 'rgba(255,255,255,.07)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();

    // noisy (gray, behind)
    ctx.beginPath();
    for (let x = 0; x <= w; x += step) {
      const env = envelope(x);
      const noiseAmp = 0.28;
      const y = mid + (env * 0.75 * Math.sin(x * 0.11 + t * 3.4) * Math.sin(x * 0.031 + t)
        + noiseAmp * (n(Math.floor(x / step), Math.floor(t * 8)) - 0.5) * 2) * (h * 0.42);
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(105,112,122,.65)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // denoised (signal amber, front)
    ctx.beginPath();
    for (let x = 0; x <= w; x += step) {
      const env = envelope(x);
      const y = mid + env * 0.75 * Math.sin(x * 0.11 + t * 3.4) * Math.sin(x * 0.031 + t) * (h * 0.42);
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#FF9E40';
    ctx.lineWidth = 1.6;
    ctx.shadowColor = 'rgba(255,158,64,.45)';
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // VAD region markers (moving highlight where envelope gates on)
    ctx.fillStyle = 'rgba(255,158,64,.06)';
    let inSeg = false, start = 0;
    for (let x = 0; x <= w; x += 4) {
      const on = envelope(x) > 0.4;
      if (on && !inSeg) { inSeg = true; start = x; }
      if ((!on || x >= w - 4) && inSeg) { ctx.fillRect(start, 0, x - start, h); inSeg = false; }
    }

    if (!reduce) raf = requestAnimationFrame(draw);
  }
  draw();
  if (reduce) return;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else raf = requestAnimationFrame(draw);
  });
})();

// ============ demo: SNR tabs + figure switch + metrics ============
(function demo() {
  const frame = document.getElementById('figFrame');
  const cap = document.getElementById('figCap');
  const audioNoisy = document.getElementById('audioNoisy');
  const audioDen = document.getElementById('audioDenoised');
  if (!frame) return;

  let snr = '10', fig = 'wave', metrics = null;
  const SNRS = ['20', '10', '5'];

  fetch('./assets/demo-metrics.json').then(r => r.json()).then(m => { metrics = m; renderBars(); }).catch(() => {});

  function renderFig() {
    frame.innerHTML = '';
    const img = document.createElement('img');
    if (fig === 'wave') {
      img.src = `./assets/figures/waveform-${snr}.svg`;
      img.alt = `SNR ${snr} dB 波形图`;
      cap.textContent = `FIG.1a — 带噪 / 降噪波形对比 · SNR = ${snr} dB · 16 kHz`;
    } else {
      img.src = `./assets/figures/spectrogram-${snr}.png`;
      img.alt = `SNR ${snr} dB 频谱图`;
      cap.textContent = `FIG.1b — 降噪前后频谱对比 · SNR = ${snr} dB · STFT`;
    }
    img.loading = 'lazy';
    frame.appendChild(img);
  }

  function renderBars() {
    if (!metrics || !metrics[snr]) return;
    const m = metrics[snr];
    const max = 25;
    document.getElementById('inVal').textContent = m.input.toFixed(1) + ' dB';
    document.getElementById('outVal').textContent = m.output.toFixed(1) + ' dB';
    document.getElementById('deltaVal').textContent = '+' + m.improvement.toFixed(1);
    document.getElementById('barIn').style.width = Math.min(100, m.input / max * 100) + '%';
    document.getElementById('barOut').style.width = Math.min(100, m.output / max * 100) + '%';
  }

  function renderAudio() {
    const wasPlayingN = !audioNoisy.paused, wasPlayingD = !audioDen.paused;
    audioNoisy.src = `./assets/audio/noisy-${snr}.wav`;
    audioDen.src = `./assets/audio/denoised-${snr}.wav`;
    if (wasPlayingN) audioNoisy.play().catch(() => {});
    if (wasPlayingD) audioDen.play().catch(() => {});
  }

  document.querySelectorAll('.snr-tabs button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.snr-tabs button').forEach(b => b.setAttribute('aria-selected', 'false'));
      btn.setAttribute('aria-selected', 'true');
      snr = btn.dataset.snr;
      renderFig(); renderBars(); renderAudio();
    });
  });
  document.querySelectorAll('.fig-switch button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.fig-switch button').forEach(b => b.setAttribute('aria-selected', 'false'));
      btn.setAttribute('aria-selected', 'true');
      fig = btn.dataset.fig;
      renderFig();
    });
  });

  renderFig(); renderBars();
})();

// ============ accordion ============
document.querySelectorAll('.qitem').forEach(item => {
  const btn = item.querySelector('button');
  const body = item.querySelector('.qbody');
  btn.addEventListener('click', () => {
    const open = item.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(open));
    body.style.maxHeight = open ? body.scrollHeight + 'px' : '0';
  });
});
// open first question by default
(function () {
  const first = document.querySelector('.qitem');
  if (first) {
    first.classList.add('open');
    first.querySelector('button').setAttribute('aria-expanded', 'true');
    const b = first.querySelector('.qbody');
    b.style.maxHeight = b.scrollHeight + 'px';
  }
})();

// ============ scroll reveal ============
(function reveal() {
  const els = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return; }
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.08 });
  els.forEach(e => io.observe(e));
})();
