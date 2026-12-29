// The server hall. Every rack is one server and its ten units are the ten readings the model sees.
//   bar length   = the reading
//   bar colour   = how far that reading pushed the risk (SHAP value): blue lowers it, hot raises it
//   rack, floor  = failure risk, on the same scale as a thermal camera
// Nothing here decides anything: it only draws what the model returned.
import * as THREE from 'three';
import { FEATURES, percent, reading } from './format.js';

const MAX = 8;
const W = 1.2;
const H = 2.75;
const D = 1;
const GROUND = '#0c0820';
const FACE = { w: 512, h: 1232, rows: 11 };

const COMMON = /* glsl */ `
  vec3 iron(float t) {
    t = clamp(t, 0.0, 1.0);
    vec3 c = mix(vec3(0.09, 0.08, 0.30), vec3(0.24, 0.15, 0.62), smoothstep(0.0, 0.22, t));
    c = mix(c, vec3(0.66, 0.13, 0.56), smoothstep(0.22, 0.42, t));
    c = mix(c, vec3(0.96, 0.32, 0.20), smoothstep(0.42, 0.62, t));
    c = mix(c, vec3(1.0, 0.68, 0.20), smoothstep(0.62, 0.82, t));
    return mix(c, vec3(1.0, 0.96, 0.80), smoothstep(0.82, 1.0, t));
  }
  // Risk to colour: the alert line (15%) is where violet turns to magenta, critical (50%) is where it burns.
  float heatOf(float risk) {
    return risk < 0.15 ? mix(0.08, 0.32, risk / 0.15) : risk < 0.5 ? mix(0.32, 0.66, (risk - 0.15) / 0.35) : mix(0.66, 0.92, (risk - 0.5) / 0.5);
  }
  uniform vec3 uGround;
  vec3 fogged(vec3 c, vec3 world) {
    float d = distance(cameraPosition, world);
    return mix(c, uGround, smoothstep(9.0, 24.0, d));
  }
  // Below the floor is the reflection: dimmer the deeper it goes.
  vec3 mirrored(vec3 c, float y) {
    return y < -0.001 ? c * 0.75 * smoothstep(-2.4, 0.0, y) : c;
  }
`;

const FACE_VERT = /* glsl */ `
  varying vec2 vUv; varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const FACE_FRAG = /* glsl */ `
  ${COMMON}
  uniform sampler2D uText;
  uniform float uLevel[10]; uniform float uPush[10];
  uniform float uRisk; uniform float uTime; uniform float uLit;
  varying vec2 vUv; varying vec3 vWorld;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    float y = (1.0 - vUv.y) * ${FACE.rows}.0;
    float row = floor(y);
    float fy = y - row;
    float x = vUv.x;
    vec3 heat = iron(heatOf(uRisk));
    float level = 0.0; float push = 0.0;
    for (int i = 0; i < 10; i++) { if (float(i) == row - 1.0) { level = uLevel[i]; push = uPush[i]; } }

    // The plate, with a lit top edge and a gap below it.
    float edge = smoothstep(0.0, 0.035, fy) * smoothstep(1.0, 0.955, fy) * smoothstep(0.0, 0.012, x) * smoothstep(1.0, 0.988, x);
    vec3 plate = mix(vec3(0.075, 0.058, 0.165), vec3(0.048, 0.036, 0.115), fy);
    plate += vec3(0.13, 0.11, 0.24) * smoothstep(0.085, 0.035, fy);
    float hot = clamp(push / 1.6, 0.0, 1.0);
    // A reading that hardly matters stays a quiet blue-grey, whichever way it leans.
    vec3 neutral = vec3(0.36, 0.38, 0.72);
    vec3 tone = push > 0.0 ? mix(neutral, iron(0.5 + 0.38 * clamp(push / 1.8, 0.0, 1.0)), smoothstep(0.08, 0.35, push)) : mix(neutral, vec3(0.32, 0.47, 1.0), clamp(-push / 0.9, 0.0, 1.0));
    if (row < 0.5) {
      plate = mix(plate, heat, 0.35 + 0.35 * uRisk);
    } else {
      plate += tone * hot * (0.18 + 0.05 * sin(uTime * 5.0 + row)) ;
      // The reading, as a row of lamps.
      float inX = (x - 0.06) / 0.88;
      float seg = floor(inX * 40.0);
      float lamp = step(0.0, inX) * step(inX, 1.0) * smoothstep(0.10, 0.2, fract(inX * 40.0)) * smoothstep(0.98, 0.88, fract(inX * 40.0));
      float band = smoothstep(0.64, 0.67, fy) * smoothstep(0.84, 0.81, fy);
      float on = step((seg + 0.5) / 40.0, max(level, 0.012));
      float tip = step(level * 40.0 - 1.5, seg) * on;
      float flicker = 1.0 - tip * 0.6 * step(0.5, hash(vec2(row, floor(uTime * 7.0))));
      plate = mix(plate, vec3(0.13, 0.11, 0.25), lamp * band * (1.0 - on) * 0.9);
      plate = mix(plate, tone * (1.0 + 0.25 * hot), lamp * band * on * flicker);
      float glow = exp(-pow((fy - 0.74) * 5.5, 2.0)) * smoothstep(level + 0.03, level - 0.03, inX);
      plate += tone * glow * (0.10 + 0.34 * hot);
    }
    vec3 c = plate * edge;
    float ink = texture2D(uText, vUv).r;
    c = mix(c, vec3(0.98, 0.96, 1.0), ink * (0.6 + 0.4 * uLit));
    c *= 0.6 + 0.4 * uLit;
    gl_FragColor = vec4(fogged(mirrored(c, vWorld.y), vWorld), 1.0);
  }`;

const BODY_VERT = /* glsl */ `
  varying vec3 vN; varying vec3 vWorld; varying vec3 vLocal;
  void main() {
    vLocal = position;
    vN = normalize(mat3(modelMatrix) * normal);
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const BODY_FRAG = /* glsl */ `
  ${COMMON}
  uniform float uRisk; uniform float uTime; uniform float uLit;
  varying vec3 vN; varying vec3 vWorld; varying vec3 vLocal;
  void main() {
    vec3 heat = iron(heatOf(uRisk));
    float key = max(0.0, dot(vN, normalize(vec3(-0.5, 0.8, 0.6))));
    vec3 c = mix(vec3(0.055, 0.042, 0.125), vec3(0.20, 0.17, 0.36), key);
    // Heat leaks out through the slots in the side panels and the lid.
    float side = step(0.5, abs(vN.x));
    float slot = smoothstep(0.35, 0.5, abs(fract(vLocal.y * 9.0) - 0.5)) * smoothstep(0.46, 0.40, abs(vLocal.z)) * side;
    float power = 0.18 + 1.1 * smoothstep(0.1, 0.8, uRisk);
    c += heat * slot * power * (0.55 + 0.45 * smoothstep(-1.4, 1.4, vLocal.y));
    c += heat * step(0.5, vN.y) * power * 0.4;
    vec3 a = abs(vLocal) / vec3(${(W / 2).toFixed(3)}, ${(H / 2).toFixed(3)}, ${(D / 2).toFixed(3)});
    float rim = max(max(min(a.x, a.y), min(a.y, a.z)), min(a.x, a.z));
    c += heat * smoothstep(0.965, 1.0, rim) * (0.5 + power) * (0.6 + 0.6 * uLit);
    gl_FragColor = vec4(fogged(mirrored(c, vWorld.y), vWorld), 1.0);
  }`;

const FLOOR_VERT = /* glsl */ `
  ${COMMON}
  uniform vec4 uSites[${MAX}]; uniform float uTime;
  varying vec3 vWorld; varying vec3 vGlow; varying float vCrest;
  void main() {
    vec3 w = (modelMatrix * vec4(position, 1.0)).xyz;
    float lift = 0.0; vec3 glow = vec3(0.0);
    for (int i = 0; i < ${MAX}; i++) {
      vec4 s = uSites[i];
      if (s.w < 0.5) continue;
      float d = distance(w.xz, s.xy);
      float strength = smoothstep(0.08, 0.7, s.z);
      float wave = sin(d * 4.2 - uTime * (2.2 + 3.2 * strength));
      lift += wave * exp(-d * 0.26) * (0.006 + 0.13 * strength) * smoothstep(0.5, 1.7, d);
      glow += iron(heatOf(s.z)) * (exp(-d * d * 0.55) * (0.5 + 0.9 * strength) + exp(-d * 0.42) * strength * (0.28 + 0.38 * max(0.0, wave)));
    }
    w.y += lift;
    vWorld = w; vGlow = glow; vCrest = lift;
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  }`;

const FLOOR_FRAG = /* glsl */ `
  ${COMMON}
  varying vec3 vWorld; varying vec3 vGlow; varying float vCrest;
  void main() {
    vec2 g = vWorld.xz / 0.6;
    vec2 w = fwidth(g);
    vec2 l = smoothstep(w * 1.6, w * 0.4, abs(fract(g - 0.5) - 0.5));
    float line = max(l.x, l.y) * clamp(0.32 / max(w.x, w.y), 0.0, 1.0);
    vec3 c = uGround * 1.25 + vGlow * 0.5;
    c += line * (vec3(0.17, 0.13, 0.38) + vGlow * 1.1);
    c += max(0.0, vCrest) * vGlow * 5.0;
    gl_FragColor = vec4(fogged(c, vWorld), 0.80);
  }`;

const HALO_FRAG = /* glsl */ `
  ${COMMON}
  uniform float uRisk;
  varying vec2 vUv; varying vec3 vWorld;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float a = pow(max(0.0, 1.0 - r), 2.0) * (0.10 + 0.75 * smoothstep(0.1, 0.8, uRisk));
    gl_FragColor = vec4(iron(heatOf(uRisk)) * a, 1.0);
  }`;

const EMBER_VERT = /* glsl */ `
  uniform vec4 uSites[${MAX}]; uniform float uTime; uniform float uScale;
  attribute vec4 aSeed; attribute float aSite;
  varying float vAlpha; varying float vLife;
  void main() {
    vec4 s = uSites[int(aSite + 0.5)];
    float life = fract(aSeed.w + uTime * (0.12 + 0.16 * aSeed.x));
    vec3 p = vec3(s.x + (aSeed.x - 0.5) * 1.1, ${H.toFixed(2)} + life * (1.4 + 2.4 * aSeed.y), s.y + (aSeed.z - 0.5) * 0.9);
    p.x += sin(life * 7.0 + aSeed.y * 40.0) * 0.16 * life;
    vLife = life;
    vAlpha = s.w * smoothstep(0.14, 0.7, s.z) * smoothstep(0.0, 0.08, life) * (1.0 - life);
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_PointSize = uScale * (0.018 + 0.03 * aSeed.y) / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;

const EMBER_FRAG = /* glsl */ `
  ${COMMON}
  varying float vAlpha; varying float vLife;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    gl_FragColor = vec4(iron(0.95 - vLife * 0.5) * vAlpha * smoothstep(1.0, 0.1, r), 1.0);
  }`;

const SCENERY_FRAG = /* glsl */ `
  ${COMMON}
  varying vec3 vN; varying vec3 vWorld; varying vec3 vLocal;
  uniform float uTime;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5453); }
  void main() {
    float key = max(0.0, dot(vN, normalize(vec3(-0.5, 0.8, 0.6))));
    vec3 c = mix(vec3(0.045, 0.034, 0.105), vec3(0.11, 0.09, 0.22), key);
    vec2 q = vec2(vLocal.x + vLocal.z, vLocal.y) * 14.0;
    vec2 cell = floor(q);
    float n = hash(cell + floor(vWorld.xz));
    float led = step(0.9, n) * smoothstep(0.3, 0.12, length(fract(q) - 0.5)) * (1.0 - step(0.5, abs(vN.y)));
    c += led * vec3(0.38, 0.36, 0.95) * (0.55 + 0.45 * sin(uTime * (1.0 + n * 4.0) + n * 60.0));
    gl_FragColor = vec4(fogged(c, vWorld), 1.0);
  }`;

const INSTANCED_VERT = BODY_VERT.replaceAll('modelMatrix', 'modelMatrix * instanceMatrix');

const ease = (from, to, amount) => from + (to - from) * amount;

function drawFace(context, server) {
  const rowHeight = FACE.h / FACE.rows;
  context.fillStyle = '#000';
  context.fillRect(0, 0, FACE.w, FACE.h);
  context.fillStyle = '#fff';
  context.textBaseline = 'middle';
  const write = (text, x, y, font, align, room) => {
    context.font = font;
    context.textAlign = align;
    context.fillText(text, x, y, room);
  };
  write(server.name, 30, rowHeight * 0.52, '650 38px "Archivo Variable", sans-serif', 'left', 330);
  write(percent(server.risk), FACE.w - 30, rowHeight * 0.52, '800 54px "Archivo Variable", sans-serif', 'right', 130);
  FEATURES.forEach((f, i) => {
    const y = rowHeight * (i + 1) + rowHeight * 0.38;
    write(f.label, 30, y, '550 36px "Archivo Variable", sans-serif', 'left', 270);
    write(reading(server.values[i], f.unit), FACE.w - 30, y, '700 40px "Archivo Variable", sans-serif', 'right', 200);
  });
}

// Where each rack stands. The chosen one comes forward and the rest step back to its sides.
function places(servers, chosen) {
  const n = servers.length;
  const others = servers.filter((s) => s.id !== chosen);
  if (others.length === n) return servers.map((s, i) => {
    const x = (i - (n - 1) / 2) * 1.85;
    return { x, z: -Math.abs(x) * 0.12, turn: 0 };
  });
  const left = Math.ceil(others.length / 2);
  const spot = new Map(others.map((s, i) => {
    const side = i < left ? -1 : 1;
    const step = i < left ? left - 1 - i : i - left;
    return [s.id, { x: side * (1.95 + step * 1.35), z: -0.9 - step * 1.75, turn: -side * (0.16 + step * 0.05) }];
  }));
  return servers.map((s) => spot.get(s.id) || { x: 0, z: 1.5, turn: 0 });
}

export function createHall(host, { scenery = false, onPick } = {}) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the shaders already write screen colours
  renderer.setClearColor(new THREE.Color().setStyle(GROUND, THREE.LinearSRGBColorSpace));
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
  const ground = { value: new THREE.Color().setStyle(GROUND, THREE.LinearSRGBColorSpace) };
  const time = { value: 0 };
  const sites = { value: Array.from({ length: MAX }, () => new THREE.Vector4(0, 0, 0, 0)) };
  const scale = { value: 1000 };
  const shader = (vertexShader, fragmentShader, uniforms = {}, options = {}) =>
    new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { uGround: ground, uTime: time, ...uniforms }, ...options });
  const glow = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };

  const upright = new THREE.Group();
  const reflection = new THREE.Group();
  reflection.scale.y = -1;
  scene.add(upright, reflection);

  const bodyShape = new THREE.BoxGeometry(W, H, D, 1, 1, 1);
  const faceShape = new THREE.PlaneGeometry(W * 0.9, H * 0.94);
  const haloShape = new THREE.PlaneGeometry(6, 6.4);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(44, 36, 230, 190).rotateX(-Math.PI / 2),
    shader(FLOOR_VERT, FLOOR_FRAG, { uSites: sites }, { transparent: true })
  );
  floor.position.z = -4;
  floor.renderOrder = 1;
  scene.add(floor);

  const PER_SITE = 70;
  const embers = new THREE.BufferGeometry();
  const seeds = Float32Array.from({ length: MAX * PER_SITE * 4 }, Math.random);
  embers.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * PER_SITE * 3), 3));
  embers.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  embers.setAttribute('aSite', new THREE.BufferAttribute(Float32Array.from({ length: MAX * PER_SITE }, (_, i) => Math.floor(i / PER_SITE)), 1));
  const emberPoints = new THREE.Points(embers, shader(EMBER_VERT, EMBER_FRAG, { uSites: sites, uScale: scale }, glow));
  emberPoints.frustumCulled = false;
  emberPoints.renderOrder = 3;
  scene.add(emberPoints);

  if (scenery) {
    const spots = [];
    for (let row = 0; row < 5; row += 1) for (let i = -8; i <= 8; i += 1) spots.push([i * 1.32, -5.5 - row * 2.6]);
    for (const side of [-1, 1]) for (let i = 0; i < 5; i += 1) spots.push([side * 8.6, 3.5 - i * 1.6]);
    const mesh = new THREE.InstancedMesh(bodyShape, shader(INSTANCED_VERT, SCENERY_FRAG), spots.length);
    const matrix = new THREE.Matrix4();
    spots.forEach(([x, z], i) => mesh.setMatrixAt(i, matrix.makeTranslation(x, H / 2, z)));
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  const racks = new Map();
  function addRack(id) {
    const surface = document.createElement('canvas');
    surface.width = FACE.w;
    surface.height = FACE.h;
    const texture = new THREE.CanvasTexture(surface);
    texture.anisotropy = 8;
    const own = {
      uRisk: { value: 0 }, uLit: { value: 0 }, uText: { value: texture },
      uLevel: { value: new Float32Array(10) }, uPush: { value: new Float32Array(10) }
    };
    const body = shader(BODY_VERT, BODY_FRAG, own);
    const face = shader(FACE_VERT, FACE_FRAG, own);
    const halo = shader(FACE_VERT, HALO_FRAG, own, glow);
    const build = (parent) => {
      const group = new THREE.Group();
      const box = new THREE.Mesh(bodyShape, body);
      box.position.y = H / 2;
      const front = new THREE.Mesh(faceShape, face);
      front.position.set(0, H / 2, D / 2 + 0.004);
      group.add(box, front);
      parent.add(group);
      return { group, box };
    };
    const up = build(upright);
    const down = build(reflection);
    const light = new THREE.Mesh(haloShape, halo);
    light.renderOrder = 2;
    scene.add(light);
    up.box.userData.id = id;
    const rack = { id, own, up, down, light, surface: surface.getContext('2d'), texture, materials: [body, face, halo], goal: null, x: 0, z: 0, turn: 0, key: '' };
    racks.set(id, rack);
    return rack;
  }
  function removeRack(rack) {
    upright.remove(rack.up.group);
    reflection.remove(rack.down.group);
    scene.remove(rack.light);
    rack.materials.forEach((m) => m.dispose());
    rack.texture.dispose();
    racks.delete(rack.id);
  }

  let order = [];
  let chosen = null;
  let hovered = null;
  const view = { pos: new THREE.Vector3(0, 2, 9), look: new THREE.Vector3(0, 1.3, 0), shiftX: 0, shiftY: 0 };
  const now = { pos: view.pos.clone(), look: view.look.clone(), shiftX: 0, shiftY: 0 };
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  let placed = false;
  let size = { w: 1, h: 1 };

  function arrange() {
    places(order, chosen).forEach((spot, i) => {
      const rack = racks.get(order[i].id);
      if (!rack.goal) Object.assign(rack, spot);
      rack.goal = spot;
    });
  }

  function setServers(servers, chosenId) {
    const list = servers.slice(0, MAX);
    const ids = list.map((s) => s.id).join();
    const changed = ids !== order.map((s) => s.id).join() || chosen !== chosenId;
    order = list;
    chosen = chosenId;
    for (const rack of [...racks.values()]) if (!list.some((s) => s.id === rack.id)) removeRack(rack);
    list.forEach((server) => {
      const fresh = !racks.has(server.id);
      const rack = racks.get(server.id) || addRack(server.id);
      rack.data = server;
      const key = `${server.name}${server.risk}${server.values}`;
      if (key !== rack.key) {
        rack.key = key;
        drawFace(rack.surface, server);
        rack.texture.needsUpdate = true;
      }
      if (fresh) {
        rack.own.uRisk.value = server.risk;
        settle(rack, 1);
      }
    });
    if (changed) arrange();
  }

  function settle(rack, amount) {
    const { own, data } = rack;
    own.uRisk.value = ease(own.uRisk.value, data.risk, amount);
    FEATURES.forEach((f, i) => {
      const level = Math.min(1, Math.max(0, (data.values[i] - f.min) / (f.max - f.min)));
      own.uLevel.value[i] = ease(own.uLevel.value[i], level, amount);
      own.uPush.value[i] = ease(own.uPush.value[i], data.push[i], amount);
    });
    own.uLit.value = ease(own.uLit.value, data.id === chosen || data.id === hovered ? 1 : chosen ? 0 : 0.7, amount);
  }

  function setView({ pos, look, shiftX = 0, shiftY = 0 }) {
    view.pos.fromArray(pos);
    view.look.fromArray(look);
    view.shiftX = shiftX;
    view.shiftY = shiftY;
    if (!placed) {
      now.pos.copy(view.pos);
      now.look.copy(view.look);
      Object.assign(now, { shiftX, shiftY });
      placed = true;
    }
  }

  const spare = new THREE.Vector3();
  let ratio = Math.min(1.75, window.devicePixelRatio || 1);
  function resize() {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    size = { w, h };
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    scale.value = h * ratio * 2.2;
  }

  let slow = 0;
  let frames = 0;
  function draw(dt) {
    const follow = calm ? 1 : 1 - Math.exp(-dt * 3.2);
    if (!calm) time.value += dt;
    let worst = 0;
    order.forEach((server, i) => {
      const rack = racks.get(server.id);
      settle(rack, calm ? 1 : 1 - Math.exp(-dt * 2.6));
      const risk = rack.own.uRisk.value;
      worst = Math.max(worst, risk);
      rack.x = ease(rack.x, rack.goal.x, follow);
      rack.z = ease(rack.z, rack.goal.z, follow);
      rack.turn = ease(rack.turn, rack.goal.turn, follow);
      const tremor = calm ? 0 : Math.max(0, risk - 0.3) * 0.018;
      const jolt = tremor * Math.sin(time.value * 47 + i * 9) * Math.sin(time.value * 5.3 + i);
      for (const { group } of [rack.up, rack.down]) {
        group.position.set(rack.x + jolt, 0, rack.z);
        group.rotation.set(0, rack.turn, jolt * 0.35);
      }
      rack.light.position.set(rack.x, H * 0.55, rack.z - 0.7);
      rack.light.quaternion.copy(camera.quaternion);
      sites.value[i].set(rack.x, rack.z, risk, 1);
    });
    for (let i = order.length; i < MAX; i += 1) sites.value[i].w = 0;

    now.pos.lerp(view.pos, follow);
    now.look.lerp(view.look, follow);
    now.shiftX = ease(now.shiftX, view.shiftX, follow);
    now.shiftY = ease(now.shiftY, view.shiftY, follow);
    pointer.sx = ease(pointer.sx, pointer.x, follow);
    pointer.sy = ease(pointer.sy, pointer.y, follow);
    // Narrow screens need to stand further back to see the same width.
    const back = Math.min(2, Math.max(1, 1.35 / camera.aspect));
    spare.subVectors(now.pos, now.look).multiplyScalar(back).add(now.look);
    const shake = calm ? 0 : Math.max(0, worst - 0.5) * 0.02;
    camera.position.set(
      spare.x + pointer.sx * 0.45 + shake * Math.sin(time.value * 31),
      Math.max(0.25, spare.y - pointer.sy * 0.25 + shake * Math.sin(time.value * 37)),
      spare.z
    );
    camera.lookAt(now.look);
    camera.setViewOffset(size.w, size.h, -now.shiftX * size.w, -now.shiftY * size.h, size.w, size.h);
    renderer.render(scene, camera);
  }

  // Draw only while someone can see it, and lower the resolution if the computer struggles.
  let frame = 0;
  let last = 0;
  let onScreen = true;
  function loop(stamp) {
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (stamp - last) / 1000);
    last = stamp;
    draw(dt);
    frames += 1;
    slow += dt;
    if (frames === 45) {
      if (slow / frames > 0.03 && ratio > 0.7) {
        ratio = Math.max(0.7, ratio * 0.8);
        resize();
      }
      frames = 0;
      slow = 0;
    }
  }
  function run() {
    cancelAnimationFrame(frame);
    if (!onScreen || document.hidden) return;
    last = performance.now();
    frames = 0;
    slow = 0;
    frame = requestAnimationFrame(loop);
  }

  const raycaster = new THREE.Raycaster();
  const spot = new THREE.Vector2();
  function hit(event) {
    const box = canvas.getBoundingClientRect();
    spot.set(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    raycaster.setFromCamera(spot, camera);
    return raycaster.intersectObjects([...racks.values()].map((r) => r.up.box), false)[0]?.object.userData.id || null;
  }
  const move = (event) => {
    if (event.pointerType === 'touch') return;
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
    if (!onPick) return;
    hovered = event.target === canvas ? hit(event) : null;
    canvas.style.cursor = hovered ? 'pointer' : '';
  };
  const click = (event) => {
    const id = onPick && hit(event);
    if (id) onPick(id);
  };
  if (!calm) window.addEventListener('pointermove', move, { passive: true });
  canvas.addEventListener('click', click);
  document.addEventListener('visibilitychange', run);
  const sizes = new ResizeObserver(resize);
  sizes.observe(host);
  const seen = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; run(); });
  seen.observe(host);

  // The labels are drawn with the site's own font, which may arrive after the first frame.
  document.fonts?.load('700 40px "Archivo Variable"').then(() => {
    racks.forEach((rack) => {
      drawFace(rack.surface, rack.data);
      rack.texture.needsUpdate = true;
    });
  });

  return {
    setServers,
    setView,
    dispose() {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      document.removeEventListener('visibilitychange', run);
      sizes.disconnect();
      seen.disconnect();
      [...racks.values()].forEach(removeRack);
      scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    }
  };
}
