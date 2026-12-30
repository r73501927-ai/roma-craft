// Pure level data (no graphics), so every player builds the identical course.
import { MAPS, DIFFICULTY } from './config.js';

function random(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildMap(index, difficulty = 'easy') {
  const theme = MAPS[index];
  const diff = DIFFICULTY[difficulty];
  const rng = random(1000 + index * 97);
  const pick = (a, b) => a + Math.floor(rng() * (b - a + 1));
  const map = {
    theme, diff, blocks: new Map(), objects: [], mobs: [], checkpoints: [],
    chests: [], plates: [], gate: null, boss: null, portal: null, path: [],
    spawn: { x: 1.5, y: 1.1, z: 1.5 }, deathY: -7
  };
  const block = (x, y, z, type) => map.blocks.set(`${x},${y},${z}`, type);
  const slab = (r, type) => {
    for (let x = r.x0; x <= r.x1; x++) for (let z = r.z0; z <= r.z1; z++) block(x, r.y, z, type);
  };
  const box = (kind, r, extra = {}) => {
    const o = { kind, x: r.x0, y: r.y, z: r.z0, w: r.x1 - r.x0 + 1, h: 1, d: r.z1 - r.z0 + 1, ...extra };
    map.objects.push(o);
    return o;
  };

  let last = { x0: -1, x1: 3, z0: -1, z1: 3, y: 0 };
  slab(last, theme.alt);
  map.path.push(last);

  // Next platform always overlaps the previous one sideways, so the jump is straight ahead.
  function next(width, length, gap, rise = 0) {
    const centre = Math.floor((last.x0 + last.x1) / 2) + pick(-1, 1);
    const x0 = centre - Math.floor(width / 2);
    const z0 = last.z1 + 1 + gap;
    last = { x0, x1: x0 + width - 1, z0, z1: z0 + length - 1, y: Math.max(0, Math.min(14, last.y + rise)) };
    map.path.push(last);
    return last;
  }

  function obstacle(mechanic, i) {
    const gap = pick(...diff.gap);
    const rise = pick(-1, 1);
    const w = diff.width;
    if (mechanic === 'beam') slab(next(1, 6, gap, rise), theme.alt);
    else if (mechanic === 'ice') slab(next(w, 5, gap, rise), 'ice');
    else if (mechanic === 'crumble') box('crumble', next(w, 3, gap, rise));
    else if (mechanic === 'mover') box('mover', next(3, 3, gap, rise), { range: difficulty === 'easy' ? 1 : 2, speed: diff.mobSpeed, phase: i });
    else if (mechanic === 'blink') box('blink', next(w, 3, gap, rise), { period: difficulty === 'hard' ? 3.4 : 4.6, phase: i * 0.7 });
    else if (mechanic === 'current') box('current', next(5, 5, gap, rise), { push: (i % 2 ? 1 : -1) * (1 + diff.mobSpeed / 2) });
    else if (mechanic === 'spikes') {
      const r = next(w, 7, gap, rise);
      slab(r, theme.alt);
      map.objects.push({ kind: 'spikes', x: r.x0, y: r.y + 1, z: r.z0 + 3, w, h: 0.5, d: 1, period: 3, phase: i });
    } else if (mechanic === 'bounce') {
      const pad = next(3, 3, gap, 0);
      box('bounce', pad);
      slab(next(3, 4, 2, 3), theme.alt);
      slab(next(3, 3, 2, -3), theme.ground); // come back down
    } else if (mechanic === 'blade') {
      const r = next(5, 5, gap, rise);
      slab(r, theme.alt);
      map.objects.push({ kind: 'blade', cx: r.x0 + 2.5, y: r.y + 1, cz: r.z0 + 2.5, radius: 2.4, speed: diff.mobSpeed * (i % 2 ? 1 : -1) });
    }
  }

  function checkpoint() {
    const r = next(5, 5, 2);
    slab(r, theme.alt);
    map.checkpoints.push({ x: r.x0 + 2.5, y: r.y + 1.05, z: r.z0 + 2.5 });
    return r;
  }

  function secretRoom(from, sword) {
    const y = from.y;
    slab({ x0: from.x1 + 3, x1: from.x1 + 4, z0: from.z0 + 1, z1: from.z0 + 2, y }, theme.alt);
    const room = { x0: from.x1 + 7, x1: from.x1 + 11, z0: from.z0 - 1, z1: from.z0 + 3, y };
    slab(room, 'wood');
    for (let z = room.z0; z <= room.z1; z++) for (let h = 1; h <= 3; h++) block(room.x1, y + h, z, 'brick');
    for (let x = room.x0 + 2; x < room.x1; x++) for (let h = 1; h <= 3; h++) {
      block(x, y + h, room.z0, 'brick'); block(x, y + h, room.z1, 'brick');
    }
    map.chests.push({ x: room.x1 - 1 + 0.5, y: y + 1, z: room.z0 + 2.5, sword });
  }

  const mixed = ['beam', 'ice', 'crumble', 'mover', 'spikes', 'blink', 'current', 'bounce', 'blade'];
  let step = 0;
  for (let stage = 0; stage < 5; stage++) {
    for (let i = 0; i < 6; i++, step++) {
      if (i % 2 === 1) obstacle(theme.mechanic === 'mix' ? mixed[(step >> 1) % mixed.length] : theme.mechanic, step);
      else {
        const r = next(diff.width, 3, pick(...diff.gap), pick(-1, 1));
        slab(r, theme.ground);
        if (step % diff.mobEvery === diff.mobEvery - 1 || (step % diff.mobEvery === 0 && step)) {
          map.mobs.push({ x: (r.x0 + r.x1 + 1) / 2, y: r.y + 1, z: r.z0 + 1.5, range: (r.x1 - r.x0) / 2, speed: diff.mobSpeed, phase: step });
        }
      }
    }
    const cp = checkpoint();
    if (stage === 0) secretRoom(cp, 'granite');
    if (stage === 1) secretRoom(cp, 'iron');
    if (stage === 3) secretRoom(cp, index % 2 ? 'crystal' : 'sun');

    if (stage === 2) { // team gate: two plates must be held together (one when solo)
      const hub = next(9, 9, 2);
      slab(hub, theme.ground);
      const wz = hub.z0 + 5;
      const dx = hub.x0 + 3;
      for (let x = hub.x0; x <= hub.x1; x++) for (let h = 1; h <= 5; h++) {
        if (!(x >= dx && x <= dx + 2 && h <= 3)) block(x, hub.y + h, wz, 'brick');
      }
      map.gate = { kind: 'gate', x: dx, y: hub.y + 1, z: wz, w: 3, h: 3, d: 1 };
      map.objects.push(map.gate);
      map.plates = [{ x: hub.x0 + 1.5, y: hub.y + 1, z: hub.z0 + 2.5 }, { x: hub.x1 - 0.5, y: hub.y + 1, z: hub.z0 + 2.5 }];
    }
  }

  const arena = next(13, 13, 2);
  slab(arena, theme.ground);
  const ax = arena.x0 + 6.5;
  map.boss = { x: ax, y: arena.y + 1, z: arena.z0 + 7.5, hp: diff.bossHp + index, range: 4, speed: diff.mobSpeed, minZ: arena.z0, fire: index === 9 };
  map.portal = { x: ax, y: arena.y + 1, z: arena.z1 - 0.5 };
  return map;
}
