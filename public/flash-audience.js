(() => {
  const $ = id => document.getElementById(id), socket = io();
  let state = { ...StrikeFlash.defaults }, slot = 0, opted = false, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let baseServer = Date.now(), basePerf = performance.now(), synced = false, wake = null;
  let torchTrack = null, torchStream = null, torchValue = false, torchBusy = false, torchGeneration = 0, torchPending = false, lastTorch = 0;
  let token;
  try { token = sessionStorage.getItem('strikeone-flash-token'); if (!token) { token = crypto.randomUUID(); sessionStorage.setItem('strikeone-flash-token', token); } }
  catch (error) { token = Math.random().toString(36).slice(2); }
  const now = () => baseServer + performance.now() - basePerf;
  const ready = () => socket.emit('flash:ready', { ready:opted, torch:!!torchTrack });
  function stopHardware() {
    torchGeneration++;
    torchStream?.getTracks().forEach(track => track.stop());
    torchTrack = null; torchStream = null; torchValue = false; torchBusy = false;
    $('phoneTorch').textContent = 'Enable flashlight'; $('phoneTorch').setAttribute('aria-pressed', 'false');
    ready();
  }
  async function enableHardware() {
    if (!opted || reduced || torchPending || !socket.connected || document.hidden) return;
    if (!navigator.mediaDevices?.getUserMedia) { $('showStatus').textContent = 'Hardware flashlight unavailable. Screen show is still ready.'; return; }
    const generation = ++torchGeneration; torchPending = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:{ ideal:'environment' }, width:{ ideal:320 } }, audio:false });
      if (generation !== torchGeneration || !opted || reduced || document.hidden || !socket.connected) { stream.getTracks().forEach(track => track.stop()); return; }
      const track = stream.getVideoTracks()[0];
      if (!track?.getCapabilities?.().torch) { stream.getTracks().forEach(track => track.stop()); $('showStatus').textContent = 'This browser/device has no hardware torch. Enjoy the screen colors.'; return; }
      torchStream = stream; torchTrack = track;
      $('phoneTorch').textContent = 'Flashlight ready — tap to disable'; $('phoneTorch').setAttribute('aria-pressed', 'true'); ready();
    } catch (error) { $('showStatus').textContent = 'Camera permission was not granted or torch is unavailable. Screen show still works.'; }
    finally { torchPending = false; }
  }
  async function driveTorch(value) {
    if (!torchTrack || torchBusy || value === torchValue || performance.now() - lastTorch < 140) return;
    const track = torchTrack, generation = torchGeneration; torchBusy = true; lastTorch = performance.now();
    try { await track.applyConstraints({ advanced:[{ torch:value }] }); if (generation === torchGeneration) torchValue = value; }
    catch (error) { if (generation === torchGeneration) { stopHardware(); $('showStatus').textContent = 'Hardware torch stopped. Screen effects continue.'; } }
    finally { if (generation === torchGeneration) torchBusy = false; }
  }
  async function syncClock() {
    let best = Infinity;
    for (let i = 0; i < 3 && socket.connected; i++) {
      const start = performance.now();
      await new Promise(resolve => socket.timeout(2500).emit('flash:clock', (error, result) => {
        const end = performance.now(), rtt = end - start;
        if (!error && typeof result?.serverTime === 'number' && rtt < best) { best = rtt; baseServer = result.serverTime + rtt / 2; basePerf = end; synced = true; }
        resolve();
      }));
    }
  }
  socket.on('connect', () => {
    $('flashConnection').textContent = 'LIVE / SYNCING'; synced = false;
    socket.timeout(5000).emit('flash:join', { token }, (error, result) => {
      if (error || !result?.state) { $('flashConnection').textContent = 'JOIN FAILED — RELOAD'; return; }
      state = result.state; slot = result.slot; baseServer = state.serverTime; basePerf = performance.now(); ready();
      syncClock().then(() => { if (socket.connected) $('flashConnection').textContent = synced ? 'LIVE / SYNCED' : 'LIVE / APPROX SYNC'; });
    });
  });
  socket.on('flash:state', next => { if (next.revision >= state.revision) state = next; });
  socket.on('disconnect', () => { $('flashConnection').textContent = 'OFFLINE / LIGHTS OFF'; stopHardware(); $('lightWash').style.opacity = 0; });
  setInterval(() => { if (socket.connected) syncClock(); }, 30000);
  async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch (error) {} }
  async function join(gentle) {
    if (!gentle && !$('flashConsent').checked) { $('consentStatus').textContent = 'Please accept the flashing-light notice, or choose reduced motion.'; return; }
    opted = true; reduced = gentle || reduced; $('showConsent').hidden = true; $('audienceControls').hidden = false;
    $('showStatus').textContent = 'You are part of the show. Keep this page open and visible.';
    $('phoneReduce').setAttribute('aria-pressed', String(reduced)); $('phoneReduce').textContent = reduced ? 'Reduced motion: ON' : 'Reduce motion';
    ready(); keepAwake();
    if ($('torchConsent').checked && !reduced) enableHardware();
  }
  $('joinShow').onclick = () => join(false); $('joinGentle').onclick = () => join(true);
  $('phoneTorch').onclick = () => { if (torchTrack) stopHardware(); else if (reduced) $('showStatus').textContent = 'Hardware flashing is disabled in reduced-motion mode.'; else enableHardware(); };
  $('phoneReduce').onclick = () => {
    reduced = !reduced; if (reduced) stopHardware();
    $('phoneReduce').setAttribute('aria-pressed', String(reduced)); $('phoneReduce').textContent = reduced ? 'Reduced motion: ON' : 'Reduce motion';
  };
  $('phoneFullscreen').onclick = async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); }
    catch (error) { $('showStatus').textContent = 'Fullscreen is unavailable. Hide browser controls manually if supported.'; }
    keepAwake();
  };
  $('phoneLeave').onclick = () => { opted = false; stopHardware(); wake?.release(); wake = null; $('showConsent').hidden = false; $('audienceControls').hidden = true; $('flashConsent').checked = false; particles = []; };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { stopHardware(); wake?.release(); wake = null; } else if (opted) keepAwake(); });
  window.addEventListener('pagehide', () => { opted = false; stopHardware(); wake?.release(); });
  const canvas = $('fireworks'), ctx = canvas.getContext('2d');
  let particles = [], lastBurst = 0, lastFrame = 0, lastText = '', lastSize = '';
  function paintFireworks(active, time, delta) {
    const size = innerWidth + ':' + innerHeight;
    if (size !== lastSize) { canvas.width = innerWidth; canvas.height = innerHeight; lastSize = size; }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!active) { particles = []; return; }
    if (time - lastBurst > 650 && particles.length < 500) {
      lastBurst = time; const x = canvas.width * (0.15 + Math.random() * 0.7), y = canvas.height * (0.15 + Math.random() * 0.45);
      for (let i = 0; i < 60; i++) { const angle = i * Math.PI * 2 / 60, speed = 45 + Math.random() * 150; particles.push({ x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,life:1,color:state.palette[i % state.palette.length] }); }
    }
    for (const p of particles) { p.x += p.vx * delta; p.y += p.vy * delta; p.vy += 45 * delta; p.life -= delta / 1.8; ctx.globalAlpha = Math.max(0,p.life); ctx.fillStyle = p.color; ctx.fillRect(p.x,p.y,3,3); }
    ctx.globalAlpha = 1; particles = particles.filter(p => p.life > 0);
  }
  function frame(timestamp) {
    requestAnimationFrame(frame);
    if (timestamp - lastFrame < 30) return;
    const delta = Math.min(0.06, (timestamp - lastFrame) / 1000); lastFrame = timestamp;
    const enabled = opted && socket.connected && !document.hidden, result = StrikeFlash.sample(state, slot, now());
    const active = enabled && result.active;
    $('lightWash').style.background = reduced ? state.palette[slot % state.palette.length] : result.color;
    $('lightWash').style.opacity = active ? reduced ? state.brightness * 0.3 : result.level : 0;
    driveTorch(active && !reduced && result.torch);
    const count = enabled && state.mode === 'countdown' && result.countdown > 0;
    $('countdownNumber').hidden = !count;
    const seconds = result.countdown || 0, number = seconds > 99 ? (seconds >= 86400 ? Math.floor(seconds/86400)+'d ' : '') + [Math.floor(seconds / 3600)%24,Math.floor(seconds / 60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':') : String(seconds);
    $('countdownNumber').classList.toggle('long', seconds > 99);
    const message = !enabled ? 'LIGHT UP THE NIGHT' : state.mode === 'idle' ? 'READY FOR THE NEXT CUE' : result.message;
    const text = [message,state.subtitle,count,number,state.countdownLabel].join('|');
    if (text !== lastText) { lastText = text; $('showMessage').textContent = message; $('showSubtitle').textContent = opted ? state.subtitle : 'Your phone. Part of something bigger.'; $('countdownNumber').textContent = number; $('showEyebrow').textContent = count ? state.countdownLabel : result.celebrating ? 'A NEW BEGINNING. TOGETHER.' : 'STRIKEONE / LIVE LIGHT EXPERIENCE'; }
    paintFireworks(active && result.fireworks && !reduced, timestamp, delta);
  }
  requestAnimationFrame(frame);
})();
