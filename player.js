// Voxel character models and the local player's physics.
import * as THREE from 'three';
import { SKINS, SWORDS } from './config.js';

const mat = color => new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
function part(w, h, d, color, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

export function makeCharacter(skinId, swordId, name) {
  const s = SKINS.find(k => k.id === skinId) || SKINS[0];
  const root = new THREE.Group();
  part(0.55, 0.65, 0.3, s.shirt, 0, 0.98, 0, root);
  part(0.57, 0.1, 0.32, s.pants, 0, 0.68, 0, root);
  const head = part(0.5, 0.5, 0.5, s.skin, 0, 1.56, 0, root);
  part(0.54, 0.14, 0.54, s.hair, 0, 0.24, 0, head);
  part(0.54, 0.34, 0.1, s.hair, 0, 0.04, -0.23, head);
  for (const x of [-0.11, 0.11]) part(0.08, 0.08, 0.02, s.eyes, x, 0.02, 0.26, head);
  part(0.16, 0.04, 0.02, '#7a3b30', 0, -0.13, 0.26, head);
  const limb = (x, y, len, color) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    root.add(pivot);
    part(0.22, len, 0.24, color, 0, -len / 2, 0, pivot);
    return pivot;
  };
  const parts = { armL: limb(0.4, 1.28, 0.62, s.shirt), armR: limb(-0.4, 1.28, 0.62, s.shirt), legL: limb(0.14, 0.65, 0.65, s.pants), legR: limb(-0.14, 0.65, 0.65, s.pants) };
  const sword = new THREE.Group();
  sword.position.set(0, -0.58, 0.1);
  parts.armR.add(sword);
  root.userData = { ...parts, sword, walk: 0, swing: 0 };
  setSword(root, swordId);
  if (name) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 48;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, 256, 48);
    g.fillStyle = '#fff'; g.font = 'bold 28px sans-serif'; g.textAlign = 'center';
    g.fillText(name, 128, 34);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) }));
    tag.scale.set(1.6, 0.3, 1);
    tag.position.y = 2.2;
    root.add(tag);
  }
  return root;
}

export function setSword(model, swordId) {
  const def = SWORDS.find(k => k.id === swordId) || SWORDS[0];
  const g = model.userData.sword;
  g.clear();
  part(0.09, 0.09, 0.2, '#4a2f1d', 0, 0, 0, g);
  part(0.26, 0.08, 0.08, '#6b6f78', 0, 0, 0.13, g);
  part(0.11, 0.05, 0.55, def.color, 0, 0, 0.44, g);
  part(0.06, 0.05, 0.12, def.color, 0, 0, 0.77, g);
}

export function animate(model, speed, airborne, dt) {
  const u = model.userData;
  u.walk += dt * speed * 1.9;
  const a = airborne ? 0.6 : Math.sin(u.walk) * Math.min(speed / 5, 1) * 0.9;
  u.legL.rotation.x = a; u.legR.rotation.x = -a;
  u.armL.rotation.x = -a;
  u.swing = Math.max(0, u.swing - dt * 3.2);
  u.armR.rotation.x = u.swing ? -2.4 * Math.sin(u.swing * Math.PI) - 0.2 : a * 0.6;
}

const R = 0.3, H = 1.75;

export class Player {
  constructor(spawn) {
    this.spawn = { ...spawn };
    this.respawn();
  }
  respawn() {
    this.x = this.spawn.x; this.y = this.spawn.y; this.z = this.spawn.z;
    this.vx = this.vy = this.vz = 0;
    this.ground = null; this.coyote = 0; this.buffer = 0; this.invulnerable = 1;
  }
  // solids(box) returns the boxes overlapping a region
  update(dt, input, yaw, solids, sound) {
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    const speed = input.sprint ? 7.6 : 5;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const tx = (sin * input.forward - cos * input.right) * speed;
    const tz = (cos * input.forward + sin * input.right) * speed;
    const ice = this.ground?.type === 'ice';
    const k = Math.min(1, dt * (ice ? 1.6 : this.ground ? 16 : 8));
    this.vx += (tx - this.vx) * k;
    this.vz += (tz - this.vz) * k;

    this.coyote = this.ground ? 0.12 : this.coyote - dt;
    this.buffer = input.jumpPressed ? 0.14 : this.buffer - dt;
    if (this.buffer > 0 && this.coyote > 0) {
      this.vy = 9; this.buffer = this.coyote = 0;
      sound.jump();
    }
    this.vy = Math.max(-25, this.vy - 24 * dt);

    const fall = this.vy;
    const wasAir = !this.ground;
    this.ground = null;
    const push = this.pushX || 0;
    this.move('x', (this.vx + push) * dt, solids);
    this.move('z', this.vz * dt, solids);
    this.move('y', this.vy * dt, solids);
    if (this.ground && wasAir && fall < -6) sound.land();
    this.pushX = 0;
    if (this.ground?.kind === 'current') this.pushX = this.ground.push;
    if (this.ground?.kind === 'bounce') { this.vy = 15; this.ground = null; sound.bounce(); }
  }
  move(axis, amount, solids) {
    this[axis] += amount;
    const min = { x: this.x - R, y: this.y, z: this.z - R };
    const max = { x: this.x + R, y: this.y + H, z: this.z + R };
    for (const b of solids(min, max)) {
      if (this.x + R <= b.x || this.x - R >= b.x + b.w || this.y + H <= b.y || this.y >= b.y + b.h || this.z + R <= b.z || this.z - R >= b.z + b.d) continue;
      if (axis === 'y') {
        if (amount <= 0) { this.y = b.y + b.h; this.ground = b; } else this.y = b.y - H - 0.001;
        this.vy = 0;
      } else {
        const size = axis === 'x' ? b.w : b.d;
        this[axis] = amount > 0 ? b[axis] - R - 0.001 : b[axis] + size + R + 0.001;
      }
    }
  }
}
