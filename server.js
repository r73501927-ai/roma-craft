// Room server: codes, lobby and message relay for up to 4 players.
import express from 'express';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Server } from 'socket.io';

const app = express();
const http = createServer(app);
const io = new Server(http, { cors: { origin: '*' }, maxHttpBufferSize: 1e4 });
const dir = path.dirname(fileURLToPath(import.meta.url));
const files = ['index.html', 'style.css', 'config.js', 'main.js', 'game.js', 'player.js', 'maps.js', 'controls.js', 'multiplayer.js'];

app.get('/', (req, res) => res.sendFile(path.join(dir, 'index.html')));
app.get('/health', (req, res) => res.send('ok'));
for (const f of files) app.get('/' + f, (req, res) => res.sendFile(path.join(dir, f)));

const rooms = new Map();
const clean = p => ({
  name: String(p?.name || 'Player').slice(0, 14),
  skin: String(p?.skin || 'rook').slice(0, 10)
});
const view = room => ({ code: room.code, host: room.host, map: room.map, difficulty: room.difficulty, started: room.started, players: [...room.players.values()] });
const send = room => io.to(room.code).emit('room', view(room));

function leave(socket) {
  const room = rooms.get(socket.data.code);
  if (!room) return;
  room.players.delete(socket.id);
  socket.leave(room.code);
  socket.data.code = null;
  if (!room.players.size) return rooms.delete(room.code);
  if (room.host === socket.id) room.host = room.players.keys().next().value;
  io.to(room.code).emit('left', socket.id);
  send(room);
}

function join(socket, room, profile) {
  room.players.set(socket.id, { id: socket.id, ...clean(profile) });
  socket.join(room.code);
  socket.data.code = room.code;
  send(room);
}

function create(socket, profile, isPublic) {
  let code;
  do code = Math.random().toString(36).slice(2, 7).toUpperCase().padEnd(5, 'X'); while (rooms.has(code));
  const room = { code, host: socket.id, map: 0, difficulty: 'easy', started: false, public: isPublic, players: new Map() };
  rooms.set(code, room);
  join(socket, room, profile);
}

io.on('connection', socket => {
  const mine = () => rooms.get(socket.data.code);
  socket.on('create', profile => { leave(socket); create(socket, profile, false); });
  socket.on('quick', profile => {
    leave(socket);
    const room = [...rooms.values()].find(r => r.public && !r.started && r.players.size < 4);
    if (room) join(socket, room, profile); else create(socket, profile, true);
  });
  socket.on('join', (data) => {
    leave(socket);
    const room = rooms.get(String(data?.code || '').toUpperCase().trim());
    if (!room) return socket.emit('problem', 'No room has that code.');
    if (room.started) return socket.emit('problem', 'That game has already started.');
    if (room.players.size >= 4) return socket.emit('problem', 'That room is full (4 players).');
    join(socket, room, data.profile);
  });
  socket.on('settings', s => {
    const room = mine();
    if (!room || room.host !== socket.id || room.started) return;
    if (Number.isInteger(s?.map) && s.map >= 0 && s.map < 10) room.map = s.map;
    if (['easy', 'medium', 'hard'].includes(s?.difficulty)) room.difficulty = s.difficulty;
    send(room);
  });
  socket.on('profile', profile => {
    const room = mine();
    if (!room) return;
    room.players.set(socket.id, { id: socket.id, ...clean(profile) });
    send(room);
  });
  socket.on('start', () => {
    const room = mine();
    if (!room || room.host !== socket.id || room.started) return;
    room.started = true;
    io.to(room.code).emit('start', view(room));
  });
  socket.on('state', s => {
    const room = mine();
    if (room && s && [s.x, s.y, s.z, s.yaw].every(Number.isFinite)) socket.to(room.code).volatile.emit('state', socket.id, s);
  });
  socket.on('event', e => {
    const room = mine();
    if (!room || !['mob', 'boss', 'gate', 'finish'].includes(e?.type)) return;
    socket.to(room.code).emit('event', { ...e, name: room.players.get(socket.id).name });
  });
  socket.on('leave', () => leave(socket));
  socket.on('disconnect', () => leave(socket));
});

const port = process.env.PORT || 3000;
http.listen(port, () => console.log(`ROMA-CRAFT server on port ${port}`));
