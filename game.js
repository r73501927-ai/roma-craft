// World rendering, hazards, mobs, boss, sound and the main loop.
import * as THREE from 'three';
import { QUALITY, SWORDS } from './config.js';
import { buildMap } from './maps.js';
import { Player, makeCharacter, setSword, animate } from './player.js';

export class Sound {
  constructor() { this.volume = 0.6; }
  unlock() { // iOS only allows audio after a tap
    this.ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    this.ctx.resume();
  }
  tone(freq, dur, type = 'square', to = freq, vol = 0.2) {
    if (!this.ctx || !this.volume) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(vol * this.volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t); o.stop(t + dur);
  }
  noise(dur, freq, vol = 0.2) {
    if (!this.ctx || !this.volume) return;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    src.buffer = buffer; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol * this.volume;
    src.connect(f).connect(g).connect(this.ctx.destination);
    src.start();
  }
  click() { this.tone(440, 0.07, 'square', 660, 0.12); }
  step() { this.noise(0.07, 700, 0.18); }
  jump() { this.tone(230, 0.15, 'square', 430, 0.1); }
  land() { this.noise(0.15, 400, 0.4); }
  bounce() { this.tone(200, 0.35, 'sine', 900); }
  swing(s) { this.tone(s.freq, 0.18, s.wave, s.freq * 0.4, 0.16); this.noise(0.12, 2500, 0.1); }
  hit() { this.noise(0.12, 1200, 0.4); this.tone(140, 0.12, 'square', 60); }
  mob() { this.tone(110, 0.3, 'sawtooth', 70, 0.07); }
  die() { this.tone(400, 0.45, 'sawtooth', 60); }
  reward() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.18, 'square', f, 0.12), i * 90)); }
  ambient(mechanic) { this.noise(1.8, { current: 600, ice: 1100, crumble: 220, blink: 150 }[mechanic] || 350, 0.05); }
}

function textures(type) {
  const base = { grass: '#5fa83c', wood: '#9a6b3a', snow: '#eef4fb', stone: '#8a8d93', ice: '#a9dcf5', basalt: '#3b3639', sand: '#e0c27d', brick: '#a5604a', neon: '#3d1f8f', obsidian: '#3a2150' }[type];
  const n = 32, height = [];
  const color = document.createElement('canvas'), normal = document.createElement('canvas');
  color.width = color.height = normal.width = normal.height = n;
  const c = color.getContext('2d'), m = normal.getContext('2d');
  c.fillStyle = base; c.fillRect(0, 0, n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let h = Math.random() * 0.35 + 0.5;
    if (type === 'brick' && (y % 8 === 0 || (x + (y >> 3) * 8) % 16 === 0)) h = 0;
    if (type === 'wood' && x % 8 === 0) h = 0.1;
    if (type === 'neon' && (x < 2 || y < 2 || x > 29 || y > 29)) h = 1;
    height[y * n + x] = h;
    c.fillStyle = type === 'neon' && h === 1 ? '#35f0ff' : h > 0.68 ? `rgba(255,255,255,${(h - 0.68) * 0.7})` : `rgba(0,0,0,${(0.68 - h) * 0.55})`;
    c.fillRect(x, y, 1, 1);
  }
  const at = (x, y) => height[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = new THREE.Vector3((at(x - 1, y) - at(x + 1, y)) * 1.5, (at(x, y + 1) - at(x, y - 1)) * 1.5, 1).normalize();
    m.fillStyle = `rgb(${v.x * 127 + 128},${v.y * 127 + 128},${v.z * 127 + 128})`;
    m.fillRect(x, y, 1, 1);
  }
  const map = new THREE.CanvasTexture(color), normalMap = new THREE.CanvasTexture(normal);
  map.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, normalMap]) t.magFilter = THREE.NearestFilter;
  return { map, normalMap };
}

const cube = new THREE.BoxGeometry(1, 1, 1);
const plain = (color, glow = 0) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, emissive: color, emissiveIntensity: glow });
function mesh(w, h, d, material, parent, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(cube, material);
  o.scale.set(w, h, d); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}

export class Game {
  constructor({ canvas, settings, controls, sound, net, mapIndex, difficulty, players, selfId, sword, hud, onWin, onSword }) {
    Object.assign(this, { canvas, settings, controls, sound, net, hud, onWin, onSword, sword });
    this.quality = QUALITY[settings.quality];
    this.map = buildMap(mapIndex, difficulty);
    this.player = new Player(this.map.spawn);
    const slot = Math.max(0, players.findIndex(p => p.id === selfId));
    this.player.x += slot * 0.6;
    this.yaw = 0; this.pitch = 0.4; this.time = 0; this.checkpoint = -1; this.cooldown = 0; this.stepTimer = 0; this.ambientTimer = 0;
    this.dead = new Set(); this.remotes = new Map(); this.gateOpen = false; this.won = false; this.sendTimer = 0;
    this.bossHp = this.map.boss.hp;
    this.setupScene();
    this.buildWorld();
    this.model = makeCharacter(settings.skin, sword);
    this.scene.add(this.model);
    for (const p of players) if (p.id !== selfId) this.addRemote(p);
    this.resize = () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight, false);
      this.composer?.setSize(window.innerWidth, window.innerHeight);
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', this.resize);
    this.resize();
    this.start = this.last = performance.now();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  setupScene() {
    const q = this.quality, t = this.map.theme;
    this.renderer = this.canvas.renderer ||= new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.pixelRatio));
    this.renderer.shadowMap.enabled = q.shadows > 0;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(t.sky);
    this.scene.fog = new THREE.Fog(t.sky, q.fog * 0.4, q.fog);
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 250);
    this.scene.add(new THREE.HemisphereLight(t.sky, '#54453a', 1.4), new THREE.AmbientLight('#ffffff', 0.35));
    this.sun = new THREE.DirectionalLight(t.sun, 2);
    this.sun.castShadow = q.shadows > 0;
    if (q.shadows) {
      this.sun.shadow.mapSize.set(q.shadows, q.shadows);
      Object.assign(this.sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, far: 70 });
      this.sun.shadow.bias = -0.001;
    }
    this.scene.add(this.sun, this.sun.target);
    if (q.bloom) this.setupBloom();
  }

  async setupBloom() {
    try {
      const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all(
        ['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'OutputPass'].map(n => import(`three/addons/postprocessing/${n}.js`)));
      if (this.stopped) return;
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.35, 0.4, 0.85));
      this.composer.addPass(new OutputPass());
      this.resize();
    } catch { this.composer = null; }
  }

  buildWorld() {
    const m = this.map, s = this.scene, groups = {}, mats = {};
    for (const [key, type] of m.blocks) (groups[type] ||= []).push(key.split(',').map(Number));
    const material = type => {
      if (!mats[type]) {
        const { map, normalMap } = textures(type);
        mats[type] = new THREE.MeshStandardMaterial({ map, normalMap: this.quality.normals ? normalMap : null, roughness: type === 'ice' ? 0.2 : 0.9 });
      }
      return mats[type];
    };
    const dummy = new THREE.Object3D(), shade = new THREE.Color();
    for (const [type, list] of Object.entries(groups)) {
      const inst = new THREE.InstancedMesh(cube, material(type), list.length);
      inst.castShadow = inst.receiveShadow = true;
      list.forEach(([x, y, z], i) => {
        dummy.position.set(x + 0.5, y + 0.5, z + 0.5); dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        // baked ambient occlusion: blocks with covering neighbours are darker
        let cover = 0;
        for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (m.blocks.has(`${x + dx},${y + 1},${z + dz}`)) cover++;
        inst.setColorAt(i, shade.setScalar(1 - cover * 0.11));
      });
      s.add(inst);
    }
    for (const o of m.objects) {
      if (o.kind === 'spikes') {
        o.view = new THREE.Group();
        for (let i = 0; i < o.w * 3; i++) {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.5, 4), plain('#d5d9de'));
          cone.position.set((i + 0.5) / 3, 0.25, 0.5);
          o.view.add(cone);
        }
        o.view.position.set(o.x, o.y, o.z);
        s.add(o.view);
      } else if (o.kind === 'blade') {
        o.view = new THREE.Group();
        o.view.position.set(o.cx, o.y, o.cz);
        mesh(o.radius * 2, 0.3, 0.3, plain('#e23b3b', 0.4), o.view, 0, 0.4, 0);
        mesh(0.4, 0.7, 0.4, plain('#444444'), o.view, 0, 0.35, 0);
        s.add(o.view);
      } else {
        const color = { crumble: '#8a5a44', mover: '#62b04a', blink: '#8f7bff', current: '#2fa9d8', bounce: '#ff4fa3', gate: '#d9a521' }[o.kind];
        o.base = o.x;
        o.view = new THREE.Group();
        mesh(o.w, o.h, o.d, plain(color, o.kind === 'bounce' || o.kind === 'blink' ? 0.35 : 0), o.view, o.w / 2, o.h / 2, o.d / 2);
        o.view.position.set(o.x, o.y, o.z);
        s.add(o.view);
      }
    }
    this.flags = m.checkpoints.map(c => {
      mesh(0.1, 2, 0.1, plain('#dddddd'), s, c.x - 2, c.y + 1, c.z);
      return mesh(0.8, 0.5, 0.08, plain('#e8463c', 0.3), s, c.x - 1.55, c.y + 1.7, c.z);
    });
    this.plates = m.plates.map(p => mesh(1, 0.12, 1, plain('#ffd23f', 0.4), s, p.x, p.y + 0.06, p.z));
    this.chests = m.chests.map(c => {
      const g = new THREE.Group();
      g.position.set(c.x, c.y, c.z);
      mesh(0.9, 0.6, 0.6, plain('#8a5322'), g, 0, 0.3, 0);
      mesh(0.94, 0.12, 0.64, plain('#ffc93c', 0.4), g, 0, 0.55, 0);
      s.add(g);
      return { ...c, view: g };
    });
    const critter = (color, scale) => {
      const g = new THREE.Group();
      mesh(0.8, 0.6, 0.8, plain(color), g, 0, 0.45, 0);
      mesh(0.55, 0.45, 0.5, plain(color), g, 0, 0.95, -0.25);
      for (const x of [-0.14, 0.14]) mesh(0.1, 0.1, 0.05, plain('#fff200', 1), g, x, 1.02, -0.52);
      for (const x of [-0.28, 0.28]) for (const z of [-0.28, 0.28]) mesh(0.18, 0.25, 0.18, plain('#222222'), g, x, 0.12, z);
      g.scale.setScalar(scale);
      s.add(g);
      return g;
    };
    this.mobs = m.mobs.map((b, id) => ({ ...b, id, cx: b.x, view: critter(m.theme.mob, 0.85) }));
    this.boss = critter(m.theme.mob, 2.6);
    this.fire = mesh(0.7, 0.7, 0.7, plain('#ff7a1a', 1.5), s);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 6, 40), plain('#ffdf5a', 1));
    this.ring.rotation.x = Math.PI / 2;
    s.add(this.ring);
    this.portal = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.22, 8, 24), plain('#555555'));
    this.portal.position.set(m.portal.x, m.portal.y + 1.3, m.portal.z);
    s.add(this.portal);
    this.floor = mesh(300, 1, 300, plain(m.theme.floor, m.theme.glow ? 0.6 : 0), s, 0, -9, 0);
    this.floor.castShadow = false;
    const points = new Float32Array(600);
    for (let i = 0; i < 600; i++) points[i] = (Math.random() - 0.5) * 36;
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(points, 3));
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ color: m.theme.sun, size: 0.09 }));
    s.add(this.dust);
  }

  addRemote(p) {
    const view = makeCharacter(p.skin, 'oak', p.name);
    view.position.set(this.map.spawn.x, this.map.spawn.y, this.map.spawn.z);
    this.scene.add(view);
    this.remotes.set(p.id, { view, target: view.position.clone(), yaw: 0, sword: 'oak' });
  }
  removeRemote(id) {
    const r = this.remotes.get(id);
    if (r) { this.scene.remove(r.view); this.remotes.delete(id); }
  }
  remoteState(id, s) {
    const r = this.remotes.get(id);
    if (!r) return;
    r.target.set(s.x, s.y, s.z);
    r.yaw = s.yaw;
    if (s.sword !== r.sword) { r.sword = s.sword; setSword(r.view, s.sword); }
    if (s.swing) r.view.userData.swing = 1;
  }
  event(e) {
    if (e.type === 'mob') this.killMob(e.id);
    if (e.type === 'boss') this.damageBoss(e.damage);
    if (e.type === 'gate') this.openGate();
    if (e.type === 'finish') this.hud.toast(`${e.name} finished the course!`);
  }
  killMob(id) {
    const b = this.mobs[id];
    if (b && !this.dead.has(id)) { this.dead.add(id); b.view.visible = false; this.sound.hit(); }
  }
  damageBoss(n) {
    if (this.bossHp <= 0) return;
    this.bossHp -= n;
    this.sound.hit();
    if (this.bossHp <= 0) { this.portal.material = plain('#4dffd2', 1.4); this.hud.toast('Boss defeated. The portal is open!'); this.sound.reward(); }
  }
  openGate() {
    if (this.gateOpen) return;
    this.gateOpen = true;
    this.map.gate.view.visible = false;
    this.hud.toast('The gate is open!');
    this.sound.reward();
  }
  die() {
    if (this.player.invulnerable > 0) return;
    this.sound.die();
    this.player.respawn();
    this.yaw = 0;
  }

  present(o) {
    if (o.kind === 'gate') return !this.gateOpen;
    if (o.kind === 'blink') return (this.time + o.phase) % o.period < o.period * 0.7;
    if (o.kind === 'crumble' && o.touched !== undefined) {
      const age = this.time - o.touched;
      if (age > 3.8) o.touched = undefined;
      else return age < 0.8;
    }
    return o.kind !== 'spikes' && o.kind !== 'blade';
  }

  solids(min, max) {
    const found = [];
    for (let x = Math.floor(min.x); x <= Math.floor(max.x); x++)
      for (let y = Math.floor(min.y) - 1; y <= Math.floor(max.y); y++)
        for (let z = Math.floor(min.z); z <= Math.floor(max.z); z++) {
          const type = this.map.blocks.get(`${x},${y},${z}`);
          if (type) found.push({ x, y, z, w: 1, h: 1, d: 1, type });
        }
    for (const o of this.map.objects) if (this.present(o)) found.push(o);
    return found;
  }

  frame() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time = (now - this.start) / 1000; // shared clock keeps moving things in step
    const input = this.controls.read(dt);
    const p = this.player, t = this.time, m = this.map;
    this.yaw -= input.lookX * this.settings.sensitivity;
    this.pitch = Math.max(-0.2, Math.min(1.2, this.pitch + input.lookY * this.settings.sensitivity));

    for (const o of m.objects) {
      if (o.kind === 'mover') {
        const x = o.base + Math.sin(t * o.speed * 0.8 + o.phase) * o.range;
        if (p.ground === o) p.x += x - o.x;
        o.x = x; o.view.position.x = x;
      }
      if (o.kind === 'blink' || o.kind === 'crumble') o.view.visible = this.present(o);
    }
    const solid = (a, b) => this.solids(a, b);
    for (let i = 0; i < 3; i++) p.update(dt / 3, i ? { ...input, jumpPressed: false } : input, this.yaw, solid, this.sound);
    if (p.ground?.kind === 'crumble' && p.ground.touched === undefined) p.ground.touched = t;

    const speed = Math.hypot(p.vx, p.vz);
    this.stepTimer -= dt * speed;
    if (p.ground && this.stepTimer < 0) { this.sound.step(); this.stepTimer = 2.2; }
    this.ambientTimer -= dt;
    if (this.ambientTimer < 0) { this.sound.ambient(m.theme.mechanic); this.ambientTimer = 1.7; }

    this.cooldown -= dt;
    const def = SWORDS.find(s => s.id === this.sword);
    const swung = input.attack && this.cooldown <= 0;
    if (swung) { this.cooldown = 0.4; this.model.userData.swing = 1; this.sound.swing(def); }
    const inReach = (x, y, z, reach) => Math.hypot(x - p.x, z - p.z) < reach && Math.abs(y - p.y) < 2 &&
      (x - p.x) * Math.sin(this.model.rotation.y) + (z - p.z) * Math.cos(this.model.rotation.y) > -0.3;

    for (const b of this.mobs) {
      if (this.dead.has(b.id)) continue;
      const x = b.cx + Math.sin(t * b.speed + b.phase) * b.range;
      b.view.position.set(x, b.y + Math.abs(Math.sin(t * 6)) * 0.08, b.z);
      b.view.rotation.y = Math.cos(t * b.speed + b.phase) > 0 ? -Math.PI / 2 : Math.PI / 2;
      if (swung && inReach(x, b.y, b.z, 2.3)) { this.killMob(b.id); this.net?.event({ type: 'mob', id: b.id }); continue; }
      if (Math.hypot(x - p.x, b.z - p.z) < 0.7 && Math.abs(p.y - b.y) < 0.9) { this.sound.mob(); this.die(); }
    }

    const boss = m.boss;
    const bx = boss.x + Math.sin(t * boss.speed * 0.6) * boss.range;
    this.boss.visible = this.bossHp > 0;
    this.boss.position.set(bx, boss.y, boss.z);
    this.fire.visible = this.ring.visible = false;
    const fighting = this.bossHp > 0 && p.z > boss.minZ && Math.abs(p.x - boss.x) < 7;
    if (fighting) {
      if (swung && inReach(bx, boss.y, boss.z, 3.2)) { this.damageBoss(def.damage); this.net?.event({ type: 'boss', damage: def.damage }); }
      if (this.bossHp > 0 && Math.hypot(bx - p.x, boss.z - p.z) < 1.4 && p.y < boss.y + 2) this.die();
      if (boss.fire) {
        const age = t % 2.2, angle = Math.sin(Math.floor(t / 2.2) * 2.1) * 0.6;
        this.fire.visible = true;
        this.fire.position.set(bx + Math.sin(angle) * age * 6, boss.y + 0.6, boss.z - 1 - Math.cos(angle) * age * 6);
        if (this.fire.position.distanceTo(new THREE.Vector3(p.x, p.y + 0.8, p.z)) < 0.85) this.die();
      }
      const radius = 1 + (t % 4) * 3;
      if (radius < 7) { // shockwave: jump over it
        this.ring.visible = true;
        this.ring.position.set(bx, boss.y + 0.15, boss.z);
        this.ring.scale.set(radius, radius, 1);
        if (Math.abs(Math.hypot(bx - p.x, boss.z - p.z) - radius) < 0.25 && p.y < boss.y + 0.25) this.die();
      }
    }

    for (const o of m.objects) {
      if (o.kind === 'spikes') {
        const up = (t + o.phase) % o.period < 1.2;
        o.view.scale.y = up ? 1 : 0.1;
        if (up && p.x > o.x - 0.2 && p.x < o.x + o.w + 0.2 && p.z > o.z - 0.2 && p.z < o.z + 1.2 && p.y >= o.y - 0.1 && p.y < o.y + 0.4) this.die();
      }
      if (o.kind === 'blade') {
        const a = t * o.speed;
        o.view.rotation.y = a;
        const dx = p.x - o.cx, dz = p.z - o.cz;
        const along = dx * Math.cos(a) - dz * Math.sin(a), side = dx * Math.sin(a) + dz * Math.cos(a);
        if (Math.abs(along) < o.radius && Math.abs(side) < 0.4 && p.y >= o.y - 0.1 && p.y < o.y + 0.5) this.die();
      }
    }

    if (m.plates.length && !this.gateOpen) {
      const everyone = [p, ...[...this.remotes.values()].map(r => r.target)];
      const pressed = m.plates.map(q => everyone.findIndex(e => Math.hypot(e.x - q.x, e.z - q.z) < 0.8 && Math.abs(e.y - q.y) < 0.5));
      const count = pressed.filter(i => i >= 0).length;
      if (count >= Math.min(2, everyone.length)) { this.openGate(); this.net?.event({ type: 'gate' }); }
    }
    m.checkpoints.forEach((c, i) => {
      if (i > this.checkpoint && Math.hypot(c.x - p.x, c.z - p.z) < 2.6 && Math.abs(c.y - p.y) < 1) {
        this.checkpoint = i;
        p.spawn = { ...c };
        this.flags[i].material = plain('#4ed35b', 0.5);
        this.hud.toast(`Checkpoint ${i + 1} of ${m.checkpoints.length}`);
        this.sound.reward();
      }
    });
    for (const c of this.chests) {
      c.view.rotation.y += dt;
      if (c.view.visible && Math.hypot(c.x - p.x, c.z - p.z) < 1.2 && Math.abs(c.y - p.y) < 1) {
        c.view.visible = false;
        this.sword = c.sword;
        setSword(this.model, c.sword);
        this.onSword(c.sword);
        this.hud.toast(`Secret found: ${SWORDS.find(s => s.id === c.sword).name}`);
        this.sound.reward();
      }
    }
    if (!this.won && this.bossHp <= 0 && Math.hypot(m.portal.x - p.x, m.portal.z - p.z) < 1.3 && Math.abs(m.portal.y - p.y) < 1.5) {
      this.won = true;
      this.net?.event({ type: 'finish' });
      this.onWin(t);
    }
    if (p.y < m.deathY) { p.invulnerable = 0; this.die(); }

    this.model.position.set(p.x, p.y, p.z);
    if (speed > 0.5) this.model.rotation.y = Math.atan2(p.vx, p.vz);
    if (swung) this.model.rotation.y = this.yaw;
    animate(this.model, speed, !p.ground, dt);
    for (const r of this.remotes.values()) {
      const moved = Math.hypot(r.target.x - r.view.position.x, r.target.z - r.view.position.z);
      const airborne = Math.abs(r.target.y - r.view.position.y) > 0.15;
      r.view.position.lerp(r.target, Math.min(1, dt * 12));
      r.view.rotation.y = r.yaw;
      animate(r.view, moved > 0.05 ? 5 : 0, airborne, dt);
    }
    this.sendTimer -= dt;
    this.sendSwing ||= swung;
    if (this.net && this.sendTimer < 0) {
      this.sendTimer = 0.066;
      this.net.state({ x: p.x, y: p.y, z: p.z, yaw: this.model.rotation.y, sword: this.sword, swing: this.sendSwing });
      this.sendSwing = false;
    }

    const d = 6, flat = Math.cos(this.pitch) * d;
    this.camera.position.set(p.x - Math.sin(this.yaw) * flat, p.y + 1.5 + Math.sin(this.pitch) * d, p.z - Math.cos(this.yaw) * flat);
    this.camera.lookAt(p.x, p.y + 1.3, p.z);
    this.sun.position.set(p.x + 12, p.y + 25, p.z - 8);
    this.sun.target.position.set(p.x, p.y, p.z);
    this.floor.position.set(p.x, -9, p.z);
    this.dust.position.set(p.x, p.y + 3 - (t % 3), p.z);
    this.hud.update(t, this.checkpoint + 1, m.checkpoints.length, fighting ? Math.max(0, this.bossHp) / boss.hp : null);
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }

  stop() {
    this.stopped = true;
    this.renderer.setAnimationLoop(null);
    window.removeEventListener('resize', this.resize);
    this.scene.traverse(o => {
      if (o.geometry && o.geometry !== cube) o.geometry.dispose();
      for (const k of o.material ? [o.material] : []) { k.map?.dispose(); k.normalMap?.dispose(); k.dispose(); }
    });
    this.composer?.dispose();
  }
}
