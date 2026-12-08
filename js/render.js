// Three.js world + unit rendering (blocky voxel style).
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { TERRAIN } from './data.js';

export const SURF = { '.': 0.3, r: 0.27, F: 0.3, R: 0.3, S: 0.3, H: 0.8, T: 1.3, M: 1.9, B: 0.3, X: 0.3, W: 0.06, f: 0.14, '=': 0.38 };
export const BUILDING_H = 1.35;

const box = new THREE.BoxGeometry(1, 1, 1);
const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial({ color, ...opts }));
  return matCache.get(key);
}
function cube(w, h, d, color, x = 0, y = 0, z = 0, opts) {
  const m = new THREE.Mesh(box, mat(color, opts));
  m.scale.set(w, h, d); m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

export class View {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xa9c6d8);
    this.scene.fog = new THREE.Fog(0xa9c6d8, 38, 75);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.maxPolarAngle = 1.25;
    this.controls.minPolarAngle = 0.25;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 42;
    this.controls.screenSpacePanning = false;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    const hemi = new THREE.HemisphereLight(0xdfeeff, 0x5a5030, 1.6);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
    sun.position.set(-8, 22, -6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 70 });
    sun.shadow.bias = -0.0008;
    this.sun = sun;
    this.scene.add(sun, sun.target);
    this.world = new THREE.Group(); this.scene.add(this.world);
    this.overlay = new THREE.Group(); this.scene.add(this.overlay);
    this.routes = new THREE.Group(); this.scene.add(this.routes);
    this.unitLayer = new THREE.Group(); this.scene.add(this.unitLayer);
    this.fx = new THREE.Group(); this.scene.add(this.fx);
    this.effects = [];
    this.raycaster = new THREE.Raycaster();
    this.pickables = [];
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  surface(level, x, y) {
    const c = level.map[Math.floor(y)]?.[Math.floor(x)] || '.';
    return SURF[c] ?? 0.3;
  }

  buildLevel(level) {
    for (const g of [this.world, this.overlay, this.routes, this.unitLayer, this.fx]) g.clear();
    this.effects = [];
    this.level = level;
    const W = level.w, H = level.h;
    const groups = {};
    const add = (key, color, m) => { (groups[key] = groups[key] || { color, list: [] }).list.push(m); };
    const M4 = (x, y, z, sx, sy, sz, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz));
    let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const tileCol = new THREE.Color();
    const ground = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = level.map[y][x]; const t = TERRAIN[c] || TERRAIN['.'];
      const h = SURF[c] ?? 0.3;
      let gc = t.color;
      if (c === 'F' || c === 'B' || c === 'R' || c === 'S' || c === 'X') gc = c === 'B' ? 0x8f8a7a : c === 'F' ? 0x5f8f3a : 0x7fb24a;
      if (c === '=') gc = 0x3d7fc1;
      ground.push({ x, y, h: c === '=' ? 0.06 : h, color: gc, v: (x * 7 + y * 13) % 5 });
      const cx = x + 0.5, cz = y + 0.5;
      if (c === 'F') {
        const n = 2 + (rnd() * 2 | 0);
        for (let k = 0; k < n; k++) {
          const tx = cx + (rnd() - 0.5) * 0.6, tz = cz + (rnd() - 0.5) * 0.6, th = 0.7 + rnd() * 0.5;
          add('trunk', 0x6b4a2b, M4(tx, h + th / 2, tz, 0.12, th, 0.12));
          add(rnd() < 0.5 ? 'leaf' : 'leaf2', 0, M4(tx, h + th + 0.18, tz, 0.5, 0.45, 0.5, rnd()));
          add(rnd() < 0.5 ? 'leaf' : 'leaf2', 0, M4(tx, h + th + 0.5, tz, 0.32, 0.3, 0.32, rnd()));
        }
      } else if (c === 'R') {
        for (let k = 0; k < 3; k++) { const s = 0.25 + rnd() * 0.3; add('rock', 0, M4(cx + (rnd() - 0.5) * 0.5, h + s / 2, cz + (rnd() - 0.5) * 0.5, s, s * 0.9, s * 1.1, rnd() * 3)); }
      } else if (c === 'M') {
        add('mtn', 0, M4(cx, h + 0.25, cz, 0.7, 0.5, 0.7, rnd())); if (rnd() < 0.5) add('snow', 0, M4(cx, h + 0.55, cz, 0.35, 0.15, 0.35));
      } else if (c === 'S') {
        add('sand', 0, M4(cx, h + 0.12, cz - 0.38, 0.9, 0.24, 0.18)); add('sand', 0, M4(cx + 0.38, h + 0.12, cz, 0.18, 0.24, 0.9));
        add('sand', 0, M4(cx - 0.38, h + 0.12, cz, 0.18, 0.24, 0.9));
      } else if (c === 'X') {
        for (let k = 0; k < 4; k++) { const s = 0.15 + rnd() * 0.25; add('rubble', 0, M4(cx + (rnd() - 0.5) * 0.7, h + s / 2, cz + (rnd() - 0.5) * 0.7, s, s * 0.7, s, rnd() * 3)); }
      } else if (c === 'B') {
        const v = (x * 31 + y * 17) % 3;
        const bh = BUILDING_H - v * 0.08;
        add('wall' + v, 0, M4(cx, h + bh / 2, cz, 0.9, bh, 0.9));
        add('roof' + ((x + y) % 2), 0, M4(cx, h + bh + 0.05, cz, 0.98, 0.1, 0.98));
        add('window', 0, M4(cx, h + bh * 0.62, cz, 0.94, 0.18, 0.3));
        add('window', 0, M4(cx, h + bh * 0.62, cz, 0.3, 0.18, 0.94));
        add('door', 0, M4(cx, h + 0.22, cz + 0.42, 0.22, 0.42, 0.1));
      } else if (c === '=') {
        add('plank', 0, M4(cx, 0.32, cz, 1.0, 0.1, 0.9)); add('rail', 0, M4(cx, 0.45, cz - 0.45, 1, 0.12, 0.06)); add('rail', 0, M4(cx, 0.45, cz + 0.45, 1, 0.12, 0.06));
      }
    }
    // ground tiles (instanced, per-instance colours)
    const gm = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial({ color: 0xffffff }), ground.length);
    ground.forEach((g, i) => {
      gm.setMatrixAt(i, M4(g.x + 0.5, g.h / 2 - 0.0, g.y + 0.5, 1, g.h, 1));
      tileCol.setHex(g.color).offsetHSL(0, 0, (g.v - 2) * 0.012);
      gm.setColorAt(i, tileCol);
    });
    gm.receiveShadow = true;
    this.world.add(gm);
    // a base slab under the map
    const base = cube(W + 1.2, 0.6, H + 1.2, 0x5b4a33, W / 2, -0.3, H / 2); base.castShadow = false; this.world.add(base);
    const palette = { trunk: 0x6b4a2b, leaf: 0x3f7a2a, leaf2: 0x5a9434, rock: 0x8d8d88, mtn: 0x7c705a, snow: 0xf2f2f2, sand: 0xc2a56b, rubble: 0x8a8076,
      wall0: 0xd9c9a3, wall1: 0xc9a47e, wall2: 0xbfbab0, roof0: 0x9b3b2b, roof1: 0x6b5a4a, window: 0x3a4250, door: 0x5a3a22, plank: 0x8b5a2b, rail: 0x6b4423 };
    for (const [k, g] of Object.entries(groups)) {
      const im = new THREE.InstancedMesh(box, mat(palette[k] ?? 0xff00ff), g.list.length);
      g.list.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = true; im.receiveShadow = true;
      this.world.add(im);
    }
    this.pickables = [gm];
    this.groundMesh = gm;
    // sun follows the map
    this.sun.position.set(W / 2 - 10, 24, H / 2 - 8); this.sun.target.position.set(W / 2, 0, H / 2);
    this.resetCamera();
  }

  resetCamera() {
    const W = this.level.w, H = this.level.h;
    this.controls.target.set(W / 2, 0.5, H / 2);
    const narrow = window.innerWidth < window.innerHeight;
    const dist = narrow ? 30 : 24;
    if (narrow) this.camera.position.set(W / 2 - dist * 0.8, dist * 0.85, H / 2 + dist * 0.12);
    else this.camera.position.set(W / 2 - dist * 0.72, dist * 0.78, H / 2 + dist * 0.42);
    this.controls.update();
  }

  // tile overlays: zone (yellow), deploy (green)
  setOverlays(level, showDeploy) {
    this.overlay.clear();
    const z = level.zone, d = level.deploy;
    const addRect = (r, color, opacity, lift) => {
      const geo = new THREE.PlaneGeometry(0.96, 0.96); geo.rotateX(-Math.PI / 2);
      const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
      for (let y = r[1]; y <= r[3]; y++) for (let x = r[0]; x <= r[2]; x++) {
        const c = level.map[y][x]; let h = SURF[c] ?? 0.3; if (c === 'B') h += BUILDING_H + 0.12;
        const p = new THREE.Mesh(geo, m); p.position.set(x + 0.5, h + lift, y + 0.5); p.renderOrder = 2; this.overlay.add(p);
      }
      // outline
      const pts = [[r[0], r[1]], [r[2] + 1, r[1]], [r[2] + 1, r[3] + 1], [r[0], r[3] + 1], [r[0], r[1]]].map(([x, y]) => new THREE.Vector3(x, 0.35 + lift + (level.mode ? 0.5 : 0), y));
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color }));
      this.overlay.add(line);
    };
    if (showDeploy) addRect(d, 0x5cff7a, 0.16, 0.02);
    addRect(z, 0xffd23a, 0.3, 0.03);
    // flag in the middle of the objective
    const fx = (z[0] + z[2] + 1) / 2, fy = (z[1] + z[3] + 1) / 2;
    const fh = this.surface(level, fx, fy);
    const flag = new THREE.Group();
    flag.add(cube(0.06, 1.6, 0.06, 0x333333, 0, 0.8, 0));
    this.flagCloth = cube(0.55, 0.32, 0.04, 0xffd23a, 0.3, 1.42, 0);
    flag.add(this.flagCloth);
    flag.position.set(fx, fh, fy);
    this.overlay.add(flag);
  }
  setFlagColor(hex) { if (this.flagCloth) this.flagCloth.material = mat(hex); }

  project(x, y, z) {
    const v = new THREE.Vector3(x, y, z);
    v.project(this.camera);
    return [(v.x + 1) / 2 * window.innerWidth, (1 - v.y) / 2 * window.innerHeight];
  }
  pickTile(clientX, clientY) {
    const v = new THREE.Vector2((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(v, this.camera);
    const objs = [...this.pickables, ...this.world.children.filter(o => o.isInstancedMesh && o !== this.groundMesh)];
    const hits = this.raycaster.intersectObjects(objs, false);
    if (!hits.length) return null;
    const p = hits[0].point.clone().addScaledVector(this.raycaster.ray.direction, 0.02);
    const x = Math.floor(p.x), y = Math.floor(p.z);
    if (x < 0 || y < 0 || x >= this.level.w || y >= this.level.h) return null;
    return { x, y };
  }

  // ---------- units ----------
  makeUnit(type, side) {
    const g = new THREE.Group();
    const P = side === 'player';
    const uni = P ? 0x5d6b31 : 0x6f757d, helm = P ? 0x48552a : 0x4a4f55, skin = 0xe2b48c, gun = 0x2d2d2d;
    const figures = [];
    const man = (weapon) => {
      const f = new THREE.Group();
      const legL = cube(0.09, 0.24, 0.1, 0x3d3a2c, -0.055, 0.12, 0), legR = cube(0.09, 0.24, 0.1, 0x3d3a2c, 0.055, 0.12, 0);
      f.add(legL, legR);
      f.add(cube(0.24, 0.27, 0.15, uni, 0, 0.375, 0));
      f.add(cube(0.16, 0.16, 0.16, skin, 0, 0.6, 0));
      f.add(cube(0.21, 0.07, 0.21, type === 'sniper' ? (P ? 0x3f5a22 : 0x50555b) : helm, 0, 0.7, 0));
      const arm = cube(0.07, 0.07, 0.22, uni, 0.1, 0.42, 0.1); f.add(arm);
      if (weapon === 'rifle') f.add(cube(0.045, 0.045, 0.42, gun, 0.08, 0.44, 0.18));
      if (weapon === 'sniper') { f.add(cube(0.045, 0.045, 0.58, gun, 0.08, 0.44, 0.24)); f.add(cube(0.05, 0.06, 0.12, 0x111111, 0.08, 0.5, 0.12)); }
      if (weapon === 'mg') { f.add(cube(0.08, 0.08, 0.5, gun, 0.08, 0.42, 0.24)); f.add(cube(0.03, 0.18, 0.03, gun, 0.08, 0.32, 0.42)); }
      if (weapon === 'at') f.add(cube(0.09, 0.09, 0.62, 0x50582f, 0.13, 0.58, 0.05));
      f.userData.legs = [legL, legR];
      figures.push(f);
      return f;
    };
    if (type === 'tank') {
      const hull = P ? 0x55632e : 0x666b70, dark = 0x2b2b26;
      const t = new THREE.Group();
      t.add(cube(0.95, 0.24, 0.62, hull, 0, 0.26, 0));
      t.add(cube(1.0, 0.2, 0.16, dark, 0, 0.12, 0.3)); t.add(cube(1.0, 0.2, 0.16, dark, 0, 0.12, -0.3));
      const turret = new THREE.Group();
      turret.add(cube(0.46, 0.2, 0.42, hull, 0, 0, 0));
      turret.add(cube(0.55, 0.07, 0.07, dark, 0.45, 0.02, 0));
      turret.add(cube(0.12, 0.08, 0.12, dark, -0.08, 0.13, 0.08));
      turret.position.set(-0.05, 0.48, 0);
      t.add(turret);
      t.add(cube(0.14, 0.14, 0.02, P ? 0xffffff : 0x111111, -0.15, 0.3, 0.315));
      g.add(t);
      g.userData.turret = turret;
      g.userData.body = t;
    } else {
      const layout = { rifle: [[0.18, 0.15], [-0.18, 0.15], [0.18, -0.17], [-0.18, -0.17]], mg: [[0.1, 0], [-0.2, 0.12]], sniper: [[0, 0]], at: [[0.12, 0.08], [-0.15, -0.12]], mortar: [[0.2, 0.2], [-0.2, -0.2]] }[type];
      const weapon = { rifle: 'rifle', mg: 'mg', sniper: 'sniper', at: 'at', mortar: 'rifle' }[type];
      layout.forEach(([dx, dz], i) => {
        const f = man(type === 'mg' && i > 0 ? 'rifle' : type === 'at' && i > 0 ? 'rifle' : weapon);
        f.position.set(dx, 0, dz); f.rotation.y = Math.PI / 2;
        g.add(f);
      });
      if (type === 'mortar') {
        const tube = cube(0.08, 0.38, 0.08, gun, 0, 0.2, 0); tube.rotation.z = -0.5; g.add(tube);
        g.add(cube(0.24, 0.04, 0.24, gun, 0, 0.02, 0));
      }
      g.scale.setScalar(type === 'sniper' ? 1.05 : 0.95);
    }
    // side ring
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.44, 20), new THREE.MeshBasicMaterial({ color: P ? 0x46a8ff : 0xff4a3a, transparent: true, opacity: 0.85, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; ring.renderOrder = 3;
    g.add(ring);
    // health bar (billboard)
    const hb = new THREE.Group();
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.08), new THREE.MeshBasicMaterial({ color: 0x111111, depthTest: false, transparent: true, opacity: 0.7 }));
    const fg = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.05), new THREE.MeshBasicMaterial({ color: P ? 0x5cff7a : 0xff5a4a, depthTest: false }));
    fg.position.z = 0.001; bg.renderOrder = 10; fg.renderOrder = 11;
    hb.add(bg, fg); hb.position.y = type === 'tank' ? 1.0 : 1.0;
    g.add(hb);
    g.userData = { ...g.userData, ring, hb, hbFg: fg, figures, type, side, phase: Math.random() * 6 };
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.unitLayer.add(g);
    return g;
  }
  setHealth(g, frac) {
    const fg = g.userData.hbFg; fg.scale.x = Math.max(0.001, frac); fg.position.x = -0.29 * (1 - frac);
    // squads lose figures as they take damage
    const figs = g.userData.figures;
    if (figs.length > 1) { const alive = Math.max(1, Math.ceil(frac * figs.length)); figs.forEach((f, i) => { f.visible = i < alive; }); }
  }
  selectionRing(g, on) {
    g.userData.ring.material.color.setHex(on ? 0xffd23a : (g.userData.side === 'player' ? 0x46a8ff : 0xff4a3a));
    g.userData.ring.scale.setScalar(on ? 1.25 : 1);
  }
  animateUnit(g, moving, dt, facing) {
    const u = g.userData;
    u.phase += dt * (moving ? 10 : 0);
    for (const f of u.figures) {
      if (!f.userData.legs) continue;
      const s = moving ? Math.sin(u.phase) * 0.5 : 0;
      f.userData.legs[0].rotation.x = s; f.userData.legs[1].rotation.x = -s;
      f.position.y = moving ? Math.abs(Math.sin(u.phase)) * 0.03 : 0;
    }
    if (facing != null) {
      const target = -facing;
      let d = target - g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      g.rotation.y += d * Math.min(1, dt * 8);
    }
    // billboard health bar
    u.hb.quaternion.copy(g.quaternion).invert().multiply(this.camera.quaternion);
  }
  killUnit(g) {
    g.userData.dead = true; g.userData.deadT = 0;
    g.userData.hb.visible = false; g.userData.ring.visible = false;
    if (g.userData.type === 'tank') {
      g.traverse(o => { if (o.isMesh && o !== g.userData.ring) o.material = mat(0x2a2622); });
      this.smoke(g.position.x, g.position.y + 0.6, g.position.z, true);
    }
  }
  updateDead(g, dt) {
    const u = g.userData; u.deadT += dt;
    if (u.type === 'tank') return u.deadT < 1e9;
    for (const f of u.figures) f.rotation.z = Math.min(Math.PI / 2, u.deadT * 5);
    if (u.deadT > 2.5) g.position.y -= dt * 0.4;
    return u.deadT < 4;
  }

  // ---------- effects ----------
  tracer(x0, y0, z0, x1, y1, z1, kind) {
    const color = { rifle: 0xffe08a, mg: 0xffc04a, sniper: 0xffffff, cannon: 0xff9a3a, rocket: 0xffb070 }[kind] || 0xffffff;
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1 }));
    this.fx.add(line);
    this.effects.push({ obj: line, life: kind === 'sniper' ? 0.25 : kind === 'cannon' ? 0.18 : 0.1, t: 0, kind: 'fade' });
    // muzzle flash
    const fl = cube(0.12, 0.12, 0.12, 0xfff0a0, x0, y0, z0, { emissive: 0xffd040 });
    fl.castShadow = false; this.fx.add(fl);
    this.effects.push({ obj: fl, life: 0.08, t: 0, kind: 'pop' });
  }
  shell(x0, y0, z0, x1, y1, z1, dur) {
    const m = cube(0.1, 0.1, 0.1, 0x222222, x0, y0, z0); this.fx.add(m);
    this.effects.push({ obj: m, life: dur, t: 0, kind: 'arc', a: [x0, y0, z0], b: [x1, y1, z1] });
  }
  explosion(x, y, z, r, big) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: big ? 0xff8a2a : 0xffb347, transparent: true, opacity: 0.9 }));
    m.position.set(x, y + 0.2, z); m.scale.setScalar(0.1); this.fx.add(m);
    this.effects.push({ obj: m, life: 0.45, t: 0, kind: 'boom', r: Math.max(0.35, r * 0.7) });
    for (let i = 0; i < (big ? 6 : 3); i++) this.smoke(x + (Math.random() - 0.5) * r, y + 0.2, z + (Math.random() - 0.5) * r);
    for (let i = 0; i < 5; i++) { // dirt blocks
      const d = cube(0.08, 0.08, 0.08, 0x5a4630, x, y + 0.2, z); d.castShadow = false; this.fx.add(d);
      this.effects.push({ obj: d, life: 0.8, t: 0, kind: 'debris', v: [(Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3] });
    }
  }
  smoke(x, y, z, long) {
    const s = cube(0.3, 0.3, 0.3, 0x555555, x, y, z, { transparent: true, opacity: 0.6 }); s.castShadow = false;
    s.material = s.material.clone();
    this.fx.add(s);
    this.effects.push({ obj: s, life: long ? 6 : 1.6, t: 0, kind: 'smoke', loop: !!long, origin: [x, y, z] });
  }
  plane(x, z, enemy) {
    const p = new THREE.Group();
    const col = enemy ? 0x5f646a : 0x5a6a3a;
    p.add(cube(1.1, 0.18, 0.2, col, 0, 0, 0)); p.add(cube(0.22, 0.05, 1.5, col, 0.05, 0.02, 0)); p.add(cube(0.12, 0.25, 0.04, col, -0.5, 0.12, 0));
    p.add(cube(0.12, 0.05, 0.5, col, -0.5, 0.02, 0)); p.add(cube(0.03, 0.3, 0.3, 0x222222, 0.57, 0, 0));
    p.scale.setScalar(1.1);
    this.fx.add(p);
    this.effects.push({ obj: p, life: 3.2, t: 0, kind: 'fly', a: [x - 14, 5, z], b: [x + 14, 5, z] });
  }
  marker(x, z, color, label) {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.85, 2.0, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.85, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }));
    disc.rotation.x = -Math.PI / 2;
    g.add(ring, disc);
    if (label) g.add(this.textSprite(label, color));
    g.position.set(x, this.surface(this.level, x, z) + 0.08, z);
    this.overlay.add(g);
    return g;
  }
  textSprite(text, color = 0xffffff) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const ctx = c.getContext('2d'); ctx.font = 'bold 34px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, 6, 256, 52);
    ctx.fillStyle = '#' + new THREE.Color(color).getHexString(); ctx.fillText(text, 128, 33);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
    s.scale.set(2, 0.5, 1); s.position.y = 1.6; s.renderOrder = 20;
    return s;
  }
  clearRoutes() {
    this.routes.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && !o.material.userData?.shared) o.material.dispose();
    });
    this.routes.clear();
  }
  pathLine(points, color, parent = this.overlay) {
    if (!points || points.length < 2) return null;
    const g = new THREE.BufferGeometry().setFromPoints(points.map(([x, z]) => new THREE.Vector3(x, this.surface(this.level, x, z) + 0.18, z)));
    const l = new THREE.Line(g, new THREE.LineDashedMaterial({ color, dashSize: 0.35, gapSize: 0.18 }));
    l.computeLineDistances();
    parent.add(l);
    return l;
  }
  groundDisc(x, z, r, color, opacity) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, this.surface(this.level, x, z) + 0.12, z);
    m.renderOrder = 3;
    this.routes.add(m);
    return m;
  }
  waypointDot(x, z, color, parent = this.routes) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.16, 12), new THREE.MeshBasicMaterial({ color, depthWrite: false, transparent: true, opacity: 0.95 }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, this.surface(this.level, x, z) + 0.2, z);
    m.renderOrder = 4;
    parent.add(m);
    return m;
  }
  setBadge(g, text, color) {
    const u = g.userData;
    if (u.badgeText === text) return;
    u.badgeText = text;
    if (u.badge) { g.remove(u.badge); u.badge.material.map?.dispose(); u.badge.material.dispose(); u.badge = null; }
    if (!text) return;
    const s = this.textSprite(text, color);
    s.scale.set(1.5, 0.38, 1);
    s.position.y = u.type === 'tank' ? 1.28 : 1.18;
    g.add(s);
    u.badge = s;
  }
  updateEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i]; e.t += dt; const f = e.t / e.life; const o = e.obj;
      if (e.kind === 'fade') o.material.opacity = 1 - f;
      else if (e.kind === 'boom') { o.scale.setScalar(0.1 + e.r * Math.min(1, f * 2)); o.material.opacity = 0.9 * (1 - f); }
      else if (e.kind === 'smoke') { o.position.y += dt * 0.5; o.scale.setScalar(0.3 + f * 0.6); o.material.opacity = 0.6 * (1 - f); if (e.loop && f >= 1) { e.t = 0; o.position.set(...e.origin); } }
      else if (e.kind === 'debris') { e.v[1] -= 9 * dt; o.position.x += e.v[0] * dt; o.position.y += e.v[1] * dt; o.position.z += e.v[2] * dt; }
      else if (e.kind === 'arc') { const [a, b] = [e.a, e.b]; o.position.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f + Math.sin(Math.PI * f) * 3, a[2] + (b[2] - a[2]) * f); }
      else if (e.kind === 'fly') { const [a, b] = [e.a, e.b]; o.position.set(a[0] + (b[0] - a[0]) * f, a[1], a[2] + (b[2] - a[2]) * f); }
      if (f >= 1 && !e.loop) { this.fx.remove(o); this.effects.splice(i, 1); }
    }
  }
  render() { this.controls.update(); this.renderer.render(this.scene, this.camera); }
}
