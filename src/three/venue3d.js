// ETELE Cinema – 3D, körbejárható helyszínmodell (Three.js)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { capacities, isSeatingHall, isRentable } from '../calc.js';

const EXPLODE_GAP = 14; // szétnyitott nézetben ennyivel emeljük meg a Premium szintet
const WALL_T = 0.22;
const CUT_H = 3.0; // „levágott” falmagasság, hogy felülről belássunk

const COLORS = {
  bg: 0xeef0ea,
  ground: 0xdfe4da,
  floorFoyer: 0xe9e2d4,
  floorFoyerOn: 0xf3d9b0,
  floorRest: 0xe4dccb,
  floorRestOn: 0xf0c48f,
  floorHall: 0xcfcfcf,
  floorHallOn: 0x4a4f5c,
  floorService: 0xd6d6d6,
  wallOn: 0xc8743a,
  wallOff: 0xc9c5bd,
  tierOn: 0x3d424d,
  tierOff: 0xbdbdbd,
  seatOff: 0xa9a9a9,
  barrier: 0xd9342b,
  post: 0x8a8a8a,
  escalator: 0x9aa3ad,
  escalatorOn: 0x2f8f5b,
  table: 0xfafafa,
  tableOff: 0xd5d5d5,
  chair: 0x7a5236,
};
const PEOPLE = [0x2c3e50, 0x8e44ad, 0x34495e, 0xc0392b, 0x16a085, 0x7f8c8d, 0xd35400, 0x2d3436, 0x6c5ce7, 0x1e3799];

// determinisztikus véletlen (stabil kép újrarajzoláskor)
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}
const hash = (str) => [...str].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

export class Venue3D {
  constructor(container, { onSpaceClick } = {}) {
    this.container = container;
    this.onSpaceClick = onSpaceClick;
    this.levelMode = 'exploded';
    this.view = 'bird';
    this.walkLevel = 'comfort';
    this.data = null;
    this.quote = null;
    this.alloc = {};
    this.labels = [];
    this.disposables = [];
    this.keys = {};

    const w = container.clientWidth || 800;
    const h = container.clientHeight || 600;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.className = 'v3d-canvas';
    container.appendChild(this.renderer.domElement);

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.setSize(w, h);
    this.labelRenderer.domElement.className = 'v3d-labels';
    container.appendChild(this.labelRenderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(COLORS.bg);

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 2000);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.screenSpacePanning = true;

    // fények
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb8b2a6, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(-40, 80, -30);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -70;
    sc.right = 70;
    sc.top = 70;
    sc.bottom = -70;
    sc.far = 250;
    sun.shadow.bias = -0.0005;
    this.sun = sun;
    this.scene.add(sun);
    this.scene.add(sun.target);

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this._down = null;
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => this._onDown(e));
    el.addEventListener('pointermove', (e) => this._onMove(e));
    el.addEventListener('pointerup', (e) => this._onUp(e));
    el.addEventListener('wheel', (e) => this._onWheel(e), { passive: false });
    el.tabIndex = 0;
    this._kd = (e) => {
      if (this.view !== 'walk') return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      this.keys[e.code] = true;
      if (e.code.startsWith('Arrow')) e.preventDefault();
    };
    this._ku = (e) => (this.keys[e.code] = false);
    window.addEventListener('keydown', this._kd);
    window.addEventListener('keyup', this._ku);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);

    this._last = performance.now();
    this.walk = { yaw: 0, pitch: -0.05, pos: new THREE.Vector3() };
    const loop = () => {
      this._raf = requestAnimationFrame(loop);
      if (!this.container.isConnected || this.container.offsetParent === null) return;
      const now = performance.now();
      const dt = Math.min((now - this._last) / 1000, 0.1);
      this._last = now;
      if (this.view === 'walk') this._updateWalk(dt);
      else this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this.labelRenderer.render(this.scene, this.camera);
    };
    loop();
  }

  // ------------------------------------------------------------------ API
  update(data, quote, alloc) {
    const first = !this.data;
    this.data = data;
    this.quote = quote;
    this.alloc = alloc || {};
    this.rebuild();
    if (first) this.setView('bird');
  }

  setLevelMode(mode) {
    this.levelMode = mode;
    this.rebuild();
    if (this.view !== 'walk') this._frame();
  }

  setView(view) {
    this.view = view;
    const c = this.controls;
    if (view === 'walk') {
      c.enabled = false;
      this.rebuild();
      this._startWalk();
      return;
    }
    c.enabled = true;
    c.enableRotate = view !== 'top';
    if (this._walkForcedMode) {
      this.levelMode = this._walkForcedMode;
      this._walkForcedMode = null;
    }
    this.rebuild();
    this._frame();
  }

  setWalkLevel(level) {
    this.walkLevel = level;
    if (this.view === 'walk') {
      this.rebuild();
      this._startWalk();
    }
  }

  zoom(f) {
    if (this.view === 'walk') {
      this._moveForward(f > 1 ? -3 : 3);
      return;
    }
    const c = this.controls;
    const off = this.camera.position.clone().sub(c.target).multiplyScalar(f);
    this.camera.position.copy(c.target).add(off);
  }

  resetCamera() {
    if (this.view === 'walk') this._startWalk();
    else this._frame();
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.labelRenderer.setSize(w, h);
  }

  /** Pillanatkép (címkékkel együtt) a nyomtatható ajánlathoz. */
  snapshot(width = 1600, height = 1000) {
    const oldAspect = this.camera.aspect;
    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(this.renderer.domElement, 0, 0, width, height);
    // címkék rárajzolása
    this.scene.updateMatrixWorld();
    ctx.font = '600 20px Inter, system-ui, sans-serif';
    const v = new THREE.Vector3();
    for (const lbl of this.labels) {
      if (!lbl.userData.rented || !this._isVisible(lbl)) continue;
      v.setFromMatrixPosition(lbl.matrixWorld).project(this.camera);
      if (v.z < -1 || v.z > 1) continue;
      const x = (v.x * 0.5 + 0.5) * width;
      const y = (-v.y * 0.5 + 0.5) * height;
      const text = lbl.userData.snapText;
      const tw = ctx.measureText(text).width + 24;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeStyle = '#1f6f4a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - tw / 2, y - 17, tw, 34, 17);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#16241d';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y + 1);
    }
    this.renderer.setSize(size.x, size.y, false);
    this.camera.aspect = oldAspect;
    this.camera.updateProjectionMatrix();
    return canvas.toDataURL('image/jpeg', 0.88);
  }

  /** Pillanatkép egy adott nézetből (az aktuális nézet visszaállításával). */
  snapshotPreset(preset, width, height) {
    const saved = {
      pos: this.camera.position.clone(),
      target: this.controls.target.clone(),
      levelMode: this.levelMode,
      view: this.view,
    };
    if (preset === 'exploded') {
      this.levelMode = 'exploded';
      this.view = 'bird';
    }
    this.rebuild();
    this._frame();
    this.controls.update();
    const url = this.snapshot(width, height);
    this.levelMode = saved.levelMode;
    this.view = saved.view;
    this.rebuild();
    this.camera.position.copy(saved.pos);
    this.controls.target.copy(saved.target);
    if (this.view === 'walk') this._applyWalkCamera();
    return url;
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    this.ro.disconnect();
    window.removeEventListener('keydown', this._kd);
    window.removeEventListener('keyup', this._ku);
    this._clear();
    this.renderer.dispose();
  }

  // ------------------------------------------------------------------ építés
  _clear() {
    for (const l of this.labels) l.element.remove();
    this.labels = [];
    this.root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.scene.remove(this.root);
    this.root = new THREE.Group();
    this.scene.add(this.root);
  }

  _mat(color, opts = {}) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.02, ...opts });
    this.disposables.push(m);
    return m;
  }

  _rented(id) {
    return !!this.quote?.spaces?.[id];
  }

  _levelElev(levelId) {
    const L = this.data.settings.levels.find((l) => l.id === levelId);
    return L ? Number(L.elevation) || 0 : 0;
  }

  _premiumOffset() {
    return this.levelMode === 'exploded' ? EXPLODE_GAP : 0;
  }

  _bounds() {
    const b = new THREE.Box2(new THREE.Vector2(Infinity, Infinity), new THREE.Vector2(-Infinity, -Infinity));
    for (const s of this.data.spaces)
      for (const [x, y, w, h] of s.rects || []) {
        b.expandByPoint(new THREE.Vector2(x, y));
        b.expandByPoint(new THREE.Vector2(x + w, y + h));
      }
    return b;
  }

  rebuild() {
    if (!this.data) return;
    this._clear();
    const d = this.data;
    const mode = this.view === 'walk' ? this.walkLevel : this.levelMode;
    if (this.view === 'walk' && !this._walkForcedMode) this._walkForcedMode = this.levelMode;

    const premiumElev = this._levelElev('premium') + this._premiumOffset();
    this.groups = {
      comfort: new THREE.Group(),
      comfortTall: new THREE.Group(), // a két szintet átérő termek (Premium nézetben is látszanak)
      premium: new THREE.Group(),
    };
    this.groups.premium.position.y = premiumElev;
    this.groups.comfort.visible = mode !== 'premium';
    this.groups.comfortTall.visible = true;
    this.groups.premium.visible = mode !== 'comfort';
    Object.values(this.groups).forEach((g) => this.root.add(g));

    // talaj
    const bb = this._bounds();
    const c = bb.getCenter(new THREE.Vector2());
    const sz = bb.getSize(new THREE.Vector2());
    this.center = c;
    this.size = Math.max(sz.x, sz.y);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(sz.x + 60, sz.y + 60), this._mat(COLORS.ground));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(c.x, -0.2, c.y);
    ground.receiveShadow = true;
    this.root.add(ground);
    this.sun.target.position.set(c.x, 0, c.y);
    this.sun.position.set(c.x - 40, 90, c.y - 35);

    for (const s of d.spaces) this._buildSpace(s, mode);
    this._buildConnectors(mode);
    this._buildSeparators();
    this._buildMarkers();
  }

  _groupFor(space) {
    if (space.level === 'premium') return this.groups.premium;
    if ((space.spansLevels || 1) > 1) return this.groups.comfortTall;
    return this.groups.comfort;
  }

  _buildSpace(s, mode) {
    if (s.hidden) return;
    const g = this._groupFor(s);
    const rented = this._rented(s.id);
    const a = this.alloc[s.id];

    // padló
    let floorColor = COLORS.floorService;
    if (s.type === 'foyer') floorColor = rented ? COLORS.floorFoyerOn : COLORS.floorFoyer;
    if (s.type === 'restaurant') floorColor = rented ? COLORS.floorRestOn : COLORS.floorRest;
    if (isSeatingHall(s)) floorColor = rented ? COLORS.floorHallOn : COLORS.floorHall;
    const floorMat = this._mat(floorColor);
    const floorY = s.type === 'gallery' ? this._galleryBase(s) : 0;
    for (const [x, y, w, h] of s.rects || []) {
      const thick = s.type === 'gallery' ? 0.35 : 0.15;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, thick, h), floorMat);
      m.position.set(x + w / 2, floorY - thick / 2, y + h / 2);
      m.receiveShadow = true;
      m.userData.spaceId = s.id;
      g.add(m);
    }
    // kiemelő keret a bérelt terek körül
    if (rented && !isSeatingHall(s)) {
      for (const [x, y, w, h] of s.rects) {
        const pts = [
          new THREE.Vector3(x, 0.03, y),
          new THREE.Vector3(x + w, 0.03, y),
          new THREE.Vector3(x + w, 0.03, y + h),
          new THREE.Vector3(x, 0.03, y + h),
          new THREE.Vector3(x, 0.03, y),
        ];
        const lm = new THREE.LineBasicMaterial({ color: 0x1f6f4a });
        this.disposables.push(lm);
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lm));
      }
    }

    if (isSeatingHall(s)) this._buildHall(s, g, rented, a, mode);
    if (s.type === 'restaurant') this._buildRestaurant(s, g, rented, a);
    if (s.type === 'foyer' && rented && a) this._buildCrowd(s, g, a.guests, 12);
    if (s.type === 'service') {
      for (const [x, y, w, h] of s.rects) this._walls(g, [x, y, w, h], 0, 2.4, [], this._mat(COLORS.wallOff));
    }

    if (isRentable(s)) this._label(s, g, rented, a, mode);
  }

  // galéria padlószintje a Premium csoporton belül
  _galleryBase() {
    return 0.0;
  }

  _hallGeometry(s) {
    const [x, y, w, h] = s.rects[0];
    const ns = s.screen === 'N' || s.screen === 'S';
    return { x, y, w, h, width: ns ? w : h, depth: ns ? h : w };
  }

  // lokális (u: vászonnal párhuzamos, v: vászontól mért távolság) -> világ (x, z) és forgatás
  _toWorld(s, u, v) {
    const { x, y, w, h } = this._hallGeometry(s);
    switch (s.screen) {
      case 'S':
        return [x + w / 2 - u, y + h - v, Math.PI];
      case 'W':
        return [x + v, y + h / 2 - u, Math.PI / 2];
      case 'E':
        return [x + w - v, y + h / 2 + u, -Math.PI / 2];
      default:
        return [x + w / 2 + u, y + v, 0];
    }
  }

  _buildHall(s, g, rented, a, mode) {
    const settings = this.data.settings;
    const levelH = settings.levels.find((l) => l.id === 'comfort')?.height || 4.5;
    const tall = (s.spansLevels || 1) > 1;
    const gallery = s.type === 'gallery';
    const wallMat = this._mat(rented ? COLORS.wallOn : COLORS.wallOff);
    const doors = (s.doors || []).filter((d) => d.level === s.level || tall);
    const rect = s.rects[0];

    // falak
    if (tall) {
      const exploded = this.levelMode === 'exploded' && this.view !== 'walk';
      const lowerDoors = doors.filter((d) => d.level === 'comfort');
      const upperDoors = doors.filter((d) => d.level === 'premium');
      if (exploded || mode === 'comfort') {
        this._walls(g, rect, 0, mode === 'comfort' ? CUT_H + 0.6 : levelH, lowerDoors, wallMat);
        if (exploded) this._walls(this.groups.premium, rect, 0, CUT_H * 0.6, upperDoors, wallMat, true);
      } else {
        this._walls(g, rect, 0, levelH, lowerDoors, wallMat);
        this._walls(g, rect, levelH, CUT_H * 0.7, upperDoors, wallMat);
      }
    } else if (gallery) {
      // galéria: oldal- és hátfal, a vászon felé alacsony korlát
      this._walls(g, rect, 0, CUT_H * 0.7, doors, wallMat, false, s.screen, 1.1);
    } else {
      this._walls(g, rect, 0, CUT_H, doors, wallMat);
    }

    // vászon
    const parent = gallery ? this.data.spaces.find((x) => x.id === s.parent) : null;
    if (!gallery) this._screen(s, g, rented, tall ? 5.5 : 2.8, tall ? 1.6 : 0.9);

    // ülések
    const map = s.seatMap || [];
    if (!map.length) return;
    const rows = map.length;
    const cols = Math.max(...map.map((r) => r.length));
    const geo = this._hallGeometry(s);
    let depth = geo.depth;
    let frontGap = Math.min(3.6, depth * 0.24);
    if (gallery) frontGap = 0.5;
    const childGallery = this.data.spaces.find((x) => x.type === 'gallery' && x.parent === s.id);
    if (childGallery) depth -= this._hallGeometry(childGallery).depth * 0.85;
    const avail = Math.max(1, depth - frontGap - 0.6);
    const rowPitch = Math.max(0.5, Math.min(1.9, avail / rows));
    const colPitch = Math.max(0.35, Math.min(1.15, (geo.width - 1.0) / cols));
    const maxRise = gallery ? 1.2 : tall ? levelH - 1.0 : 1.9;
    const rake = Math.min(Number(s.rake) || 0.3, rows > 1 ? maxRise / (rows - 1) : 0);
    const seatW = colPitch * 0.84;
    const seatD = Math.min(rowPitch * 0.62, 0.9);
    const seatH = rowPitch > 1.3 ? 1.0 : 0.85;

    // lépcsőzetes padló (sorok)
    const tierMat = this._mat(rented ? COLORS.tierOn : COLORS.tierOff);
    for (let i = 1; i < rows; i++) {
      const rise = i * rake;
      const v = frontGap + i * rowPitch;
      const [wx, wz, rot] = this._toWorld(s, 0, v + rowPitch / 2);
      const box = new THREE.Mesh(new THREE.BoxGeometry(cols * colPitch + 0.8, rise, rowPitch), tierMat);
      box.position.set(wx, rise / 2, wz);
      box.rotation.y = rot;
      box.receiveShadow = true;
      box.castShadow = false;
      g.add(box);
    }

    // ülés-geometria (ülőlap + háttámla), egységnyi
    const seatGeo = mergeGeometries([
      new THREE.BoxGeometry(1, 0.35, 1).translate(0, 0.175, 0),
      new THREE.BoxGeometry(1, 0.65, 0.22).translate(0, 0.35 + 0.325, 0.39),
    ]);
    const typeColor = Object.fromEntries(this.data.seatTypes.map((t) => [t.code, t.color]));
    const seats = [];
    map.forEach((row, i) => {
      [...row].forEach((ch, j) => {
        if (ch === '.' || ch === ' ') return;
        const u = (j - (cols - 1) / 2) * colPitch;
        const v = frontGap + (i + 0.5) * rowPitch;
        seats.push({ i, j, ch, u, v, rise: i * rake });
      });
    });
    const counting = new Set(this.data.seatTypes.filter((t) => t.counts).map((t) => t.code));
    // feltöltési sorrend: a „legjobb” helyektől kifelé
    const ideal = { i: rows * 0.55, j: (cols - 1) / 2 };
    const order = seats
      .map((st, k) => ({ k, d: Math.abs(st.i - ideal.i) * 1.0 + (Math.abs(st.j - ideal.j) / cols) * rows * 0.7 }))
      .filter((o) => counting.has(seats[o.k].ch))
      .sort((p, q) => p.d - q.d);
    const guests = rented && a ? Math.min(a.guests, order.length) : 0;
    const occupied = new Set(order.slice(0, guests).map((o) => o.k));

    const inst = new THREE.InstancedMesh(seatGeo, this._mat(0xffffff), seats.length);
    this.disposables.push(seatGeo);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    const heads = [];
    seats.forEach((st, k) => {
      const [wx, wz, rot] = this._toWorld(s, st.u, st.v);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot);
      const isPair = st.ch === 'L';
      m4.compose(new THREE.Vector3(wx, st.rise, wz), q, new THREE.Vector3(seatW * (isPair ? 1.02 : 1), seatH, seatD));
      inst.setMatrixAt(k, m4);
      if (rented) col.set(typeColor[st.ch] || '#2563b0');
      else col.set(st.ch === 'X' ? 0x6d6d6d : COLORS.seatOff);
      inst.setColorAt(k, col);
      if (occupied.has(k)) heads.push({ x: wx, y: st.rise + 0.55, z: wz, rot });
    });
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.userData.spaceId = s.id;
    g.add(inst);

    if (heads.length) {
      const bodyGeo = new THREE.CapsuleGeometry(0.16, 0.38, 3, 8);
      const body = new THREE.InstancedMesh(bodyGeo, this._mat(0xffffff), heads.length);
      const r = rng(hash(s.id));
      heads.forEach((hd, k) => {
        const off = new THREE.Vector3(0, 0, 0.08).applyAxisAngle(new THREE.Vector3(0, 1, 0), hd.rot);
        m4.makeTranslation(hd.x + off.x, hd.y, hd.z + off.z);
        body.setMatrixAt(k, m4);
        body.setColorAt(k, col.setHex(PEOPLE[Math.floor(r() * PEOPLE.length)]));
      });
      body.castShadow = true;
      g.add(body);
    }
    void parent;
  }

  _screen(s, g, rented, height, bottom) {
    const geo = this._hallGeometry(s);
    const width = geo.width * 0.78;
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (rented) {
      const grd = ctx.createLinearGradient(0, 0, 1024, 0);
      grd.addColorStop(0, '#174d33');
      grd.addColorStop(0.55, '#1f6f4a');
      grd.addColorStop(0.56, '#8fd19e');
      grd.addColorStop(1, '#6bbf7f');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, 1024, 512);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const title = this.quote?.event?.title || this.quote?.client?.company || this.data.settings.venueName;
      let fs = 96;
      ctx.font = `800 ${fs}px Inter, system-ui, sans-serif`;
      while (ctx.measureText(title).width > 900 && fs > 30) {
        fs -= 6;
        ctx.font = `800 ${fs}px Inter, system-ui, sans-serif`;
      }
      ctx.fillText(title, 512, 230);
      ctx.font = '500 40px Inter, system-ui, sans-serif';
      ctx.fillText(s.name, 512, 340);
    } else {
      ctx.fillStyle = '#2b2b2b';
      ctx.fillRect(0, 0, 1024, 512);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.disposables.push(tex);
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    this.disposables.push(mat);
    const h = Math.min(height, width * 0.5);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, h), mat);
    const [wx, wz, rot] = this._toWorld(s, 0, WALL_T + 0.05);
    mesh.position.set(wx, bottom + h / 2, wz);
    mesh.rotation.y = rot;
    g.add(mesh);
  }

  /** Falak egy téglalap körül, ajtónyílásokkal. railSide: ezen az oldalon csak korlát. */
  _walls(g, [x, y, w, h], y0, height, doors, mat, skipEmpty = false, railSide = null, railH = 1.0) {
    const edges = [
      { side: 'N', ax: x, az: y, bx: x + w, bz: y },
      { side: 'S', ax: x, az: y + h, bx: x + w, bz: y + h },
      { side: 'W', ax: x, az: y, bx: x, bz: y + h },
      { side: 'E', ax: x + w, az: y, bx: x + w, bz: y + h },
    ];
    void skipEmpty;
    for (const e of edges) {
      const len = Math.hypot(e.bx - e.ax, e.bz - e.az);
      const horiz = e.az === e.bz;
      const gaps = [];
      for (const d of doors) {
        const dist = horiz ? Math.abs(d.y - e.az) : Math.abs(d.x - e.ax);
        if (dist > 0.8) continue;
        const t = horiz ? d.x - e.ax : d.y - e.az;
        if (t < -0.5 || t > len + 0.5) continue;
        gaps.push([t - 0.95, t + 0.95]);
      }
      gaps.sort((p, q) => p[0] - q[0]);
      const segs = [];
      let cur = 0;
      for (const [g0, g1] of gaps) {
        if (g0 > cur) segs.push([cur, g0]);
        cur = Math.max(cur, g1);
      }
      if (cur < len) segs.push([cur, len]);
      const hh = railSide === e.side ? railH : height;
      for (const [s0, s1] of segs) {
        const L = s1 - s0;
        if (L < 0.05) continue;
        const geo = horiz ? new THREE.BoxGeometry(L, hh, WALL_T) : new THREE.BoxGeometry(WALL_T, hh, L);
        const m = new THREE.Mesh(geo, mat);
        const mid = (s0 + s1) / 2;
        m.position.set(horiz ? e.ax + mid : e.ax, y0 + hh / 2, horiz ? e.az : e.az + mid);
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
      }
    }
  }

  _randomPointsInRects(rects, n, seed, margin = 0.8) {
    const r = rng(seed);
    const areas = rects.map(([, , w, h]) => Math.max(0, (w - 2 * margin) * (h - 2 * margin)));
    const total = areas.reduce((p, q) => p + q, 0) || 1;
    const pts = [];
    for (let k = 0; k < n; k++) {
      let t = r() * total;
      let idx = 0;
      while (idx < areas.length - 1 && t > areas[idx]) {
        t -= areas[idx];
        idx++;
      }
      const [x, y, w, h] = rects[idx];
      pts.push([x + margin + r() * Math.max(0.1, w - 2 * margin), y + margin + r() * Math.max(0.1, h - 2 * margin)]);
    }
    return pts;
  }

  _gridPointsInRects(rects, cell, n, margin = 1) {
    const pts = [];
    for (const [x, y, w, h] of rects) {
      const nx = Math.floor((w - 2 * margin) / cell);
      const ny = Math.floor((h - 2 * margin) / cell);
      if (nx < 1 || ny < 1) continue;
      const ox = x + margin + (w - 2 * margin - nx * cell) / 2 + cell / 2;
      const oy = y + margin + (h - 2 * margin - ny * cell) / 2 + cell / 2;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) pts.push([ox + i * cell, oy + j * cell]);
    }
    // egyenletes kiválasztás
    if (n >= pts.length) return pts;
    const out = [];
    for (let k = 0; k < n; k++) out.push(pts[Math.floor((k * pts.length) / n)]);
    return out;
  }

  _buildCrowd(s, g, count, perTable, tablePts = null) {
    if (count <= 0) return;
    const nTables = Math.ceil(count / perTable);
    const tp = tablePts || this._gridPointsInRects(s.rects, 4.2, nTables, 1.5);
    if (tp.length) {
      const tGeo = mergeGeometries([
        new THREE.CylinderGeometry(0.035, 0.035, 1.1, 8).translate(0, 0.55, 0),
        new THREE.CylinderGeometry(0.35, 0.35, 0.04, 20).translate(0, 1.1, 0),
        new THREE.CylinderGeometry(0.25, 0.25, 0.03, 16).translate(0, 0.015, 0),
      ]);
      this.disposables.push(tGeo);
      const t = new THREE.InstancedMesh(tGeo, this._mat(COLORS.table), tp.length);
      const m4 = new THREE.Matrix4();
      tp.forEach(([x, z], k) => t.setMatrixAt(k, m4.makeTranslation(x, 0, z)));
      t.castShadow = true;
      g.add(t);
    }
    const pts = this._randomPointsInRects(s.rects, count, hash(s.id));
    this._people(g, pts.map(([x, z]) => [x, 0, z]), hash(s.id) + 3, false);
  }

  _people(g, pts, seed, seated) {
    if (!pts.length) return;
    const geo = seated ? new THREE.CapsuleGeometry(0.2, 0.55, 3, 8) : new THREE.CapsuleGeometry(0.21, 1.15, 3, 8);
    const inst = new THREE.InstancedMesh(geo, this._mat(0xffffff), pts.length);
    const r = rng(seed);
    const m4 = new THREE.Matrix4();
    const col = new THREE.Color();
    const yOff = seated ? 0.75 : 0.8;
    pts.forEach(([x, y, z], k) => {
      inst.setMatrixAt(k, m4.makeTranslation(x, y + yOff, z));
      inst.setColorAt(k, col.setHex(PEOPLE[Math.floor(r() * PEOPLE.length)]));
    });
    inst.castShadow = true;
    g.add(inst);
  }

  _buildRestaurant(s, g, rented, a) {
    const layout = rented && a ? a.layout : 'seated';
    const guests = rented && a ? a.guests : 0;
    if (layout === 'standing') {
      this._buildCrowd(s, g, guests, 8);
      return;
    }
    const per = Math.max(2, Number(s.seatsPerTable) || 4);
    const capTables = Math.ceil((Number(s.seated) || 0) / per);
    const nTables = rented ? Math.max(1, Math.ceil(guests / per)) : capTables;
    const square = per <= 4;
    const cell = square ? 2.55 : 3.4;
    const pts = this._gridPointsInRects(s.rects, cell, nTables, 0.9);
    const tableGeo = square
      ? new THREE.BoxGeometry(0.9, 0.05, 0.9).translate(0, 0.75, 0)
      : new THREE.CylinderGeometry(0.85, 0.85, 0.05, 24).translate(0, 0.75, 0);
    const legGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.75, 6).translate(0, 0.375, 0);
    const tGeo = mergeGeometries([tableGeo, legGeo]);
    this.disposables.push(tGeo);
    const tables = new THREE.InstancedMesh(tGeo, this._mat(rented ? COLORS.table : COLORS.tableOff), pts.length);
    const chairGeo = mergeGeometries([
      new THREE.BoxGeometry(0.42, 0.06, 0.42).translate(0, 0.45, 0),
      new THREE.BoxGeometry(0.42, 0.45, 0.05).translate(0, 0.7, 0.19),
    ]);
    this.disposables.push(chairGeo);
    const chairs = new THREE.InstancedMesh(chairGeo, this._mat(rented ? COLORS.chair : COLORS.tableOff), pts.length * per);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const seatPts = [];
    let ci = 0;
    pts.forEach(([x, z], k) => {
      tables.setMatrixAt(k, m4.makeTranslation(x, 0, z));
      for (let c = 0; c < per; c++) {
        const ang = (c / per) * Math.PI * 2 + (square ? Math.PI / 4 : 0);
        const rad = square ? 0.85 : 1.15;
        const cx = x + Math.cos(ang) * rad;
        const cz = z + Math.sin(ang) * rad;
        // háttámla kifelé
        q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)));
        chairs.setMatrixAt(ci++, m4.compose(new THREE.Vector3(cx, 0, cz), q, one));
        seatPts.push([cx, 0, cz]);
      }
    });
    chairs.count = ci;
    tables.castShadow = chairs.castShadow = true;
    g.add(tables, chairs);
    if (rented && guests) this._people(g, seatPts.slice(0, guests), hash(s.id) + 5, true);
  }

  _barrierLine(g, x1, z1, x2, z2, y = 0) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.max(2, Math.round(len / 1.4) + 1);
    const postGeo = new THREE.CylinderGeometry(0.05, 0.08, 1.0, 8).translate(0, 0.5, 0);
    const posts = new THREE.InstancedMesh(postGeo, this._mat(COLORS.post, { metalness: 0.6, roughness: 0.3 }), n);
    const m4 = new THREE.Matrix4();
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1);
      posts.setMatrixAt(k, m4.makeTranslation(x1 + (x2 - x1) * t, y, z1 + (z2 - z1) * t));
    }
    g.add(posts);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.03), this._mat(COLORS.barrier, { emissive: 0x550000 }));
    belt.position.set((x1 + x2) / 2, y + 0.9, (z1 + z2) / 2);
    belt.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    g.add(belt);
  }

  _buildSeparators() {
    const byId = Object.fromEntries(this.data.spaces.map((s) => [s.id, s]));
    // ajtók: ha a terem és az előtér bérlési állapota eltér, kordon az ajtó előtt
    for (const s of this.data.spaces) {
      if (s.hidden) continue;
      for (const d of s.doors || []) {
        const t = byId[d.to];
        if (!t || !isRentable(t)) continue;
        const hallOn = this._rented(s.id);
        const corrOn = this._rented(d.to);
        if (hallOn === corrOn || !corrOn) continue; // csak a bérelt térből el kell zárni a nem bérelt termet
        const g = d.level === 'premium' ? this.groups.premium : (s.spansLevels || 1) > 1 ? this.groups.comfortTall : this.groups.comfort;
        const [x, y, w, h] = s.rects[0];
        const dists = { N: Math.abs(d.y - y), S: Math.abs(d.y - (y + h)), W: Math.abs(d.x - x), E: Math.abs(d.x - (x + w)) };
        const side = Object.entries(dists).sort((p, q) => p[1] - q[1])[0][0];
        const o = 0.7;
        if (side === 'N') this._barrierLine(g, d.x - 1.3, y - o, d.x + 1.3, y - o);
        if (side === 'S') this._barrierLine(g, d.x - 1.3, y + h + o, d.x + 1.3, y + h + o);
        if (side === 'W') this._barrierLine(g, x - o, d.y - 1.3, x - o, d.y + 1.3);
        if (side === 'E') this._barrierLine(g, x + w + o, d.y - 1.3, x + w + o, d.y + 1.3);
      }
    }
    // azonos szinten szomszédos terek határa
    for (const sp of this.data.separators || []) {
      const a = this._rented(sp.a);
      const b = this._rented(sp.b);
      if (a === b) continue;
      const lvl = byId[sp.a]?.level || 'comfort';
      const g = lvl === 'premium' ? this.groups.premium : this.groups.comfort;
      this._barrierLine(g, sp.x1, sp.y1, sp.x2, sp.y2);
    }
  }

  _buildConnectors(mode) {
    for (const c of this.data.connectors || []) {
      const fromOn = this._rented(c.from);
      const toOn = this._rented(c.to);
      const on = fromOn && toOn;
      const lowElev = 0;
      const highElev = this._levelElev('premium') + this._premiumOffset();
      const len = Number(c.length) || 8;
      const dx = Number(c.dx) || 0;
      const dz = Number(c.dy) || 1;
      const n = Math.hypot(dx, dz) || 1;
      const ux = dx / n;
      const uz = dz / n;
      const x1 = c.x, z1 = c.y;
      const x2 = c.x + ux * len, z2 = c.y + uz * len;
      if (mode === 'both' || mode === 'exploded') {
        const rise = highElev - lowElev;
        const slope = Math.hypot(len, rise);
        const geo = new THREE.BoxGeometry(c.width || 2.4, 0.4, slope);
        const m = new THREE.Mesh(geo, this._mat(on ? COLORS.escalatorOn : COLORS.escalator));
        m.position.set((x1 + x2) / 2, (lowElev + highElev) / 2, (z1 + z2) / 2);
        m.rotation.y = Math.atan2(ux, uz);
        m.rotateX(-Math.atan2(rise, len));
        m.castShadow = true;
        this.root.add(m);
      }
      // ha csak az egyik szint bérelt, mindkét végén kordon
      if (fromOn !== toOn) {
        const px = -uz * ((c.width || 2.4) / 2 + 0.4);
        const pz = ux * ((c.width || 2.4) / 2 + 0.4);
        const b1x = x1 - ux * 1.2, b1z = z1 - uz * 1.2;
        const b2x = x2 + ux * 1.2, b2z = z2 + uz * 1.2;
        this._barrierLine(this.groups.comfort, b1x - px, b1z - pz, b1x + px, b1z + pz);
        this._barrierLine(this.groups.premium, b2x - px, b2z - pz, b2x + px, b2z + pz);
      }
    }
  }

  _buildMarkers() {
    for (const mk of this.data.markers || []) {
      const g = mk.level === 'premium' ? this.groups.premium : this.groups.comfort;
      const div = document.createElement('div');
      div.className = 'v3d-marker';
      div.textContent = mk.name;
      const o = new CSS2DObject(div);
      o.position.set(mk.x, 2.2, mk.y);
      o.userData.marker = true;
      g.add(o);
      this.labels.push(o);
    }
  }

  _label(s, g, rented, a, mode) {
    // címke: a legnagyobb téglalap közepén
    const big = [...s.rects].sort((p, q) => q[2] * q[3] - p[2] * p[3])[0];
    const caps = capacities(s, this.data.seatTypes);
    let capText = '';
    if (rented && a) capText = `${a.guests}/${a.capacity} fő`;
    else if (caps.theater) capText = `${caps.theater} ülőhely`;
    else if (caps.seated && caps.standing) capText = `${caps.seated} ültetve · ${caps.standing} állva`;
    else if (caps.standing) capText = `${caps.standing} fő`;
    const div = document.createElement('div');
    div.className = 'v3d-label' + (rented ? ' on' : '');
    const nm = document.createElement('b');
    nm.textContent = s.name;
    const meta = document.createElement('span');
    meta.textContent = `${Math.round(s.area || 0)} m² · ${capText}`;
    if (rented) div.append(nm, meta);
    else {
      div.classList.add('mini');
      div.append(nm);
      div.title = `${s.name} · ${Math.round(s.area || 0)} m² · ${capText} – kattintás: hozzáadás az ajánlathoz`;
    }
    div.title = 'Kattintás: eltávolítás az ajánlatból';
    div.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onSpaceClick?.(s.id);
    });
    const o = new CSS2DObject(div);
    const y = s.type === 'gallery' ? 3.2 : (s.spansLevels || 1) > 1 && mode !== 'comfort' ? 5.2 : 3.6;
    o.position.set(big[0] + big[2] / 2, y, big[1] + big[3] / 2);
    o.userData.rented = rented;
    o.userData.snapText = `${s.name} · ${capText}`;
    g.add(o);
    this.labels.push(o);
  }

  _isVisible(o) {
    let p = o;
    while (p) {
      if (!p.visible) return false;
      p = p.parent;
    }
    return true;
  }

  // ------------------------------------------------------------------ kamera
  _frame() {
    if (!this.center) return;
    const c = this.center;
    const s = this.size || 80;
    const focusY = this.levelMode === 'premium' ? 4.5 : this.levelMode === 'exploded' ? 7 : 0;
    this.controls.target.set(c.x, focusY, c.y);
    if (this.view === 'top') {
      this.controls.minPolarAngle = 0;
      this.controls.maxPolarAngle = 0.0001;
      this.camera.position.set(c.x, focusY + s * 1.25, c.y + 0.01);
    } else {
      this.controls.minPolarAngle = 0;
      this.controls.maxPolarAngle = Math.PI * 0.47;
      this.camera.position.set(c.x - s * 0.18, focusY + s * 0.78, c.y + s * 0.82);
    }
    this.camera.lookAt(this.controls.target);
  }

  _startWalk() {
    const lvl = this.walkLevel;
    let start;
    if (lvl === 'comfort') {
      const mk = (this.data.markers || []).find((m) => m.level === 'comfort');
      start = mk ? [mk.x + 2, mk.y - 3] : [this.center.x, this.center.y];
      this.walk.yaw = -Math.PI / 2; // kelet felé néz
    } else {
      const r = this.data.spaces.find((s) => s.id === 'p-foyer') || this.data.spaces.find((s) => s.level === 'premium');
      const [x, y, w, h] = r.rects[0];
      start = [x + 3, y + h / 2];
      this.walk.yaw = -Math.PI / 2;
    }
    this.walk.pitch = -0.05;
    const elev = lvl === 'premium' ? this._levelElev('premium') : 0;
    this.walk.pos.set(start[0], elev + 1.65, start[1]);
    this._applyWalkCamera();
  }

  _applyWalkCamera() {
    const { yaw, pitch, pos } = this.walk;
    this.camera.position.copy(pos);
    const dir = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    this.camera.lookAt(pos.clone().add(dir));
  }

  _moveForward(dist, strafe = 0) {
    const { yaw } = this.walk;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    this.walk.pos.x += fx * dist + rx * strafe;
    this.walk.pos.z += fz * dist + rz * strafe;
    const b = this._bounds();
    this.walk.pos.x = Math.min(b.max.x + 5, Math.max(b.min.x - 5, this.walk.pos.x));
    this.walk.pos.z = Math.min(b.max.y + 5, Math.max(b.min.y - 5, this.walk.pos.z));
    this._applyWalkCamera();
  }

  _updateWalk(dt) {
    const k = this.keys;
    const speed = (k.ShiftLeft || k.ShiftRight ? 9 : 4.5) * dt;
    let f = 0, s = 0;
    if (k.KeyW || k.ArrowUp) f += speed;
    if (k.KeyS || k.ArrowDown) f -= speed;
    if (k.KeyA) s -= speed;
    if (k.KeyD) s += speed;
    if (k.ArrowLeft || k.KeyQ) this.walk.yaw += 1.6 * dt;
    if (k.ArrowRight || k.KeyE) this.walk.yaw -= 1.6 * dt;
    if (f || s) this._moveForward(f, s);
    else this._applyWalkCamera();
    const p = new THREE.Vector3();
    for (const l of this.labels) {
      l.getWorldPosition(p);
      l.visible = p.distanceTo(this.camera.position) < 24;
    }
  }

  // ------------------------------------------------------------------ egér
  _onDown(e) {
    this._down = { x: e.clientX, y: e.clientY, yaw: this.walk.yaw, pitch: this.walk.pitch, moved: false };
    if (this.view === 'walk') this.renderer.domElement.setPointerCapture(e.pointerId);
  }
  _onMove(e) {
    if (!this._down) return;
    const dx = e.clientX - this._down.x;
    const dy = e.clientY - this._down.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) this._down.moved = true;
    if (this.view === 'walk') {
      this.walk.yaw = this._down.yaw + dx * 0.005;
      this.walk.pitch = Math.max(-1.2, Math.min(1.2, this._down.pitch + dy * 0.004));
      this._applyWalkCamera();
    }
  }
  _onUp(e) {
    const d = this._down;
    this._down = null;
    if (!d || d.moved) return;
    // kattintás: tér kiválasztása
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.root.children, true).filter((h) => this._isVisible(h.object));
    const hit = hits.find((h) => h.object.userData.spaceId);
    if (hit && this.view !== 'walk') this.onSpaceClick?.(hit.object.userData.spaceId, { info: true });
  }
  _onWheel(e) {
    if (this.view !== 'walk') return;
    e.preventDefault();
    this._moveForward(-e.deltaY * 0.01);
  }
}
