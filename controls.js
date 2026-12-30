// Touch, keyboard, mouse and gamepad, merged into one input object.
export class Controls {
  constructor(canvas) {
    this.keys = new Set();
    this.stick = { x: 0, y: 0 };
    this.touch = { jump: false, sprint: false, attack: false };
    this.look = { x: 0, y: 0 };
    this.queued = { jump: false, attack: false };
    this.padHeld = {};
    addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      this.keys.add(e.code);
      if (!e.repeat && e.code === 'Space') this.queued.jump = true;
      if (!e.repeat && (e.code === 'KeyF' || e.code === 'KeyJ')) this.queued.attack = true;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.reset());

    let looking = null;
    canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') {
        if (document.pointerLockElement === canvas) this.queued.attack = true;
        else canvas.requestPointerLock?.();
      } else {
        looking = { id: e.pointerId, x: e.clientX, y: e.clientY };
        canvas.setPointerCapture(e.pointerId);
      }
    });
    canvas.addEventListener('pointermove', e => {
      if (looking?.id !== e.pointerId) return;
      this.look.x += (e.clientX - looking.x) * 0.007;
      this.look.y += (e.clientY - looking.y) * 0.005;
      looking.x = e.clientX; looking.y = e.clientY;
    });
    for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, e => { if (looking?.id === e.pointerId) looking = null; });
    addEventListener('mousemove', e => {
      if (document.pointerLockElement !== canvas) return;
      this.look.x += e.movementX * 0.0025;
      this.look.y += e.movementY * 0.002;
    });

    const zone = document.getElementById('joystick'), knob = document.getElementById('knob');
    let finger = null;
    const move = e => {
      const r = zone.getBoundingClientRect(), max = r.width / 2;
      let x = (e.clientX - r.left - max) / max, y = (e.clientY - r.top - max) / max;
      const len = Math.max(1, Math.hypot(x, y));
      this.stick = { x: x / len, y: y / len };
      knob.style.transform = `translate(${this.stick.x * max * 0.6}px, ${this.stick.y * max * 0.6}px)`;
    };
    this.releaseStick = () => { finger = null; this.stick = { x: 0, y: 0 }; knob.style.transform = ''; };
    zone.addEventListener('pointerdown', e => { finger = e.pointerId; zone.setPointerCapture(finger); move(e); });
    zone.addEventListener('pointermove', e => { if (e.pointerId === finger) move(e); });
    for (const type of ['pointerup', 'pointercancel']) zone.addEventListener(type, this.releaseStick);

    for (const name of ['jump', 'sprint', 'attack']) {
      const button = document.getElementById('btn-' + name);
      button.addEventListener('pointerdown', e => {
        e.preventDefault();
        button.setPointerCapture(e.pointerId);
        if (name === 'sprint') this.touch.sprint = !this.touch.sprint; // tap to toggle
        else { this.touch[name] = true; this.queued[name] = true; }
        button.classList.toggle('on', this.touch[name]);
      });
      for (const type of ['pointerup', 'pointercancel']) button.addEventListener(type, () => {
        if (name !== 'sprint') { this.touch[name] = false; button.classList.remove('on'); }
      });
    }
  }
  reset() {
    this.keys.clear();
    this.releaseStick();
    this.touch = { jump: false, sprint: false, attack: false };
    this.queued = { jump: false, attack: false };
    this.look = { x: 0, y: 0 };
    document.querySelectorAll('#touch button').forEach(b => b.classList.remove('on'));
  }
  read(dt) {
    const k = c => this.keys.has(c) ? 1 : 0;
    let right = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft') + this.stick.x;
    let forward = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown') - this.stick.y;
    let sprint = k('ShiftLeft') || k('ShiftRight') || this.touch.sprint;
    let { jump: jumpPressed, attack } = this.queued;
    let lookX = this.look.x, lookY = this.look.y;
    lookX += (k('KeyE') - k('KeyQ')) * dt * 2.2;

    const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
    if (pad) {
      const dead = v => Math.abs(v || 0) > 0.18 ? v : 0;
      right += dead(pad.axes[0]);
      forward -= dead(pad.axes[1]);
      lookX += dead(pad.axes[2]) * dt * 2.8;
      lookY += dead(pad.axes[3]) * dt * 2;
      const down = i => !!pad.buttons[i]?.pressed;
      const edge = (name, value) => { const hit = value && !this.padHeld[name]; this.padHeld[name] = value; return hit; };
      if (edge('jump', down(0))) jumpPressed = true;
      if (edge('attack', down(2) || down(7))) attack = true;
      sprint ||= down(1) || down(10) || down(6);
    }
    const length = Math.max(1, Math.hypot(right, forward));
    this.queued = { jump: false, attack: false };
    this.look = { x: 0, y: 0 };
    return { right: right / length, forward: forward / length, sprint: !!sprint, jumpPressed, attack, lookX, lookY };
  }
}
