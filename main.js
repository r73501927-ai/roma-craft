// Menus, lobby, settings and game start.
import { SKINS, MAPS, DIFFICULTY, DEFAULT_SETTINGS } from './config.js';
import { Game, Sound } from './game.js';
import { Controls } from './controls.js';
import { Net } from './multiplayer.js';

const $ = id => document.getElementById(id);
const load = () => { try { return JSON.parse(localStorage.getItem('romacraft')) || {}; } catch { return {}; } };
const settings = { ...DEFAULT_SETTINGS, sword: 'oak', ...load() };
const save = () => { try { localStorage.setItem('romacraft', JSON.stringify(settings)); } catch { /* private mode */ } };
const sound = new Sound();
const canvas = $('view');
const controls = new Controls(canvas);
const net = new Net();
let game = null, room = null, solo = { map: 0, difficulty: 'easy' };

function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.hidden = s.id !== id);
}
let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').hidden = true, 2800);
}
const hud = {
  toast,
  update(time, checkpoint, total, boss) {
    $('time').textContent = `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`;
    $('progress').textContent = `Checkpoint ${checkpoint}/${total}`;
    $('boss').hidden = boss === null;
    if (boss !== null) $('boss-bar').style.width = `${boss * 100}%`;
  }
};
const profile = () => ({ name: settings.name, skin: settings.skin });

function startGame(mapIndex, difficulty, players = []) {
  game?.stop();
  controls.reset();
  show('hud');
  $('map-name').textContent = `${MAPS[mapIndex].name} · ${DIFFICULTY[difficulty].label}`;
  try {
    game = new Game({
      canvas, settings, controls, sound, hud, mapIndex, difficulty, players,
      net: players.length ? net : null, selfId: net.id, sword: settings.sword,
      onSword: id => { settings.sword = id; save(); },
      onWin: t => { $('win-time').textContent = `Your time: ${t.toFixed(1)} seconds`; show('win'); document.exitPointerLock?.(); }
    });
    hud.toast(MAPS[mapIndex].hint);
  } catch (error) {
    console.error(error);
    show('menu');
    toast('3D graphics could not start on this device.');
  }
}

function quit() {
  game?.stop();
  game = null;
  room = null;
  net.send('leave');
  document.exitPointerLock?.();
  show('menu');
}

function renderLobby() {
  const host = room.host === net.id;
  $('code').textContent = room.code;
  $('players').replaceChildren(...room.players.map(p => {
    const li = document.createElement('li');
    li.textContent = `${p.name} · ${SKINS.find(s => s.id === p.skin)?.name || ''}${p.id === room.host ? ' (host)' : ''}`;
    return li;
  }));
  $('lobby-map').value = room.map;
  $('lobby-difficulty').value = room.difficulty;
  $('lobby-map').disabled = $('lobby-difficulty').disabled = !host;
  $('start').hidden = !host;
  $('waiting').hidden = host;
}

const handlers = {
  room: r => { room = r; if (!r.started) { renderLobby(); show('lobby'); } },
  start: r => { room = r; startGame(r.map, r.difficulty, r.players); },
  state: (id, s) => game?.remoteState(id, s),
  event: e => game?.event(e),
  left: id => { game?.removeRemote(id); toast('A player left.'); },
  problem: toast,
  disconnect: () => { if (room) { quit(); toast('Connection lost.'); } }
};

async function online(action) {
  try {
    toast('Connecting…');
    await net.connect(handlers);
    $('toast').hidden = true;
    if (action === 'join') net.send('join', { code: $('join-code').value, profile: profile() });
    else net.send(action, profile());
  } catch (error) { toast(error.message); }
}

function fill(select, entries) {
  select.replaceChildren(...entries.map(([value, label]) => new Option(label, value)));
}

function card(title, detail, color, selected, onClick) {
  const b = document.createElement('button');
  b.className = 'card' + (selected ? ' selected' : '');
  b.style.setProperty('--swatch', color);
  b.innerHTML = `<i></i><b></b><small></small>`;
  b.querySelector('b').textContent = title;
  b.querySelector('small').textContent = detail;
  b.onclick = onClick;
  return b;
}
function renderCharacters() {
  $('skins').replaceChildren(...SKINS.map(s => card(s.name, settings.skin === s.id ? 'Selected' : '', s.shirt, settings.skin === s.id, () => {
    settings.skin = s.id; save(); renderCharacters();
  })));
}
function renderMaps() {
  $('map-list').replaceChildren(...MAPS.map((m, i) => card(m.name, m.hint, m.floor, false, () => startGame(i, $('solo-difficulty').value))));
}

function applySettings() {
  sound.volume = Number(settings.volume);
  document.documentElement.style.setProperty('--button-scale', settings.buttonSize);
}

document.addEventListener('click', e => {
  const button = e.target.closest('button');
  if (!button) return;
  sound.unlock();
  if (!button.closest('#touch')) sound.click();
  if (button.dataset.go) {
    if (button.dataset.go === 'character') renderCharacters();
    if (button.dataset.go === 'maps') renderMaps();
    show(button.dataset.go);
  }
});
addEventListener('pointerdown', () => sound.unlock(), { once: true });

$('quick').onclick = () => online('quick');
$('create').onclick = () => online('create');
$('join').onclick = () => online('join');
$('start').onclick = () => net.send('start');
$('leave').onclick = quit;
$('quit').onclick = quit;
$('win-menu').onclick = quit;
$('restart').onclick = () => { if (game) { game.player.invulnerable = 0; game.die(); } };
for (const id of ['lobby-map', 'lobby-difficulty']) $(id).onchange = () => net.send('settings', { map: Number($('lobby-map').value), difficulty: $('lobby-difficulty').value });

fill($('lobby-map'), MAPS.map((m, i) => [i, m.name]));
for (const id of ['lobby-difficulty', 'solo-difficulty']) fill($(id), Object.entries(DIFFICULTY).map(([k, v]) => [k, v.label]));
for (const key of ['name', 'quality', 'sensitivity', 'buttonSize', 'volume']) {
  const input = $('set-' + key);
  input.value = settings[key];
  input.oninput = () => {
    settings[key] = key === 'name' || key === 'quality' ? input.value : Number(input.value);
    save(); applySettings();
  };
}
applySettings();
show('menu');
