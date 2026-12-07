// ETELE Cinema – 3D, körbejárható helyszínmodell (Three.js)
// A terek alakja az alaprajzok vektoros körvonalaiból (sokszögekből) épül fel.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { capacities, isSeatingHall, isRentable } from '../calc.js';

const GAP = { exploded: 14, premium: 0, both: 0, comfort: 26 };
const WALL_T = 0.2;
const LINING_T = 0.1; // termek belső falburkolata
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
  floorService: 0xd9d9d6,
  floorMisc: 0xe4e4e0,
  wallOn: 0xc8743a,
  wallOff: 0xc9c5bd,
  wallSvc: 0xb9b6b0,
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
  select: 0xffc21a,
};
const OAK = '#c9a77c';
const FADE_TO = new THREE.Color('#c4c4c4');
const FADE_K = 0.38; // nem bérelt terek színei ennyire halványodnak

/** Szín; nem bérelt térnél a szürke felé halványítva. */
function tone(hex, rented, k = FADE_K) {
  const c = new THREE.Color(hex);
  return rented ? c : c.lerp(FADE_TO, k);
}

/** Ismétlődő padló-mintázatok (1 textúraegység = tile méter). */
const PATTERNS = {
  granite: { tile: 3, draw(ctx, S, r) {
    ctx.fillStyle = '#44444a'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 9000; i++) {
      const v = 50 + Math.floor(r() * 60);
      ctx.fillStyle = `rgb(${v},${v},${v + 4})`;
      ctx.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 3);
    }
    for (let i = 0; i < 220; i++) { ctx.fillStyle = 'rgba(235,235,240,0.9)'; ctx.fillRect(r() * S, r() * S, 1.5, 1.5); }
    ctx.strokeStyle = 'rgba(200,170,120,0.35)'; ctx.lineWidth = 1.5; ctx.beginPath();
    ctx.moveTo(0, S * 0.3); ctx.bezierCurveTo(S * 0.3, S * 0.1, S * 0.6, S * 0.7, S, S * 0.45); ctx.stroke();
  } },
  swirl: { tile: 2, draw(ctx, S) {
    ctx.fillStyle = '#5c625e'; ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = '#8b928c'; ctx.lineWidth = 3;
    for (let k = 0; k < 16; k++) {
      ctx.beginPath();
      for (let x = 0; x <= S; x += 8) {
        const y = (k * S) / 16 + Math.sin((x / S) * Math.PI * 4 + k) * 10 + Math.sin((x / S) * Math.PI * 2) * 6;
        x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  } },
  triangles: { tile: 1.6, draw(ctx, S) {
    const cols = ['#dcdcd8', '#c3c4c0', '#aeafab', '#e8e8e4'];
    const n = 4, c = S / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = i * c, y = j * c;
      ctx.fillStyle = cols[(i + j) % 4]; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + c, y); ctx.lineTo(x, y + c); ctx.fill();
      ctx.fillStyle = cols[(i + j + 2) % 4]; ctx.beginPath(); ctx.moveTo(x + c, y); ctx.lineTo(x + c, y + c); ctx.lineTo(x, y + c); ctx.fill();
    }
  } },
  hexWarm: { tile: 3, draw(ctx, S, r) { hexCarpet(ctx, S, r, '#6b6967', '#8c8a86', ['#bcae99', '#8a7b6b', '#57524f', '#d6cab8']); } },
  hexSage: { tile: 3, draw(ctx, S, r) { hexCarpet(ctx, S, r, '#5f6662', '#88908b', ['#9fb8aa', '#6f8a7e', '#7a6b78', '#c9d3cc']); } },
  pixel: { tile: 2.4, draw(ctx, S, r) {
    const cols = ['#3e4a63', '#2148a8', '#8a96a8', '#b02a48', '#c8ccd6', '#4d5a78'];
    ctx.save(); ctx.translate(S / 2, S / 2); ctx.rotate(Math.PI / 4);
    const c = S / 4;
    for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) { ctx.fillStyle = cols[Math.floor(r() * cols.length)]; ctx.fillRect(i * c, j * c, c - 3, c - 3); }
    ctx.restore();
  } },
  kids: { tile: 4, draw(ctx, S, r) {
    ctx.fillStyle = '#2a3c78'; ctx.fillRect(0, 0, S, S);
    const cols = ['#b0306a', '#121a3a', '#3a5bc0', '#1d2a5c'];
    for (let i = 0; i < 9; i++) { ctx.fillStyle = cols[i % 4]; ctx.beginPath(); ctx.arc(r() * S, r() * S, 20 + r() * 60, 0, Math.PI * 2); ctx.fill(); }
  } },
  pixelWall: { tile: 1.2, draw(ctx, S, r, cols) {
    const n = 4, c = S / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { ctx.fillStyle = cols[Math.floor(r() * cols.length)]; ctx.fillRect(i * c + 2, j * c + 2, c - 4, c - 4); }
  } },
};
function hexCarpet(ctx, S, r, base, line, cols) {
  ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = line; ctx.lineWidth = 2;
  for (let k = 0; k < 20; k++) {
    ctx.beginPath();
    for (let x = 0; x <= S; x += 8) { const y = (k * S) / 20 + Math.sin((x / S) * Math.PI * 6 + k * 1.7) * 7; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
  }
  const R = S / 8, w = Math.sqrt(3) * R;
  for (let row = -1; row < 6; row++) for (let col = -1; col < 6; col++) {
    if (r() < 0.45) continue;
    const cx = col * w + (row % 2 ? w / 2 : 0), cy = row * R * 1.5;
    ctx.fillStyle = cols[Math.floor(r() * cols.length)];
    ctx.beginPath();
    for (let a = 0; a < 6; a++) { const t = Math.PI / 6 + (a * Math.PI) / 3; ctx.lineTo(cx + Math.cos(t) * (R - 2), cy + Math.sin(t) * (R - 2)); }
    ctx.fill();
  }
}

const PEOPLE = [0x2c3e50, 0x8e44ad, 0x34495e, 0xc0392b, 0x16a085, 0x7f8c8d, 0xd35400, 0x2d3436, 0x6c5ce7, 0x1e3799];

// ------------------------------------------------------------------ geometriai segédfüggvények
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

/** A tér sokszögei (régi, téglalapos adatokkal is működik). */
export function polysOf(s, upper = false) {
  if (upper && s.upperPolys?.length) return s.upperPolys;
  if (s.polys?.length) return s.polys;
  return (s.rects || []).map(([x, y, w, h]) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
}
export function pointInPoly([x, y], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inAny = (p, polys) => polys.some((q) => pointInPoly(p, q));
export function polyArea(poly) {
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += (poly[j][0] + poly[i][0]) * (poly[j][1] - poly[i][1]);
  return Math.abs(a / 2);
}
export function bboxOf(polys) {
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const p of polys)
    for (const [x, y] of p) {
      b.minX = Math.min(b.minX, x);
      b.minY = Math.min(b.minY, y);
      b.maxX = Math.max(b.maxX, x);
      b.maxY = Math.max(b.maxY, y);
    }
  return b;
}
function distToSeg([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay;
  const L2 = dx * dx + dy * dy || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function distToEdges(p, poly) {
  let d = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) d = Math.min(d, distToSeg(p, poly[j], poly[i]));
  return d;
}
/** Címke helye: a legnagyobb sokszög „legbelső” pontja (durva rács-keresés). */
export function labelPoint(polys) {
  const big = [...polys].sort((a, b) => polyArea(b) - polyArea(a))[0];
  if (!big) return [0, 0];
  const b = bboxOf([big]);
  let best = [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
  let bestD = pointInPoly(best, big) ? distToEdges(best, big) : -1;
  const N = 18;
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= N; j++) {
      const p = [b.minX + ((b.maxX - b.minX) * i) / N, b.minY + ((b.maxY - b.minY) * j) / N];
      if (!pointInPoly(p, big)) continue;
      const d = distToEdges(p, big);
      if (d > bestD * 1.15) {
        best = p;
        bestD = d;
      }
    }
  return best;
}

export class Venue3D {
  constructor(container, { onSpaceClick } = {}) {
    this.container = container;
    this.onSpaceClick = onSpaceClick;
    this.levelMode = 'exploded';
    this.view = 'bird';
    this.walkLevel = 'comfort';
    this.gap = GAP.exploded;
    this.data = null;
    this.quote = null;
    this.alloc = {};
    this.labels = [];
    this.disposables = [];
    this.connectorMeshes = [];
    this.keys = {};
    this.selectedId = null;
    this.fly = null;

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
    this.controls.addEventListener('start', () => (this.fly = null));

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb8b2a6, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, far: 250 });
    sun.shadow.bias = -0.0005;
    this.sun = sun;
    this.scene.add(sun, sun.target);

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

    this.walk = { yaw: 0, pitch: -0.05, pos: new THREE.Vector3() };
    this._last = performance.now();
    const loop = () => {
      this._raf = requestAnimationFrame(loop);
      if (!this.container.isConnected || this.container.offsetParent === null) return;
      const now = performance.now();
      const dt = Math.min((now - this._last) / 1000, 0.1);
      this._last = now;
      this._tick(dt, now);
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
    if (first) this._frame(true);
  }

  /** exploded | premium | comfort  (a régi „both” = premium) */
  setLevelMode(mode) {
    this.levelMode = mode === 'both' ? 'premium' : mode;
    this._updateVisibility();
    if (this.view !== 'walk') this._frame();
  }

  setView(view) {
    this.view = view;
    const c = this.controls;
    if (view === 'walk') {
      c.enabled = false;
      this._modeBeforeWalk = this._modeBeforeWalk || this.levelMode;
      this._startWalk();
      return;
    }
    c.enabled = true;
    c.enableRotate = view !== 'top';
    if (this._modeBeforeWalk) {
      this.levelMode = this._modeBeforeWalk;
      this._modeBeforeWalk = null;
    }
    this._updateVisibility();
    this._frame();
  }

  setWalkLevel(level) {
    this.walkLevel = level;
    if (this.view === 'walk') this._startWalk();
  }

  /** Egy tér kijelölése: kiemelés + kamera odarepül. */
  select(id, { fly = true } = {}) {
    this.selectedId = id;
    const s = this.data?.spaces.find((x) => x.id === id);
    if (!s) return;
    if (this.view !== 'walk') {
      if (s.level === 'comfort' && (s.spansLevels || 1) < 2 && this.levelMode !== 'comfort') {
        // ha a Premium szint eltakarja, csak a Comfort szintet mutatjuk
        const p = labelPoint(polysOf(s));
        const covered = this.data.spaces.some((x) => x.level === 'premium' && polysOf(x).some((poly) => pointInPoly(p, poly)));
        this.setLevelMode(covered ? 'comfort' : 'exploded');
      }
      if (s.level === 'premium' && this.levelMode === 'comfort') this.setLevelMode('exploded');
    }
    this._buildHighlight();
    this._updateVisibility();
    if (fly) this._flyTo(s);
  }

  clearSelection() {
    this.selectedId = null;
    this._buildHighlight();
    this._updateVisibility();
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

  /** Pillanatkép (a bérelt terek címkéivel) a nyomtatható ajánlathoz. */
  snapshot(width = 1600, height = 1000) {
    const oldAspect = this.camera.aspect;
    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.scene.updateMatrixWorld();
    this.renderer.render(this.scene, this.camera);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(this.renderer.domElement, 0, 0, width, height);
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

  /** Pillanatkép robbantott madártávlatból (az aktuális nézet visszaállításával). */
  snapshotPreset(preset, width, height) {
    const saved = {
      pos: this.camera.position.clone(),
      target: this.controls.target.clone(),
      levelMode: this.levelMode,
      view: this.view,
      gap: this.gap,
      sel: this.selectedId,
    };
    this.levelMode = 'exploded';
    this.view = 'bird';
    this.selectedId = null;
    this._buildHighlight();
    this.gap = GAP.exploded;
    this._applyGap();
    this._updateVisibility();
    this._frame(true);
    this.controls.update();
    const url = this.snapshot(width, height);
    Object.assign(this, { levelMode: saved.levelMode, view: saved.view, gap: saved.gap, selectedId: saved.sel });
    this._buildHighlight();
    this._applyGap();
    this._updateVisibility();
    this.camera.position.copy(saved.pos);
    this.controls.target.copy(saved.target);
    this.fly = null;
    if (this.view === 'walk') this._applyWalkCamera();
    return url;
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    this.ro.disconnect();
    window.removeEventListener('keydown', this._kd);
    window.removeEventListener('keyup', this._ku);
    this._clear();
    for (const t of Object.values(this.texCache || {})) t.dispose();
    this.renderer.dispose();
  }

  // ------------------------------------------------------------------ animáció
  _gapTarget() {
    const mode = this.view === 'walk' ? this.walkLevel : this.levelMode;
    return GAP[mode] ?? 0;
  }

  _tick(dt, now) {
    const tgt = this._gapTarget();
    if (Math.abs(this.gap - tgt) > 0.01) {
      this.gap += (tgt - this.gap) * Math.min(1, dt * 5);
      if (Math.abs(this.gap - tgt) < 0.02) this.gap = tgt;
      this._applyGap();
      this._updateVisibility();
    }
    if (this.fly) {
      const f = this.fly;
      f.t = Math.min(1, f.t + dt / f.dur);
      const e = f.t < 0.5 ? 2 * f.t * f.t : 1 - Math.pow(-2 * f.t + 2, 2) / 2;
      this.controls.target.lerpVectors(f.fromT, f.toT, e);
      this.camera.position.lerpVectors(f.fromP, f.toP, e);
      if (f.t >= 1) this.fly = null;
    }
    if (this.view === 'walk') this._updateWalk(dt);
    else this.controls.update();
    if (this.highlight) {
      const k = 0.5 + 0.5 * Math.sin(now / 260);
      this.highlight.material.opacity = 0.18 + 0.22 * k;
    }
  }

  _premiumY() {
    return this._levelElev('premium') + this.gap;
  }

  _applyGap() {
    if (!this.groups) return;
    this.groups.premium.position.y = this._premiumY();
    for (const { mesh, c } of this.connectorMeshes) this._placeConnector(mesh, c);
  }

  _updateVisibility() {
    if (!this.groups) return;
    const mode = this.view === 'walk' ? this.walkLevel : this.levelMode;
    // Comfort nézetben a Premium szint felemelkedik, majd eltűnik
    this.groups.premium.visible = !(mode === 'comfort' && this.gap > GAP.comfort * 0.6);
    this.groups.comfort.visible = true;
    for (const l of this.labels) {
      const lvl = l.userData.level;
      let vis = true;
      if (mode === 'premium') vis = lvl === 'premium' || l.userData.tall;
      if (mode === 'comfort') vis = lvl === 'comfort';
      if (l.userData.spaceId && l.userData.spaceId === this.selectedId) vis = true;
      l.userData.modeVisible = vis;
      l.visible = vis;
    }
    for (const c of this.connectorMeshes) c.mesh.visible = mode !== 'comfort' || this.gap < GAP.comfort * 0.6;
  }

  // ------------------------------------------------------------------ építés
  _clear() {
    for (const l of this.labels) l.element.remove();
    this.labels = [];
    this.connectorMeshes = [];
    this.highlight = null;
    this.root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.scene.remove(this.root);
    this.root = new THREE.Group();
    this.scene.add(this.root);
  }

  /** Mintázat-textúra (példányonként gyorsítótárazva). */
  _patternTex(name, colors) {
    this.texCache = this.texCache || {};
    const key = name + (colors ? colors.join() : '');
    if (this.texCache[key]) return this.texCache[key];
    const p = PATTERNS[name];
    if (!p) return null;
    const S = 512;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    p.draw(cv.getContext('2d'), S, rng(hash(key)), colors);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1 / p.tile, 1 / p.tile);
    tex.anisotropy = 4;
    this.texCache[key] = tex;
    return tex;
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

  _levelH() {
    return Number(this.data.settings.levels.find((l) => l.id === 'comfort')?.height) || 4.5;
  }

  _allBounds() {
    return bboxOf(this.data.spaces.flatMap((s) => [...polysOf(s), ...polysOf(s, true)]));
  }

  rebuild() {
    if (!this.data) return;
    this._clear();
    this.groups = { comfort: new THREE.Group(), premium: new THREE.Group() };
    Object.values(this.groups).forEach((g) => this.root.add(g));

    const b = this._allBounds();
    this.center = new THREE.Vector2((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
    this.size = Math.max(b.maxX - b.minX, b.maxY - b.minY);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(b.maxX - b.minX + 60, b.maxY - b.minY + 60), this._mat(COLORS.ground));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(this.center.x, -0.25, this.center.y);
    ground.receiveShadow = true;
    this.root.add(ground);
    this.sun.target.position.set(this.center.x, 0, this.center.y);
    this.sun.position.set(this.center.x - 40, 90, this.center.y - 35);

    for (const s of this.data.spaces) this._buildSpace(s);
    this._buildStructure();
    this._buildFurniture();
    this._buildConnectors();
    this._buildSeparators();
    this._buildMarkers();
    this._buildHighlight();
    this._applyGap();
    this._updateVisibility();
  }

  _groupFor(levelId) {
    return levelId === 'premium' ? this.groups.premium : this.groups.comfort;
  }

  /** Vízszintes födém egy sokszögből (felső síkja y=top). */
  _slab(poly, top, thick, mat) {
    const shape = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
    geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, mat);
    m.position.y = top;
    m.receiveShadow = true;
    return m;
  }

  /** Padló anyaga: mintázat (előterek, közlekedők) vagy a terem padlószíne. */
  _floorMat(s, rented) {
    const th = s.theme || {};
    const tex = th.floorStyle ? this._patternTex(th.floorStyle) : null;
    const hall = isSeatingHall(s);
    if (tex) {
      const polished = th.floorStyle === 'granite';
      const tint = hall ? tone('#ffffff', rented, 0.3) : new THREE.Color(rented ? '#fff3e2' : '#ffffff');
      return this._mat(tint, { map: tex, roughness: polished ? 0.28 : 0.95, metalness: polished ? 0.08 : 0 });
    }
    if (hall) return this._mat(tone(th.floor || '#3e4048', rented, 0.45));
    let c = s.noWalls ? COLORS.floorMisc : COLORS.floorService;
    if (s.type === 'foyer') c = rented ? COLORS.floorFoyerOn : COLORS.floorFoyer;
    if (s.type === 'restaurant') c = rented ? COLORS.floorRestOn : COLORS.floorRest;
    return this._mat(c);
  }

  /** Teremfal-anyagok: belső színes burkolat, alsó akusztikus sáv, külső tölgy, perem (narancs = bérelt). */
  _hallWallStyle(s, rented) {
    const th = s.theme || {};
    let inner;
    if (th.wallPixel?.length) {
      const tex = this._patternTex('pixelWall', th.wallPixel);
      inner = this._mat(tone('#ffffff', rented, 0.3), { map: tex });
      inner.userData.worldUV = 1.2;
    } else inner = this._mat(tone(th.wall || '#7a7f8a', rented));
    return {
      inner,
      lower: this._mat(tone(th.lower || '#2c2e34', rented, 0.3)),
      outer: this._mat(OAK, { roughness: 0.7 }),
      cap: this._mat(rented ? COLORS.wallOn : '#8d877c', rented ? { emissive: 0x3a1800 } : {}),
      led: th.led ? new THREE.MeshBasicMaterial({ color: tone(th.led, rented, 0.5) }) : null,
    };
  }

  _buildSpace(s) {
    if (s.hidden) return;
    const g = this._groupFor(s.level);
    const rented = this._rented(s.id);
    const a = this.alloc[s.id];
    const polys = polysOf(s);
    if (!polys.length) return;

    const floorMat = this._floorMat(s, rented);
    const thick = s.type === 'gallery' ? 0.35 : 0.15;
    for (const poly of polys) {
      const m = this._slab(poly, 0, thick, floorMat);
      m.userData.spaceId = s.id;
      g.add(m);
    }
    if (s.theme?.counter) {
      // büfépult: világító, bordázott fehér front, sötét pultlap
      const front = this._mat('#efede6', { emissive: 0x4a4a40, roughness: 0.5 });
      const top = this._mat('#3a3b40', { roughness: 0.4 });
      for (const poly of polys) {
        const m = this._slab(poly, 1.05, 1.05, front);
        m.castShadow = true;
        g.add(m, this._slab(poly, 1.1, 0.05, top));
      }
    }
    if (rented && !isSeatingHall(s)) {
      const lm = new THREE.LineBasicMaterial({ color: 0xe07a1f });
      this.disposables.push(lm);
      for (const poly of polys) {
        const pts = [...poly, poly[0]].map(([x, y]) => new THREE.Vector3(x, 0.04, y));
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lm));
      }
    }

    if (isSeatingHall(s)) this._buildHall(s, rented, a);
    if (s.type === 'restaurant') this._buildRestaurant(s, g, rented, a);
    if (s.type === 'foyer' && rented && a) this._buildCrowd(s, g, a.guests, 12);
    if (s.type === 'service' && !s.noWalls && !s.theme?.counter) {
      const mat = this._mat(COLORS.wallSvc);
      for (const poly of polys) this._walls(g, poly, 0, 2.4, [], mat);
    }
    if (isRentable(s)) this._label(s, g, rented, a);
  }

  // ---- termek
  _hallGeometry(s) {
    const b = bboxOf(polysOf(s));
    const ns = s.screen === 'N' || s.screen === 'S';
    const w = b.maxX - b.minX;
    const h = b.maxY - b.minY;
    return { x: b.minX, y: b.minY, w, h, width: ns ? w : h, depth: ns ? h : w };
  }

  // lokális (u: vászonnal párhuzamos, v: vászontól mért távolság) -> világ (x, z, forgatás)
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

  _buildHall(s, rented, a) {
    const levelH = this._levelH();
    const tall = (s.spansLevels || 1) > 1;
    const gallery = s.type === 'gallery';
    const g = this._groupFor(s.level);
    const wallMat = this._hallWallStyle(s, rented);
    if (wallMat.led) this.disposables.push(wallMat.led);
    const doors = s.doors || [];

    if (tall) {
      // alsó sáv a Comfort körvonalon, felső sáv a Premium körvonalon (a Premium csoportban)
      const low = doors.filter((d) => d.level !== 'premium');
      const up = doors.filter((d) => d.level === 'premium');
      for (const poly of polysOf(s)) this._walls(g, poly, 0, levelH, low, wallMat);
      for (const poly of polysOf(s, true)) this._walls(this.groups.premium, poly, 0, CUT_H * 0.75, up, wallMat);
    } else if (gallery) {
      for (const poly of polysOf(s)) this._walls(g, poly, 0, CUT_H * 0.75, doors, wallMat, s.screen, 1.1);
    } else {
      for (const poly of polysOf(s)) this._walls(g, poly, 0, CUT_H, doors, wallMat);
    }

    if (!gallery) this._screen(s, g, rented, tall ? 5.5 : 2.8, tall ? 1.4 : 0.9);

    const map = s.seatMap || [];
    if (!map.length) return;
    const rows = map.length;
    const cols = Math.max(...map.map((r) => r.length));
    const geo = this._hallGeometry(s);
    const frontGap = gallery ? 0.5 : Math.min(3.6, geo.depth * 0.24);
    const avail = Math.max(1, geo.depth - frontGap - 0.6);
    const rowPitch = Math.max(0.5, Math.min(1.9, avail / rows));
    const colPitch = Math.max(0.35, Math.min(1.15, (geo.width - 1.0) / cols));
    const maxRise = gallery ? 1.2 : tall ? levelH - 1.0 : 1.9;
    const rake = Math.min(Number(s.rake) || 0.3, rows > 1 ? maxRise / (rows - 1) : 0);
    const seatW = colPitch * 0.84;
    const seatD = Math.min(rowPitch * 0.62, 0.9);
    const seatH = rowPitch > 1.3 ? 1.0 : 0.85;

    const th = s.theme || {};
    const tierMat = this._mat(tone('#' + new THREE.Color(th.floor || '#3e4048').multiplyScalar(0.8).getHexString(), rented, 0.45));
    for (let i = 1; i < rows; i++) {
      const rise = i * rake;
      const [wx, wz, rot] = this._toWorld(s, 0, frontGap + i * rowPitch + rowPitch / 2);
      const box = new THREE.Mesh(new THREE.BoxGeometry(Math.min(cols * colPitch + 0.8, geo.width - 0.3), rise, rowPitch), tierMat);
      box.position.set(wx, rise / 2, wz);
      box.rotation.y = rot;
      box.receiveShadow = true;
      g.add(box);
    }

    const recl = !!th.recliner;
    const seatGeo = mergeGeometries([
      new THREE.BoxGeometry(0.84, recl ? 0.42 : 0.35, 0.92).translate(0, recl ? 0.21 : 0.175, -0.02),
      new THREE.BoxGeometry(0.84, recl ? 0.78 : 0.65, recl ? 0.3 : 0.22).translate(0, (recl ? 0.42 : 0.35) + (recl ? 0.39 : 0.325), recl ? 0.36 : 0.39),
      new THREE.BoxGeometry(0.08, recl ? 0.62 : 0.55, 0.9).translate(-0.46, recl ? 0.31 : 0.275, 0),
      new THREE.BoxGeometry(0.08, recl ? 0.62 : 0.55, 0.9).translate(0.46, recl ? 0.31 : 0.275, 0),
    ]);
    this.disposables.push(seatGeo);
    const typeColor = Object.fromEntries(this.data.seatTypes.map((t) => [t.code, t.color]));
    const seats = [];
    map.forEach((row, i) => {
      [...row].forEach((ch, j) => {
        if (ch === '.' || ch === ' ') return;
        seats.push({ i, j, ch, u: (j - (cols - 1) / 2) * colPitch, v: frontGap + (i + 0.5) * rowPitch, rise: i * rake });
      });
    });
    const counting = new Set(this.data.seatTypes.filter((t) => t.counts).map((t) => t.code));
    const ideal = { i: rows * 0.55, j: (cols - 1) / 2 };
    const order = seats
      .map((st, k) => ({ k, d: Math.abs(st.i - ideal.i) + (Math.abs(st.j - ideal.j) / cols) * rows * 0.7 }))
      .filter((o) => counting.has(seats[o.k].ch))
      .sort((p, q) => p.d - q.d);
    const guests = rented && a ? Math.min(a.guests, order.length) : 0;
    const occupied = new Set(order.slice(0, guests).map((o) => o.k));

    const pal = th.seats?.length ? th.seats : [typeColor.S || '#2563b0'];
    const pr = rng(hash(s.id) + 11);
    const seatColor = (st) => {
      if (st.ch === 'X') return new THREE.Color('#2f3034');
      if (st.ch === 'W') return tone('#e4e8ee', rented);
      const k = th.mix === 'random' ? Math.floor(pr() * pal.length) : pr() < 0.6 || pal.length === 1 ? 0 : 1 + Math.floor(pr() * (pal.length - 1));
      return tone(pal[Math.min(k, pal.length - 1)], rented);
    };
    const inst = new THREE.InstancedMesh(seatGeo, this._mat(0xffffff, { roughness: recl ? 0.55 : 0.85 }), seats.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    const up = new THREE.Vector3(0, 1, 0);
    const heads = [];
    seats.forEach((st, k) => {
      const [wx, wz, rot] = this._toWorld(s, st.u, st.v);
      q.setFromAxisAngle(up, rot);
      m4.compose(new THREE.Vector3(wx, st.rise, wz), q, new THREE.Vector3(seatW, seatH, seatD));
      inst.setMatrixAt(k, m4);
      inst.setColorAt(k, seatColor(st));
      if (occupied.has(k)) heads.push({ x: wx, y: st.rise + 0.55, z: wz, rot });
    });
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.userData.spaceId = s.id;
    g.add(inst);

    if (recl) {
      // dió asztalkák a fotelek között
      const tables = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.05, 0.42), this._mat(tone('#6b3f26', rented, 0.3), { roughness: 0.5 }), seats.length);
      seats.forEach((st, k) => {
        const [wx, wz, rot] = this._toWorld(s, st.u + colPitch / 2, st.v);
        q.setFromAxisAngle(up, rot);
        tables.setMatrixAt(k, m4.compose(new THREE.Vector3(wx, st.rise + 0.66 * seatH, wz), q, new THREE.Vector3(1, 1, 1)));
      });
      tables.castShadow = true;
      g.add(tables);
    }

    if (heads.length) {
      const body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.16, 0.38, 3, 8), this._mat(0xffffff), heads.length);
      const r = rng(hash(s.id));
      heads.forEach((hd, k) => {
        const off = new THREE.Vector3(0, 0, 0.08).applyAxisAngle(up, hd.rot);
        body.setMatrixAt(k, m4.makeTranslation(hd.x + off.x, hd.y, hd.z + off.z));
        body.setColorAt(k, col.setHex(PEOPLE[Math.floor(r() * PEOPLE.length)]));
      });
      body.castShadow = true;
      g.add(body);
    }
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
    const [wx, wz, rot] = this._toWorld(s, 0, WALL_T + 0.08);
    mesh.position.set(wx, bottom + h / 2, wz);
    mesh.rotation.y = rot;
    g.add(mesh);
  }

  /**
   * Falak egy sokszög élei mentén, ajtónyílásokkal.
   * railSide: a vászon felőli oldal (galériánál ott csak alacsony korlát van).
   */
  _walls(g, poly, y0, height, doors, mat, railSide = null, railH = 1.0) {
    const n = poly.length;
    const railDir = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] }[railSide];
    const styled = !mat.isMaterial;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len < 0.05) continue;
      const ux = dx / len, uy = dy / len;
      const gaps = [];
      for (const d of doors) {
        if (distToSeg([d.x, d.y], a, b) > 0.9) continue;
        const t = (d.x - a[0]) * ux + (d.y - a[1]) * uy;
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
      // befelé mutató normális
      let inx = uy, iny = -ux;
      const midP = [(a[0] + b[0]) / 2 + inx * 0.2, (a[1] + b[1]) / 2 + iny * 0.2];
      if (!pointInPoly(midP, poly)) {
        inx = -inx;
        iny = -iny;
      }
      let hh = height;
      if (railDir && -inx * railDir[0] + -iny * railDir[1] > 0.7) hh = railH;
      // a doboz lokális +z oldala a világban (-uy, ux) irányba néz
      const innerIdx = -uy * inx + ux * iny > 0 ? 4 : 5;
      const rot = -Math.atan2(uy, ux);
      for (const [s0, s1] of segs) {
        const L = Math.min(s1, len) - Math.max(s0, 0);
        if (L < 0.05) continue;
        const mid = (Math.max(s0, 0) + Math.min(s1, len)) / 2;
        const T = styled ? LINING_T : WALL_T;
        const off = styled ? LINING_T / 2 + 0.01 : 0; // a burkolat a teremben, a szerkezeti fal belső síkján
        const cx = a[0] + ux * mid + inx * off, cz = a[1] + uy * mid + iny * off;
        const box = (y, h, m) => {
          const geo = new THREE.BoxGeometry(L, h, T);
          if (Array.isArray(m) && m[innerIdx]?.userData?.worldUV) {
            const k = m[innerIdx].userData.worldUV;
            const uv = geo.attributes.uv;
            for (let v = 0; v < uv.count; v++) uv.setXY(v, (uv.getX(v) * L) / k, (uv.getY(v) * h) / k);
          }
          const w = new THREE.Mesh(geo, m);
          w.position.set(cx, y + h / 2, cz);
          w.rotation.y = rot;
          w.castShadow = true;
          w.receiveShadow = true;
          g.add(w);
        };
        if (!styled) {
          box(y0, hh, mat);
          continue;
        }
        const lowH = Math.min(hh, 1.3);
        const arr = (inner, top) => {
          const m = [mat.outer, mat.outer, top, mat.outer, mat.outer, mat.outer];
          m[innerIdx] = inner;
          return m;
        };
        box(y0, lowH, arr(mat.lower, hh > lowH + 0.05 ? mat.outer : mat.cap));
        if (hh > lowH + 0.05) box(y0 + lowH, hh - lowH, arr(mat.inner, mat.cap));
        if (mat.led && hh > 2) {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(L * 0.96, 0.05, 0.03), mat.led);
          strip.position.set(cx + inx * (T / 2 + 0.02), y0 + lowH + (hh - lowH) * 0.55, cz + iny * (T / 2 + 0.02));
          strip.rotation.y = rot;
          g.add(strip);
        }
      }
    }
  }

  // ---- berendezés
  _randomPointsInPolys(polys, n, seed, margin = 0.6) {
    const r = rng(seed);
    const b = bboxOf(polys);
    const pts = [];
    let guard = 0;
    while (pts.length < n && guard++ < n * 60) {
      const p = [b.minX + r() * (b.maxX - b.minX), b.minY + r() * (b.maxY - b.minY)];
      const poly = polys.find((q) => pointInPoly(p, q));
      if (poly && distToEdges(p, poly) > margin) pts.push(p);
    }
    return pts;
  }

  _gridPointsInPolys(polys, cell, n, margin = 1) {
    const b = bboxOf(polys);
    const pts = [];
    for (let y = b.minY + cell / 2; y < b.maxY; y += cell)
      for (let x = b.minX + cell / 2; x < b.maxX; x += cell) {
        const poly = polys.find((q) => pointInPoly([x, y], q));
        if (poly && distToEdges([x, y], poly) > margin) pts.push([x, y]);
      }
    if (n >= pts.length) return pts;
    const out = [];
    for (let k = 0; k < n; k++) out.push(pts[Math.floor((k * pts.length) / n)]);
    return out;
  }

  _buildCrowd(s, g, count, perTable) {
    if (count <= 0) return;
    const polys = polysOf(s);
    const tp = this._gridPointsInPolys(polys, 4.2, Math.ceil(count / perTable), 1.4);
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
    const pts = this._randomPointsInPolys(polys, count, hash(s.id));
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
    const pts = this._gridPointsInPolys(polysOf(s), square ? 2.45 : 3.4, nTables, 1.0);
    const tableGeo = square
      ? new THREE.BoxGeometry(0.9, 0.05, 0.9).translate(0, 0.75, 0)
      : new THREE.CylinderGeometry(0.85, 0.85, 0.05, 24).translate(0, 0.75, 0);
    const tGeo = mergeGeometries([tableGeo, new THREE.CylinderGeometry(0.05, 0.05, 0.75, 6).translate(0, 0.375, 0)]);
    this.disposables.push(tGeo);
    const th = s.theme || {};
    const tables = new THREE.InstancedMesh(tGeo, this._mat(tone(th.tables || COLORS.table, rented, 0.25), { roughness: 0.4 }), Math.max(1, pts.length));
    const chairGeo = mergeGeometries([
      new THREE.BoxGeometry(0.42, 0.06, 0.42).translate(0, 0.45, 0),
      new THREE.BoxGeometry(0.42, 0.45, 0.05).translate(0, 0.7, 0.19),
    ]);
    this.disposables.push(chairGeo);
    const chairs = new THREE.InstancedMesh(chairGeo, this._mat(0xffffff), Math.max(1, pts.length * per));
    const chairCols = th.chairs?.length ? th.chairs : [COLORS.chair];
    const cr = rng(hash(s.id) + 21);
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
        q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)));
        chairs.setColorAt(ci, tone(chairCols[Math.floor(cr() * chairCols.length)], rented, 0.25));
        chairs.setMatrixAt(ci++, m4.compose(new THREE.Vector3(cx, 0, cz), q, one));
        seatPts.push([cx, 0, cz]);
      }
    });
    tables.count = pts.length;
    chairs.count = ci;
    tables.castShadow = chairs.castShadow = true;
    g.add(tables, chairs);
    if (rented && guests) this._people(g, seatPts.slice(0, guests), hash(s.id) + 5, true);
  }

  /** Falszerkezet és korlátok az alaprajzból (data.structure). */
  _buildStructure() {
    const st = this.data.structure || {};
    const shapeOf = (pg) => {
      const sh = new THREE.Shape(pg.o.map(([x, y]) => new THREE.Vector2(x, y)));
      for (const h of pg.h || []) sh.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
      return sh;
    };
    const extrude = (list, h) =>
      (list || []).filter((pg) => pg.o?.length > 2).map((pg) => {
        const g = new THREE.ExtrudeGeometry(shapeOf(pg), { depth: h, bevelEnabled: false });
        g.rotateX(Math.PI / 2);
        g.translate(0, h, 0);
        return g;
      });
    const wallTop = this._mat('#55524d', { roughness: 0.9 });
    const wallSide = this._mat('#e2ddd4', { roughness: 0.9 });
    for (const lvl of ['comfort', 'premium']) {
      const g = this._groupFor(lvl);
      for (const wg of extrude(st.walls?.[lvl], CUT_H)) {
        // ExtrudeGeometry csoportjai: 0 = fedőlapok, 1 = oldalfalak
        const m = new THREE.Mesh(wg, [wallTop, wallSide]);
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
      }
      for (const rg of extrude(st.rails?.[lvl], 1.1)) {
        const premium = lvl === 'premium';
        const mat = premium
          ? this._mat('#d2b27e', { roughness: 0.6 }) // Premium: tölgylécezett korlát
          : this._mat('#bfe0f0', { transparent: true, opacity: 0.38, roughness: 0.1, metalness: 0.1, depthWrite: false }); // Comfort: üvegkorlát
        const m = new THREE.Mesh(rg, premium ? mat : [this._mat('#9aa3ab', { metalness: 0.6, roughness: 0.3 }), mat]);
        g.add(m);
      }
    }
  }

  _buildFurniture() {
    for (const f of this.data.furniture || []) {
      const g = this._groupFor(f.level);
      const mat = this._mat(f.color || '#888888');
      const h = Number(f.height) || 0.45;
      if (f.kind === 'poly' && f.poly?.length > 2) {
        const m = this._slab(f.poly, h, h, mat);
        m.castShadow = true;
        g.add(m);
      } else if (f.kind === 'inlay' && f.poly?.length > 2) {
        // padlóba rakott sáv (pl. fehér kőburkolat)
        mat.roughness = 0.22;
        g.add(this._slab(f.poly, 0.01 + h, h, mat));
      } else if (f.kind === 'column') {
        mat.metalness = 0.45;
        mat.roughness = 0.3;
        const ch = Math.min(h, CUT_H); // a falakhoz hasonlóan „levágva”
        const m = new THREE.Mesh(new THREE.CylinderGeometry(f.r || 0.5, f.r || 0.5, ch, 28), mat);
        m.position.set(f.x, ch / 2, f.y);
        m.castShadow = true;
        g.add(m);
      } else if (f.kind === 'round') {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(f.r || 0.5, f.r || 0.5, h, 24), mat);
        m.position.set(f.x, h / 2, f.y);
        m.castShadow = true;
        g.add(m);
      }
    }
  }

  // ---- szeparálás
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
    // terem ajtaja: ha az előtér bérelt, de a terem nem, kordon az ajtó előtt
    for (const s of this.data.spaces) {
      if (s.hidden) continue;
      for (const d of s.doors || []) {
        const t = byId[d.to];
        if (!t || !isRentable(t)) continue;
        if (this._rented(s.id) || !this._rented(d.to)) continue;
        const g = this._groupFor(d.level === 'premium' ? 'premium' : 'comfort');
        const polys = d.level === 'premium' && (s.spansLevels || 1) > 1 ? polysOf(s, true) : polysOf(s);
        // legközelebbi él és kifelé mutató normális
        let best = null;
        for (const poly of polys)
          for (let i = 0; i < poly.length; i++) {
            const a = poly[i], b = poly[(i + 1) % poly.length];
            const dist = distToSeg([d.x, d.y], a, b);
            if (!best || dist < best.dist) best = { dist, a, b, poly };
          }
        if (!best) continue;
        const L = Math.hypot(best.b[0] - best.a[0], best.b[1] - best.a[1]) || 1;
        const ux = (best.b[0] - best.a[0]) / L, uy = (best.b[1] - best.a[1]) / L;
        let nx = uy, ny = -ux;
        if (pointInPoly([d.x + nx * 0.3, d.y + ny * 0.3], best.poly)) {
          nx = -nx;
          ny = -ny;
        }
        const cx = d.x + nx * 0.8, cy = d.y + ny * 0.8;
        this._barrierLine(g, cx - ux * 1.3, cy - uy * 1.3, cx + ux * 1.3, cy + uy * 1.3);
      }
    }
    for (const sp of this.data.separators || []) {
      if (this._rented(sp.a) === this._rented(sp.b)) continue;
      this._barrierLine(this._groupFor(byId[sp.a]?.level), sp.x1, sp.y1, sp.x2, sp.y2);
    }
  }

  _placeConnector(mesh, c) {
    const len = Number(c.length) || 8;
    const n = Math.hypot(Number(c.dx) || 0, Number(c.dy) || 0) || 1;
    const ux = (Number(c.dx) || 0) / n, uz = (Number(c.dy) || 0) / n;
    const rise = this._premiumY();
    const slope = Math.hypot(len, rise);
    mesh.scale.set(1, 1, slope);
    mesh.position.set(c.x + (ux * len) / 2, rise / 2, c.y + (uz * len) / 2);
    mesh.rotation.set(0, 0, 0);
    mesh.rotation.y = Math.atan2(ux, uz);
    mesh.rotateX(-Math.atan2(rise, len));
  }

  _buildConnectors() {
    for (const c of this.data.connectors || []) {
      const fromOn = this._rented(c.from);
      const toOn = this._rented(c.to);
      const w = Number(c.width) || 2.4;
      // egységnyi hosszú test, amit a szintek távolsága szerint nyújtunk
      const geo = mergeGeometries([
        new THREE.BoxGeometry(w, 0.35, 1),
        new THREE.BoxGeometry(0.15, 1.0, 1).translate(-w / 2 + 0.075, 0.5, 0),
        new THREE.BoxGeometry(0.15, 1.0, 1).translate(w / 2 - 0.075, 0.5, 0),
      ]);
      const m = new THREE.Mesh(geo, this._mat(fromOn && toOn ? COLORS.escalatorOn : '#b8964a', { metalness: 0.4, roughness: 0.4 }));
      m.castShadow = true;
      m.userData.connector = c.id;
      this.root.add(m);
      this.connectorMeshes.push({ mesh: m, c });
      this._placeConnector(m, c);
      if (fromOn !== toOn) {
        const len = Number(c.length) || 8;
        const n = Math.hypot(c.dx || 0, c.dy || 0) || 1;
        const ux = (c.dx || 0) / n, uz = (c.dy || 0) / n;
        const px = -uz * (w / 2 + 0.4), pz = ux * (w / 2 + 0.4);
        const b1x = c.x - ux * 1.2, b1z = c.y - uz * 1.2;
        const b2x = c.x + ux * (len + 1.2), b2z = c.y + uz * (len + 1.2);
        this._barrierLine(this.groups.comfort, b1x - px, b1z - pz, b1x + px, b1z + pz);
        this._barrierLine(this.groups.premium, b2x - px, b2z - pz, b2x + px, b2z + pz);
      }
    }
  }

  /** Tölgylécezett korlát a mozgólépcső felső (Premium) nyílása körül. */
  _balustrade(c, w) {
    const len = Number(c.length) || 8;
    const n = Math.hypot(c.dx || 0, c.dy || 0) || 1;
    const ux = (c.dx || 0) / n, uz = (c.dy || 0) / n;
    const half = w / 2 + 0.7;
    const px = -uz * half, pz = ux * half;
    const top = [c.x + ux * len, c.y + uz * len];
    const back = [c.x + ux * 0.6, c.y + uz * 0.6];
    const mat = this._mat('#d2b27e', { roughness: 0.6 });
    const rail = this._mat('#c9a24a', { metalness: 0.5, roughness: 0.35 });
    const seg = (x1, z1, x2, z2) => {
      const L = Math.hypot(x2 - x1, z2 - z1);
      const m = new THREE.Mesh(new THREE.BoxGeometry(L, 1.1, 0.08), mat);
      m.position.set((x1 + x2) / 2, 0.55, (z1 + z2) / 2);
      m.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
      m.castShadow = true;
      const r = new THREE.Mesh(new THREE.BoxGeometry(L, 0.05, 0.12), rail);
      r.position.set((x1 + x2) / 2, 1.12, (z1 + z2) / 2);
      r.rotation.y = m.rotation.y;
      this.groups.premium.add(m, r);
    };
    seg(back[0] - px, back[1] - pz, top[0] - px, top[1] - pz);
    seg(back[0] + px, back[1] + pz, top[0] + px, top[1] + pz);
    seg(back[0] - px, back[1] - pz, back[0] + px, back[1] + pz);
  }

  _buildMarkers() {
    for (const mk of this.data.markers || []) {
      const div = document.createElement('div');
      div.className = 'v3d-marker';
      div.textContent = mk.name;
      const o = new CSS2DObject(div);
      o.position.set(mk.x, 2.2, mk.y);
      o.userData.level = mk.level;
      this._groupFor(mk.level).add(o);
      this.labels.push(o);
    }
  }

  _label(s, g, rented, a) {
    const [lx, ly] = labelPoint(polysOf(s));
    const caps = capacities(s, this.data.seatTypes);
    let capText = '';
    if (rented && a) capText = `${a.guests}/${a.capacity} fő`;
    else if (caps.theater) capText = `${caps.theater} ülőhely`;
    else if (caps.seated && caps.standing) capText = `${caps.seated} ültetve · ${caps.standing} állva`;
    else if (caps.standing) capText = `${caps.standing} fő`;
    const div = document.createElement('div');
    div.className = 'v3d-label' + (rented ? ' on' : '') + (s.id === this.selectedId ? ' sel' : '');
    const nm = document.createElement('b');
    nm.textContent = s.badge && !s.name.includes(s.badge) ? `${s.name} · ${s.badge}` : s.name;
    const meta = document.createElement('span');
    meta.textContent = `${Math.round(s.area || 0)} m² · ${capText}`;
    if (rented || s.id === this.selectedId) div.append(nm, meta);
    else {
      div.classList.add('mini');
      div.append(nm);
    }
    div.title = `${s.name} · ${Math.round(s.area || 0)} m² · ${capText}`;
    div.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onSpaceClick?.(s.id, { info: true });
    });
    const o = new CSS2DObject(div);
    const tall = (s.spansLevels || 1) > 1;
    o.position.set(lx, s.type === 'gallery' ? 3.0 : tall ? 5.0 : 3.4, ly);
    Object.assign(o.userData, { rented, level: s.level, tall, spaceId: s.id, snapText: `${s.name} · ${capText}` });
    g.add(o);
    this.labels.push(o);
  }

  _buildHighlight() {
    if (!this.groups) return;
    if (this.highlight) {
      this.highlight.parent?.remove(this.highlight);
      this.highlight.geometry.dispose();
      this.highlight = null;
    }
    for (const l of this.labels) l.element.classList.toggle('sel', l.userData.spaceId === this.selectedId);
    const s = this.data.spaces.find((x) => x.id === this.selectedId);
    if (!s) return;
    const tall = (s.spansLevels || 1) > 1;
    const h = tall ? this._levelH() + 0.6 : isSeatingHall(s) ? CUT_H + 0.4 : 2.6;
    const geos = polysOf(s).map((poly) => {
      const geo = new THREE.ExtrudeGeometry(new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, y))), { depth: h, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      return geo;
    });
    const geo = geos.length > 1 ? mergeGeometries(geos) : geos[0];
    const mat = new THREE.MeshBasicMaterial({ color: COLORS.select, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
    this.disposables.push(mat);
    // a felfelé kihúzott sokszög y=0..h között (rotateX(-90°) után a z tengely y lesz, de az y előjelet vált)
    geo.scale(1, 1, -1);
    const m = new THREE.Mesh(geo, mat);
    m.position.y = 0.05;
    m.renderOrder = 10;
    this._groupFor(s.level).add(m);
    this.highlight = m;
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
  _focusY() {
    const tgt = this._gapTarget();
    const pe = this._levelElev('premium') + tgt;
    if (this.levelMode === 'premium') return pe;
    if (this.levelMode === 'comfort') return 0;
    return pe * 0.5;
  }

  _frame(instant = false) {
    if (!this.center) return;
    const c = this.center;
    const s = this.size || 80;
    const fy = this._focusY();
    const toT = new THREE.Vector3(c.x, fy, c.y);
    const toP =
      this.view === 'top'
        ? new THREE.Vector3(c.x, fy + s * 1.2, c.y + 0.01)
        : new THREE.Vector3(c.x - s * 0.15, fy + s * 0.72, c.y + s * 0.8);
    this.controls.minPolarAngle = 0;
    this.controls.maxPolarAngle = this.view === 'top' ? 0.0001 : Math.PI * 0.47;
    if (instant) {
      this.controls.target.copy(toT);
      this.camera.position.copy(toP);
      this.camera.lookAt(toT);
    } else this._animateTo(toT, toP);
  }

  _animateTo(toT, toP, dur = 0.7) {
    this.fly = { t: 0, dur, fromT: this.controls.target.clone(), fromP: this.camera.position.clone(), toT, toP };
  }

  _flyTo(s) {
    const polys = polysOf(s);
    const [cx, cy] = labelPoint(polys);
    const b = bboxOf(polys);
    const ext = Math.max(b.maxX - b.minX, b.maxY - b.minY);
    if (this.view === 'walk') {
      const elev = s.level === 'premium' ? this._levelElev('premium') : 0;
      if ((s.level === 'premium') !== (this.walkLevel === 'premium') && (s.spansLevels || 1) < 2) {
        this.walkLevel = s.level;
        this.gap = this._gapTarget();
        this._applyGap();
        this._updateVisibility();
      }
      this.walk.pos.set(cx, (this.walkLevel === 'premium' ? this._levelElev('premium') : elev) + 1.65, cy);
      this._applyWalkCamera();
      return;
    }
    const y = s.level === 'premium' ? this._levelElev('premium') + this._gapTarget() : 0;
    const toT = new THREE.Vector3(cx, y, cy);
    const dir = this.camera.position.clone().sub(this.controls.target);
    dir.y = 0;
    if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
    dir.normalize();
    const d = Math.max(14, ext * 1.6);
    const toP =
      this.view === 'top'
        ? new THREE.Vector3(cx, y + d * 1.6, cy + 0.01)
        : new THREE.Vector3(cx + dir.x * d * 0.8, y + d * 0.9, cy + dir.z * d * 0.8);
    this._animateTo(toT, toP, 0.8);
  }

  _startWalk() {
    const lvl = this.walkLevel;
    const s = this.data.spaces.find((x) => x.id === (lvl === 'comfort' ? 'c-foyer' : 'p-foyer')) || this.data.spaces.find((x) => x.level === lvl);
    const [x, y] = labelPoint(polysOf(s));
    this.gap = this._gapTarget();
    this._applyGap();
    this._updateVisibility();
    this.walk.yaw = -Math.PI / 2;
    this.walk.pitch = -0.05;
    this.walk.pos.set(x, (lvl === 'premium' ? this._premiumY() : 0) + 1.65, y);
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
    const b = this._allBounds();
    this.walk.pos.x = Math.min(b.maxX + 5, Math.max(b.minX - 5, this.walk.pos.x + fx * dist + rx * strafe));
    this.walk.pos.z = Math.min(b.maxY + 5, Math.max(b.minY - 5, this.walk.pos.z + fz * dist + rz * strafe));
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
      if (l.userData.modeVisible === false) continue;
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
    if (!d || d.moved || this.view === 'walk') return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.root.children, true).filter((h) => this._isVisible(h.object) && h.object !== this.highlight);
    const hit = hits.find((h) => h.object.userData.spaceId);
    if (hit) this.onSpaceClick?.(hit.object.userData.spaceId, { info: true });
  }
  _onWheel(e) {
    if (this.view !== 'walk') return;
    e.preventDefault();
    this._moveForward(-e.deltaY * 0.01);
  }
}
