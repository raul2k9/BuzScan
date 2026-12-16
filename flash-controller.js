const path = require('path');
const crypto = require('crypto');
const Engine = require('./public/flash-engine');

module.exports = function createFlashController(app, io) {
  let state = { ...Engine.defaults, palette:[...Engine.defaults.palette], seed:crypto.randomInt(1000000) };
  let statsTimer = null;
  const snapshot = () => ({ ...state, palette:[...state.palette], serverTime:Date.now() });
  function stats() {
    const members = io.sockets.adapter.rooms.get('flash-audience') || new Set();
    let ready = 0, torches = 0;
    for (const id of members) {
      const data = io.sockets.sockets.get(id)?.data.flash;
      if (data?.ready) ready++;
      if (data?.torch) torches++;
    }
    return { connected:members.size, ready, torches };
  }
  function notifyStats() {
    if (statsTimer) return;
    statsTimer = setTimeout(() => { statsTimer = null; io.to('admin').emit('flash:stats', stats()); }, 500);
    statsTimer.unref?.();
  }
  function validate(config) {
    if (!config || typeof config !== 'object' || Array.isArray(config)) return 'Invalid show settings.';
    const allowed = ['pattern','bpm','brightness','screen','torch','palette','distribution','groups','message','subtitle','countdownLabel','celebrationMessage','autoFireworks','celebrationSeconds','countdownAt'];
    for (const [key, value] of Object.entries(config)) {
      if (!allowed.includes(key)) return 'Unknown show setting: ' + key;
      if (['message','subtitle','countdownLabel','celebrationMessage'].includes(key) && (typeof value !== 'string' || value.length > 240)) return 'Messages must contain at most 240 characters.';
      if (['screen','torch','autoFireworks'].includes(key) && typeof value !== 'boolean') return 'Invalid switch value.';
      if (key === 'pattern' && (typeof value !== 'string' || !Object.hasOwn(Engine.patterns, value))) return 'Unknown light pattern.';
      if (key === 'distribution' && !['together','groups','random'].includes(value)) return 'Invalid color distribution.';
      if (key === 'palette' && (!Array.isArray(value) || value.length < 1 || value.length > 8 || value.some(color => typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)))) return 'Choose 1–8 six-digit hex colors.';
      const ranges = { bpm:[30,120], brightness:[0.1,1], groups:[2,8], celebrationSeconds:[5,90], countdownAt:[0,Date.now() + 400 * 86400000] };
      if (ranges[key] && (typeof value !== 'number' || !Number.isFinite(value) || value < ranges[key][0] || value > ranges[key][1])) return 'Out-of-range setting: ' + key;
      if (['groups','celebrationSeconds'].includes(key) && !Number.isInteger(value)) return 'Use a whole number for ' + key;
    }
    return null;
  }
  app.get('/flash', (req, res) => res.sendFile(path.join(__dirname, 'public', 'flash.html')));
  return {
    snapshot,
    connect(socket) {
      socket.on('flash:clock', cb => { if (typeof cb === 'function') cb({ serverTime:Date.now() }); });
      socket.on('flash:join', (data = {}, cb) => {
        const token = typeof data?.token === 'string' && /^[a-zA-Z0-9-]{1,64}$/.test(data.token) ? data.token : socket.id;
        socket.data.flash = { slot:Engine.hash(token), ready:false, torch:false };
        socket.join('flash-audience');
        if (typeof cb === 'function') cb({ state:snapshot(), slot:socket.data.flash.slot });
        notifyStats();
      });
      socket.on('flash:ready', data => {
        if (!socket.data.flash) return;
        socket.data.flash.ready = data?.ready === true;
        socket.data.flash.torch = data?.torch === true;
        notifyStats();
      });
      socket.on('admin:flashGet', cb => {
        if (!socket.data.admin || typeof cb !== 'function') return;
        cb({ state:snapshot(), stats:stats() });
      });
      socket.on('admin:flash', (data = {}, cb) => {
        const reply = typeof cb === 'function' ? cb : () => {};
        if (!socket.data.admin) return reply({ error:'Not authorized.' });
        if (!data || !['apply','play','blackout','countdown','fireworks','shuffle'].includes(data.action)) return reply({ error:'Unknown flash action.' });
        const config = data.config ?? {}, error = validate(config);
        if (error) return reply({ error });
        const next = { ...state, ...config, palette:[...(config.palette || state.palette)] };
        if (data.action === 'countdown' && (!next.countdownAt || next.countdownAt < Date.now() + 2000)) return reply({ error:'Choose a countdown target at least two seconds in the future.' });
        if (data.action === 'blackout') next.mode = 'idle';
        if (data.action === 'play') { next.mode = 'show'; next.countdownAt = 0; }
        if (data.action === 'countdown') next.mode = 'countdown';
        if (data.action === 'fireworks') { next.mode = 'fireworks'; next.autoFireworks = true; }
        if (data.action === 'shuffle') next.seed = crypto.randomInt(1000000);
        next.startAt = Date.now() + 1000;
        next.revision = state.revision + 1;
        state = next;
        io.to('flash-audience').to('admin').emit('flash:state', snapshot());
        reply({ ok:true, state:snapshot() });
      });
      socket.on('disconnect', () => { if (socket.data.flash) notifyStats(); });
    },
  };
};
