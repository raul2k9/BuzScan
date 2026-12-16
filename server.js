const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const PlayerText = require('./public/player-text');
let playerText = { ...PlayerText.defaults };

const PORT = process.env.PORT || 3000;
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASS || 'admin123';

const app = express();
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 6 * 1024 * 1024 });
const flashController = require('./flash-controller')(app, io);
const responseFeatures = { answering: true, name: false, audio: false, video: false, resubmit: false };
const media = new Map();
let mediaBytes = 0;
const mediaLimit = 64 * 1024 * 1024;

// ---------- state ----------
const players = new Map(); // id -> {id, device, socketId, joinedAt}
let nextId = 1;
let torchEnabled = true;
let armed = false;          // buzzer can accept presses only when armed AND a session is live
let current = null;         // {id, startedAt, presses:[{playerId, device, pressedAt, rank}]}
let pastSessions = [];      // completed sessions
let nextSessionId = 1;
let spotlightSessionId = null;

const DEFAULT_SETTINGS = {
  vibrationType: 'pulse',
  vibrationMs: 300,
  vibrationRepeats: 3,
  soundType: 'alarm',
  volume: 0.7,
};
let settings = { ...DEFAULT_SETTINGS };

function parseDevice(ua = '') {
  const s = ua.toLowerCase();
  if (/iphone/.test(s)) return 'iPhone';
  if (/ipad|ipod/.test(s)) return 'iPad';
  if (/android/.test(s)) {
    const m = s.match(/android[^;)]*(?:;\s*([^;)]+))?/);
    let model = (m && m[1] ? m[1] : '').replace(/\b(build|wv|en-us|in)\b.*$/i, '').trim();
    return model ? 'Android · ' + model.slice(0, 30) : 'Android';
  }
  if (/windows phone/.test(s)) return 'Windows Phone';
  if (/mac os|macintosh/.test(s)) return 'Mac';
  if (/windows/.test(s)) return 'Windows PC';
  if (/linux/.test(s)) return 'Linux';
  return 'Unknown device';
}

function winnerOf(session) {
  return session?.answering === false
    ? session.presses.find(p => p.rank === (session.winnerRank || 1))
    : session?.presses.find(p => p.answerStatus === 'correct');
}

function recalculateAnswer(session) {
  const winner = winnerOf(session);
  session.resolved = !!winner;
  session.answerRank = winner?.rank || session.presses.find(p => !['wrong', 'superseded'].includes(p.answerStatus))?.rank || session.presses.length + 1;
}

function notifyAnswer(session) {
  for (const press of session.presses) {
    const player = players.get(press.playerId);
    if (!player) continue;
    io.to(player.socketId).emit('answer:turn', {
      sessionId: session.id, rank: press.rank,
      winnerId: winnerOf(session)?.playerId ?? null,
      answering: session.answering !== false,
      canAnswer: session.answering !== false && !session.resolved && press.rank === (session.answerRank || 1),
      status: press.answerStatus || 'waiting', revision: press.revision || 0,
      name: press.response?.name || '',
    });
  }
}

function adminState() {
  const presses = current
    ? current.presses.map(p => ({
        playerId: p.playerId,
        device: p.device,
        pressedAt: p.pressedAt,
        rank: p.rank,
        response: p.response,
        answerStatus: p.answerStatus,
        revision: p.revision,
      }))
    : [];
  const waiting = [...players.values()]
    .filter(pl => !presses.find(x => x.playerId === pl.id))
    .map(pl => ({ playerId: pl.id, device: pl.device, joinedAt: pl.joinedAt }));

  return {
    responseFeatures,
    playerText,
    mediaBytes,
    armed,
    sessionActive: !!current,
    sessionId: current?.id || null,
    answering: current?.answering ?? responseFeatures.answering,
    answerRank: current?.answerRank || 1,
    resolved: !!current?.resolved,
    torchEnabled,
    winnerId: winnerOf(current)?.playerId ?? null,
    spotlightSessionId,
    players: presses,           // ranked list for live leaderboard
    waiting,                    // joined but not yet pressed
    settings: { ...settings },
    sessions: pastSessions.map(s => ({
      id: s.id,
      startedAt: s.startedAt,
      endedAt: s.endedAt,
      answering: s.answering !== false,
      answerRank: s.answerRank || 1,
      resolved: !!s.resolved,
      winnerId: winnerOf(s)?.playerId ?? null,
      presses: s.presses,
    })),
  };
}

function broadcastAdminState() {
  io.to('admin').emit('state:update', adminState());
}

app.get('/api/player-text', (req, res) => {
  res.set('Cache-Control', 'no-store').json(playerText);
});

// ---------- QR ----------
app.get('/api/qr', async (req, res) => {
  try {
    const url = req.query.url || `${req.protocol}://${req.get('host')}/`;
    const dataUrl = await QRCode.toDataURL(url, {
      margin: 1, width: 420,
      color: { dark: '#0f172a', light: '#ffffff' },
    });
    res.json({ dataUrl, url });
  } catch (e) {
    res.status(500).json({ error: 'QR failed' });
  }
});

// ---------- sockets ----------
io.on('connection', (socket) => {
  socket.data = {};
  flashController.connect(socket);

  socket.on('admin:auth', ({ user, pass } = {}, cb) => {
    if (user === ADMIN_USER && pass === ADMIN_PASS) {
      socket.data.admin = true;
      socket.join('admin');
      socket.emit('admin:authed', adminState());
      if (typeof cb === 'function') cb({ ok: true });
    } else {
      socket.emit('admin:error', 'Wrong credentials');
      if (typeof cb === 'function') cb({ ok: false });
    }
  });

  socket.on('player:join', ({ device } = {}, cb) => {
    const ua = socket.handshake.headers['user-agent'] || '';
    const id = nextId++;
    players.set(id, {
      id,
      device: device || parseDevice(ua),
      socketId: socket.id,
      joinedAt: Date.now(),
    });
    socket.data.playerId = id;
    socket.emit('player:joined', {
      playerId: id,
      playerText,
      responseFeatures,
      torchEnabled,
      settings: { ...settings },
      armed,
      sessionActive: !!current,
      myRank: current?.presses.find(p => p.playerId === id)?.rank ?? null,
    });
    if (typeof cb === 'function') cb({ ok: true, playerId: id });
    broadcastAdminState();
  });

  socket.on('player:press', () => {
    const id = socket.data.playerId;
    const p = players.get(id);
    if (!p || !current || !armed) return;
    if (current.presses.find(x => x.playerId === id)) return;
    const press = {
      playerId: id,
      device: p.device,
      pressedAt: Date.now(),
      rank: current.presses.length + 1,
    };
    current.presses.push(press);
    recalculateAnswer(current);
    io.emit('player:ranked', { playerId: id, rank: press.rank, sessionId: current.id });
    notifyAnswer(current);
    broadcastAdminState();
  });

  socket.on('admin:responseFeatures', (value = {}) => {
    if (!socket.data.admin) return;
    for (const key of Object.keys(responseFeatures)) {
      if (Object.hasOwn(value, key)) responseFeatures[key] = value[key] === true;
    }
    io.emit('response:features', responseFeatures);
    if (current && current.answering !== responseFeatures.answering) {
      current.answering = responseFeatures.answering;
      for (const press of current.presses) press.revision = (press.revision || 0) + 1;
      recalculateAnswer(current);
      notifyAnswer(current);
      if (spotlightSessionId === current.id) {
        const winner = winnerOf(current);
        if (winner) io.emit('spotlight', { sessionId: current.id, winnerPlayerId: winner.playerId, rank: winner.rank });
        else { spotlightSessionId = null; io.emit('spotlight:off'); }
      }
    }
    broadcastAdminState();
  });

  socket.on('player:response', (data = {}, cb) => {
    const reply = typeof cb === 'function' ? cb : () => {};
    const { sessionId, kind } = data;
    const session = current?.id === sessionId ? current : pastSessions.find(s => s.id === sessionId);
    const press = session?.presses.find(p => p.playerId === socket.data.playerId);
    if (!press || !['name', 'audio', 'video'].includes(kind) || !responseFeatures[kind]) return reply({ error: 'This response option is disabled or no buzz was recorded.' });
    if (session.answering === false || session.resolved || press.rank !== (session.answerRank || 1)) return reply({ error: 'It is not your turn to answer.' });
    if (data.revision !== (press.revision || 0)) return reply({ error: 'Answer request changed. Please record again.' });
    if (press.answerStatus === 'submitted') return reply({ error: 'Answer already submitted. Request a resubmission first.' });
    press.response ||= {};
    if (kind !== 'name' && responseFeatures.name && !press.response.name) return reply({ error: 'Save your name before sending media.' });
    if (kind === 'name') {
      if (typeof data.text !== 'string' || !data.text.trim() || data.text.length > 60) return reply({ error: 'Enter a name (1–60 characters).' });
      press.response.name = data.text.trim();
    } else {
      const types = { audio: ['audio/webm', 'audio/mp4', 'audio/ogg'], video: ['video/webm', 'video/mp4'] };
      const mime = String(data.mime || '').split(';')[0];
      if (!types[kind]?.includes(mime) || !Buffer.isBuffer(data.bytes) || !data.bytes.length || data.bytes.length > 5 * 1024 * 1024) return reply({ error: 'Unsupported media or file exceeds 5 MB.' });
      const key = `${sessionId}:${press.playerId}:${kind}`;
      const otherKind = kind === 'audio' ? 'video' : 'audio';
      const otherKey = `${sessionId}:${press.playerId}:${otherKind}`;
      const old = (media.get(key)?.bytes.length || 0) + (media.get(otherKey)?.bytes.length || 0);
      if (mediaBytes - old + data.bytes.length > mediaLimit) return reply({ error: 'Temporary storage full. Ask the host to download recordings and reset.' });
      mediaBytes += data.bytes.length - old;
      media.delete(otherKey);
      delete press.response[otherKind];
      media.set(key, { bytes: data.bytes, mime });
      press.response[kind] = { key, mime, size: data.bytes.length, version: Date.now() };
      press.answerStatus = 'submitted';
    }
    reply({ ok: true });
    notifyAnswer(session);
    broadcastAdminState();
  });

  socket.on('answer:review', (data = {}, cb) => {
    const reply = typeof cb === 'function' ? cb : () => {};
    const session = current?.id === data.sessionId ? current : pastSessions.find(s => s.id === data.sessionId);
    const press = session?.presses.find(p => p.playerId === data.playerId);
    if (!press) return reply({ error: 'Participant or session not found.' });
    if (session.answering === false) return reply({ error: 'Answering mode is disabled.' });
    const active = !session.resolved && press.rank === (session.answerRank || 1);
    const selfRetry = data.action === 'resubmit' && active && responseFeatures.resubmit && socket.data.playerId === press.playerId && press.answerStatus === 'submitted';
    if (!socket.data.admin && !selfRetry) return reply({ error: 'Not authorized.' });
    if (data.revision !== (press.revision || 0)) return reply({ error: 'Answer changed. Refresh and retry.' });
    const previousActive = session.resolved ? null : session.presses.find(p => p.rank === (session.answerRank || 1));
    if (data.action === 'wrong' || data.action === 'correct') {
      if (!active && !['submitted', 'correct', 'wrong', 'superseded'].includes(press.answerStatus)) return reply({ error: 'This participant has not had an answering turn yet.' });
      if (data.action === 'correct') {
        for (const other of session.presses) {
          if (other !== press && other.answerStatus === 'correct') {
            other.answerStatus = 'superseded';
            other.revision = (other.revision || 0) + 1;
          }
        }
      }
      press.answerStatus = data.action;
    } else if (data.action === 'resubmit') {
      if (!active && press.answerStatus !== 'correct') return reply({ error: 'Only the current answering participant or winner can resubmit.' });
      press.answerStatus = 'retry';
    } else return reply({ error: 'Unknown review action.' });
    press.revision = (press.revision || 0) + 1;
    recalculateAnswer(session);
    if (previousActive && previousActive !== press && (session.resolved || previousActive.rank !== session.answerRank)) previousActive.revision = (previousActive.revision || 0) + 1;
    notifyAnswer(session);
    if (spotlightSessionId === session.id) {
      const winner = winnerOf(session);
      if (winner) io.emit('spotlight', { sessionId: session.id, winnerPlayerId: winner.playerId, rank: winner.rank });
      else { spotlightSessionId = null; io.emit('spotlight:off'); }
    }
    broadcastAdminState();
    reply({ ok: true });
  });

  socket.on('admin:nextWinner', (data = {}, cb) => {
    const reply = typeof cb === 'function' ? cb : () => {};
    if (!socket.data.admin) return reply({ error: 'Not authorized.' });
    const session = current?.id === data.sessionId ? current : pastSessions.find(s => s.id === data.sessionId);
    if (!session || session.answering !== false) return reply({ error: 'Use this control in buzzer-only mode.' });
    const winner = winnerOf(session);
    if (!winner || winner.playerId !== data.winnerId) return reply({ error: 'Winner changed. Refresh and retry.' });
    const next = session.presses.find(p => p.rank === winner.rank + 1);
    if (!next) return reply({ error: 'No next ranked participant yet.' });
    session.winnerRank = next.rank;
    recalculateAnswer(session);
    notifyAnswer(session);
    if (spotlightSessionId === session.id) io.emit('spotlight', { sessionId: session.id, winnerPlayerId: next.playerId, rank: next.rank });
    broadcastAdminState();
    reply({ ok: true });
  });

  socket.on('admin:media', (key, cb) => {
    if (!socket.data.admin || typeof cb !== 'function') return;
    const item = media.get(key);
    cb(item || { error: 'Recording no longer available.' });
  });

  socket.on('admin:playerText', (value, cb) => {
    const reply = typeof cb === 'function' ? cb : () => {};
    if (!socket.data.admin) return reply({ error: 'Not authorized.' });
    const error = PlayerText.validate(value);
    if (error) return reply({ error });
    playerText = { ...playerText, ...value };
    io.emit('text:update', playerText);
    broadcastAdminState();
    reply({ ok: true, playerText });
  });

  socket.on('admin:settings', (s) => {
    if (!socket.data.admin || !s) return;
    settings = {
      vibrationType: String(s.vibrationType ?? settings.vibrationType),
      vibrationMs: Math.min(3000, Math.max(50, Number(s.vibrationMs) || settings.vibrationMs)),
      vibrationRepeats: Math.min(10, Math.max(1, Number(s.vibrationRepeats) || settings.vibrationRepeats)),
      soundType: String(s.soundType ?? settings.soundType),
      volume: Math.min(1, Math.max(0, Number(s.volume) ?? settings.volume)),
    };
    io.emit('settings:update', { ...settings });
    broadcastAdminState();
  });

  socket.on('admin:arm', (val) => {
    if (!socket.data.admin) return;
    armed = !!val;
    if (armed && !current) {
      // arming with no live session starts one automatically
      current = { id: nextSessionId++, startedAt: Date.now(), presses: [], answering: responseFeatures.answering };
      spotlightSessionId = null;
      io.emit('spotlight:off');
      io.emit('session:start', { sessionId: current.id });
    }
    io.emit('arm:update', { armed });
    broadcastAdminState();
  });

  socket.on('admin:sessionStart', () => {
    if (!socket.data.admin) return;
    if (current) { current.endedAt = Date.now(); pastSessions.push(current); }
    current = { id: nextSessionId++, startedAt: Date.now(), presses: [], answering: responseFeatures.answering };
    spotlightSessionId = null;
    io.emit('spotlight:off');
    io.emit('session:start', { sessionId: current.id });
    broadcastAdminState();
  });

  socket.on('admin:sessionEnd', () => {
    if (!socket.data.admin || !current) return;
    current.endedAt = Date.now();
    pastSessions.push(current);
    const done = current;
    current = null;
    armed = false;
    io.emit('arm:update', { armed });
    io.emit('session:end', { sessionId: done.id });
    broadcastAdminState();
  });

  socket.on('admin:spotlight', ({ sessionId } = {}) => {
    if (!socket.data.admin) return;
    const sess = sessionId === current?.id
      ? current
      : pastSessions.find(s => s.id === sessionId);
    const winner = winnerOf(sess);
    if (!winner) return;
    spotlightSessionId = sess.id;
    io.emit('spotlight', { sessionId: sess.id, winnerPlayerId: winner.playerId, rank: winner.rank });
    broadcastAdminState();
  });

  socket.on('admin:spotlightOff', () => {
    if (!socket.data.admin) return;
    spotlightSessionId = null;
    io.emit('spotlight:off');
    broadcastAdminState();
  });

  socket.on('admin:torch', (enabled) => {
    if (!socket.data.admin) return;
    torchEnabled = !!enabled;
    io.emit('torch:update', { enabled: torchEnabled });
    broadcastAdminState();
  });

  socket.on('admin:reset', () => {
    if (!socket.data.admin) return;
    players.clear();
    media.clear();
    mediaBytes = 0;
    pastSessions = [];
    nextSessionId = 1;
    if (current) { current.endedAt = Date.now(); }
    current = null;
    armed = false;
    spotlightSessionId = null;
    io.emit('game:reset');
    broadcastAdminState();
  });

  socket.on('disconnect', () => {
    const id = socket.data.playerId;
    if (id != null) {
      const pressed = current?.presses.some(x => x.playerId === id);
      if (!pressed) players.delete(id);
      broadcastAdminState();
    }
  });
});

server.listen(PORT, () => {
  console.log(`StrikeOne eBuzzer on port ${PORT}`);
  console.log(`Admin login: ${ADMIN_USER} (open /admin)`);
});
