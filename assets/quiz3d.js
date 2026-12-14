// もりぞう陣取りクイズ(3D) — 森一真のあゆみクイズに答えて、5×5のパネルを取り合う3DCGのクイズ
//   ・4択に正解するとパネルを1枚とれる。相手のパネルを自分の色ではさむと、自分の色にひっくり返る
//   ・AIライバルより早く正解しよう。問題ごとにスタジオのカメラが動く
// 問題は minigames.js(ふつうのクイズ)と同じ作り方。思い出データは game.js と共通。
import * as THREE from './vendor/three/three.module.min.js';

const N = 5, ROUNDS = 12, Q_TIME = 15;
const GAP = 1.1, BY = 3.55;
const NONE = 0, ME = 1, AI = 2;
const COL = { 0: '#eef3ea', 1: '#86d93a', 2: '#9d74ff' };
const EMI = { 0: '#18221a', 1: '#3d9a12', 2: '#5a30e0' };
const HEX = { 1: '#a8e65a', 2: '#b48cff' };
const FONT = '"Zen Kaku Gothic New","Noto Sans JP",sans-serif';
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const STOP = { stop: true };

// ---------------------------------------------------------------- パネルのルール
function inside(x, y) { return x >= 0 && x < N && y >= 0 && y < N; }
function flipsFor(b, i, who) {
  if (b[i]) return [];
  const x = i % N, y = (i / N) | 0, opp = 3 - who, out = [];
  for (const [dx, dy] of DIRS) {
    let cx = x + dx, cy = y + dy; const line = [];
    while (inside(cx, cy) && b[cy * N + cx] === opp) { line.push(cy * N + cx); cx += dx; cy += dy; }
    if (line.length && inside(cx, cy) && b[cy * N + cx] === who) out.push(...line);
  }
  return out;
}
function neighbors(i) {
  const x = i % N, y = (i / N) | 0, out = [];
  for (const [dx, dy] of DIRS) if (inside(x + dx, y + dy)) out.push((y + dy) * N + x + dx);
  return out;
}
// とれるパネル: 最初は真ん中。はさめる所があればそこから。なければ、取られたパネルのとなり
function validMoves(b, who) {
  const empty = [];
  for (let i = 0; i < N * N; i++) if (!b[i]) empty.push(i);
  if (!empty.length) return [];
  if (empty.length === N * N) return [12];
  const sand = empty.filter((i) => flipsFor(b, i, who).length);
  if (sand.length) return sand;
  const adj = empty.filter((i) => neighbors(i).some((j) => b[j]));
  return adj.length ? adj : empty;
}
function aiChoose(b) {
  const vm = validMoves(b, AI);
  let best = -1, pick = vm[0];
  for (const i of vm) {
    const x = i % N, y = (i / N) | 0, edge = (x === 0 || x === N - 1 ? 1 : 0) + (y === 0 || y === N - 1 ? 1 : 0);
    const s = flipsFor(b, i, AI).length * 2 + edge * 0.8 + Math.random() * 1.2;
    if (s > best) { best = s; pick = i; }
  }
  return pick;
}

// ---------------------------------------------------------------- 画面(HTML)
const HTML = `
<div class="q3-stage">
  <canvas class="q3-cv" aria-label="3Dのパネルクイズの画面"></canvas>
  <div class="q3-hud">
    <span class="q3-team me"><b>あなた</b><i data-s="1">0</i></span>
    <span class="q3-round">READY</span>
    <span class="q3-team ai"><i data-s="2">0</i><b>AIライバル</b></span>
    <span class="q3-tools"><button type="button" class="q3-ic q3-snd" aria-label="効果音">🔊</button><button type="button" class="q3-ic q3-x" aria-label="3Dクイズをやめる">✕</button></span>
  </div>
  <div class="q3-banner" aria-live="polite"></div>
  <div class="q3-msg" hidden></div>
  <div class="q3-card" hidden></div>
  <div class="q3-mini" hidden role="group" aria-label="パネルを番号でえらぶ"></div>
  <div class="q3-over"></div>
</div>`;

function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, String(v)); } catch (e) { /* 保存できない環境 */ } return null; }
function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
function glow(hex, k) { return new THREE.Color(hex).multiplyScalar(k); }

async function loadAddons() {
  const base = './vendor/three/addons/';
  const [ec, rp, ub, op, rf] = await Promise.all([
    import(base + 'postprocessing/EffectComposer.js'), import(base + 'postprocessing/RenderPass.js'),
    import(base + 'postprocessing/UnrealBloomPass.js'), import(base + 'postprocessing/OutputPass.js'),
    import(base + 'objects/Reflector.js')
  ]);
  return { EffectComposer: ec.EffectComposer, RenderPass: rp.RenderPass, UnrealBloomPass: ub.UnrealBloomPass, OutputPass: op.OutputPass, Reflector: rf.Reflector };
}

export function supported() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

// api: { make(n) 問題を作る, more(it) くわしくリンク, onExit(mode) やめたとき, track(name, data) }
export async function mount(root, api) {
  const A = await loadAddons();
  try { await Promise.race([document.fonts.load('900 64px "Zen Kaku Gothic New"'), new Promise((r) => setTimeout(r, 1500))]); } catch (e) { /* 標準フォントで描く */ }

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const test = /[?&]q3test/.test(location.search);

  root.innerHTML = HTML;
  const $ = (s) => root.querySelector(s);
  const stage = $('.q3-stage'), cv = $('.q3-cv'), elBanner = $('.q3-banner'), elMsg = $('.q3-msg'), elCard = $('.q3-card');
  const elMini = $('.q3-mini'), elOver = $('.q3-over'), elRound = $('.q3-round'), elSnd = $('.q3-snd');
  const elS = { 1: $('[data-s="1"]'), 2: $('[data-s="2"]') };

  // ---- レンダラー
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  let W = 640, H = 400, pr = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);
  const small = Math.min(screen.width, screen.height) < 700 || coarse;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#020402');
  scene.fog = new THREE.FogExp2('#020402', 0.03);
  const camera = new THREE.PerspectiveCamera(38, 1.6, 0.1, 140);

  const disposables = [];
  const keep = (o) => { disposables.push(o); return o; };

  // 映り込み用の環境(スタジオの照明を箱の中に置いて、反射の元にする)
  {
    const s = new THREE.Scene();
    const room = new THREE.Mesh(new THREE.BoxGeometry(30, 16, 30), new THREE.MeshBasicMaterial({ color: '#040604', side: THREE.BackSide }));
    room.position.y = 6; s.add(room);
    const add = (w, h, col, k, x, y, z, rx, ry) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: glow(col, k), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, 0); s.add(m);
    };
    add(12, 3, '#ffffff', 2.6, 0, 13.5, 2, Math.PI / 2);
    add(1, 12, '#a8e65a', 2.4, -14, 6, 4, 0, Math.PI / 2);
    add(1, 12, '#4fcf6b', 2.2, 14, 6, 4, 0, -Math.PI / 2);
    add(16, 1.2, '#dcf5b4', 1.5, 0, 4, 14.5, 0, Math.PI);
    add(12, 1, '#8a62f0', 1.2, 0, 2, -14.5);
    const pm = new THREE.PMREMGenerator(renderer);
    const rt = pm.fromScene(s, 0.04);
    scene.environment = rt.texture; keep(rt);
    pm.dispose();
    s.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  }

  // ---- 照明
  scene.add(new THREE.HemisphereLight('#d6f0c8', '#030503', 0.35));
  const key = new THREE.DirectionalLight('#fffaf0', 1.7); key.position.set(3, 9, 12); scene.add(key);
  const fillG = new THREE.DirectionalLight('#a8e65a', 0.55); fillG.position.set(-10, 6, 4); scene.add(fillG);
  const rimV = new THREE.DirectionalLight('#9d74ff', 0.7); rimV.position.set(9, 5, -6); scene.add(rimV);

  // ---- 床(鏡のように映る黒い床 + うすい格子)
  const floorRT = Math.round(Math.min(1024, 512 * pr));
  const mirror = new A.Reflector(new THREE.PlaneGeometry(60, 60), { clipBias: 0.003, textureWidth: floorRT, textureHeight: floorRT, color: 0x6a7266, multisample: small ? 0 : 4 });
  mirror.rotation.x = -Math.PI / 2; scene.add(mirror);
  const floorMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: [
      'varying vec3 vW; uniform float uT;',
      'void main(){',
      '  vec2 g = abs(fract(vW.xz * 0.5) - 0.5); float line = 1.0 - smoothstep(0.0, 0.025, min(g.x, g.y));',
      '  float r = length(vW.xz - vec2(0.0, 2.2));',
      '  float a = 0.66 + 0.3 * smoothstep(5.0, 22.0, r);',
      '  vec3 col = vec3(0.22, 0.55, 0.08) * line * 0.5 * exp(-r * 0.1);',
      '  col += vec3(0.5, 0.95, 0.22) * smoothstep(0.05, 0.0, abs(r - 6.2)) * (0.55 + 0.25 * sin(uT * 1.5));',
      '  col += vec3(0.5, 0.95, 0.22) * smoothstep(0.03, 0.0, abs(r - 6.7)) * 0.25;',
      '  gl_FragColor = vec4(col, a);',
      '}'].join('\n')
  });
  const floorTop = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), floorMat);
  floorTop.rotation.x = -Math.PI / 2; floorTop.position.y = 0.004; floorTop.renderOrder = 1; scene.add(floorTop);

  // ---- うしろのLEDの壁(若葉色の光がゆっくり流れる)
  const wallMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: [
      'varying vec2 vUv; uniform float uT;',
      'void main(){',
      '  vec2 p = vUv * vec2(120.0, 54.0); vec2 id = floor(p); vec2 f = fract(p) - 0.5;',
      '  float led = smoothstep(0.36, 0.12, length(f));',
      '  float band = sin(id.y * 0.21 - uT * 0.7 + sin(id.x * 0.13 + uT * 0.2) * 1.8) * 0.5 + 0.5;',
      '  float sweep = smoothstep(0.75, 1.0, sin(id.x * 0.09 - uT * 0.9) * 0.5 + 0.5);',
      '  vec3 col = mix(vec3(0.03, 0.07, 0.02), vec3(0.32, 0.72, 0.1), band * band * 0.75) + vec3(0.6, 0.9, 0.3) * sweep * 0.25;',
      '  float fade = smoothstep(0.0, 0.3, vUv.y) * (1.0 - smoothstep(0.7, 1.0, vUv.y)) * (1.0 - smoothstep(0.28, 0.5, abs(vUv.x - 0.5)));',
      '  gl_FragColor = vec4(col * led * fade * 0.42, 1.0);',
      '}'].join('\n')
  });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 18), wallMat);
  wall.position.set(0, 7, -8); scene.add(wall);

  // ---- パネルの盤
  const board = new THREE.Group(); board.position.set(0, BY, 0); scene.add(board);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(6.35, 6.35, 0.3), new THREE.MeshStandardMaterial({ color: '#0a0e0a', roughness: 0.28, metalness: 0.85, envMapIntensity: 1.2 }));
  plate.position.z = -0.22; board.add(plate);
  {
    const sh = new THREE.Shape(), w = 3.12, r = 0.32;
    sh.moveTo(-w + r, -w); sh.lineTo(w - r, -w); sh.absarc(w - r, -w + r, r, -Math.PI / 2, 0); sh.lineTo(w, w - r); sh.absarc(w - r, w - r, r, 0, Math.PI / 2);
    sh.lineTo(-w + r, w); sh.absarc(-w + r, w - r, r, Math.PI / 2, Math.PI); sh.lineTo(-w, -w + r); sh.absarc(-w + r, -w + r, r, Math.PI, Math.PI * 1.5);
    const pts = sh.getSpacedPoints(160).map((p) => new THREE.Vector3(p.x, p.y, 0));
    const curve = new THREE.CatmullRomCurve3(pts, true);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 240, 0.055, 8, true), new THREE.MeshBasicMaterial({ color: glow('#a8e65a', 2.3) }));
    tube.position.z = 0; board.add(tube);
    const tube2 = new THREE.Mesh(new THREE.TubeGeometry(curve, 240, 0.02, 6, true), new THREE.MeshBasicMaterial({ color: glow('#dcf5b4', 1.5) }));
    tube2.scale.setScalar(1.045); tube2.position.z = -0.1; board.add(tube2);
  }
  // 盤の上のネオン看板
  function textTex(lines, w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    lines.forEach((l) => {
      g.font = l.font; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (l.blur) { g.shadowColor = l.glow || l.color; g.shadowBlur = l.blur; }
      g.fillStyle = l.color; g.fillText(l.text, l.x == null ? w / 2 : l.x, l.y);
      g.shadowBlur = 0;
    });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return keep(t);
  }
  {
    const t = textTex([
      { text: 'もりぞう 陣取りクイズ', font: '900 92px ' + FONT, color: '#eefbe0', glow: '#a8e65a', blur: 26, y: 74 },
      { text: 'PANEL BATTLE ・ 森一真のあゆみ', font: '700 34px ' + FONT, color: '#c6ef8c', y: 150 }], 1024, 190);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 6.6 * 190 / 1024), new THREE.MeshBasicMaterial({ map: t, transparent: true, color: new THREE.Color(1.8, 1.8, 1.8), depthWrite: false }));
    sign.position.set(0, 3.95, 0.05); board.add(sign);
  }

  // パネル25枚。表と裏に同じ番号をのせ、色はマテリアルで変える(めくると裏の面が見える)
  const panelGeo = new THREE.BoxGeometry(1, 1, 0.14);
  const sideMat = new THREE.MeshStandardMaterial({ color: '#1a2118', roughness: 0.35, metalness: 0.6 });
  const panels = [];
  for (let i = 0; i < N * N; i++) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#d5dbd2');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 12; g.strokeRect(6, 6, 244, 244);
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 4; g.strokeRect(16, 16, 224, 224);
    g.fillStyle = '#26301f'; g.font = '900 150px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(i + 1), 128, 138);
    const tex = keep(new THREE.CanvasTexture(c)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mk = () => new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, color: COL[0], emissive: EMI[0], emissiveIntensity: 1, roughness: 0.26, metalness: 0.04, envMapIntensity: 0.9 });
    const front = mk(), back = mk();
    const mesh = new THREE.Mesh(panelGeo, [sideMat, sideMat, sideMat, sideMat, front, back]);
    mesh.userData.i = i;
    const piv = new THREE.Group();
    const x = i % N, y = (i / N) | 0;
    piv.position.set((x - 2) * GAP, (2 - y) * GAP, 0.07);
    piv.add(mesh); board.add(piv);
    panels.push({ i, piv, mesh, mats: [front, back], face: 0, owner: 0, anim: null, hi: 0, hiCol: null, hover: 0, pop: 0 });
  }
  const pick = panels.map((p) => p.mesh);
  const tmpC = new THREE.Color(), hiMe = new THREE.Color('#a8f04a'), hiAi = new THREE.Color('#a98cff');
  const colC = { 0: new THREE.Color(COL[0]), 1: new THREE.Color(COL[1]), 2: new THREE.Color(COL[2]) };
  const emiCol = { 0: new THREE.Color(EMI[0]), 1: new THREE.Color(EMI[1]), 2: new THREE.Color(EMI[2]) };
  function paint(m, owner) { m.color.set(COL[owner]); m.emissiveIntensity = owner ? 0.62 : 1; }
  function panelWorld(i) { const p = panels[i].piv.position; return new THREE.Vector3(p.x, p.y + BY, p.z); }
  let T = 0;
  function setOwner(i, owner, animate) {
    const p = panels[i];
    const nf = 1 - p.face;
    paint(p.mats[nf], owner);
    p.face = nf; p.owner = owner;
    const to = nf * Math.PI;
    if (animate && !reduce) p.anim = { t0: T, from: p.piv.rotation.y, to: p.piv.rotation.y + Math.PI, dur: 0.62 };
    else { p.piv.rotation.y = to; p.anim = null; }
  }

  // ---- 解答台(左: AIライバル、右: あなた)
  function nameplate(name, col) {
    const c = document.createElement('canvas'); c.width = 384; c.height = 192;
    const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace;
    const draw = (n) => {
      const g = c.getContext('2d'); g.clearRect(0, 0, 384, 192);
      g.fillStyle = 'rgba(4,8,4,.86)'; g.beginPath(); g.roundRect ? g.roundRect(6, 6, 372, 180, 26) : g.rect(6, 6, 372, 180); g.fill();
      g.strokeStyle = col; g.lineWidth = 6; g.stroke();
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#eefbe0'; g.font = '900 44px ' + FONT; g.fillText(name, 192, 52);
      g.shadowColor = col; g.shadowBlur = 22; g.fillStyle = col; g.font = '900 92px ' + FONT; g.fillText(String(n), 192, 128); g.shadowBlur = 0;
      t.needsUpdate = true;
    };
    draw(0);
    return { t, draw };
  }
  function podium(who, x) {
    const col = HEX[who];
    const g = new THREE.Group(); g.position.set(x, 0, 2.6); g.rotation.y = -x * 0.09; scene.add(g);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.95, 1.15, 48, 1), new THREE.MeshStandardMaterial({ color: '#0d120d', roughness: 0.2, metalness: 0.75, envMapIntensity: 1.2 }));
    body.position.y = 0.575; g.add(body);
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.81, 0.035, 8, 72), new THREE.MeshBasicMaterial({ color: glow(col, 3) }));
    r1.rotation.x = Math.PI / 2; r1.position.y = 1.13; g.add(r1);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.955, 0.03, 8, 72), new THREE.MeshBasicMaterial({ color: glow(col, 2.2) }));
    r2.rotation.x = Math.PI / 2; r2.position.y = 0.06; g.add(r2);
    const lampMat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25, roughness: 0.15 });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), lampMat);
    lamp.position.y = 1.15; g.add(lamp);
    const np = nameplate(who === ME ? 'あなた' : 'AIライバル', col);
    const plateM = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.525), new THREE.MeshBasicMaterial({ map: np.t, transparent: true, color: new THREE.Color(1.5, 1.5, 1.5) }));
    plateM.position.set(0, 0.58, 0.9); g.add(plateM);
    const light = new THREE.PointLight(col, 0, 7, 2); light.position.set(0, 1.8, 0.6); g.add(light);
    return { g, lampMat, np, light, flash: 0, who };
  }
  const pods = { 1: podium(ME, 4.55), 2: podium(AI, -4.55) };

  // AIライバル: 浮かぶロボット
  const bot = new THREE.Group(); bot.position.set(0, 1.95, 0); pods[AI].g.add(bot);
  const eyeMat = new THREE.MeshBasicMaterial({ color: glow('#b48cff', 3) });
  {
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 40, 24), new THREE.MeshStandardMaterial({ color: '#c9c7d6', roughness: 0.25, metalness: 0.15, envMapIntensity: 0.7 }));
    bot.add(head);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.33, 40, 24), new THREE.MeshStandardMaterial({ color: '#120a22', roughness: 0.06, metalness: 0.4, envMapIntensity: 1.5 }));
    visor.scale.set(1.05, 0.62, 0.62); visor.position.z = 0.17; bot.add(visor);
    for (const sx of [-0.12, 0.12]) {
      const eye = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.07, 4, 12), eyeMat);
      eye.position.set(sx, 0.01, 0.37); bot.add(eye);
    }
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.25, 8), new THREE.MeshStandardMaterial({ color: '#c9c6d6', metalness: 0.8, roughness: 0.3 }));
    ant.position.y = 0.5; bot.add(ant);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), eyeMat); bulb.position.y = 0.65; bot.add(bulb);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.012, 6, 64), new THREE.MeshBasicMaterial({ color: glow('#b48cff', 2) }));
    ring.rotation.x = Math.PI / 2.4; bot.add(ring);
  }
  // あなた: 光る若葉のしるし
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, -0.5); leafShape.bezierCurveTo(0.45, -0.25, 0.42, 0.3, 0, 0.6); leafShape.bezierCurveTo(-0.42, 0.3, -0.45, -0.25, 0, -0.5);
  const emblem = new THREE.Mesh(new THREE.ExtrudeGeometry(leafShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3 }),
    new THREE.MeshStandardMaterial({ color: '#9be050', emissive: '#4caa18', emissiveIntensity: 1.1, roughness: 0.25, metalness: 0.1 }));
  emblem.geometry.center(); emblem.scale.setScalar(0.8); emblem.position.set(0, 1.95, 0); pods[ME].g.add(emblem);

  // 司会のもりぞう(CGのもりぞう: 24コマの回転スプライト)
  const mzTex = keep(new THREE.TextureLoader().load(new URL('./morizo-cg.webp', import.meta.url).href));
  mzTex.colorSpace = THREE.SRGBColorSpace; mzTex.repeat.set(1 / 24, 1); mzTex.offset.set(0, 0);
  const mz = new THREE.Sprite(new THREE.SpriteMaterial({ map: mzTex, transparent: true, color: new THREE.Color(1.3, 1.3, 1.3), depthWrite: false }));
  mz.scale.set(1.16, 1.45, 1); mz.position.set(0, 0.74, 3.3); scene.add(mz);
  let mzSpin = -1;
  const mzRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 48), new THREE.MeshBasicMaterial({ color: glow('#a8e65a', 2.4), side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
  mzRing.rotation.x = -Math.PI / 2; mzRing.position.set(0, 0.012, 3.3); scene.add(mzRing);

  // ---- 天井の光の柱(ゆっくり首をふる)
  const beamGeo = new THREE.CylinderGeometry(0.08, 1.5, 1, 40, 1, true); beamGeo.translate(0, -0.5, 0);
  const beams = [];
  function beam(col, k, from, to, sp) {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uC: { value: glow(col, k) } },
      vertexShader: 'varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = uv.y; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vY; varying vec3 vN; varying vec3 vV; uniform vec3 uC; void main(){ float e = pow(abs(dot(vN, vV)), 2.0); float a = pow(vY, 1.6) * e * 0.16; gl_FragColor = vec4(uC * a, 1.0); }'
    });
    const mesh = new THREE.Mesh(beamGeo, m); mesh.position.copy(from); scene.add(mesh);
    beams.push({ mesh, from, to, sp, ph: Math.random() * 6 });
  }
  beam('#c6ef8c', 1.2, new THREE.Vector3(-7, 12, 3), new THREE.Vector3(-1.5, 0, 1), 0.35);
  beam('#a8e65a', 1.0, new THREE.Vector3(7, 12, 3), new THREE.Vector3(1.5, 0, 1), 0.3);
  beam('#ffffff', 0.7, new THREE.Vector3(0, 13, 6), new THREE.Vector3(0, 0, 3.2), 0.2);
  beam('#b48cff', 0.8, new THREE.Vector3(-11, 11, -3), new THREE.Vector3(-4.5, 0, 2.6), 0.25);
  beam('#4fcf6b', 0.9, new THREE.Vector3(11, 11, -3), new THREE.Vector3(4.5, 0, 2.6), 0.25);
  const up = new THREE.Vector3(0, -1, 0), tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
  function aimBeams(t) {
    for (const b of beams) {
      tmpV.copy(b.to); tmpV.x += Math.sin(t * b.sp + b.ph) * 2.2; tmpV.z += Math.cos(t * b.sp * 0.8 + b.ph) * 1.4;
      tmpV2.subVectors(tmpV, b.from); const len = tmpV2.length();
      b.mesh.quaternion.setFromUnitVectors(up, tmpV2.normalize());
      b.mesh.scale.set(1, len, 1);
    }
  }

  // 天井のリング
  {
    const truss = new THREE.Mesh(new THREE.TorusGeometry(8.5, 0.09, 8, 120), new THREE.MeshStandardMaterial({ color: '#1b221a', metalness: 0.9, roughness: 0.3 }));
    truss.rotation.x = Math.PI / 2; truss.position.set(0, 11.5, 1); scene.add(truss);
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: glow('#dcf5b4', 3) }), 48);
    const m4 = new THREE.Matrix4();
    for (let k = 0; k < 48; k++) { const a = (k / 48) * Math.PI * 2; m4.makeTranslation(Math.cos(a) * 8.5, 11.35, 1 + Math.sin(a) * 8.5); bulbs.setMatrixAt(k, m4); }
    scene.add(bulbs);
  }

  // ---- 舞う若葉
  const LEAVES = small ? 40 : 70;
  const leafGeo = new THREE.ShapeGeometry(leafShape, 6); leafGeo.scale(0.22, 0.22, 0.22);
  const leafMesh = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ color: '#9be050', emissive: '#3f8f14', emissiveIntensity: 0.9, roughness: 0.5, side: THREE.DoubleSide }), LEAVES);
  scene.add(leafMesh);
  const leaves = [];
  for (let k = 0; k < LEAVES; k++) leaves.push({ x: (Math.random() - 0.5) * 26, y: Math.random() * 12, z: -7 + Math.random() * 16, r: Math.random() * 6, s: 0.6 + Math.random() * 0.8, v: 0.15 + Math.random() * 0.3, w: Math.random() * 6 });
  const dummy = new THREE.Object3D();
  function updateLeaves(dt, t) {
    for (let k = 0; k < LEAVES; k++) {
      const l = leaves[k];
      l.y -= l.v * dt; l.x += Math.sin(t * 0.6 + l.w) * 0.25 * dt; l.z += Math.cos(t * 0.4 + l.w) * 0.15 * dt;
      if (l.y < 0.1) { l.y = 11 + Math.random() * 2; l.x = (Math.random() - 0.5) * 26; }
      dummy.position.set(l.x, l.y, l.z);
      dummy.rotation.set(t * 0.7 + l.r, t * 0.5 + l.w, Math.sin(t + l.r) * 0.8);
      dummy.scale.setScalar(l.s);
      dummy.updateMatrix(); leafMesh.setMatrixAt(k, dummy.matrix);
    }
    leafMesh.instanceMatrix.needsUpdate = true;
  }

  // ---- 光のつぶ(正解・パネル・花火)
  const PMAX = small ? 700 : 1400;
  const pPos = new Float32Array(PMAX * 3), pCol = new Float32Array(PMAX * 3);
  const pVel = new Float32Array(PMAX * 3), pLife = new Float32Array(PMAX), pMax = new Float32Array(PMAX), pBase = new Float32Array(PMAX * 3);
  for (let k = 0; k < PMAX; k++) pPos[k * 3 + 1] = -99;
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const dotC = document.createElement('canvas'); dotC.width = dotC.height = 64;
  { const g = dotC.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const dotT = keep(new THREE.CanvasTexture(dotC));
  const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.16, map: dotT, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false; scene.add(pts);
  let pNext = 0;
  function burst(at, hex, n, speed, up0) {
    const c = new THREE.Color(hex).multiplyScalar(2.2);
    for (let k = 0; k < n; k++) {
      const j = pNext; pNext = (pNext + 1) % PMAX;
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), s = speed * (0.4 + Math.random() * 0.6);
      pPos[j * 3] = at.x; pPos[j * 3 + 1] = at.y; pPos[j * 3 + 2] = at.z;
      pVel[j * 3] = Math.sin(ph) * Math.cos(th) * s; pVel[j * 3 + 1] = Math.cos(ph) * s + (up0 || 0); pVel[j * 3 + 2] = Math.sin(ph) * Math.sin(th) * s;
      pLife[j] = pMax[j] = 0.8 + Math.random() * 0.9;
      const tint = Math.random() < 0.25 ? 1.6 : 1;
      pBase[j * 3] = c.r * tint; pBase[j * 3 + 1] = c.g * tint; pBase[j * 3 + 2] = c.b * tint;
    }
  }
  function updateParticles(dt) {
    for (let j = 0; j < PMAX; j++) {
      if (pLife[j] <= 0) continue;
      pLife[j] -= dt;
      if (pLife[j] <= 0) { pPos[j * 3 + 1] = -99; pCol[j * 3] = pCol[j * 3 + 1] = pCol[j * 3 + 2] = 0; continue; }
      pVel[j * 3 + 1] -= 3.2 * dt;
      const dr = Math.exp(-1.6 * dt);
      pVel[j * 3] *= dr; pVel[j * 3 + 1] *= dr; pVel[j * 3 + 2] *= dr;
      pPos[j * 3] += pVel[j * 3] * dt; pPos[j * 3 + 1] += pVel[j * 3 + 1] * dt; pPos[j * 3 + 2] += pVel[j * 3 + 2] * dt;
      const f = Math.pow(pLife[j] / pMax[j], 1.4) * (0.75 + 0.25 * Math.sin(pLife[j] * 40 + j));
      pCol[j * 3] = pBase[j * 3] * f; pCol[j * 3 + 1] = pBase[j * 3 + 1] * f; pCol[j * 3 + 2] = pBase[j * 3 + 2] * f;
    }
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
  }

  // ---- ポストエフェクト(光のにじみ)
  const rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: small ? 0 : 4 });
  const composer = new A.EffectComposer(renderer, rt);
  composer.addPass(new A.RenderPass(scene, camera));
  const bloom = new A.UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.45, 1.0);
  composer.addPass(bloom);
  composer.addPass(new A.OutputPass());

  // ---- カメラワーク(ショットを切り替えると、なめらかに次の構図へ動く)
  const cam = { pos: new THREE.Vector3(-9, 11, 18), look: new THREE.Vector3(0, BY, 0), fov: 40, shift: 0 };
  let shotFn = null, shotFrom = null, shotT = 0, shotDur = 1, shotArc = 0;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  function shot(fn, dur, arc) {
    shotFrom = { pos: cam.pos.clone(), look: cam.look.clone(), fov: cam.fov, shift: cam.shift };
    shotFn = fn; shotT = 0; shotDur = reduce ? 0 : dur; shotArc = arc || 0;
  }
  function narrow() { return W / H < 1.05; }
  function fit(fw, fh, fov) { const t = Math.tan((fov * Math.PI) / 360); return Math.max(fh / t, fw / (t * (W / H))); }
  const S = {
    crane: () => (t, st) => { const a = -0.75 + Math.min(st, 7) * 0.08; const D = fit(narrow() ? 3.4 : 6, 4.6, 40) * 1.08; return { pos: V(Math.sin(a) * D, BY + 4.5 - Math.min(st, 7) * 0.25, Math.cos(a) * D), look: V(0, BY - 0.2, 0), fov: 40, shift: 0 }; },
    wide: (side) => (t) => {
      const nr = narrow(), a = reduce ? side * 0.16 : side * 0.24 + 0.05 * Math.sin(t * 0.33);
      const D = fit(nr ? 3.5 : 7.4, nr ? 6.6 : 6.0, 38);
      return { pos: V(Math.sin(a) * D, BY + 1.1 + 0.25 * Math.sin(t * 0.21), Math.cos(a) * D), look: V(0, BY, 0), fov: 38, shift: nr ? 0.19 : 0.14 };
    },
    low: (side) => (t, st) => {
      const nr = narrow(), a = side * 0.5 - side * Math.min(st, 4) * 0.05;
      const D = fit(nr ? 3.6 : 7, 5.2, 34);
      return { pos: V(Math.sin(a) * D, 0.8, Math.cos(a) * D), look: V(0, BY + 0.6, 0), fov: 34, shift: 0 };
    },
    front: () => (t) => { const nr = narrow(), D = fit(nr ? 3.4 : 4.6, nr ? 3.3 : 3.95, 36); return { pos: V(0.15 * Math.sin(t * 0.3), BY + 0.25, D), look: V(0, BY, 0), fov: 36, shift: nr ? 0.08 : -0.07 }; },
    podium: (who) => (t, st) => {
      const p = pods[who].g.position, sx = Math.sign(p.x); st = Math.min(st, 4);
      return { pos: V(p.x - sx * 2.6 + sx * st * 0.15, 2.6, p.z + 5.6 - st * 0.25), look: V(p.x - sx * 0.3, 1.5, p.z), fov: narrow() ? 44 : 32, shift: narrow() ? 0.12 : 0.08 };
    },
    panel: (i) => (t, st) => {
      const w = panelWorld(i), sx = w.x >= 0 ? 1 : -1; st = Math.min(st, 4);
      return { pos: V(w.x + sx * 1.6 - sx * st * 0.2, w.y + 0.6, w.z + 5.4 - st * 0.3), look: w, fov: narrow() ? 44 : 34, shift: 0 };
    },
    orbit: () => (t) => {
      const a = Math.sin(t * 0.32) * 0.75, D = fit(narrow() ? 3.8 : 7.2, 5.6, 40);
      return { pos: V(Math.sin(a) * D, BY + 1.6 + Math.sin(t * 0.5) * 0.9, Math.cos(a) * D), look: V(0, BY - 0.4, 0), fov: 40, shift: 0 };
    }
  };
  function applyCamera(dt) {
    if (!shotFn) return;
    shotT += dt;
    const k = shotDur > 0 ? ease(Math.min(1, shotT / shotDur)) : 1;
    const s = shotFn(T, shotT);
    cam.pos.lerpVectors(shotFrom.pos, s.pos, k);
    if (shotArc && k < 1) cam.pos.y += Math.sin(k * Math.PI) * shotArc;
    cam.look.lerpVectors(shotFrom.look, s.look, k);
    cam.fov = shotFrom.fov + (s.fov - shotFrom.fov) * k;
    cam.shift = shotFrom.shift + (s.shift - shotFrom.shift) * k;
    camera.position.copy(cam.pos); camera.lookAt(cam.look);
    camera.fov = cam.fov;
    camera.setViewOffset(W, H, 0, cam.shift * H, W, H);
  }

  // ---- 効果音(ほかのあそびと同じ「消音」設定を使う)
  let muted = store('morizo-mute') === '1', audio = null;
  const SFX = {
    round: [[660, 660, 0.08, 'triangle', 0.05], [990, 990, 0.16, 'triangle', 0.05, 0.09]],
    buzz: [[988, 988, 0.16, 'square', 0.045]],
    buzz2: [[392, 392, 0.22, 'sawtooth', 0.04]],
    ok: [[784, 784, 0.1, 'triangle', 0.07], [1046, 1046, 0.1, 'triangle', 0.07, 0.1], [1568, 1568, 0.22, 'triangle', 0.07, 0.2]],
    ng: [[220, 150, 0.34, 'sawtooth', 0.055]],
    place: [[520, 1040, 0.12, 'square', 0.035]],
    flip: [[700, 980, 0.07, 'triangle', 0.05]],
    tick: [[1250, 1250, 0.03, 'square', 0.018]],
    pickhint: [[880, 1320, 0.08, 'sine', 0.04]],
    win: [[523, 523, 0.12, 'triangle', 0.07], [659, 659, 0.12, 'triangle', 0.07, 0.12], [784, 784, 0.12, 'triangle', 0.07, 0.24], [1046, 1046, 0.4, 'triangle', 0.07, 0.36]],
    lose: [[392, 392, 0.2, 'triangle', 0.06], [330, 330, 0.2, 'triangle', 0.06, 0.2], [262, 262, 0.45, 'triangle', 0.06, 0.4]]
  };
  function sfx(name, pitch) {
    if (muted) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const now = audio.currentTime, k = pitch || 1;
      SFX[name].forEach((n) => {
        const o = audio.createOscillator(), g = audio.createGain(), t0 = now + (n[5] || 0);
        o.type = n[3]; o.frequency.setValueAtTime(n[0] * k, t0); o.frequency.exponentialRampToValueAtTime(n[1] * k, t0 + n[2]);
        g.gain.setValueAtTime(n[4], t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + n[2]);
        o.connect(g); g.connect(audio.destination); o.start(t0); o.stop(t0 + n[2] + 0.02);
      });
    } catch (e) { /* 音が出せなくても遊べる */ }
  }
  function soundIcon() { elSnd.textContent = muted ? '🔇' : '🔊'; elSnd.setAttribute('aria-label', muted ? '効果音をオンにする' : '効果音をオフにする'); }
  soundIcon();

  // ---- ゲームの進行
  let dead = false, phase = 'intro', Qs = [], ri = 0, rights = 0, ask = null, pickRes = null, nextRes = null, celebrate = 0, celebT = 0;
  const cells = new Array(N * N).fill(0);
  const waits = [];
  function wait(s) { return new Promise((res, rej) => { if (dead) rej(STOP); else waits.push({ t: reduce ? Math.min(s, 0.25) : s, res, rej }); }); }
  function count(who) { return cells.filter((c) => c === who).length; }
  function scores() {
    for (const w of [ME, AI]) { const n = count(w); elS[w].textContent = n; pods[w].np.draw(n); }
  }
  let bannerTimer = 0;
  function banner(big, sub, cls) {
    clearTimeout(bannerTimer);
    elBanner.className = 'q3-banner on ' + (cls || '');
    elBanner.innerHTML = '<b>' + esc(big) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '');
    bannerTimer = setTimeout(() => { elBanner.className = 'q3-banner'; }, 1500);
  }
  function msg(text) { if (text) { elMsg.textContent = text; elMsg.hidden = false; } else elMsg.hidden = true; }
  function lamp(who, on) { pods[who].flash = on ? 1 : 0; }

  function intro() {
    phase = 'intro';
    const best = +store('morizo-panel-best') || 0;
    elOver.innerHTML = '<div class="q3-panel"><p class="q3-kicker">3D PANEL BATTLE</p><h2>もりぞう陣取りクイズ</h2>' +
      '<ul class="q3-rules"><li>森一真のあゆみから全' + ROUNDS + '問。<b>4択に正解</b>すると、5×5のパネルを1枚とれる</li>' +
      '<li>相手のパネルを自分の色で<b>はさむ</b>と、自分の色にひっくり返る</li>' +
      '<li><b>AIライバル</b>も答えてくる。先に正解しよう!</li></ul>' +
      (best ? '<p class="q3-best">ベスト: ' + best + ' 枚</p>' : '') +
      '<div class="q3-btns"><button type="button" class="q3-go" data-q3="start">▶ スタート</button>' +
      '<button type="button" class="q3-sub" data-q3="classic">ふつうのクイズにする</button></div></div>';
    elOver.hidden = false;
    shot(S.crane(), 0.01);
    const sb = elOver.querySelector('[data-q3="start"]');
    try { sb.focus({ preventScroll: true }); } catch (e) { /* フォーカスできなくても遊べる */ }
  }

  async function run() {
    if (phase !== 'intro' && phase !== 'end') return;
    phase = 'start';
    elOver.hidden = true; elOver.innerHTML = '';
    Qs = api.make(ROUNDS); ri = 0; rights = 0;
    // 盤をまっさらに戻す
    let any = false;
    for (let i = 0; i < N * N; i++) if (cells[i]) { cells[i] = 0; setOwner(i, 0, true); any = true; }
    scores();
    if (any) await wait(0.7);
    try {
      for (ri = 0; ri < Qs.length; ri++) await round(ri);
      await finale();
    } catch (e) { if (e !== STOP) throw e; }
  }

  async function round(i) {
    const q = Qs[i];
    phase = 'q';
    lamp(ME, false); lamp(AI, false);
    elRound.textContent = 'Q' + (i + 1) + ' / ' + Qs.length;
    elCard.hidden = true; msg('');
    const side = i % 2 ? 1 : -1;
    shot(S.low(side), 1.3, 0.6);
    sfx('round');
    banner('QUESTION ' + (i + 1), i === Qs.length - 1 ? 'ラスト問題!' : (i === Qs.length - 3 ? 'のこり3問' : ''));
    await wait(1.25);
    shot(S.wide(-side), 1.4);
    const who = await askQuestion(q, i);
    let idx = null, flips = 0;
    if (who === ME) {
      rights++;
      banner('正解!', 'パネルを1枚えらぼう', 'ok');
      mzSpin = 0;
      burst(V(mz.position.x, 1.4, mz.position.z), HEX[ME], 90, 4.5, 2);
      await wait(1.0);
      idx = await playerPick();
    } else if (who === AI) {
      banner('AIライバルが正解', 'パネルをとられる…', 'ai');
      await wait(0.9);
      idx = await aiPick();
    } else {
      banner('だれも取れず', '', 'none');
      await wait(0.6);
    }
    if (idx != null) flips = await place(idx, who);
    await showResult(q, who, idx, flips);
  }

  // 問題を出して、だれが正解したかを返す(0: だれも / 1: あなた / 2: AI)
  function askQuestion(q, i) {
    return new Promise((resolve) => {
      const two = q.opts.length === 2;
      ask = {
        q, t: 0, resolve, busy: false, me: 'wait', ai: 'wait', lastTick: 99,
        buzz: Math.max(2.8, 4 + Math.random() * 6.5 - i * 0.15),
        acc: two ? 0.62 : 0.55
      };
      elCard.innerHTML = '<div class="q3-timer"><i></i></div><p class="q3-q">' + esc(q.text) + '</p>' +
        '<div class="q3-opts' + (two ? ' two' : '') + '">' + q.opts.map((o, k) => '<button type="button" class="q3-opt" data-a="' + k + '"><span>' + (k + 1) + '</span>' + esc(o) + '</button>').join('') + '</div>' +
        '<p class="q3-status" aria-live="polite"></p>';
      elCard.hidden = false; elCard.classList.remove('res');
      void elCard.offsetWidth; elCard.classList.add('in');
    });
  }
  function optBtn(k) { return elCard.querySelector('[data-a="' + k + '"]'); }
  function status(t) { const s = elCard.querySelector('.q3-status'); if (s) s.textContent = t; }
  function finishAsk(who) {
    const a = ask; if (!a) return;
    const b = optBtn(a.q.ans); if (b) b.classList.add('right');
    elCard.querySelectorAll('.q3-opt').forEach((x) => { x.disabled = true; });
    ask = null;
    setTimeout(() => a.resolve(who), reduce ? 200 : 1100);
  }
  async function myAnswer(k) {
    const a = ask;
    if (!a || a.busy || a.me !== 'wait') return;
    lamp(ME, true); sfx('buzz');
    if (k === a.q.ans) {
      a.me = 'ok'; a.busy = true;
      sfx('ok');
      finishAsk(ME);
      return;
    }
    a.me = 'ng';
    const b = optBtn(k); if (b) b.classList.add('wrong');
    elCard.querySelectorAll('.q3-opt').forEach((x) => { x.disabled = true; });
    sfx('ng'); status('❌ ざんねん… あなたは この問題はもう答えられない');
    if (a.ai === 'wait') { a.busy = true; try { await wait(0.9); await aiAnswer(0.18); } catch (e) { /* やめた */ } }
    else finishAsk(NONE);
  }
  async function aiAnswer(bonus) {
    const a = ask; if (!a) return;
    a.busy = true; a.ai = 'buzz';
    lamp(AI, true); sfx('buzz2');
    status('🤖 AIライバルが答えます…');
    shot(S.podium(AI), 0.5);
    await wait(1.25);
    const ok = Math.random() < a.acc + (bonus || 0);
    if (ok) {
      a.ai = 'ok'; status('🤖 AIライバル: 正解');
      shot(S.wide(1), 1.0);
      finishAsk(AI);
      return;
    }
    a.ai = 'ng';
    const wrongs = a.q.opts.map((_, k) => k).filter((k) => k !== a.q.ans && !(optBtn(k) && optBtn(k).classList.contains('wrong')));
    const wk = wrongs[Math.floor(Math.random() * wrongs.length)];
    const b = optBtn(wk); if (b) { b.classList.add('ai-wrong'); b.disabled = true; }
    sfx('ng'); status('🤖 AIライバル: まちがい!');
    await wait(0.9);
    lamp(AI, false);
    shot(S.wide(-1), 0.9);
    if (a.me === 'wait' && a.t < Q_TIME) { a.busy = false; status(a.me === 'wait' ? 'いまがチャンス! あなたが答えよう' : ''); }
    else finishAsk(NONE);
  }
  function updateAsk(dt) {
    const a = ask; if (!a) return;
    const bar = elCard.querySelector('.q3-timer i');
    if (!a.busy) {
      a.t += dt;
      const left = Math.max(0, Q_TIME - a.t);
      if (bar) { bar.style.width = (left / Q_TIME * 100) + '%'; bar.classList.toggle('low', left < 4); }
      const sec = Math.ceil(left);
      if (left < 3.5 && sec !== a.lastTick) { a.lastTick = sec; sfx('tick'); }
      if (a.ai === 'wait' && a.me === 'wait' && a.t >= a.buzz) { aiAnswer(0).catch(() => {}); return; }
      if (left <= 0) {
        a.me = a.me === 'wait' ? 'to' : a.me;
        status('⏰ 時間切れ');
        if (a.ai === 'wait') aiAnswer(0.1).catch(() => {});
        else finishAsk(NONE);
      }
    }
  }

  // あなたがパネルをえらぶ
  let valid = [];
  function playerPick() {
    phase = 'pick';
    elCard.hidden = true;
    valid = validMoves(cells, ME);
    valid.forEach((i) => { panels[i].hi = 1; panels[i].hiCol = hiMe; });
    msg(coarse ? '光っているパネルをタップしてね' : '光っているパネルをクリックしてね(番号のボタンでもOK)');
    shot(S.front(), 1.0);
    elMini.innerHTML = panels.map((p) => '<button type="button" data-p="' + p.i + '" class="o' + cells[p.i] + '"' + (valid.includes(p.i) ? '' : ' disabled') + ' aria-label="' + (p.i + 1) + '番">' + (p.i + 1) + '</button>').join('');
    elMini.hidden = false;
    sfx('pickhint');
    return new Promise((res) => { pickRes = res; });
  }
  function choose(i) {
    if (phase !== 'pick' || !pickRes || !valid.includes(i)) return;
    const r = pickRes; pickRes = null;
    panels.forEach((p) => { p.hi = 0; p.hover = 0; });
    elMini.hidden = true; msg('');
    phase = 'anim';
    r(i);
  }
  async function aiPick() {
    phase = 'anim';
    elCard.hidden = true;
    shot(S.front(), 0.9);
    const vm = validMoves(cells, AI);
    const choice = aiChoose(cells);
    await wait(0.7);
    // 迷っているように、いくつかのパネルを光らせてから決める
    const tries = vm.filter((v) => v !== choice).sort(() => Math.random() - 0.5).slice(0, 3);
    for (const t of tries) { panels[t].hi = 1; panels[t].hiCol = hiAi; sfx('tick'); await wait(0.32); panels[t].hi = 0; }
    panels[choice].hi = 1; panels[choice].hiCol = hiAi; sfx('pickhint', 0.8);
    await wait(0.45); panels[choice].hi = 0;
    return choice;
  }
  async function place(i, who) {
    phase = 'anim';
    const fl = flipsFor(cells, i, who);
    shot(S.panel(i), 0.75);
    await wait(0.7);
    cells[i] = who; setOwner(i, who, true); panels[i].pop = 1; sfx('place');
    burst(panelWorld(i).add(V(0, 0, 0.3)), HEX[who], 70, 3.2, 0.5);
    scores();
    await wait(0.75);
    if (fl.length) {
      shot(S.front(), 0.9);
      await wait(0.45);
      const c = panelWorld(i);
      fl.sort((a, b) => panelWorld(a).distanceTo(c) - panelWorld(b).distanceTo(c));
      for (let k = 0; k < fl.length; k++) {
        const j = fl[k];
        cells[j] = who; setOwner(j, who, true); panels[j].pop = 1;
        sfx('flip', 1 + k * 0.09);
        burst(panelWorld(j).add(V(0, 0, 0.3)), HEX[who], 26, 2.2, 0.3);
        scores();
        await wait(0.2);
      }
      await wait(0.5);
    }
    return fl.length;
  }
  function showResult(q, who, idx, flips) {
    phase = 'res';
    const it = q.it;
    const head = who === ME ? '⭕ 正解! ' + (idx + 1) + '番をゲット' + (flips ? '(' + flips + '枚ひっくり返した!)' : '')
      : who === AI ? '🤖 AIライバルが ' + (idx + 1) + '番をとった' + (flips ? '(' + flips + '枚ひっくり返された)' : '')
        : '😶 だれもパネルをとれなかった';
    const note = q.pair ? q.pair.map((o) => esc(o.e + ' ' + o.d + ' ' + o.t)).join('<br>') : esc(it.d) + ' ／ ' + esc(it.x);
    const last = ri + 1 >= Qs.length;
    elCard.innerHTML = '<p class="q3-head ' + (who === ME ? 'ok' : who === AI ? 'ai' : '') + '">' + esc(head) + '</p>' +
      '<p class="q3-ans">こたえ: ' + esc(q.opts[q.ans]) + '</p><p class="q3-note">' + note + '</p>' +
      '<div class="q3-row">' + api.more(it) + '<button type="button" class="q3-go q3-next" data-q3="next">' + (last ? '結果を見る ▶' : '次の問題 ▶') + '</button></div>';
    elCard.hidden = false; elCard.classList.add('res');
    shot(S.wide(ri % 2 ? -1 : 1), 1.2);
    const nb = elCard.querySelector('.q3-next');
    try { nb.focus({ preventScroll: true }); } catch (e) { /* フォーカスできなくても進める */ }
    return new Promise((res) => { nextRes = res; });
  }
  async function finale() {
    phase = 'end';
    elCard.hidden = true; msg('');
    lamp(ME, false); lamp(AI, false);
    const me = count(ME), ai = count(AI);
    const win = me > ai, draw = me === ai;
    banner('FINISH!', 'あなた ' + me + ' 枚 ・ AIライバル ' + ai + ' 枚', win ? 'ok' : (draw ? '' : 'ai'));
    shot(S.orbit(), 2.2, 1.5);
    await wait(1.8);
    sfx(win || draw ? 'win' : 'lose');
    if (win) { celebrate = 1; mzSpin = 0; }
    const best = +store('morizo-panel-best') || 0, isBest = me > best;
    if (isBest) store('morizo-panel-best', me);
    api.track && api.track('quiz3d_finish', { panels: me, rival: ai, correct: rights });
    const title = win ? (me >= 13 ? '🏆 パネル王' : '🎉 勝利!') : draw ? '🤝 引き分け' : '🌱 あと一歩!';
    elOver.innerHTML = '<div class="q3-panel res"><p class="q3-kicker">RESULT</p><h2>' + title + '</h2>' +
      '<div class="q3-vs"><span class="me"><small>あなた</small><b>' + me + '</b></span><em>vs</em><span class="ai"><small>AIライバル</small><b>' + ai + '</b></span></div>' +
      '<p class="q3-sub2">' + Qs.length + '問中 ' + rights + '問 正解</p>' +
      (isBest ? '<p class="q3-best">ベスト記録を更新!</p>' : (best ? '<p class="q3-best">ベスト: ' + best + ' 枚</p>' : '')) +
      '<div class="q3-btns"><button type="button" class="q3-go" data-q3="start">もう一度</button>' +
      '<button type="button" class="q3-sub" data-q3="classic">ふつうのクイズ</button><button type="button" class="q3-sub" data-q3="memory">🃏 思い出カード</button></div></div>';
    elOver.hidden = false;
    const sb = elOver.querySelector('[data-q3="start"]');
    try { sb.focus({ preventScroll: true }); } catch (e) { /* フォーカスできなくても遊べる */ }
  }

  // ---- 操作
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function hit(e) {
    const r = cv.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(pick, false)[0];
    return h ? h.object.userData.i : -1;
  }
  function onMove(e) {
    if (phase !== 'pick') return;
    const i = hit(e);
    panels.forEach((p) => { p.hover = p.i === i && valid.includes(i) ? 1 : 0; });
    cv.style.cursor = i >= 0 && valid.includes(i) ? 'pointer' : '';
  }
  function onDown(e) {
    if (phase !== 'pick') return;
    const i = hit(e);
    if (i >= 0) choose(i);
  }
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerdown', onDown);
  function onClick(e) {
    const t = e.target.closest && e.target.closest('button, a');
    if (!t || !root.contains(t)) return;
    if (t.dataset.a != null) { myAnswer(+t.dataset.a); return; }
    if (t.dataset.p != null) { choose(+t.dataset.p); return; }
    const v = t.dataset.q3;
    if (v === 'start') { celebrate = 0; run(); }
    else if (v === 'next' && nextRes) { const r = nextRes; nextRes = null; elCard.hidden = true; r(); }
    else if (v === 'classic' || v === 'memory') api.onExit(v);
    else if (t.classList.contains('q3-x')) api.onExit('intro');
    else if (t.classList.contains('q3-snd')) { muted = !muted; store('morizo-mute', muted ? '1' : '0'); soundIcon(); if (!muted) sfx('flip'); }
  }
  root.addEventListener('click', onClick);
  function onKey(e) {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const r = root.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
    if (ask && /^[1-4]$/.test(e.key)) { const k = +e.key - 1; if (k < ask.q.opts.length) { e.preventDefault(); myAnswer(k); } }
  }
  document.addEventListener('keydown', onKey);

  // ---- 大きさ
  function size() {
    const r = stage.getBoundingClientRect();
    W = Math.max(2, Math.round(r.width)); H = Math.max(2, Math.round(r.height));
    renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
    composer.setPixelRatio(pr); composer.setSize(W, H);
    camera.aspect = W / H; camera.updateProjectionMatrix();
  }
  const ro = 'ResizeObserver' in window ? new ResizeObserver(size) : null;
  if (ro) ro.observe(stage); else addEventListener('resize', size);
  size();

  // ---- 毎フレーム
  let raf = 0, last = 0, visible = true, frames = 0, slow = 0;
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible) loop(); }) : null;
  if (io) io.observe(stage);
  function onVis() { if (!document.hidden) loop(); }
  document.addEventListener('visibilitychange', onVis);

  function update(dt) {
    T += dt;
    for (let k = waits.length - 1; k >= 0; k--) { waits[k].t -= dt; if (waits[k].t <= 0) { const w = waits.splice(k, 1)[0]; w.res(); } }
    updateAsk(dt);
    // パネルのめくり・光
    const pulse = 0.5 + 0.5 * Math.sin(T * 7);
    for (const p of panels) {
      if (p.anim) {
        const k = Math.min(1, (T - p.anim.t0) / p.anim.dur);
        const e = k < 1 ? 1 - Math.pow(1 - k, 3) * (1 - 2.2 * k * (1 - k)) : 1;
        p.piv.rotation.y = p.anim.from + (p.anim.to - p.anim.from) * Math.min(1.06, e);
        p.piv.position.z = 0.07 + Math.sin(k * Math.PI) * 0.45;
        if (k >= 1) { p.piv.rotation.y = p.anim.to % (Math.PI * 2); p.piv.position.z = 0.07; p.anim = null; }
      } else {
        const tz = 0.07 + (p.hi ? 0.1 + 0.06 * pulse : 0) + p.hover * 0.16;
        p.piv.position.z += (tz - p.piv.position.z) * Math.min(1, dt * 12);
      }
      const m = p.mats[p.face];
      if (p.hi > 0) {
        const k = p.hover ? 1 : 0.35 + 0.5 * pulse, hc = p.hiCol || hiMe;
        m.color.copy(colC[p.owner]).lerp(hc, k * 0.85);
        m.emissive.copy(emiCol[p.owner]).lerp(hc, k * 0.6); m.emissiveIntensity = 0.55 + k * 0.5;
      } else if (p.pop > 0) {
        p.pop = Math.max(0, p.pop - dt * 1.6);
        m.color.copy(colC[p.owner]);
        tmpC.copy(emiCol[p.owner]).lerp(p.owner === AI ? hiAi : hiMe, p.pop);
        m.emissive.copy(tmpC); m.emissiveIntensity = (p.owner ? 0.62 : 1) + p.pop * 1.2;
      } else {
        m.color.copy(colC[p.owner]);
        m.emissive.copy(emiCol[p.owner]); m.emissiveIntensity = p.owner ? 0.62 : 1;
      }
    }
    // 解答台のランプ
    for (const w of [ME, AI]) {
      const pd = pods[w];
      const on = pd.flash ? (0.6 + 0.4 * Math.sin(T * 18)) : 0;
      pd.lampMat.emissiveIntensity = 0.25 + on * 1.6;
      pd.light.intensity = on * 2.5;
    }
    bot.position.y = 1.95 + Math.sin(T * 1.6) * 0.07; bot.rotation.y = Math.sin(T * 0.7) * 0.35 + 0.25;
    eyeMat.color.copy(glow('#b48cff', pods[AI].flash ? 3 + 1.5 * Math.sin(T * 20) : 2.4));
    emblem.rotation.y = T * 0.9; emblem.position.y = 1.95 + Math.sin(T * 1.3) * 0.06;
    // もりぞう(正解でくるっと一回転)
    if (mzSpin >= 0) { mzSpin += dt * 30; if (mzSpin >= 24) mzSpin = -1; }
    const f = mzSpin >= 0 ? Math.floor(mzSpin) % 24 : 0;
    mzTex.offset.x = f / 24;
    mz.position.y = 0.74 + Math.abs(Math.sin(T * 2.2)) * (mzSpin >= 0 ? 0.25 : 0.04);
    mzRing.material.opacity = 0.6 + 0.3 * Math.sin(T * 3);
    // 花火
    if (celebrate) {
      celebT -= dt;
      if (celebT <= 0) { celebT = 0.32 + Math.random() * 0.3; burst(V((Math.random() - 0.5) * 9, BY + 1 + Math.random() * 4, -1 + Math.random() * 3), Math.random() < 0.7 ? HEX[ME] : '#ffe08a', small ? 80 : 130, 4.2, 0.6); }
    }
    floorMat.uniforms.uT.value = T; wallMat.uniforms.uT.value = T;
    aimBeams(T);
    updateLeaves(dt, T);
    updateParticles(dt);
    applyCamera(dt);
  }
  function frame(ts) {
    raf = 0;
    if (dead || !visible || document.hidden) { last = 0; return; }
    const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016;
    if (last) {
      frames++; if ((ts - last) > 40) slow++;
      if (frames >= 90) { if (slow > 45 && pr > 0.75) { pr = Math.max(0.75, pr * 0.75); size(); } frames = 0; slow = 0; }
    }
    last = ts;
    update(dt);
    composer.render();
    raf = requestAnimationFrame(frame);
  }
  function loop() { if (!raf && !dead) { last = 0; raf = requestAnimationFrame(frame); } }

  scores();
  intro();
  update(0.016);
  composer.render();
  loop();

  if (test) {
    window.__q3 = {
      st: () => ({ phase, ri, cells: cells.slice(), ask: ask ? { me: ask.me, ai: ask.ai, t: ask.t, buzz: ask.buzz } : null, valid: valid.slice() }),
      right: () => { if (ask) { ask.buzz = 99; myAnswer(ask.q.ans); } },
      wrong: () => { if (ask) { ask.buzz = 99; myAnswer((ask.q.ans + 1) % ask.q.opts.length); } },
      noAi: () => { if (ask) ask.buzz = 99; },
      aiNow: () => { if (ask) ask.buzz = 0; },
      aiWin: () => { if (ask) { ask.buzz = 0; ask.acc = 1; } },
      pick: (i) => choose(i == null ? valid[0] : i),
      next: () => { if (nextRes) { const r = nextRes; nextRes = null; elCard.hidden = true; r(); } },
      shot: (n, a) => shot(S[n](a), 0.01),
      skip: (s) => { for (const w of waits) w.t = Math.min(w.t, s || 0); }
    };
  }

  function destroy() {
    if (dead) return;
    dead = true;
    cancelAnimationFrame(raf);
    clearTimeout(bannerTimer);
    for (const w of waits.splice(0)) w.rej(STOP);
    cv.removeEventListener('pointermove', onMove); cv.removeEventListener('pointerdown', onDown);
    root.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVis);
    if (ro) ro.disconnect(); else removeEventListener('resize', size);
    if (io) io.disconnect();
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      ms.forEach((m) => { m.dispose && m.dispose(); });
    });
    if (mirror.dispose) mirror.dispose(); else if (mirror.getRenderTarget) mirror.getRenderTarget().dispose();
    disposables.forEach((d) => d.dispose && d.dispose());
    rt.dispose(); composer.dispose && composer.dispose();
    try { audio && audio.close(); } catch (e) { /* もう閉じている */ }
    renderer.dispose();
    try { renderer.forceContextLoss(); } catch (e) { /* もう失われている */ }
    if (window.__q3) delete window.__q3;
    root.innerHTML = '';
  }
  function pause() { /* タブを切り替えたら呼ぶ側で destroy する */ }
  return { destroy, pause };
}
