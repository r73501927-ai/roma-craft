// Shared settings. After deploying the server to Render, paste its address below.
export const SERVER_URL = ''; // example: 'https://roma-craft-server.onrender.com'

export const DIFFICULTY = {
  easy:   { label: 'Easy',   gap: [1, 2], width: 3, mobSpeed: 1.0, mobEvery: 7, bossHp: 8 },
  medium: { label: 'Medium', gap: [2, 3], width: 3, mobSpeed: 1.6, mobEvery: 5, bossHp: 14 },
  hard:   { label: 'Hard',   gap: [3, 3], width: 2, mobSpeed: 2.3, mobEvery: 4, bossHp: 22 }
};

export const SKINS = [
  { id: 'rook',   name: 'Rook',   skin: '#c98d62', hair: '#2b2b33', shirt: '#7a3fb0', pants: '#2f3640', eyes: '#1b1b1b' },
  { id: 'nova',   name: 'Nova',   skin: '#f0c7a0', hair: '#e8456b', shirt: '#f4f4f4', pants: '#28406e', eyes: '#245c9c' },
  { id: 'tinker', name: 'Tinker', skin: '#8d5a3b', hair: '#151515', shirt: '#f2a31b', pants: '#5b4636', eyes: '#1b1b1b' },
  { id: 'ember',  name: 'Ember',  skin: '#e2ab82', hair: '#d9481f', shirt: '#35373d', pants: '#7d1f1f', eyes: '#6b3a12' },
  { id: 'frost',  name: 'Frost',  skin: '#dfe9f2', hair: '#8fd4ff', shirt: '#1f6f8b', pants: '#123043', eyes: '#0d4a66' },
  { id: 'bolt',   name: 'Bolt',   skin: '#9aa7b4', hair: '#4a5560', shirt: '#ffd93d', pants: '#3b3f46', eyes: '#0a7d4f' }
];

// wave/freq describe the synthesized swing sound of each blade
export const SWORDS = [
  { id: 'oak',     name: 'Oak blade',     color: '#a9743f', damage: 1, wave: 'triangle', freq: 220 },
  { id: 'granite', name: 'Granite blade', color: '#8f949c', damage: 2, wave: 'square',   freq: 150 },
  { id: 'iron',    name: 'Iron blade',    color: '#dfe6ee', damage: 2, wave: 'sawtooth', freq: 520 },
  { id: 'sun',     name: 'Sun blade',     color: '#ffcb3d', damage: 3, wave: 'sine',     freq: 780 },
  { id: 'crystal', name: 'Crystal blade', color: '#59e6d9', damage: 4, wave: 'sine',     freq: 1250 }
];

// mechanic is the obstacle that makes each map different
export const MAPS = [
  { name: 'Green Forest',   mechanic: 'beam',   hint: 'Narrow log beams',   ground: 'grass',   alt: 'wood',   sky: '#9fd3ff', floor: '#2f6b35', sun: '#fff1cf', mob: '#4f9d3a' },
  { name: 'Snow Mountain',  mechanic: 'ice',    hint: 'Slippery ice',       ground: 'snow',    alt: 'stone',  sky: '#cfe2f3', floor: '#8fb3cf', sun: '#ffffff', mob: '#9ec9e8' },
  { name: 'Lava World',     mechanic: 'crumble',hint: 'Crumbling rock',     ground: 'basalt',  alt: 'stone',  sky: '#3a120c', floor: '#ff5a0a', sun: '#ffb27a', mob: '#c2361a', glow: true },
  { name: 'Sky Islands',    mechanic: 'mover',  hint: 'Moving islands',     ground: 'grass',   alt: 'snow',   sky: '#6fb8ff', floor: '#e8f4ff', sun: '#fff6dd', mob: '#e0c14a' },
  { name: 'Desert Temple',  mechanic: 'spikes', hint: 'Timed spike traps',  ground: 'sand',    alt: 'brick',  sky: '#f2c98a', floor: '#b98a48', sun: '#ffe2a8', mob: '#a8742f' },
  { name: 'Dark Cave',      mechanic: 'blink',  hint: 'Vanishing stones',   ground: 'stone',   alt: 'basalt', sky: '#0d0c14', floor: '#15121f', sun: '#8f9bff', mob: '#7a4fa8' },
  { name: 'Ocean World',    mechanic: 'current',hint: 'Sideways currents',  ground: 'sand',    alt: 'wood',   sky: '#8ed6e8', floor: '#1479a8', sun: '#ffffff', mob: '#e8704f' },
  { name: 'Neon City',      mechanic: 'bounce', hint: 'Bounce pads',        ground: 'neon',    alt: 'basalt', sky: '#120a2e', floor: '#090616', sun: '#c58bff', mob: '#ff3fb4', glow: true },
  { name: 'Ancient Castle', mechanic: 'blade',  hint: 'Spinning beams',     ground: 'brick',   alt: 'stone',  sky: '#8c93b5', floor: '#3b4252', sun: '#ffd9b0', mob: '#6d7480' },
  { name: 'Dragon Kingdom', mechanic: 'mix',    hint: 'Every trap at once', ground: 'obsidian',alt: 'brick',  sky: '#2a0f2e', floor: '#7a1330', sun: '#ff9ad0', mob: '#8b1e5c', glow: true }
];

export const QUALITY = {
  low:    { pixelRatio: 0.8, shadows: 0,    bloom: false, normals: false, fog: 55 },
  medium: { pixelRatio: 1,   shadows: 512,  bloom: false, normals: true,  fog: 75 },
  high:   { pixelRatio: 1.5, shadows: 1024, bloom: false, normals: true,  fog: 95 },
  ultra:  { pixelRatio: 2,   shadows: 2048, bloom: true,  normals: true,  fog: 120 }
};

export const DEFAULT_SETTINGS = { name: 'Player', skin: 'rook', quality: 'medium', sensitivity: 1, buttonSize: 1, volume: 0.6 };
