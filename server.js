const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const QRCode = require('qrcode');

const PORT = process.env.PORT || 3000;
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASS || 'admin123';

const app = express();
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const io = new Server(server);

// ---------- state ----------
const players = new Map(); // id -> player
let nextId = 1;
let torchEnabled = true;
let winnerId = null;

const DEFAULT_SETTINGS = {
  vibrationType: 'pulse',   // none | short | long | double | pulse | sos
  vibrationMs: 300,         // base duration / intensity
  vibrationRepeats: 3,
  soundType: 'alarm',       // none | beep | chime | alarm | ringtone
  volume: 0.7,              // 0..1
};
let settings = { ...DEFAULT_SETTINGS };

function publicSettings() {
  return { ...settings };
}

function adminState() {
  const list = [...players.values()].map(p => ({
    id: p.id,
    name: p.name,
    joinedAt: p.joinedAt,
    pressedAt: p.pressedAt || null,
    rank: p.rank || null,
  }));
  list.sort((a, b) => {
    if (a.pressedAt && b.pressedAt) return a.pressedAt - b.pressedAt;
    if (a.pressedAt) return -1;
    if (b.pressedAt) return 1;
    return a.joinedAt - b.joinedAt;
  });
  return { players: list, torchEnabled, winnerId, settings: publicSettings() };
}

function broadcastAdminState() {
  io.to('admin').emit('state:update', adminState());
}

function broadcastSettings() {
  io.emit('settings:update', publicSettings());
}

// ---------- QR ----------
app.get('/api/qr', async (req, res) => {
  try {
    const url = req.query.url || `${req.protocol}://${req.get('host')}/`;
    const dataUrl = await QRCode.toDataURL(url, {
      margin: 1,
      width: 420,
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

  socket.on('admin:auth', ({ user, pass } = {}, cb) => {
    if (user === ADMIN_USER && pass === ADMIN_PASS) {
      socket.data.admin = true;
      socket.join('admin');
      socket.emit('admin:authed', adminState());
      if (typeof cb === 'function') cb({ ok: true });
    } else {
      socket.emit('admin:error', 'Wrong admin key');
      if (typeof cb === 'function') cb({ ok: false });
    }
  });

  socket.on('player:join', ({ name } = {}, cb) => {
    const id = nextId++;
    const player = {
      id,
      name: (name || `Player ${id}`).slice(0, 24),
      socketId: socket.id,
      joinedAt: Date.now(),
      pressedAt: null,
      rank: null,
    };
    players.set(id, player);
    socket.data.playerId = id;
    socket.emit('player:joined', { playerId: id, settings: publicSettings(), torchEnabled, winnerId });
    if (typeof cb === 'function') cb({ ok: true, playerId: id });
    broadcastAdminState();
  });

  socket.on('player:press', () => {
    const id = socket.data.playerId;
    const p = players.get(id);
    if (!p || p.pressedAt) return;
    p.pressedAt = Date.now();
    p.rank = [...players.values()].filter(x => x.pressedAt).length;
    if (p.rank === 1) winnerId = id;
    io.emit('player:ranked', { playerId: id, rank: p.rank, pressedAt: p.pressedAt });
    broadcastAdminState();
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
    broadcastSettings();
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
    winnerId = null;
    torchEnabled = true;
    io.emit('game:reset');
    broadcastAdminState();
  });

  socket.on('disconnect', () => {
    const id = socket.data.playerId;
    if (id != null) {
      const p = players.get(id);
      if (p && !p.pressedAt) players.delete(id); // unpressed players vanish on refresh
      if (p && p.pressedAt && winnerId === id) winnerId = null;
      broadcastAdminState();
    }
  });
});

server.listen(PORT, () => {
  console.log(`BuzScan running on port ${PORT}`);
  console.log(`Admin login: ${ADMIN_USER}  (open /admin)`);
});
