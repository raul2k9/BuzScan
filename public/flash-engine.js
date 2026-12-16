(function(root) {
  const patterns = { pulse:'United pulse', heartbeat:'Double heartbeat', wave:'Audience wave', sparkle:'Scattered stars', rainbow:'Rainbow flow', solid:'Steady glow' };
  const defaults = { mode:'idle', pattern:'pulse', bpm:60, brightness:0.7, screen:true, torch:false, palette:['#ff2851','#722eff','#10d8e8','#ffcf33'], distribution:'groups', groups:4, message:'LIGHT UP THE NIGHT', subtitle:'One crowd. One rhythm.', countdownLabel:'THE NEXT CHAPTER BEGINS IN', celebrationMessage:'HAPPY NEW YEAR!', autoFireworks:true, celebrationSeconds:30, countdownAt:0, startAt:0, revision:0, seed:1 };
  function hash(text) {
    let value = 2166136261;
    for (const char of String(text)) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
    return value >>> 0;
  }
  function sample(state, slot, now) {
    const s = { ...defaults, ...state }, beat = Math.max(s.pattern === 'heartbeat' ? 1000 : 500, 60000 / s.bpm);
    const elapsed = Math.max(0, now - s.startAt), cycle = Math.floor(elapsed / beat), group = hash(slot + ':' + s.seed) % s.groups;
    const shift = s.pattern === 'wave' ? group / s.groups : s.pattern === 'sparkle' ? (hash(slot + ':' + s.seed) % 1000) / 1000 : 0;
    const phase = ((elapsed / beat - shift) % 1 + 1) % 1;
    const countdown = s.mode === 'countdown' ? Math.max(0, Math.ceil((s.countdownAt - now) / 1000)) : null;
    const celebrationStart = s.mode === 'fireworks' ? s.startAt : s.countdownAt;
    const celebrating = (s.mode === 'fireworks' || (s.mode === 'countdown' && now >= s.countdownAt)) && now >= celebrationStart && now < celebrationStart + s.celebrationSeconds * 1000;
    const ended = (s.mode === 'fireworks' || (s.mode === 'countdown' && now >= s.countdownAt)) && now >= celebrationStart + s.celebrationSeconds * 1000;
    const active = s.mode !== 'idle' && now >= s.startAt && !ended;
    let level = s.pattern === 'solid' || s.pattern === 'rainbow' ? 1 : s.pattern === 'heartbeat' ? (phase < 0.16 || (phase >= 0.5 && phase < 0.66) ? 1 : 0.08) : 0.08 + 0.92 * Math.pow((1 + Math.cos(phase * Math.PI * 2)) / 2, 2);
    let colorIndex = s.distribution === 'groups' ? group : s.distribution === 'random' ? hash(slot + ':' + s.seed) : cycle;
    if (s.pattern === 'rainbow' || celebrating) colorIndex += Math.floor(elapsed / 1600);
    const color = s.palette[colorIndex % s.palette.length];
    let torch = s.pattern === 'solid' || s.pattern === 'rainbow' ? true : s.pattern === 'heartbeat' ? phase < 0.16 || (phase >= 0.5 && phase < 0.66) : phase < 0.4;
    if (elapsed < shift * beat) { level = 0.08; torch = false; }
    if (celebrating) { level = 0.6 + 0.4 * Math.sin(elapsed / 900) ** 2; torch = elapsed % 1200 < 450; }
    return { active, color, level:active && s.screen ? level * s.brightness : 0, torch:active && s.torch && torch, countdown, celebrating, fireworks:celebrating && s.autoFireworks, ended, message:celebrating || ended ? s.celebrationMessage : s.message, subtitle:s.subtitle, group:group + 1, phase };
  }
  const api = { patterns, defaults, hash, sample };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.StrikeFlash = api;
})(typeof window === 'undefined' ? globalThis : window);
