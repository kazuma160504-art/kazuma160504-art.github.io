// もりぞうクエスト 3D版・CGハイグラフィック版(Three.js)
//   3D版 : 奥へ走る3Dラン。左右のレーン移動とジャンプ(軽い描画で、スマホでも動く)
//   CG版 : いつもの横スクロールを、光と影・反射・光のにじみ(ブルーム)つきの3DCGで
// 思い出アイテム・ステージ・ルールは 2D版(assets/game.js)と同じデータを使う。
import * as THREE from './vendor/three/three.module.min.js';

const STAGES = window.MORIZO_STAGES || [];
const GOAL = window.MORIZO_GOAL || { e: '🎤', d: '2026.10', t: '第85回 日本公衆衛生学会総会(東京)', x: '' };
const TOTAL = STAGES.reduce((n, s) => n + s.items.length, 0);

// 2D版の 1px = 1/40 ユニット。動きの数字は2D版と同じにして、遊び心地をそろえる
const U = 1 / 40;
const GRAV = 2300, JUMP1 = 780, JUMP2 = 700, MAXH = 5, COYOTE = 0.09, BUFFER = 0.13;
const DASH_TIME = 4, DASH_SPEED = 1.45, LANE = 96;
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const TEXT_FONT = '"Zen Kaku Gothic New","Noto Sans JP",sans-serif';
const BCOL = ['#e74c3c', '#f39c12', '#3c9a3f', '#2f7fc1', '#9b59b6', '#f06292'];

const VERS = {
  '3d': { key: '3d', lanes: true, hq: false, label: '3D', kicker: '3D版 ・ 奥へ走るもりぞうラン', best: 'morizo-best-score-3d',
    hint: '左右スワイプ / ← → でレーン移動、タップ / スペースでジャンプ', ratio: [1.25, 1.9] },
  'cg': { key: 'cg', lanes: false, hq: true, label: 'CG', kicker: 'CGハイグラフィック版', best: 'morizo-best-score-cg',
    hint: 'タップ / スペースでジャンプ(空中でもう1回)', ratio: [1.55, 2.15] }
};

// CG版の時間帯(年ごとに 朝 → 昼 → 雪 → 午後 → 夕焼け と進む)
const LOOK = [
  { el: 6, az: 208, turb: 3, ray: 1.5, mie: 0.0025, g: 0.9, exp: 0.62, key: '#ffe0b8', keyI: 2.6, rim: '#ffb36b', rimI: 2.4, hs: '#bcd4f0', hg: '#4f6f3a', hI: 0.6, fog: '#cfd6dc', fd: 0.005, win: 0, fly: 0.3 },
  { el: 40, az: 160, turb: 2.2, ray: 0.9, mie: 0.003, g: 0.8, exp: 0.58, key: '#fff6e8', keyI: 2.9, rim: '#ffffff', rimI: 0.8, hs: '#cfe3ff', hg: '#5a7f40', hI: 0.7, fog: '#bcd3ea', fd: 0.004, win: 0, fly: 0.15 },
  { el: 14, az: 170, turb: 6, ray: 2.2, mie: 0.006, g: 0.78, exp: 0.5, key: '#e8eeff', keyI: 2.2, rim: '#d6e4ff', rimI: 0.8, hs: '#dfe7f2', hg: '#9eaabb', hI: 0.75, fog: '#c3cedb', fd: 0.004, win: 0.5, fly: 0, snow: true },
  { el: 14, az: 150, turb: 4.5, ray: 1.5, mie: 0.006, g: 0.86, exp: 0.6, key: '#ffd7a3', keyI: 2.7, rim: '#ffa255', rimI: 2.6, hs: '#d2ddf5', hg: '#62803a', hI: 0.6, fog: '#e2d6c0', fd: 0.005, win: 0.3, fly: 0.4 },
  { el: 3, az: 190, turb: 7, ray: 2.6, mie: 0.006, g: 0.92, exp: 0.72, key: '#ffb47e', keyI: 2.3, rim: '#ff7a3c', rimI: 3.4, hs: '#a99ad8', hg: '#4f4a32', hI: 0.55, fog: '#d8a08a', fd: 0.007, win: 2.2, fly: 1 }
];

const POOLS = [
  ['single', 'single', 'platform', 'wave'],
  ['single', 'double', 'platform', 'wave', 'tall'],
  ['single', 'double', 'platform', 'stairs', 'bee', 'wave'],
  ['double', 'platform', 'stairs', 'bee', 'roller', 'tall', 'wave'],
  ['double', 'stairs', 'bee', 'roller', 'tall', 'platform', 'bee']
];
const POOLS3 = [
  ['single', 'double', 'platform', 'wave'],
  ['single', 'double', 'platform', 'wave', 'tall'],
  ['single', 'double', 'wall', 'platform', 'stairs', 'bee', 'wave'],
  ['double', 'wall', 'platform', 'stairs', 'bee', 'roller', 'tall', 'wave'],
  ['double', 'wall', 'stairs', 'bee', 'roller', 'tall', 'platform', 'bee']
];

const FX_SHADER = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.34 }, uGrain: { value: 0.03 }, uCA: { value: 0.0016 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: [
    'uniform sampler2D tDiffuse; uniform float uTime, uVig, uGrain, uCA; varying vec2 vUv;',
    'float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
    'void main(){',
    '  vec2 c = vUv - 0.5; float d = dot(c, c); vec2 off = c * uCA * (1.0 + d * 4.0);',
    '  vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);',
    '  col *= 1.0 - uVig * smoothstep(0.06, 0.55, d);',
    '  col += (h(vUv * 911.0 + fract(uTime)) - 0.5) * uGrain;',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'].join('\n')
};

async function loadAddons() {
  const base = './vendor/three/addons/';
  const [ec, rp, ub, op, sp, sky] = await Promise.all([
    import(base + 'postprocessing/EffectComposer.js'), import(base + 'postprocessing/RenderPass.js'),
    import(base + 'postprocessing/UnrealBloomPass.js'), import(base + 'postprocessing/OutputPass.js'),
    import(base + 'postprocessing/ShaderPass.js'), import(base + 'objects/Sky.js')
  ]);
  return { EffectComposer: ec.EffectComposer, RenderPass: rp.RenderPass, UnrealBloomPass: ub.UnrealBloomPass,
    OutputPass: op.OutputPass, ShaderPass: sp.ShaderPass, Sky: sky.Sky };
}

export function supported() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

export async function mount(root, ver) {
  const V = VERS[ver] || VERS['3d'];
  const A = V.hq ? await loadAddons() : null;
  if (document.fonts && document.fonts.ready) {
    try { await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]); } catch (e) { /* 読み込めなくても続ける */ }
  }
  return createGame(root, V, A);
}

function createGame(root, V, A) {
  const lanes = V.lanes, hq = V.hq;
  const small = matchMedia('(max-width: 820px)').matches || matchMedia('(pointer: coarse)').matches;
  const BRIGHT = 1.35;
  const ownTex = new Set();          // 作ったテクスチャ(最後にまとめて片づける)
  const stageTex = [];               // ステージごとに作り直すテクスチャ
  const stageMats = [];

  // ---------------------------------------------------------------- 画面(DOM)
  root.innerHTML = '';
  root.classList.add('g3', 'g3-' + V.key, 'idle');
  root.classList.remove('running');
  const cv = document.createElement('canvas');
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', 'もりぞうクエスト ' + V.label + '版のゲーム画面');
  root.appendChild(cv);
  const fxLayer = div('g3-fx'); root.appendChild(fxLayer);
  const hudEl = div('gm-hud');
  hudEl.innerHTML = '<span class="pill" data-h="hearts"></span><span class="pill stage" data-h="stage"></span><span class="pill" data-h="score"></span><span class="pill" data-h="count"></span>' +
    '<button class="gm-pause" type="button" data-h="sound" aria-label="効果音"></button><button class="gm-pause" type="button" data-h="pause" aria-label="一時停止">⏸</button>';
  root.appendChild(hudEl);
  const H = (k) => hudEl.querySelector('[data-h="' + k + '"]');
  const elHearts = H('hearts'), elStage = H('stage'), elScore = H('score'), elCount = H('count'), elSound = H('sound'), elPause = H('pause');
  const banner = div('g3-banner'); root.appendChild(banner);
  const comboEl = div('g3-combo'); root.appendChild(comboEl);
  const dashEl = div('g3-dash'); dashEl.innerHTML = '<i></i>'; root.appendChild(dashEl);
  const startEl = div('gm-start'); root.appendChild(startEl);
  const modal = div('gm-modal g3-modal'); modal.hidden = true;
  const card = div('gm-card'); card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-label', 'ふりかえり');
  modal.appendChild(card); document.body.appendChild(modal);
  const elToast = document.getElementById('gm-toast');
  function div(c) { const d = document.createElement('div'); d.className = c; return d; }

  // ---------------------------------------------------------------- 描画の準備
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !hq, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = hq ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
  if (hq) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
  const PR_MAX = hq ? (small ? 1.5 : 1.75) : (small ? 1.75 : 1.5);
  let pr = Math.min(window.devicePixelRatio || 1, PR_MAX);
  const PR_MIN = Math.min(pr, small ? 0.75 : 0.9);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(lanes ? 62 : 38, 16 / 9, 0.1, 420);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x88aa66, 1.5); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); scene.add(sun, sun.target);
  let rim = null;
  if (hq) {
    rim = new THREE.DirectionalLight(0xffc890, 1.2); scene.add(rim, rim.target);
    sun.castShadow = true;
    const S = small ? 1024 : 2048;
    sun.shadow.mapSize.set(S, S);
    Object.assign(sun.shadow.camera, { left: -15, right: 24, top: 14, bottom: -10, near: 1, far: 90 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035;
  }

  let composer = null, bloom = null, fxPass = null, sky = null, envSky = null, envScene = null, pmrem = null, envRT = null;
  if (hq) {
    const rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: small ? 0 : 4 });
    composer = new A.EffectComposer(renderer, rt);
    composer.addPass(new A.RenderPass(scene, camera));
    bloom = new A.UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.42, 1.45);
    composer.addPass(bloom);
    composer.addPass(new A.OutputPass());
    fxPass = new A.ShaderPass(FX_SHADER);
    composer.addPass(fxPass);
    sky = new A.Sky(); sky.scale.setScalar(900); scene.add(sky);
    envScene = new THREE.Scene(); envSky = new A.Sky(); envSky.scale.setScalar(900); envScene.add(envSky);
    pmrem = new THREE.PMREMGenerator(renderer);
  }

  // トゥーン用の3段グラデーション(3D版のかわいい陰影)
  const ramp = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 200, 200, 200, 255, 255, 255, 255, 255]), 3, 1);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true; ownTex.add(ramp);

  // ---------------------------------------------------------------- 素材(マテリアル・形・テクスチャ)
  const mats = new Map(), geos = new Map();
  function M(color, o = {}) {
    const key = [color, o.r, o.m, o.e, o.ei, o.op, o.flat, o.ds, o.mk, o.cc, o.env, o.basic].join('|');
    let m = mats.get(key);
    if (m) return m;
    if (o.basic) m = new THREE.MeshBasicMaterial({ color, map: o.map || null, transparent: o.op !== undefined, opacity: o.op ?? 1, side: o.ds ? THREE.DoubleSide : THREE.FrontSide, fog: true });
    else if (hq) {
      const P = o.cc ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
      m = new P({ color, roughness: o.r ?? 0.62, metalness: o.m ?? 0, emissive: o.e || 0x000000, emissiveIntensity: o.ei ?? 1,
        transparent: o.op !== undefined, opacity: o.op ?? 1, flatShading: !!o.flat, side: o.ds ? THREE.DoubleSide : THREE.FrontSide, map: o.map || null });
      if (o.cc) { m.clearcoat = o.cc; m.clearcoatRoughness = 0.08; }
      m.envMapIntensity = o.env ?? 0.4;
    } else {
      m = new THREE.MeshToonMaterial({ color, gradientMap: ramp, emissive: o.e && o.ei ? o.e : 0x000000, emissiveIntensity: Math.min(o.ei || 0, 0.6),
        transparent: o.op !== undefined, opacity: o.op ?? 1, side: o.ds ? THREE.DoubleSide : THREE.FrontSide, map: o.map || null });
    }
    if (o.op !== undefined && o.op < 1) m.depthWrite = false;
    mats.set(key, m);
    return m;
  }
  function G(name, make) { let g = geos.get(name); if (!g) { g = make(); geos.set(name, g); } return g; }
  function mesh(geo, mat, cast = true) {
    const m = new THREE.Mesh(geo, mat);
    if (hq) { m.castShadow = cast; m.receiveShadow = true; }
    return m;
  }
  function tex(w, h, draw, keep = true) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    (keep ? ownTex : null)?.add(t);
    if (!keep) stageTex.push(t);
    return t;
  }
  const emojiCache = new Map();
  function emojiTex(ch) {
    if (!emojiCache.has(ch)) emojiCache.set(ch, tex(128, 128, (g) => { g.font = '100px ' + EMOJI_FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 64, 72); }));
    return emojiCache.get(ch);
  }
  const glowTex = tex(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
  const blobTex = tex(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(0,0,0,.42)'); r.addColorStop(0.6, 'rgba(0,0,0,.18)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });
  function sprite(map, scale, o = {}) {
    const m = new THREE.SpriteMaterial({ map, color: o.color || 0xffffff, transparent: true, depthWrite: false, opacity: o.op ?? 1,
      blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending, fog: o.fog ?? true });
    if (hq && !o.add && !o.color) m.color.setScalar(BRIGHT); // CG版はトーンマップで暗くなるぶん明るくする
    if (o.stage) stageMats.push(m); else mats.set('sprite' + mats.size, m);
    const s = new THREE.Sprite(m); s.scale.set(scale, scale, 1);
    if (o.order) s.renderOrder = o.order;
    return s;
  }
  function textTex(lines, w, h, o = {}, keep = false) {
    return tex(w, h, (g) => {
      if (o.bg) {
        g.fillStyle = o.bg; roundRect(g, 4, 4, w - 8, h - 8, o.radius ?? 28); g.fill();
        if (o.border) { g.lineWidth = 8; g.strokeStyle = o.border; g.stroke(); }
      }
      let y = o.top ?? h / 2 - (lines.length - 1) * 0.5 * (lines[0].size * 1.25);
      lines.forEach((L) => {
        g.font = (L.weight || 900) + ' ' + L.size + 'px ' + TEXT_FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
        if (L.stroke) { g.lineJoin = 'round'; g.lineWidth = L.size / 4; g.strokeStyle = L.stroke; g.strokeText(L.t, w / 2, y); }
        g.fillStyle = L.color; g.fillText(L.t, w / 2, y);
        y += L.size * 1.25;
      });
    }, keep);
  }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function noiseTex(size, base, spots, rep) {
    const t = tex(size, size, (g) => {
      g.fillStyle = base; g.fillRect(0, 0, size, size);
      let s = 7;
      const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      spots.forEach(([col, n, rad]) => {
        g.fillStyle = col;
        for (let i = 0; i < n; i++) { const x = r() * size, y = r() * size, rr = rad * (0.4 + r()); g.beginPath(); g.ellipse(x, y, rr, rr * (0.5 + r() * 0.7), r() * 3, 0, 7); g.fill(); }
      });
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]);
    return t;
  }

  // ---------------------------------------------------------------- ずっと使う景色(地面・空・山・気球・草・粒)
  const WORLD = new THREE.Group(); scene.add(WORLD);
  const TRACK_HALF = lanes ? 3.8 : 1.35;
  const GW = 700, GD = 320;
  const grassMap = hq ? noiseTex(256, '#ffffff', [['rgba(0,0,0,.10)', 900, 5], ['rgba(255,255,255,.22)', 500, 4], ['rgba(0,0,0,.08)', 160, 14]], [GW / 6, GD / 6]) : null;
  const groundMat = hq ? new THREE.MeshStandardMaterial({ color: '#7cc35f', map: grassMap, roughness: 1, metalness: 0 })
    : new THREE.MeshToonMaterial({ color: '#7cc35f', gradientMap: ramp });
  if (hq) groundMat.envMapIntensity = 0.35;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(GW, GD), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = hq; WORLD.add(ground);

  const PATH_LEN = 600, PATH_TILE = lanes ? 4 : 3;
  const pathMap = tex(256, 256, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    let s = 11; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < (hq ? 700 : 120); i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * (hq ? 4 : 6), 0, 7); g.fill(); }
    if (lanes) { // レーンの区切り線(点線)
      g.fillStyle = 'rgba(255,255,255,.85)';
      [1 / 3, 2 / 3].forEach((f) => g.fillRect(0, h * f - 3, w * 0.55, 6));
      g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5);
    } else {
      g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6);
    }
  });
  pathMap.wrapS = THREE.RepeatWrapping; pathMap.repeat.set(PATH_LEN / PATH_TILE, 1);
  const pathMat = hq ? new THREE.MeshStandardMaterial({ color: '#c9a46c', map: pathMap, roughness: 0.95 })
    : new THREE.MeshToonMaterial({ color: '#c9a46c', map: pathMap, gradientMap: ramp });
  if (hq) pathMat.envMapIntensity = 0.3;
  pathMat.polygonOffset = true; pathMat.polygonOffsetFactor = -2; pathMat.polygonOffsetUnits = -2;
  const path = new THREE.Mesh(new THREE.PlaneGeometry(PATH_LEN, TRACK_HALF * 2), pathMat);
  path.rotation.x = -Math.PI / 2; path.position.y = 0.012; path.receiveShadow = hq; WORLD.add(path);

  // 空(3D版はグラデーションの空と太陽。CG版は大気のシミュレーション)
  let skyDome = null, sunSprite = null;
  if (!hq) {
    skyDome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
      uniforms: { top: { value: new THREE.Color('#a9dbff') }, bottom: { value: new THREE.Color('#e9f7ff') } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(normalize(vP).y * 1.6 + 0.05, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, h), 1.0);\n#include <colorspace_fragment>\n}',
      side: THREE.BackSide, depthWrite: false, fog: false
    }));
    skyDome.renderOrder = -10; scene.add(skyDome);
    sunSprite = sprite(glowTex, 60, { color: '#ffe680', fog: false }); scene.add(sunSprite);
  }

  // 遠くの丘(カメラについてくる)
  const hillMat = M('#a6d68f', { r: 1, mk: 'hill' });
  if (hq) hillMat.envMapIntensity = 0.25;
  const hills = new THREE.Group(); WORLD.add(hills);
  const hillGeo = G('hill', () => new THREE.SphereGeometry(1, hq ? 28 : 14, hq ? 12 : 6, 0, Math.PI * 2, 0, Math.PI / 2));
  for (let i = 0; i < 16; i++) {
    const h = new THREE.Mesh(hillGeo, hillMat);
    const sx = 30 + (i * 37) % 40, sy = 8 + (i * 13) % 14;
    h.scale.set(sx, sy, 20 + (i * 7) % 18);
    if (lanes) {
      const side = i % 2 ? 1 : -1;
      h.position.set(-60 + i * 26, 0, side * (70 + (i * 23) % 50));
      if (i > 10) { h.position.z = -70 + (i - 11) * 28; h.position.x = 140 + (i % 3) * 12; h.scale.set(34, 22 + (i % 3) * 6, 20); }
    } else { h.position.set(-120 + i * 34, 0, -(100 + (i * 29) % 80)); h.scale.y = 4 + (i * 13) % 7; h.scale.x *= 1.3; }
    hills.add(h);
  }

  // 気球(2D版と同じ7色)
  const balloons = [];
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Group();
    const env = mesh(G('balloon', () => new THREE.SphereGeometry(1, 24, 18).scale(1, 1.18, 1)), M(BCOL[i % BCOL.length], { r: 0.35, cc: hq ? 0.6 : 0 }), false);
    const basket = mesh(G('basket', () => new THREE.BoxGeometry(0.45, 0.35, 0.45)), M('#8d6e63', { r: 0.9 }), false);
    basket.position.y = -1.75;
    const ropeMat = M('#6d5b4f', { r: 1 });
    [-1, 1].forEach((sx) => { const rp = mesh(G('rope', () => new THREE.CylinderGeometry(0.015, 0.015, 0.75, 4)), ropeMat, false); rp.position.set(sx * 0.22, -1.35, 0); b.add(rp); });
    b.add(env, basket);
    const s = 1.4 + (i * 5 % 10) / 10 * 1.2;
    b.scale.setScalar(s);
    b.userData = { base: i * 57 + (i * 71) % 30, y: 9 + (i * 47) % 8, z: lanes ? (i % 2 ? 1 : -1) * (18 + (i * 13) % 22) : -(22 + (i * 17) % 26), p: i * 1.7 };
    WORLD.add(b); balloons.push(b);
  }

  // CG版: 風にゆれる草(カメラの位置に合わせてGPUで敷き直す)
  const U_TIME = { value: 0 }, U_CAMX = { value: 0 };
  let grass = null;
  if (hq) {
    const bg = new THREE.PlaneGeometry(0.09, 0.55, 1, 3);
    const pos = bg.attributes.position;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) + 0.275; pos.setY(i, y); pos.setX(i, pos.getX(i) * (1 - y / 0.6)); }
    const nrm = bg.attributes.normal; for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
    const vc = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { const k = 0.5 + (pos.getY(i) / 0.55) * 0.75; vc[i * 3] = vc[i * 3 + 1] = vc[i * 3 + 2] = k; }
    bg.setAttribute('color', new THREE.BufferAttribute(vc, 3));
    const gm = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, side: THREE.DoubleSide, vertexColors: true });
    gm.envMapIntensity = 0.4;
    gm.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U_TIME; sh.uniforms.uCamX = U_CAMX;
      sh.vertexShader = 'uniform float uTime; uniform float uCamX;\n' + sh.vertexShader.replace('#include <project_vertex>', [
        'vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);',
        'float ox = instanceMatrix[3].x;', // 草1本ごとに(頂点ごとではなく)まとめて敷き直す
        'mvPosition.x += uCamX - 24.0 + mod(ox - uCamX + 24.0, 80.0) - ox;',
        'float k = position.y * position.y * 3.2;',
        'mvPosition.x += sin(uTime * 2.1 + mvPosition.x * 0.55 + mvPosition.z * 0.35) * 0.11 * k;',
        'mvPosition.z += cos(uTime * 1.7 + mvPosition.x * 0.4) * 0.05 * k;',
        'mvPosition = modelViewMatrix * mvPosition;',
        'gl_Position = projectionMatrix * mvPosition;'].join('\n'));
    };
    const N = small ? 4500 : 9000;
    grass = new THREE.InstancedMesh(bg, gm, N);
    grass.frustumCulled = false;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    let s = 0x9e3779b9; // mulberry32(まんべんなく散らす。単純な乱数だと草が列に並んでしまう)
    const r = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (let i = 0; i < N; i++) {
      const front = r() < 0.14;
      const z = front ? 1.6 + r() * 3 : -(1.5 + Math.pow(r(), 1.15) * 20);
      v.set(r() * 80, 0, z);
      e.set((r() - 0.5) * 0.3, r() * Math.PI, (r() - 0.5) * 0.3); q.setFromEuler(e);
      const hh = front ? 0.35 + r() * 0.35 : 0.5 + r() * 0.7; sc.set(0.8 + r() * 0.8, hh, 1);
      m4.compose(v, q, sc); grass.setMatrixAt(i, m4);
      grass.setColorAt(i, new THREE.Color(1, 1, 1));
    }
    grass.userData.seed = Array.from({ length: N }, () => r());
    WORLD.add(grass);
  }

  // まわりをただよう粒(CG版のホタル・光の粒、2024年の雪)
  function ambientField(n, box, opts) {
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(n * 3), sd = new Float32Array(n);
    for (let i = 0; i < n; i++) { p[i * 3] = Math.random() * box.x; p[i * 3 + 1] = Math.random() * box.y; p[i * 3 + 2] = Math.random() * box.z; sd[i] = Math.random(); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: U_TIME, uOrigin: { value: new THREE.Vector3() }, uBox: { value: box }, uVel: { value: opts.vel }, uSize: { value: opts.size },
        uScale: { value: 400 }, uColor: { value: new THREE.Color(opts.color) }, uOpacity: { value: 1 }, uTw: { value: opts.twinkle ? 1 : 0 } },
      vertexShader: [
        'uniform float uTime, uSize, uScale, uTw; uniform vec3 uOrigin, uBox, uVel; attribute float aSeed; varying float vA;',
        'void main(){',
        '  vec3 p = position + uVel * uTime * (0.6 + aSeed * 0.8) + vec3(sin(uTime * 0.7 + aSeed * 6.28), sin(uTime * 0.9 + aSeed * 11.0) * 0.3, cos(uTime * 0.5 + aSeed * 3.1)) * 0.7;',
        '  p = mod(p - uOrigin, uBox) + uOrigin;',
        '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
        '  gl_PointSize = uSize * (0.5 + aSeed) * uScale / -mv.z;',
        '  vA = mix(1.0, 0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * (1.3 + aSeed * 2.4) + aSeed * 40.0), 2.0), uTw);',
        '  gl_Position = projectionMatrix * mv;',
        '}'].join('\n'),
      fragmentShader: 'uniform vec3 uColor; uniform float uOpacity; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(uColor, smoothstep(0.5, 0.05, d) * vA * uOpacity);\n#include <colorspace_fragment>\n}',
      transparent: true, depthWrite: false, blending: opts.add ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.visible = false;
    pts.userData.box = box; WORLD.add(pts);
    return pts;
  }
  const snow = ambientField(small ? 900 : 1600, new THREE.Vector3(70, 22, lanes ? 60 : 40), { vel: new THREE.Vector3(-0.6, -2.2, 0.3), size: 0.16, color: '#ffffff' });
  const flies = hq ? ambientField(small ? 160 : 320, new THREE.Vector3(60, 9, 26), { vel: new THREE.Vector3(0.3, 0.15, 0.1), size: 0.16, color: '#fff1a8', add: true, twinkle: true }) : null;

  // はじけるつぶ(アイテムを取ったとき・着地・ダッシュ)
  const PMAX = 700;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(PMAX * 3), pCol = new Float32Array(PMAX * 3), pA = new Float32Array(PMAX), pS = new Float32Array(PMAX);
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
  pGeo.setAttribute('aColor', new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
  pGeo.setAttribute('aAlpha', new THREE.BufferAttribute(pA, 1).setUsage(THREE.DynamicDrawUsage));
  pGeo.setAttribute('aSize', new THREE.BufferAttribute(pS, 1).setUsage(THREE.DynamicDrawUsage));
  const pMat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 400 }, uBoost: { value: hq ? 3 : 1 } },
    vertexShader: 'uniform float uScale; attribute vec3 aColor; attribute float aAlpha; attribute float aSize; varying vec3 vC; varying float vA; void main(){ vC = aColor; vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uBoost; varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vC * uBoost, smoothstep(0.5, 0.1, d) * vA);\n#include <colorspace_fragment>\n}',
    transparent: true, depthWrite: false, blending: hq ? THREE.AdditiveBlending : THREE.NormalBlending
  });
  const pPoints = new THREE.Points(pGeo, pMat); pPoints.frustumCulled = false; scene.add(pPoints);
  let parts = [];
  const tmpC = new THREE.Color();

  // ---------------------------------------------------------------- もりぞう(プレイヤー)
  const player = makePlayer(); scene.add(player.g);
  let pBlob = null;
  if (!hq) {
    pBlob = new THREE.Mesh(G('blob', () => new THREE.PlaneGeometry(1, 1)), M('#ffffff', { basic: true, map: blobTex, mk: 'blob', op: 0.999 }));
    pBlob.rotation.x = -Math.PI / 2; pBlob.renderOrder = 1; scene.add(pBlob);
  }
  const dashLight = hq ? new THREE.PointLight('#ffcf4d', 0, 6, 2) : null;
  if (dashLight) scene.add(dashLight);

  function makePlayer() {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const skin = M('#f6d2b0', { r: 0.55 }), hair = M('#2b2b2b', { r: 0.45 }), white = M('#fbfbfb', { r: 0.5 }), navy = M('#33415c', { r: 0.7 });
    const black = M('#1f1f1f', { r: 0.6 }), green = M('#3c9a3f', { r: 0.5 }), blue = M('#2f7fc1', { r: 0.3, m: 0.5 }), cheek = M('#f3a3a0', { r: 0.6 }), shoe = M('#5b4a3f', { r: 0.6 });
    const legs = [], arms = [];
    [-1, 1].forEach((s) => {
      const leg = new THREE.Group(); leg.position.set(0, 0.44, s * 0.1); body.add(leg);
      const l = mesh(G('leg', () => new THREE.CapsuleGeometry(0.085, 0.24, 4, 10)), navy); l.position.y = -0.2; leg.add(l);
      const f = mesh(G('shoe', () => new THREE.BoxGeometry(0.2, 0.08, 0.13)), shoe); f.position.set(0.04, -0.4, 0); leg.add(f);
      legs.push({ g: leg, m: l });
      const arm = new THREE.Group(); arm.position.set(0, 0.84, s * 0.25); body.add(arm);
      const a = mesh(G('arm', () => new THREE.CapsuleGeometry(0.065, 0.22, 4, 10)), white); a.position.y = -0.17; arm.add(a);
      const hnd = mesh(G('hand', () => new THREE.SphereGeometry(0.065, 12, 8)), skin); hnd.position.y = -0.34; arm.add(hnd);
      arms.push(arm);
    });
    const torso = mesh(G('torso', () => new THREE.CapsuleGeometry(0.2, 0.22, 6, 14)), white); torso.position.y = 0.69; body.add(torso);
    const hem = mesh(G('hem', () => new THREE.CylinderGeometry(0.205, 0.25, 0.2, 16)), white); hem.position.y = 0.5; body.add(hem);
    const belt = mesh(G('belt', () => new THREE.CylinderGeometry(0.212, 0.212, 0.06, 18)), black); belt.position.y = 0.56; body.add(belt);
    const collar = mesh(G('collar', () => new THREE.ConeGeometry(0.07, 0.12, 3)), green); collar.position.set(0.19, 0.86, 0); collar.rotation.set(0, 0, Math.PI / 2 + 0.25); body.add(collar);
    const steth = mesh(G('steth', () => new THREE.TorusGeometry(0.13, 0.016, 6, 18, Math.PI)), blue); steth.position.set(0.1, 0.82, 0); steth.rotation.set(0, Math.PI / 2, Math.PI); body.add(steth);
    const head = new THREE.Group(); head.position.y = 1.1; body.add(head);
    head.add(mesh(G('head', () => new THREE.SphereGeometry(0.27, 24, 18)), skin));
    const cap = mesh(G('hair', () => new THREE.SphereGeometry(0.29, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56)), hair); cap.rotation.z = 0.5; head.add(cap);
    const fr = mesh(G('fringe', () => new THREE.SphereGeometry(0.16, 12, 8).scale(0.6, 0.45, 1.25)), hair); fr.position.set(0.17, 0.15, 0.03); head.add(fr);
    [-1, 1].forEach((s) => {
      const eye = mesh(G('eye', () => new THREE.SphereGeometry(0.034, 10, 8)), black, false); eye.position.set(0.248, 0.02, s * 0.09); head.add(eye);
      const ck = mesh(G('cheek', () => new THREE.SphereGeometry(0.045, 10, 8).scale(0.4, 0.7, 1)), cheek, false); ck.position.set(0.235, -0.07, s * 0.16); head.add(ck);
    });
    const smile = mesh(G('smile', () => new THREE.TorusGeometry(0.05, 0.012, 4, 12, Math.PI)), M('#b5543c'), false); smile.position.set(0.262, -0.075, 0); smile.rotation.set(0, Math.PI / 2, Math.PI); head.add(smile);
    function setOutfit(dogi) {
      legs.forEach((l) => { l.m.material = dogi ? white : navy; });
      belt.visible = dogi; collar.visible = !dogi; steth.visible = !dogi; hem.visible = !dogi;
    }
    return { g, body, legs, arms, head, setOutfit };
  }

  // ---------------------------------------------------------------- ゲームの状態
  let state = 'title', stage = 0, got = {}, hearts = 3, score = 0, sparkles = 0, startScore = 0, startSparkles = 0, stageSparkles = 0;
  let px = 0, py = 0, pz = 0, lane = 0, vy = 0, zVel = 0, jumps = 0, inv = 0, t = 0, T = 0, stageT = 0, speed = 250;
  let airT = 0, bufT = 0, squash = 0, shake = 0, dash = 0, combo = 0, comboT = 0, dustT = 0, runPh = 0;
  let items = [], obs = [], extras = [], coins = [], powers = [], plats = [], onPlat = null, stageEnd = 0, floats = [];
  let seed = 1, stageSeed = 1, raf = 0, last = 0, toastTimer = 0, destroyed = false, visible = true, bannerT = 0;
  let level = null, coinMesh = null, goalFx = null;
  let W = 640, HH = 360;
  let muted = store('morizo-mute') === '1', audio = null;

  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, String(v)); } catch (e) { /* 保存できない環境 */ } return null; }
  function bestScore() { return +store(V.best) || 0; }
  function countGot() { let n = 0; for (const k in got) if (got[k]) n++; return n; }
  function mult() { return Math.min(5, 1 + Math.floor(combo / 5)); }
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
  function pick(a) { return a[Math.floor(rnd() * a.length)]; }

  // ---- 効果音(2D版と同じ音)
  const SFX = {
    jump: [[520, 780, 0.08, 'square', 0.035]], jump2: [[700, 1100, 0.09, 'square', 0.035]], lane: [[420, 560, 0.05, 'triangle', 0.03]],
    coin: [[1320, 1760, 0.06, 'square', 0.025]],
    item: [[660, 660, 0.09, 'triangle', 0.07], [880, 880, 0.09, 'triangle', 0.07, 0.08], [1320, 1320, 0.16, 'triangle', 0.07, 0.16]],
    hit: [[240, 80, 0.28, 'sawtooth', 0.07]], smash: [[180, 60, 0.18, 'square', 0.06]],
    power: [[440, 1760, 0.45, 'triangle', 0.07]], heal: [[880, 1320, 0.2, 'sine', 0.07]],
    clear: [[523, 523, 0.12, 'triangle', 0.07], [659, 659, 0.12, 'triangle', 0.07, 0.12], [784, 784, 0.12, 'triangle', 0.07, 0.24], [1046, 1046, 0.3, 'triangle', 0.07, 0.36]]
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
  function soundIcon() { elSound.textContent = muted ? '🔇' : '🔊'; elSound.setAttribute('aria-label', muted ? '効果音をオンにする' : '効果音をオフにする'); }

  // ---------------------------------------------------------------- コースの組み立て(2D版と同じ考え方。3D版はレーンつき)
  function coin(x, h, z) { coins.push({ x, h, z: z || 0, got: false }); }
  function coinLine(x0, h, n, gap, z) { for (let k = 0; k < n; k++) coin(x0 + k * gap, h, z); }
  function coinArc(cx, base, z) { [-84, -42, 0, 42, 84].forEach((dx) => coin(cx + dx, base + 30 + (1 - (dx / 84) * (dx / 84)) * 78, z)); }
  function addObs(x, n, o, extra) {
    const ob = { x, w: 30, h: n * 30, y0: 0, n, e: o[0], name: o[1], vx: 0, fly: false, roll: false, z: 0 };
    Object.assign(ob, extra || {});
    obs.push(ob); return ob;
  }
  function plat(x, h, w, z) { plats.push({ x, h, w, z: z || 0 }); }

  function build(s) {
    seed = stageSeed;
    const st = STAGES[s], sp = 600 + s * 25 + (lanes ? 70 : 0), n = st.items.length;
    let x = 640, lastPat = '';
    items = []; obs = []; extras = []; coins = []; powers = []; plats = [];
    const starAt = s >= 1 ? 1 + Math.floor(rnd() * Math.max(1, n - 2)) : -1;
    let heartAt = s >= 2 ? 1 + Math.floor(rnd() * Math.max(1, n - 2)) : -1;
    if (heartAt === starAt) heartAt = starAt > 1 ? starAt - 1 : starAt + 1;
    st.items.forEach((it, i) => {
      const lv = s === 0 ? pick([40, 120]) : pick([40, 120, 120, 215]);
      const L = lanes ? (Math.floor(rnd() * 3) - 1) * LANE : 0;
      const F = lanes ? ((((L / LANE + 1) + 1 + Math.floor(rnd() * 2)) % 3) - 1) * LANE : 0; // Lとは別のレーン
      items.push({ id: s + '-' + i, it, x, h: lv, z: L, got: false });
      if (lv === 40) coinLine(x - 130, 24, 3, 40, L);
      else if (lv === 120) { coin(x - 84, 70, L); coin(x - 42, 104, L); }
      else { coin(x - 96, 120, L); coin(x - 50, 172, L); }
      const o = pick(st.obs), a = x + sp * 0.25, mid = x + sp * 0.5;
      let pat = i === n - 1 ? 'single' : pick((lanes ? POOLS3 : POOLS)[s]);
      if (pat === lastPat && pat !== 'single') pat = 'single';
      lastPat = pat;
      if (pat === 'single') { addObs(mid, 1, o, { z: L }); coinArc(mid + 15, 30, L); coinLine(mid + 150, 24, 3, 38, L); }
      else if (pat === 'tall') { addObs(mid, 2, o, { z: L }); coinArc(mid + 15, 60, L); }
      else if (pat === 'double') {
        if (lanes) { [-LANE, 0, LANE].forEach((z) => { if (z !== F) addObs(mid, 1, pick(st.obs), { z }); }); coinLine(mid - 90, 24, 5, 42, F); }
        else { addObs(mid - 60, 1, o); addObs(mid + 60, 1, pick(st.obs)); coinArc(mid + 15, 30); }
      }
      else if (pat === 'wall') { [-LANE, 0, LANE].forEach((z) => addObs(mid, 1, pick(st.obs), { z })); coinArc(mid + 15, 30, 0); }
      else if (pat === 'wave') {
        for (let k = 0; k < 8; k++) coin(a + k * 44, lanes ? 30 : 40 + Math.sin(k / 7 * Math.PI) * 90, lanes ? Math.sin(k / 7 * Math.PI * 2) * LANE : 0);
      }
      else if (pat === 'platform') {
        const ph = 85 + Math.floor(rnd() * 30), pw = 130 + Math.floor(rnd() * 30);
        plat(a, ph, pw, L); coinLine(a + 24, ph + 26, 3, 40, L); addObs(a + pw + 50, 1, o, { z: L }); coin(a + pw + 63, 100, L);
      }
      else if (pat === 'stairs') { plat(a, 90, 105, L); plat(a + 150, 165, 115, L); coinLine(a + 22, 116, 2, 40, L); coinLine(a + 172, 191, 3, 34, L); addObs(a + 118, 1, o, { z: L }); }
      else if (pat === 'bee') {
        addObs(a + 20, 1, o, { z: L }); coinArc(a + 35, 30, L);
        addObs(x + sp * 0.68, 1, ['🐝', '蜂'], { y0: 92, h: 28, fly: true, by: 92, z: F, bz: F, sweep: lanes }); coinLine(x + sp * 0.68 - 40, 24, 3, 40, F);
      }
      else if (pat === 'roller') { addObs(x + sp * 0.75, 1, ['⚽', 'ボール'], { roll: true, vx: -110, z: L }); coinLine(a, 24, 3, 40, F); }
      if (i === heartAt) extras.push({ x: x + 110, h: 110, z: lanes ? F : 0, got: false });
      if (i === starAt) powers.push({ x: x + sp * 0.18, h: 125, z: L, got: false });
      x += sp;
    });
    stageEnd = x + 80;
  }

  // ---------------------------------------------------------------- 3Dの形づくり
  const FRONT = lanes ? Math.PI : -1.85;   // 置物の「正面」をカメラに向ける角度
  function stripeTex(c1, c2, n, diag) {
    return tex(128, 128, (g, w, h) => {
      g.fillStyle = c1; g.fillRect(0, 0, w, h); g.fillStyle = c2;
      if (diag) { for (let k = -4; k < 8; k++) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32 + 16, 0); g.lineTo(k * 32 + 16 + 64, h); g.lineTo(k * 32 + 64, h); g.closePath(); g.fill(); } }
      else for (let k = 0; k < n; k++) if (k % 2) g.fillRect(0, (k / n) * h, w, h / n);
    });
  }
  let barrierTex = null, beeTex = null, ballTex = null, cbtTex = null, kakiTex = null;
  function obstacleModel(e) {
    const g = new THREE.Group(); let m;
    switch (e) {
      case '🪵': {
        m = new THREE.Mesh(G('log', () => new THREE.CylinderGeometry(0.31, 0.31, 1.0, 16)), [M('#7a4b2e', { r: 0.95 }), M('#e2bf8f', { r: 0.8 }), M('#e2bf8f', { r: 0.8 })]);
        m.rotation.x = Math.PI / 2; m.position.y = 0.31; if (hq) { m.castShadow = true; m.receiveShadow = true; } g.add(m); break;
      }
      case '🪨': m = mesh(G('rock', () => new THREE.DodecahedronGeometry(0.42, hq ? 1 : 0).scale(1.05, 0.82, 1)), M('#8b9097', { r: 0.85, flat: true })); m.position.y = 0.33; m.rotation.y = 0.6; g.add(m); break;
      case '📚': case '📖': {
        const cols = ['#c0504d', '#2f7fc1', '#3c9a3f'];
        for (let k = 0; k < 3; k++) {
          const b = new THREE.Group(); b.position.y = 0.11 + k * 0.215; b.rotation.y = (k - 1) * 0.18;
          b.add(mesh(G('bookC', () => new THREE.BoxGeometry(0.62, 0.2, 0.46)), M(cols[k], { r: 0.6 })));
          const pg = mesh(G('bookP', () => new THREE.BoxGeometry(0.58, 0.15, 0.475)), M('#f7f1e1', { r: 0.9 })); b.add(pg);
          g.add(b);
        }
        break;
      }
      case '🧪': {
        const glass = mesh(G('flask', () => new THREE.SphereGeometry(0.28, 20, 14)), M('#dff6ff', { r: 0.05, op: hq ? 0.35 : 0.55, cc: hq ? 1 : 0 }), false); glass.position.y = 0.3;
        const liq = mesh(G('liquid', () => new THREE.SphereGeometry(0.22, 16, 12)), M('#56d18a', { r: 0.3, e: '#3cff9a', ei: hq ? 2.2 : 0.4 })); liq.position.y = 0.27;
        const neck = mesh(G('neck', () => new THREE.CylinderGeometry(0.08, 0.09, 0.32, 12)), M('#dff6ff', { r: 0.05, op: hq ? 0.35 : 0.55, cc: hq ? 1 : 0 }), false); neck.position.y = 0.66;
        const cork = mesh(G('cork', () => new THREE.CylinderGeometry(0.085, 0.07, 0.1, 10)), M('#b98a5a')); cork.position.y = 0.84;
        g.add(liq, glass, neck, cork); break;
      }
      case '⛄': {
        const w = M('#ffffff', { r: 0.8 });
        const b1 = mesh(G('sn1', () => new THREE.SphereGeometry(0.3, 20, 14)), w); b1.position.y = 0.28;
        const b2 = mesh(G('sn2', () => new THREE.SphereGeometry(0.21, 20, 14)), w); b2.position.y = 0.66;
        const nose = mesh(G('carrot', () => new THREE.ConeGeometry(0.04, 0.2, 8)), M('#f08a24')); nose.position.set(0.27, 0.66, 0); nose.rotation.z = -Math.PI / 2;
        g.add(b1, b2, nose);
        [-1, 1].forEach((s) => { const ey = mesh(G('coal', () => new THREE.SphereGeometry(0.03, 8, 6)), M('#222222')); ey.position.set(0.18, 0.74, s * 0.08); g.add(ey); });
        const hat = mesh(G('hatS', () => new THREE.CylinderGeometry(0.13, 0.13, 0.16, 14)), M('#2f4f9a')); hat.position.y = 0.9; g.add(hat);
        break;
      }
      case '⏰': {
        const red = M('#e53935', { r: 0.35, m: 0.3 });
        const bodyC = mesh(G('clock', () => new THREE.CylinderGeometry(0.3, 0.3, 0.18, 28)), red); bodyC.rotation.z = Math.PI / 2; bodyC.position.y = 0.4;
        const face = mesh(G('clockF', () => new THREE.CircleGeometry(0.25, 28)), M('#fffdf5', { r: 0.4, e: '#fff6dd', ei: hq ? 0.15 : 0 })); face.position.set(0.092, 0.4, 0); face.rotation.y = Math.PI / 2;
        const h1 = mesh(G('hand1', () => new THREE.BoxGeometry(0.01, 0.17, 0.025)), M('#222')); h1.position.set(0.1, 0.46, 0); h1.rotation.x = 0.4;
        const h2 = mesh(G('hand2', () => new THREE.BoxGeometry(0.01, 0.12, 0.025)), M('#222')); h2.position.set(0.1, 0.38, 0.04); h2.rotation.x = -1.2;
        g.add(bodyC, face, h1, h2);
        [-1, 1].forEach((s) => {
          const bell = mesh(G('bell', () => new THREE.SphereGeometry(0.11, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)), M('#ffc94d', { r: 0.25, m: 0.8 })); bell.position.set(0, 0.7, s * 0.17); bell.rotation.x = -s * 0.5; g.add(bell);
          const leg = mesh(G('clockLeg', () => new THREE.CylinderGeometry(0.025, 0.03, 0.14, 6)), M('#333')); leg.position.set(0, 0.07, s * 0.16); g.add(leg);
        });
        break;
      }
      case '📝': case '📑': {
        const paper = M('#fbfbf7', { r: 0.9 });
        for (let k = 0; k < 3; k++) { const p = mesh(G('paper', () => new THREE.BoxGeometry(0.5, 0.2, 0.66)), paper); p.position.y = 0.1 + k * 0.205; p.rotation.y = (k % 2 ? 0.12 : -0.08); g.add(p); }
        const tabs = ['#e53935', '#ffc107', '#2f7fc1'];
        tabs.forEach((c, k) => { const tb = mesh(G('tab', () => new THREE.BoxGeometry(0.06, 0.06, 0.12)), M(c)); tb.position.set(0.24, 0.16 + k * 0.2, -0.2 + k * 0.18); g.add(tb); });
        if (e === '📝') { const pen = mesh(G('pencil', () => new THREE.CylinderGeometry(0.035, 0.035, 0.62, 6)), M('#ffcc33')); pen.rotation.x = Math.PI / 2; pen.position.set(0.05, 0.66, 0); g.add(pen); }
        else {
          kakiTex = kakiTex || textTex([{ t: '締切', size: 64, color: '#ffffff' }], 160, 100, { bg: '#e53935', radius: 14 }, true);
          const sg = new THREE.Mesh(G('flagP', () => new THREE.PlaneGeometry(0.42, 0.26)), M('#ffffff', { basic: true, map: kakiTex, mk: 'kaki', ds: true }));
          sg.position.set(0.05, 0.92, 0); sg.rotation.y = Math.PI / 2; g.add(sg);
          const st = mesh(G('stick', () => new THREE.CylinderGeometry(0.012, 0.012, 0.35, 4)), M('#6d4c41')); st.position.set(0.05, 0.75, -0.2); g.add(st);
        }
        break;
      }
      case '🚧': {
        barrierTex = barrierTex || stripeTex('#ffc107', '#212121', 0, true);
        const board = M('#ffffff', { map: barrierTex, mk: 'barrier', r: 0.5 });
        [-1, 1].forEach((s) => { const lg = mesh(G('bLeg', () => new THREE.BoxGeometry(0.07, 0.78, 0.07)), M('#eeeeee')); lg.position.set(0, 0.39, s * 0.42); g.add(lg); });
        const b1 = mesh(G('bBoard', () => new THREE.BoxGeometry(0.05, 0.2, 0.98)), board); b1.position.y = 0.58;
        const b2 = mesh(G('bBoard', () => new THREE.BoxGeometry(0.05, 0.2, 0.98)), board); b2.position.y = 0.26;
        const lamp = mesh(G('lamp', () => new THREE.SphereGeometry(0.06, 10, 8)), M('#ff9800', { e: '#ff7a00', ei: hq ? 5 : 0.6 })); lamp.position.set(0, 0.76, 0.42);
        g.add(b1, b2, lamp); break;
      }
      case '💻': {
        const cols = ['#5b6abf', '#8e5bbf'];
        cols.forEach((c, k) => { const bk = mesh(G('bookC', () => new THREE.BoxGeometry(0.62, 0.2, 0.46)), M(c, { r: 0.6 })); bk.position.y = 0.1 + k * 0.2; bk.rotation.y = k * 0.12; g.add(bk); });
        const base = mesh(G('lapBase', () => new THREE.BoxGeometry(0.46, 0.035, 0.6)), M('#b0b7c3', { r: 0.3, m: 0.7 })); base.position.set(0.04, 0.42, 0);
        cbtTex = cbtTex || textTex([{ t: 'CBT', size: 70, color: '#ffffff' }], 192, 128, { bg: '#1e64d8', radius: 10 }, true);
        const scr = mesh(G('lapScr', () => new THREE.BoxGeometry(0.03, 0.38, 0.6)), M('#9aa3b0', { r: 0.3, m: 0.7 })); scr.position.set(-0.18, 0.6, 0); scr.rotation.z = -0.18;
        const disp = new THREE.Mesh(G('lapDisp', () => new THREE.PlaneGeometry(0.54, 0.33)), M('#ffffff', { basic: true, map: cbtTex, mk: 'cbt' }));
        disp.position.set(-0.162, 0.6, 0); disp.rotation.set(0, Math.PI / 2, 0); disp.rotateX(0.18);
        g.add(base, scr, disp); break;
      }
      case '🐝': {
        beeTex = beeTex || stripeTex('#ffc928', '#2a2a2a', 7, false);
        const b = mesh(G('beeB', () => new THREE.SphereGeometry(0.2, 18, 14).rotateZ(Math.PI / 2).scale(1.45, 1, 1)), M('#ffffff', { map: beeTex, mk: 'bee', r: 0.4 }));
        const st = mesh(G('sting', () => new THREE.ConeGeometry(0.04, 0.12, 8)), M('#222')); st.position.set(-0.33, 0, 0); st.rotation.z = Math.PI / 2;
        g.add(b, st);
        [-1, 1].forEach((s) => {
          const ey = mesh(G('beeEye', () => new THREE.SphereGeometry(0.045, 8, 6)), M('#111')); ey.position.set(0.25, 0.06, s * 0.08); g.add(ey);
          const wg = new THREE.Mesh(G('wing', () => new THREE.CircleGeometry(0.17, 16).scale(1, 0.6, 1)), M('#eaf6ff', { op: 0.6, ds: true, r: 0.1 }));
          wg.position.set(-0.02, 0.2, s * 0.13); wg.rotation.x = Math.PI / 2; wg.userData.wing = s; g.add(wg);
        });
        break;
      }
      case '⚽': {
        ballTex = ballTex || tex(256, 128, (gg, w, h) => {
          gg.fillStyle = '#ffffff'; gg.fillRect(0, 0, w, h); gg.fillStyle = '#1d1d1d';
          for (let r2 = 0; r2 < 4; r2++) for (let k = 0; k < 6; k++) { const cx = (k + (r2 % 2) * 0.5) * w / 6, cy = (r2 + 0.5) * h / 4; gg.beginPath(); for (let a = 0; a < 5; a++) { const ang = a / 5 * 6.283; gg.lineTo(cx + Math.cos(ang) * 11, cy + Math.sin(ang) * 9); } gg.fill(); }
        });
        m = mesh(G('ball', () => new THREE.SphereGeometry(0.3, 24, 16)), M('#ffffff', { map: ballTex, mk: 'ball', r: 0.45 })); m.position.y = 0.3; g.add(m);
        break;
      }
      default: {
        const sp = sprite(emojiTex(e), 0.8, { stage: true }); sp.position.y = 0.4; g.add(sp);
      }
    }
    return g;
  }

  // 星形・ハート形(押し出して立体に)
  function starShape(r1, r2, n) {
    const s = new THREE.Shape();
    for (let k = 0; k <= n * 2; k++) { const a = Math.PI / 2 + k * Math.PI / n, r = k % 2 ? r2 : r1; if (k === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r); else s.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    return s;
  }
  function heartShape() {
    const s = new THREE.Shape();
    s.moveTo(0, -0.32); s.bezierCurveTo(0.08, -0.22, 0.36, -0.06, 0.36, 0.12); s.bezierCurveTo(0.36, 0.3, 0.16, 0.36, 0, 0.2);
    s.bezierCurveTo(-0.16, 0.36, -0.36, 0.3, -0.36, 0.12); s.bezierCurveTo(-0.36, -0.06, -0.08, -0.22, 0, -0.32);
    return s;
  }
  const EXT = { depth: 0.1, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: hq ? 4 : 2, curveSegments: hq ? 14 : 8 };
  const coinGeo = G('coin', () => new THREE.ExtrudeGeometry(starShape(0.26, 0.12, 5), Object.assign({}, EXT, { depth: 0.06, bevelThickness: 0.03, bevelSize: 0.03 })).center());
  const coinMat = M('#ffc93c', { r: 0.25, m: 0.9, e: '#ffb300', ei: hq ? 1.5 : 0.5, env: 1 });

  function orb(e, ringCol, glowCol) {
    const g = new THREE.Group();
    const glow = sprite(glowTex, 2.0, { color: glowCol, add: true, op: hq ? 0.55 : 0.45, order: 1, stage: true }); g.add(glow);
    const ball = new THREE.Mesh(G('orb', () => new THREE.SphereGeometry(0.5, 28, 20)),
      M('#ffffff', { r: 0.06, op: hq ? 0.38 : 0.82, cc: hq ? 1 : 0, e: '#ffffff', ei: hq ? 0.12 : 0.3, env: 1.2 }));
    ball.renderOrder = 2; g.add(ball);
    const em = sprite(emojiTex(e), 0.68, { order: 3, stage: true }); g.add(em);
    const ring = mesh(G('ring', () => new THREE.TorusGeometry(0.62, 0.045, 10, 48)), M(ringCol, { r: 0.3, m: 0.3, e: ringCol, ei: hq ? 3.5 : 0.4 }), false);
    g.add(ring); g.userData.ring = ring;
    return g;
  }

  function signBoard(lines, w, h, opt = {}) {
    const t = textTex(lines, 512, Math.round(512 * h / w), opt);
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide });
    if (hq) m.color.setScalar(BRIGHT);
    stageMats.push(m);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    stageMats.push({ dispose: () => p.geometry.dispose() });
    return p;
  }

  // ---------------------------------------------------------------- ステージの3D化
  function clearLevel() {
    if (level) { scene.remove(level); level.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); }
    stageTex.splice(0).forEach((x) => x.dispose());
    stageMats.splice(0).forEach((x) => x.dispose());
    level = null; coinMesh = null; goalFx = null;
  }

  function buildLevel(s) {
    clearLevel();
    const st = STAGES[s];
    level = new THREE.Group(); scene.add(level);
    const look = hq ? LOOK[s] : null;
    // 景色の色
    groundMat.color.set(st.grass); pathMat.color.set(st.ground); hillMat.color.set(st.hill);
    if (hq && st.snow) { groundMat.color.set('#cbd6e2'); hillMat.color.set('#c2cedb'); pathMat.color.set('#9fb0c2'); }
    if (grass) {
      grass.visible = !st.snow;
      const base = new THREE.Color(st.grass);
      grass.userData.seed.forEach((k, i) => { tmpC.copy(base).offsetHSL((k - 0.5) * 0.05, (k - 0.5) * 0.1, (k - 0.5) * 0.12); grass.setColorAt(i, tmpC); });
      grass.instanceColor.needsUpdate = true;
    }
    snow.visible = !!st.snow;
    if (flies) { flies.visible = look.fly > 0; flies.material.uniforms.uOpacity.value = look.fly; }
    if (!hq) {
      skyDome.material.uniforms.top.value.set(st.sky[0]); skyDome.material.uniforms.bottom.value.set(st.sky[1]);
      scene.fog = new THREE.Fog(st.sky[1], lanes ? 55 : 40, lanes ? 175 : 150);
      hemi.color.set('#ffffff'); hemi.groundColor.set(st.grass); hemi.intensity = 1.55;
      sun.color.set('#fff6e6'); sun.intensity = 2.1;
      sunSprite.material.color.set(st.sun);
    } else applyLook(look);

    // コイン(✨)
    coinMesh = new THREE.InstancedMesh(coinGeo, coinMat, Math.max(1, coins.length));
    coinMesh.castShadow = hq; coinMesh.frustumCulled = false;
    level.add(coinMesh);

    // 思い出アイテム
    items.forEach((o) => {
      const g = orb(o.it.e, hq ? '#4cf0a8' : '#3c9a3f', '#fff6b0');
      const lbl = sprite(textTex([{ t: o.it.d, size: 40, color: '#1e3322', stroke: 'rgba(255,255,255,.95)' }], 256, 64), 1, { stage: true, order: 4 });
      lbl.scale.set(1.5, 0.375, 1); lbl.position.y = 0.95; g.add(lbl);
      g.position.set(o.x * U, o.h * U, o.z * U); level.add(g); o.g = g;
      if (!hq) o.blob = addBlob(o.x * U, o.z * U, 0.9);
    });
    extras.forEach((o) => {
      const g = new THREE.Group();
      const hm = mesh(G('heart', () => new THREE.ExtrudeGeometry(heartShape(), EXT).center()), M('#f06292', { r: 0.25, e: '#ff3d7f', ei: hq ? 1.3 : 0.3, cc: hq ? 1 : 0 }));
      g.add(hm, sprite(glowTex, 1.9, { color: '#ff9cc2', add: true, op: 0.5, stage: true }));
      g.position.set(o.x * U, o.h * U, o.z * U); level.add(g); o.g = g; g.userData.spin = hm;
    });
    powers.forEach((o) => {
      const g = new THREE.Group();
      const sm = mesh(G('star', () => new THREE.ExtrudeGeometry(starShape(0.42, 0.18, 5), EXT).center()), M('#ffc107', { r: 0.2, m: 0.8, e: '#ffb300', ei: hq ? 2.4 : 0.5, env: 1 }));
      g.add(sm, sprite(glowTex, 2.3, { color: '#ffe082', add: true, op: 0.65, stage: true }));
      g.position.set(o.x * U, o.h * U, o.z * U); level.add(g); o.g = g; g.userData.spin = sm;
    });
    // 障害物
    obs.forEach((o) => {
      const g = new THREE.Group();
      for (let k = 0; k < o.n; k++) { const m = obstacleModel(o.e); m.position.y = k * 0.75; g.add(m); }
      g.rotation.y = o.fly ? (lanes ? Math.PI : Math.PI + 0.45) : o.roll ? 0 : FRONT + (rnd() - 0.5) * 0.3;
      g.position.set((o.x + o.w / 2) * U, o.y0 * U, o.z * U); level.add(g); o.g = g;
      if (!hq && !o.fly) o.blob = addBlob((o.x + o.w / 2) * U, o.z * U, 1.1);
    });
    // 浮かぶ足場
    plats.forEach((p) => {
      const w = p.w * U, d = lanes ? 2.1 : 2.3, gg = new THREE.Group();
      const base = mesh(G('platB', () => new THREE.BoxGeometry(1, 1, 1)), M(st.snow ? '#dbe7f3' : '#b08968', { r: 0.9 }));
      base.scale.set(w, 0.36, d); base.position.y = -0.2;
      const top = mesh(G('platT', () => new THREE.BoxGeometry(1, 1, 1)), M(st.snow ? '#ffffff' : st.grass, { r: 0.95 }));
      top.scale.set(w + 0.08, 0.12, d + 0.08); top.position.y = -0.03;
      gg.add(base, top); gg.position.set((p.x + p.w / 2) * U, p.h * U, p.z * U); level.add(gg);
      if (!hq) addBlob((p.x + p.w / 2) * U, p.z * U, w * 0.9, d * 0.8);
    });

    // 年の看板(スタート地点)と、ゴール・次の年への門
    const sign = new THREE.Group();
    const board = signBoard([{ t: st.year, size: 120, color: '#3c9a3f' }, { t: st.title, size: 62, color: '#1e3322' }], 3.4, 1.7, { bg: '#fff8e1', border: '#8d6e63', radius: 40 });
    board.position.y = 2.4; sign.add(board);
    const post = mesh(G('post', () => new THREE.CylinderGeometry(0.07, 0.08, 2.4, 8)), M('#8d6e63', { r: 0.9 })); post.position.y = 1.2; sign.add(post);
    if (lanes) { sign.position.set(9, 0, -(TRACK_HALF + 2.2)); sign.rotation.y = -Math.PI / 2 + 0.35; }
    else { sign.position.set(8, 0, -2.6); sign.rotation.y = -0.2; }
    level.add(sign);

    const endX = stageEnd * U, last = s === STAGES.length - 1;
    const gate = new THREE.Group(); gate.position.x = endX;
    const pillarM = M(last ? '#ffffff' : '#3c9a3f', { r: 0.4, e: last ? '#ffffff' : '#3c9a3f', ei: hq ? 0.35 : 0 });
    [-1, 1].forEach((sd) => { const pl = mesh(G('pillar', () => new THREE.CylinderGeometry(0.14, 0.16, 4.2, 12)), pillarM); pl.position.set(0, 2.1, sd * (TRACK_HALF + 0.5)); gate.add(pl); });
    const beam = mesh(G('beam', () => new THREE.BoxGeometry(0.3, 0.3, 1)), pillarM); beam.scale.z = TRACK_HALF * 2 + 1.3; beam.position.y = 4.1; gate.add(beam);
    const gateText = last ? [{ t: 'GOAL', size: 120, color: '#3c9a3f' }, { t: '第85回 公衆衛生学会', size: 56, color: '#1e3322' }]
      : [{ t: '▶ ' + STAGES[s + 1].year, size: 120, color: '#3c9a3f' }, { t: STAGES[s + 1].title, size: 60, color: '#1e3322' }];
    const gb = signBoard(gateText, lanes ? 4.2 : 3.6, lanes ? 2 : 1.7, { bg: '#ffffff', border: '#3c9a3f', radius: 40 });
    if (lanes) { gb.position.set(0, 5.2, 0); gb.rotation.y = -Math.PI / 2; }
    else { gb.position.set(-1.4, 2.7, -2.4); gb.rotation.y = -0.15; }
    gate.add(gb);
    const tape = mesh(G('tape', () => new THREE.BoxGeometry(0.06, 0.08, 1)), M('#e53935', { e: '#e53935', ei: hq ? 0.5 : 0 })); tape.scale.z = TRACK_HALF * 2 + 1; tape.position.y = 1.1; gate.add(tape);
    level.add(gate);
    if (last) {
      // 学会の演台(ゴールのごほうび)
      const pod = new THREE.Group(); pod.position.set(endX + 4.5, 0, lanes ? 0 : -0.8);
      const stageB = mesh(G('podStage', () => new THREE.BoxGeometry(4, 0.5, 4)), M('#5b3a2e', { r: 0.5 })); stageB.position.y = 0.25;
      const desk = mesh(G('lectern', () => new THREE.BoxGeometry(0.7, 1.1, 0.9)), M('#7a4f3a', { r: 0.4 })); desk.position.set(0.4, 1.05, 0);
      const mic = mesh(G('mic', () => new THREE.CylinderGeometry(0.02, 0.02, 0.5, 6)), M('#333', { m: 0.8, r: 0.3 })); mic.position.set(0.25, 1.85, 0); mic.rotation.z = 0.5;
      const micH = mesh(G('micH', () => new THREE.SphereGeometry(0.07, 12, 8)), M('#555', { m: 0.8, r: 0.3 })); micH.position.set(0.12, 2.07, 0);
      pod.add(stageB, desk, mic, micH);
      const em = sprite(emojiTex(GOAL.e), 1.6, { stage: true }); em.position.set(0.3, 3.4, 0); pod.add(em);
      const scr = signBoard([{ t: '第85回 日本公衆衛生学会総会', size: 46, color: '#ffffff' }, { t: '2026.10 東京 ／ 口演発表', size: 36, color: '#c8ffe6' }], 4.4, 1.3, { bg: '#123a2a', border: '#4cf0a8', radius: 24 });
      scr.position.set(-1.2, 3.6, lanes ? 0 : -1.6); scr.rotation.y = lanes ? -Math.PI / 2 : 0; pod.add(scr);
      level.add(pod); goalFx = em;
    }

    buildScenery(s, st, look);
  }

  function addBlob(x, z, sx, sz) {
    const b = new THREE.Mesh(G('blob', () => new THREE.PlaneGeometry(1, 1)), M('#ffffff', { basic: true, map: blobTex, mk: 'blob', op: 0.999 }));
    b.rotation.x = -Math.PI / 2; b.position.set(x, 0.02, z); b.scale.set(sx, sz || sx, 1); b.renderOrder = 1;
    level.add(b); return b;
  }

  // 木・家・団地(インスタンス描画でまとめて置く)
  function buildScenery(s, st, look) {
    let sd = 99 + s * 31;
    const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const trees = [], houses = [], danchi = [];
    const end = stageEnd * U + 70;
    for (let x = -40; x < end;) {
      const side = lanes ? (r() < 0.5 ? -1 : 1) : -1;
      const near = lanes ? TRACK_HALF + 2.5 + Math.pow(r(), 1.4) * 30 : 3.4 + Math.pow(r(), 1.3) * 34;
      const z = side * near, k = r();
      if (x > 4 && x < 13 && Math.abs(z) < 7) { x += 2; continue; } // 看板の前はあける
      if (k < 0.62) trees.push([x, z, 0.8 + r() * 0.9, r()]);
      else if (k < 0.86) houses.push([x, z, 0.9 + r() * 0.4, r()]);
      else danchi.push([x, lanes ? z : Math.min(z, -12 - r() * 16), r()]);
      x += lanes ? 1.6 + r() * 3.2 : 2.2 + r() * 3.6;
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), e = new THREE.Euler(), c = new THREE.Color();
    function inst(geo, mat, list, fn) {
      if (!list.length) return null;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((it, i) => { fn(it, i); m4.compose(v, q, sc); im.setMatrixAt(i, m4); });
      im.castShadow = hq; im.receiveShadow = hq; level.add(im); return im;
    }
    // 木
    const leafG = G('leaf', () => { const g = new THREE.IcosahedronGeometry(1, hq ? 2 : 0); if (hq) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = 1 + (Math.sin(p.getX(i) * 7.1) * Math.cos(p.getZ(i) * 6.3) + Math.sin(p.getY(i) * 5.7)) * 0.07; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } g.computeVertexNormals(); } return g; });
    inst(G('trunk', () => new THREE.CylinderGeometry(0.12, 0.2, 1, 7).translate(0, 0.5, 0)), M('#7a5a45', { r: 0.95 }), trees, (it) => { v.set(it[0], 0, it[1]); q.identity(); sc.set(it[2], it[2] * 1.4, it[2]); });
    const blobs = [];
    trees.forEach((it) => { const h = it[2]; [[0, 1.85, 0, 0.75], [-0.38, 1.45, 0.2, 0.52], [0.4, 1.5, -0.15, 0.55]].forEach((b) => blobs.push([it[0] + b[0] * h, b[1] * h, it[1] + b[2] * h, b[3] * h, it[3]])); });
    const leafM = hq ? new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, flatShading: false }) : new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: ramp });
    if (hq) leafM.envMapIntensity = 0.45;
    stageMats.push(leafM);
    const leaves = inst(leafG, leafM, blobs, (b) => { v.set(b[0], b[1], b[2]); e.set(b[4] * 3, b[4] * 5, 0); q.setFromEuler(e); sc.setScalar(b[3]); });
    if (leaves) blobs.forEach((b, i) => { c.set(st.tree).offsetHSL((b[4] - 0.5) * 0.04, 0, (b[4] - 0.5) * 0.12); leaves.setColorAt(i, c); });
    // 家
    const houseTex = tex(128, 128, (g, w, h) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#9ab7d3'; g.fillRect(20, 34, 30, 26); g.fillRect(78, 34, 30, 26);
      g.fillStyle = '#8d6e63'; g.fillRect(52, 74, 26, 54);
    });
    stageTex.push(houseTex); ownTex.delete(houseTex);
    const houseM = hq ? new THREE.MeshStandardMaterial({ color: '#fff3e0', map: houseTex, roughness: 0.8 }) : new THREE.MeshToonMaterial({ color: '#fff3e0', map: houseTex, gradientMap: ramp });
    stageMats.push(houseM);
    inst(G('house', () => new THREE.BoxGeometry(1.6, 1.3, 1.5).translate(0, 0.65, 0)), houseM, houses, (it) => { v.set(it[0], 0, it[1]); e.set(0, (it[3] - 0.5) * 0.6, 0); q.setFromEuler(e); sc.setScalar(it[2]); });
    const roofs = inst(G('roof', () => new THREE.ConeGeometry(1.35, 0.9, 4).rotateY(Math.PI / 4).translate(0, 1.75, 0)), M('#ffffff', { r: 0.7, mk: 'roof' }), houses, (it) => { v.set(it[0], 0, it[1]); e.set(0, (it[3] - 0.5) * 0.6, 0); q.setFromEuler(e); sc.set(it[2] * 0.85, it[2], it[2] * 0.8); });
    if (roofs) houses.forEach((it, i) => { c.set(st.snow ? '#ffffff' : ['#c0504d', '#3f6e9e', '#5f8f4e', '#b5763c'][Math.floor(it[3] * 4)]); roofs.setColorAt(i, c); });
    // 団地(夕方は窓に明かり)
    const dTex = tex(256, 256, (g, w, h) => {
      g.fillStyle = st.snow ? '#eef3f8' : '#f3ead6'; g.fillRect(0, 0, w, h);
      for (let rr = 0; rr < 5; rr++) for (let cc = 0; cc < 6; cc++) { g.fillStyle = st.snow ? '#9fb3c8' : '#b9a27a'; g.fillRect(14 + cc * 40, 16 + rr * 48, 26, 24); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(8 + cc * 40, 42 + rr * 48, 38, 5); }
    });
    stageTex.push(dTex); ownTex.delete(dTex);
    const dEm = tex(256, 256, (g, w, h) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h); let k = 0;
      for (let rr = 0; rr < 5; rr++) for (let cc = 0; cc < 6; cc++) { k = (k * 7 + rr * 3 + cc * 5 + 3) % 10; if (k < 6) { g.fillStyle = k < 2 ? '#ffd28a' : '#ffbf6a'; g.fillRect(14 + cc * 40, 16 + rr * 48, 26, 24); } }
    });
    stageTex.push(dEm); ownTex.delete(dEm);
    const dM = hq ? new THREE.MeshStandardMaterial({ color: '#ffffff', map: dTex, roughness: 0.85, emissive: '#ffb45a', emissiveMap: dEm, emissiveIntensity: look ? look.win : 0 })
      : new THREE.MeshToonMaterial({ color: '#ffffff', map: dTex, gradientMap: ramp });
    stageMats.push(dM);
    inst(G('danchi', () => new THREE.BoxGeometry(6, 5, 2.6).translate(0, 2.5, 0)), dM, danchi, (it) => { v.set(it[0], 0, it[1] + (it[1] < 0 ? -1.5 : 1.5)); q.identity(); sc.set(1, 0.8 + it[2] * 0.5, 1); });
  }

  // CG版: 空・太陽・光・霧・映り込みを、その年の時間帯にする
  const sunDir = new THREE.Vector3(), keyOff = new THREE.Vector3(-7, 13, 10);
  function applyLook(L) {
    const phi = THREE.MathUtils.degToRad(90 - L.el), th = THREE.MathUtils.degToRad(L.az);
    sunDir.setFromSphericalCoords(1, phi, th);
    [sky, envSky].forEach((sk) => {
      const u = sk.material.uniforms;
      u.turbidity.value = L.turb; u.rayleigh.value = L.ray; u.mieCoefficient.value = L.mie; u.mieDirectionalG.value = L.g; u.sunPosition.value.copy(sunDir);
    });
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
    renderer.toneMappingExposure = L.exp;
    sun.color.set(L.key); sun.intensity = L.keyI;
    rim.color.set(L.rim); rim.intensity = L.rimI;
    hemi.color.set(L.hs); hemi.groundColor.set(L.hg); hemi.intensity = L.hI;
    scene.fog = new THREE.FogExp2(L.fog, L.fd);
    bloom.strength = L.el < 5 ? 0.5 : 0.42;
  }

  // ---------------------------------------------------------------- ステージ開始・入力
  function startStage(s, sameCourse, silent) {
    if (!sameCourse) stageSeed = 1 + Math.floor(Math.random() * 2147483000);
    stage = s; build(s); onPlat = null;
    if (!silent && window.mzTrack) window.mzTrack('game_stage_start', { stage: STAGES[s].year, retry: !!sameCourse, ver: V.key });
    px = 0; py = 0; pz = 0; lane = 0; vy = 0; jumps = 0; inv = 0; stageT = 0; floats.forEach((f) => f.el.remove()); floats = [];
    airT = 0; bufT = 0; squash = 0; shake = 0; dash = 0; combo = 0; comboT = 0;
    speed = (260 + s * 42) * (lanes ? 1.12 : 1);
    startScore = score; startSparkles = sparkles; stageSparkles = 0;
    player.setOutfit(STAGES[s].outfit === 'dogi');
    buildLevel(s);
    bannerT = 2.4; banner.innerHTML = '<b>' + esc(STAGES[s].year) + '</b><span>' + esc(STAGES[s].title) + '</span>';
    hud();
    placeCamera(1);
  }
  function newGame() { got = {}; hearts = 3; score = 0; sparkles = 0; startStage(0); }

  function grounded() { return py <= 0 || !!onPlat; }
  function press() { bufT = BUFFER; tryJump(); }
  function tryJump() {
    if (bufT <= 0) return;
    if (grounded() || airT < COYOTE) { vy = JUMP1; jumps = 1; onPlat = null; }
    else if (jumps < 2) { vy = JUMP2; jumps = 2; burst(px - 4, py + 10, pz, ['#ffffff', '#c5e1a5'], 10, 90); }
    else return;
    if (py <= 0) py = 0.01;
    onPlat = null; airT = COYOTE; bufT = 0; squash = 1;
    sfx(jumps === 2 ? 'jump2' : 'jump');
  }
  function moveLane(d) {
    if (!lanes || state !== 'run') return;
    const nl = Math.max(-1, Math.min(1, lane + d));
    if (nl !== lane) { lane = nl; sfx('lane'); }
  }

  // ---------------------------------------------------------------- 判定と演出
  function hitCircle(cx, cy, r, L, R, B, T2) { const nx = Math.max(L, Math.min(cx, R)), ny = Math.max(B, Math.min(cy, T2)), dx = cx - nx, dy = cy - ny; return dx * dx + dy * dy < r * r; }
  function zHit(z, r) { return !lanes || Math.abs(pz - z) < r; }
  function burst(x, h, z, cols, n, v) {
    n = n || 14; v = v || 120;
    for (let k = 0; k < n; k++) {
      if (parts.length >= PMAX) parts.shift();
      const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), s = (v + (k % 4) * 40) * U;
      tmpC.set(cols[k % cols.length]);
      parts.push({ x: x * U, y: h * U, z: z * U, vx: Math.sin(b) * Math.cos(a) * s, vy: Math.cos(b) * s * 1.1 + s * 0.3, vz: Math.sin(b) * Math.sin(a) * s, life: 0.75, max: 0.75, r: tmpC.r, g: tmpC.g, b: tmpC.b, size: 0.13 + Math.random() * 0.08 });
    }
  }
  function float(txt, x, h, z, c, size, follow) {
    const el = div('g3-float'); el.textContent = txt; el.style.color = c; el.style.fontSize = (size || 15) + 'px';
    fxLayer.appendChild(el);
    floats.push({ el, x, h, z, life: 1.1, follow });
    return floats[floats.length - 1];
  }
  function gain(base) {
    const before = mult(); combo++; comboT = 1.6; const m = mult();
    if (m > before) { floats.filter((f) => f.combo).forEach((f) => { f.life = 0; }); float('COMBO ×' + m + '!', 0, 110, 0, '#e07b24', 19, true).combo = true; }
    score += base * m;
  }
  function collect(o) {
    gain(100);
    burst(o.x, o.h, o.z, ['#ffd54f', '#3c9a3f', '#8cc63f', '#ffffff'], 22, 140);
    float('+' + 100 * mult(), o.x, o.h + 30, o.z, '#3c9a3f', 16);
    toast(o.it.e + ' ' + o.it.d + ' ' + o.it.t); sfx('item');
    if (o.it.power) heal('ポジティブ! ❤+1', o.x, o.h + 56, o.z);
    hud();
  }
  function heal(txt, x, h, z) { hearts = Math.min(MAXH, hearts + 1); float(txt, x, h, z, '#d81b60', 15); sfx('heal'); hud(); }
  function hurt(o) {
    hearts--; inv = 1.3; shake = 0.3; combo = 0;
    float(o.name + '!', 0, 80, 0, '#e53935', 17, true); sfx('hit');
    try { if (navigator.vibrate) navigator.vibrate(70); } catch (e) { /* 振動なし */ }
    hud();
    if (hearts <= 0) gameOver();
  }
  function smash(o) {
    o.smashed = true; o.flyT = 0; o.fvx = 7 + Math.random() * 3; o.fvy = 6 + Math.random() * 2; o.fvz = (Math.random() - 0.5) * 6; gain(50);
    burst(o.x + o.w / 2, o.y0 + o.h / 2, o.z, ['#ffd54f', '#ff8a65', '#ffffff'], 16, 160);
    float('ドーン! +' + 50 * mult(), o.x, o.y0 + o.h + 34, o.z, '#e07b24', 15);
    sfx('smash'); shake = 0.14;
    if (o.blob) o.blob.visible = false;
  }

  function update(dt) {
    t += dt; stageT += dt;
    if (bufT > 0) { bufT -= dt; tryJump(); }
    const sp = speed * (1 + Math.min(px / stageEnd, 1) * 0.12) * (dash > 0 ? DASH_SPEED : 1);
    px += sp * dt; runPh += sp * dt * 0.075;
    if (lanes) { const z0 = pz; pz += (lane * LANE - pz) * Math.min(1, dt * 13); zVel = (pz - z0) / Math.max(dt, 1e-4); }
    const wasAir = !grounded(), prev = py; let landed = false;
    if (onPlat && (px - 8 > onPlat.x + onPlat.w || px + 8 < onPlat.x || !zHit(onPlat.z, 52))) onPlat = null;
    if (!onPlat && (py > 0 || vy > 0)) {
      vy -= GRAV * dt; py += vy * dt; airT += dt;
      if (vy <= 0) {
        for (let q = 0; q < plats.length; q++) {
          const p = plats[q];
          if (px + 8 > p.x && px - 8 < p.x + p.w && zHit(p.z, 52) && prev >= p.h - 0.5 && py <= p.h) { py = p.h; vy = 0; jumps = 0; airT = 0; onPlat = p; landed = true; break; }
        }
      }
      if (py <= 0) { py = 0; vy = 0; jumps = 0; airT = 0; landed = true; }
      if (landed && wasAir) { squash = -1; burst(px, py + 2, pz, ['#d7ccc8', '#efebe9'], 10, 70); }
    }
    squash *= Math.pow(0.0005, dt);
    if (inv > 0) inv -= dt;
    if (shake > 0) shake -= dt;
    if (dash > 0) { dash -= dt; if (Math.floor(t * 30) % 2) { tmpC.set(BCOL[Math.floor(t * 20) % BCOL.length]); parts.push({ x: (px - 12) * U, y: (py + 10 + Math.random() * 40) * U, z: pz * U + (Math.random() - 0.5) * 0.4, vx: -1.5, vy: 0, vz: 0, life: 0.4, max: 0.4, r: tmpC.r, g: tmpC.g, b: tmpC.b, size: 0.16 }); } }
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }
    if (grounded() && (dustT -= dt) < 0) { dustT = 0.16; tmpC.set(STAGES[stage].snow ? '#ffffff' : '#d7ccc8'); parts.push({ x: (px - 8) * U, y: (py + 2) * U, z: pz * U, vx: -1.2, vy: 0.8, vz: (Math.random() - 0.5) * 0.8, life: 0.4, max: 0.4, r: tmpC.r, g: tmpC.g, b: tmpC.b, size: 0.2 }); }

    const L = px - 11, R = px + 11, B = py, T2 = py + 56, cy = py + 28;
    if (dash > 0) {
      coins.concat(items).forEach((o) => {
        if (o.got) return;
        const dx = px - o.x, dy = cy - o.h, dz = pz - o.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d < 190 && d > 1) { o.x += dx / d * 560 * dt; o.h += dy / d * 560 * dt; o.z += dz / d * 560 * dt; }
      });
    }
    for (const o of coins) {
      if (!o.got && zHit(o.z, 40) && hitCircle(o.x, o.h, 13, L, R, B, T2)) {
        o.got = true; sparkles++; stageSparkles++; gain(10);
        burst(o.x, o.h, o.z, ['#ffe082', '#ffffff'], 8, 80); sfx('coin', 1 + Math.min(combo, 24) * 0.025);
      }
    }
    for (const o of items) if (!o.got && zHit(o.z, 46) && hitCircle(o.x, o.h, 21, L, R, B, T2)) { o.got = true; got[o.id] = true; o.g.visible = false; if (o.blob) o.blob.visible = false; collect(o); }
    for (const o of extras) if (!o.got && zHit(o.z, 46) && hitCircle(o.x, o.h, 19, L, R, B, T2)) { o.got = true; o.g.visible = false; burst(o.x, o.h, o.z, ['#f06292', '#ffffff'], 16); heal('ポジティブ! ❤+1', o.x, o.h + 30, o.z); }
    for (const o of powers) {
      if (!o.got && zHit(o.z, 46) && hitCircle(o.x, o.h, 21, L, R, B, T2)) {
        o.got = true; o.g.visible = false; dash = DASH_TIME;
        burst(o.x, o.h, o.z, ['#ffd54f', '#fff59d', '#ffffff'], 30, 170);
        float('⭐ 活発性ダッシュ!', 0, 110, 0, '#e07b24', 19, true);
        toast('⭐ 活発性ダッシュ! しばらく無敵で、✨を吸い寄せる'); sfx('power');
      }
    }
    for (let k = 0; k < obs.length && state === 'run'; k++) {
      const o = obs[k];
      if (o.smashed) continue;
      if (o.roll && o.x - px < (lanes ? 1300 : 900)) o.x += o.vx * dt;
      if (o.fly) { o.y0 = o.by + Math.sin(t * 3 + o.x * 0.01) * 10; if (o.sweep) o.z = Math.max(-LANE, Math.min(LANE, o.bz + Math.sin(t * 1.7 + o.x * 0.01) * LANE)); }
      if (!o.hit && zHit(o.z, 40) && R - 4 > o.x && L + 4 < o.x + o.w && B + 3 < o.y0 + o.h && T2 - 4 > o.y0) {
        if (dash > 0) smash(o);
        else if (inv <= 0) { o.hit = true; hurt(o); }
      }
    }
    if (state === 'run' && px > stageEnd) finishStage();
  }

  // ---------------------------------------------------------------- 毎フレームの見た目
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), curLook = new THREE.Vector3(), tmpV = new THREE.Vector3();
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), v4 = new THREE.Vector3(), s4 = new THREE.Vector3();
  function targetCam() {
    const x = px * U, y = py * U, z = pz * U;
    if (lanes) {
      camPos.set(x - 6.4, 3.3 + y * 0.45, z * 0.55);
      camLook.set(x + 7, 1.15 + y * 0.35, z * 0.8);
    } else {
      // 上はアイテムの高さ(約6)まで、前は約13先まで見えるように距離を決める
      const tn = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const dist = THREE.MathUtils.clamp(Math.max(3.75 / tn, (camera.aspect < 1.8 ? 6.5 : 7.6) / (tn * camera.aspect)), 9.5, 17);
      camPos.set(x + 1.0, 3.75 + y * 0.3, dist);
      camLook.set(x + 4.9, 2.55 + y * 0.28, 0);
    }
  }
  function placeCamera(k) {
    targetCam();
    if (k >= 1) { camera.position.copy(camPos); curLook.copy(camLook); }
    else {
      camera.position.x = camPos.x;
      camera.position.y += (camPos.y - camera.position.y) * k;
      camera.position.z += (camPos.z - camera.position.z) * k;
      curLook.x = camLook.x; curLook.y += (camLook.y - curLook.y) * k; curLook.z += (camLook.z - curLook.z) * k;
    }
    if (state === 'title') { camera.position.x += Math.sin(T * 0.3) * 0.8; camera.position.y += Math.sin(T * 0.4) * 0.15; }
    if (shake > 0) { camera.position.x += (Math.random() - 0.5) * 0.35 * shake / 0.3; camera.position.y += (Math.random() - 0.5) * 0.25 * shake / 0.3; }
    camera.lookAt(curLook);
  }

  let comboTxt = '', dashW = -1;
  function animate(dt) {
    T += dt; U_TIME.value = T;
    const run = state === 'run';
    const k = 1 - Math.exp(-dt * 7);
    placeCamera(run ? k : 1);
    const cx = camera.position.x;
    U_CAMX.value = cx;
    // 地面・道・空・山・気球はカメラについてくる
    ground.position.x = cx + 120; path.position.x = cx + 150;
    if (grassMap) grassMap.offset.x = (ground.position.x / 6) % 1;
    pathMap.offset.x = ((path.position.x - PATH_LEN / 2) / PATH_TILE) % 1;
    hills.position.x = cx * 0.88;
    balloons.forEach((b) => {
      const u = b.userData, span = 230;
      b.position.set(cx + ((((u.base - cx * 0.12) % span) + span) % span) - 50, u.y + Math.sin(T * 0.8 + u.p) * 0.5, u.z);
    });
    if (skyDome) { skyDome.position.copy(camera.position); sunSprite.position.set(cx + (lanes ? 200 : 60), lanes ? 70 : 55, lanes ? -40 : -200); }
    if (sky) sky.position.copy(camera.position);
    [snow, flies].forEach((f) => { if (f && f.visible) { const b = f.userData.box; f.material.uniforms.uOrigin.value.set(cx - b.x * (lanes ? 0.15 : 0.35), lanes ? 0 : 0.2, lanes ? -b.z / 2 : -b.z + 4); } });
    // 光(CG版)
    if (hq) {
      const tx = px * U + 5;
      sun.target.position.set(tx, 0, 0);
      sun.position.set(tx + keyOff.x, keyOff.y, keyOff.z);
      rim.target.position.set(tx, 0, 0); rim.position.set(tx + sunDir.x * 30, Math.max(4, sunDir.y * 30), sunDir.z * 30);
      dashLight.intensity = dash > 0 ? 6 : 0; dashLight.position.set(px * U, py * U + 0.8, pz * U + 0.6);
    } else {
      sun.position.set(px * U - 10, 16, lanes ? -8 : 10); sun.target.position.set(px * U + 4, 0, 0);
    }
    // もりぞう
    const air = !grounded();
    const pg = player.g, body = player.body;
    pg.position.set(px * U, py * U, pz * U);
    pg.visible = !(inv > 0 && dash <= 0 && Math.floor(t * 14) % 2);
    const sw = run && !air ? Math.sin(runPh) : 0;
    if (state === 'title') { body.position.y = Math.sin(T * 2.4) * 0.02; }
    else body.position.y = run && !air ? Math.abs(Math.cos(runPh)) * 0.06 : 0;
    player.legs[0].g.rotation.z = air ? 0.7 : sw * 0.85; player.legs[1].g.rotation.z = air ? -0.35 : -sw * 0.85;
    player.arms[0].rotation.z = air ? 2.5 : -sw * 0.8; player.arms[1].rotation.z = air ? 2.1 : sw * 0.8;
    player.arms[0].rotation.x = air ? 0.4 : 0; player.arms[1].rotation.x = air ? -0.4 : 0;
    const sq = squash;
    pg.scale.set(1 - sq * 0.1, 1 + sq * 0.16, 1 - sq * 0.1);
    pg.rotation.y = lanes ? -THREE.MathUtils.clamp(zVel * 0.0012, -0.45, 0.45) : -0.55;
    pg.rotation.x = lanes ? THREE.MathUtils.clamp(zVel * 0.0006, -0.25, 0.25) : 0;
    body.rotation.z = run ? -0.12 - (air ? 0.05 : 0) : 0;
    if (pBlob) { const hgt = Math.max(0, py - (onPlat ? onPlat.h : 0)); pBlob.position.set(px * U, (onPlat ? onPlat.h * U : 0) + 0.03, pz * U); pBlob.scale.setScalar(Math.max(0.35, 1.15 - hgt * U * 0.2)); }
    // アイテムの動き
    const near = (x) => x * U > cx - 12 && x * U < cx + (lanes ? 120 : 45);
    items.forEach((o, i) => { if (o.got || !near(o.x)) return; o.g.position.set(o.x * U, o.h * U + Math.sin(T * 3 + i) * 0.1, o.z * U); o.g.userData.ring.rotation.set(T * 1.3 + i, T * 0.9, 0); });
    extras.forEach((o) => { if (o.got) return; o.g.position.y = o.h * U + Math.sin(T * 4) * 0.1; o.g.userData.spin.rotation.y = T * 2.2; });
    powers.forEach((o) => { if (o.got) return; o.g.position.y = o.h * U + Math.sin(T * 4) * 0.12; o.g.userData.spin.rotation.y = T * 2.6; });
    if (coinMesh) {
      coins.forEach((o, i) => {
        if (o.got) { if (!o.hidden) { o.hidden = true; m4.makeScale(0, 0, 0); coinMesh.setMatrixAt(i, m4); } return; }
        v4.set(o.x * U, o.h * U, o.z * U); e4.set(0, T * 3 + i * 0.4, 0); q4.setFromEuler(e4); s4.setScalar(1);
        m4.compose(v4, q4, s4); coinMesh.setMatrixAt(i, m4);
      });
      coinMesh.instanceMatrix.needsUpdate = true;
    }
    obs.forEach((o) => {
      const g = o.g; if (!g) return;
      if (o.smashed) {
        if (!g.visible) return;
        o.flyT += dt; g.position.x += o.fvx * dt; g.position.y += o.fvy * dt; g.position.z += o.fvz * dt; o.fvy -= 18 * dt;
        g.rotation.x += dt * 9; g.rotation.z += dt * 7;
        if (o.flyT > 1.3) g.visible = false;
        return;
      }
      g.position.set((o.x + o.w / 2) * U, o.y0 * U, o.z * U);
      if (o.roll) g.children[0].children[0].rotation.z = -o.x * U / 0.3;
      if (o.fly) g.traverse((c) => { if (c.userData.wing) c.rotation.x = Math.PI / 2 + Math.sin(T * 40) * 0.7 * c.userData.wing; });
    });
    if (goalFx) goalFx.position.y = 3.4 + Math.sin(T * 3) * 0.15;
    // つぶ
    let n = 0;
    parts = parts.filter((p) => {
      p.life -= dt; if (p.life <= 0) return false;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 6.5 * dt;
      pPos[n * 3] = p.x; pPos[n * 3 + 1] = p.y; pPos[n * 3 + 2] = p.z;
      pCol[n * 3] = p.r; pCol[n * 3 + 1] = p.g; pCol[n * 3 + 2] = p.b; pA[n] = Math.min(1, p.life / p.max * 1.4); pS[n] = p.size; n++;
      return true;
    });
    pGeo.setDrawRange(0, n);
    ['position', 'aColor', 'aAlpha', 'aSize'].forEach((a) => { pGeo.attributes[a].needsUpdate = true; });
    // 文字の演出(画面に重ねる)
    floats = floats.filter((f) => {
      f.life -= dt; f.h += 40 * dt;
      if (f.life <= 0) { f.el.remove(); return false; }
      tmpV.set((f.follow ? px : f.x) * U, (f.follow ? py + f.h : f.h) * U, (f.follow ? pz : f.z) * U).project(camera);
      f.el.style.transform = 'translate(-50%,-50%) translate(' + ((tmpV.x + 1) / 2 * W).toFixed(1) + 'px,' + ((1 - tmpV.y) / 2 * HH).toFixed(1) + 'px)';
      f.el.style.opacity = Math.min(1, f.life).toFixed(2);
      return true;
    });
    if (bannerT > 0 && run) { bannerT -= dt; banner.style.opacity = Math.min(1, bannerT / 0.6).toFixed(2); banner.classList.toggle('on', bannerT > 0); }
    else if (!run) banner.classList.remove('on');
    const ct = combo >= 3 && run ? 'COMBO ' + combo + (mult() > 1 ? '  ×' + mult() : '') : '';
    if (ct !== comboTxt) { comboTxt = ct; comboEl.textContent = ct; comboEl.classList.toggle('hot', mult() > 1); }
    const dw = dash > 0 && run ? Math.ceil(dash / DASH_TIME * 100) : 0;
    if (dw !== dashW) { dashW = dw; dashEl.classList.toggle('on', dw > 0); dashEl.firstChild.style.width = dw + '%'; }
  }

  function render() {
    if (composer) { fxPass.uniforms.uTime.value = T; composer.render(); }
    else renderer.render(scene, camera);
  }

  // ---------------------------------------------------------------- 画面表示・モーダル
  function hud() {
    let s = ''; for (let k = 0; k < hearts; k++) s += '❤️';
    elHearts.textContent = s || '💔';
    elStage.textContent = STAGES[stage].year + ' ' + STAGES[stage].title;
    elScore.textContent = '★ ' + fmt(score);
    elCount.textContent = '🎁 ' + countGot() + '/' + TOTAL;
  }
  let lastScore = -1;
  function hudScore() { if (score !== lastScore) { lastScore = score; elScore.textContent = '★ ' + fmt(score); } }
  function toast(msg) {
    if (!elToast) return;
    elToast.textContent = msg; elToast.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => elToast.classList.remove('on'), 2600);
  }
  function showStart(mode) {
    const b = bestScore();
    startEl.innerHTML = mode === 'pause'
      ? '<h2>ひと休み中</h2><p class="gm-best">準備ができたら再開しよう</p><button class="btn btn-primary" type="button" data-g3="resume">▶ つづける</button>'
      : '<p class="gm-kicker">' + esc(V.kicker) + '</p><h2>もりぞうクエスト<small>' + esc(V.label) + '</small></h2><button class="btn btn-primary" type="button" data-g3="start">▶ スタート</button>' +
        '<p class="gm-best">' + (b ? 'ハイスコア ★ ' + fmt(b) + ' ／ ' : '') + esc(V.hint) + '</p>';
    startEl.hidden = false; root.classList.add('idle');
  }
  function li(it, ok) {
    if (!ok) return '<li class="miss"><span class="e">❔</span><div><time>' + esc(it.d) + '</time><b>？？？</b><p>見のがした思い出。もう一度あそぶと見つかるかも。</p></div></li>';
    return '<li><span class="e">' + it.e + '</span><div><time>' + esc(it.d) + '</time><b>' + esc(it.t) + '</b><p>' + esc(it.x) + '</p>' +
      '<a href="' + it.u + '" target="_blank" rel="noopener">くわしく見る →</a></div></li>';
  }
  function openModal(html) {
    card.innerHTML = html; modal.hidden = false; card.scrollTop = 0;
    const b = card.querySelector('button'); if (b) { try { b.focus({ preventScroll: true }); } catch (e) { b.focus(); } }
  }
  function closeModal() { modal.hidden = true; }
  function finishStage() {
    window.mzTrack && window.mzTrack('game_stage_clear', { stage: STAGES[stage].year, score, ver: V.key });
    state = 'card'; root.classList.remove('running');
    const st = STAGES[stage]; let n = 0;
    st.items.forEach((_, k) => { if (got[stage + '-' + k]) n++; });
    const all = n === st.items.length, bonus = hearts * 100 + (all ? 300 : 0);
    score += bonus; hud();
    if (stage === STAGES.length - 1) { ending(bonus); return; }
    sfx('clear');
    const nx = STAGES[stage + 1];
    const list = st.items.map((it, k) => li(it, !!got[stage + '-' + k])).join('');
    openModal('<p class="gm-kicker">' + esc(st.year) + ' CLEAR!</p><h2>' + esc(st.title) + '</h2>' +
      '<div class="gm-stats"><span>思い出<b>' + n + '/' + st.items.length + '</b></span><span>✨<b>' + stageSparkles + '</b></span>' +
      '<span>ボーナス<b>+' + bonus + '</b></span><span>スコア<b>' + fmt(score) + '</b></span></div>' +
      (all ? '<p class="gm-perfect">🌟 この時代の思い出をコンプリート!</p>' : '') +
      '<div class="gm-btns"><button class="btn btn-primary" type="button" data-g3="next">' + esc(nx.year) + '「' + esc(nx.title) + '」へ ▶</button></div>' +
      '<details class="gm-more"><summary>この時代の思い出を見る(' + n + '/' + st.items.length + ')</summary><ul class="gm-list">' + list + '</ul></details>');
  }
  function gameOver() {
    window.mzTrack && window.mzTrack('game_over', { stage: STAGES[stage].year, ver: V.key });
    state = 'card'; root.classList.remove('running');
    openModal('<p class="gm-kicker">GAME OVER</p><h2>ちょっとひと休み…</h2>' +
      '<p class="gm-sub">でも「まずやってみる」(活発性)が森一真の持ち味。<br>' + esc(STAGES[stage].year) + ' の最初から、もう一度!</p>' +
      '<div class="gm-btns"><button class="btn btn-primary" type="button" data-g3="retry">もう一度チャレンジ ▶</button></div>');
  }
  function ending(bonus) {
    const n = countGot(), prev = bestScore(), isBest = score > prev;
    window.mzTrack && window.mzTrack('game_complete', { score, memories: n, ver: V.key });
    if (isBest) store(V.best, score);
    sfx('clear');
    for (let k = 0; k < 4; k++) burst(px + 120 + k * 30, 140, pz, BCOL, 30, 220);
    const rank = n === TOTAL ? '🌟 伝説のもりぞう(コンプリート!)' : n >= TOTAL * 0.8 ? '🩺 地域をつなぐ医学生' : n >= TOTAL * 0.5 ? '🔘 見守りボタンの研究員' : '🌱 まずやってみる活発性';
    const album = STAGES.map((st, s) => '<h3>' + esc(st.year) + ' ' + esc(st.title) + '</h3><ul class="gm-list">' + st.items.map((it, k) => li(it, !!got[s + '-' + k])).join('') + '</ul>').join('');
    openModal('<p class="gm-kicker">GOAL! (' + esc(V.label) + '版)</p><h2>' + GOAL.e + ' ' + esc(GOAL.t) + '</h2>' +
      '<p class="gm-sub">' + esc(GOAL.d) + ' ／ ' + esc(GOAL.x) + '<br>森一真のあゆみは、まだまだ続く…!</p>' +
      '<div class="gm-score"><span>スコア</span><b>' + fmt(score) + '</b></div>' +
      (isBest ? '<p class="gm-perfect">🎉 ハイスコア更新!</p>' : (prev ? '<p class="gm-sub" style="text-align:center">ハイスコア ★ ' + fmt(prev) + '</p>' : '')) +
      '<div class="gm-stats"><span>思い出<b>' + n + '/' + TOTAL + '</b></span><span>✨<b>' + sparkles + '</b></span><span>ゴールボーナス<b>+' + bonus + '</b></span></div>' +
      '<p class="gm-rank">称号: ' + rank + '</p>' +
      '<div class="gm-btns"><button class="btn btn-primary" type="button" data-g3="again">もう一度あそぶ</button>' +
      '<button class="btn btn-ghost" type="button" data-g3="share">Xでシェア</button><a class="btn btn-ghost" href="index.html">サイトを見る</a></div>' +
      '<h3 class="gm-album">思い出アルバム</h3>' + album);
  }
  function share() {
    const text = 'もりぞうクエスト(' + V.label + '版)で森一真のあゆみを振り返ったよ! スコア ' + fmt(score) + '・思い出 ' + countGot() + '/' + TOTAL + ' 個 #もりぞうクエスト';
    window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(location.href.split('#')[0]), '_blank', 'noopener');
  }

  // ---------------------------------------------------------------- ループ
  let slowN = 0, slowF = 0;
  function frame(ts) {
    raf = 0;
    if (destroyed) return;
    const dt = last ? Math.min((ts - last) / 1000, 1 / 30) : 0;
    const raw = last ? (ts - last) / 1000 : 0;
    last = ts;
    if (state === 'run') {
      update(dt); hudScore();
      // 重いときは解像度を少し下げる
      slowF++; if (raw > 1 / 38) slowN++;
      if (slowF >= 90) { if (slowN > 45 && pr > PR_MIN) { pr = Math.max(PR_MIN, pr * 0.82); resize(); } slowF = 0; slowN = 0; }
    }
    animate(dt);
    render();
    schedule();
  }
  function schedule() {
    if (destroyed || raf || !visible || document.hidden) return;
    if (state === 'run' || state === 'title') raf = requestAnimationFrame(frame);
  }
  function kick() { last = 0; schedule(); }
  function run() { state = 'run'; last = 0; startEl.hidden = true; root.classList.remove('idle'); root.classList.add('running'); kick(); }
  function pause() {
    if (state !== 'run') return;
    state = 'pause'; root.classList.remove('running'); showStart('pause');
  }
  function act(a) {
    if (a === 'start' || a === 'again') {
      closeModal(); newGame(); run(); sfx('coin');
      toast(lanes ? '左右スワイプ / ← → でレーン移動、タップでジャンプ! ✨を集めてコンボをつなごう' : 'タップ / スペースでジャンプ! 空中でもう1回。✨を集めてコンボをつなごう');
      if (root.getBoundingClientRect().top < 0) root.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } else if (a === 'resume') run();
    else if (a === 'next') { closeModal(); startStage(stage + 1); run(); }
    else if (a === 'retry') {
      STAGES[stage].items.forEach((_, k) => { delete got[stage + '-' + k]; });
      hearts = 3; score = startScore; sparkles = startSparkles; closeModal(); startStage(stage, true); run();
    } else if (a === 'share') share();
  }

  // ---- 入力(タップ・スワイプ・キーボード)
  const onClick = (e) => { const b = e.target.closest && e.target.closest('[data-g3]'); if (b && (root.contains(b) || modal.contains(b))) act(b.getAttribute('data-g3')); };
  document.addEventListener('click', onClick);
  elPause.addEventListener('click', pause);
  elSound.addEventListener('click', () => { muted = !muted; store('morizo-mute', muted ? '1' : '0'); soundIcon(); if (!muted) sfx('coin'); });
  let ges = null;
  const onDown = (e) => {
    if (state !== 'run' || (e.target.closest && e.target.closest('button'))) return;
    e.preventDefault();
    if (!lanes) { press(); return; }
    ges = { x: e.clientX, y: e.clientY, id: e.pointerId, done: false };
  };
  const onMove = (e) => {
    if (!ges || ges.done || e.pointerId !== ges.id) return;
    const dx = e.clientX - ges.x, dy = e.clientY - ges.y;
    if (Math.abs(dx) > 26 && Math.abs(dx) > Math.abs(dy)) { moveLane(dx > 0 ? 1 : -1); ges.done = true; }
    else if (dy < -30 && Math.abs(dy) > Math.abs(dx)) { press(); ges.done = true; }
  };
  const onUp = (e) => { if (!ges || e.pointerId !== ges.id) return; if (!ges.done && state === 'run') press(); ges = null; };
  root.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  const onKey = (e) => {
    if (state !== 'run' || root.hidden) return;
    if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); if (!e.repeat) press(); }
    else if (lanes && (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A')) { e.preventDefault(); if (!e.repeat) moveLane(-1); }
    else if (lanes && (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D')) { e.preventDefault(); if (!e.repeat) moveLane(1); }
    else if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') pause();
  };
  document.addEventListener('keydown', onKey);
  const onVis = () => { if (document.hidden) pause(); else kick(); };
  document.addEventListener('visibilitychange', onVis);
  document.addEventListener('morizo:pause', pause);
  const io = new IntersectionObserver((en) => { visible = en[0].isIntersecting; if (visible) kick(); else pause(); });
  io.observe(root);
  const ro = new ResizeObserver(() => resize());
  ro.observe(root);

  function resize() {
    const bw = root.clientWidth || 640;
    let bh = bw / (bw < 700 ? V.ratio[0] : V.ratio[1]);
    if (bw >= 700) bh = Math.min(bh, window.innerHeight * 0.74);
    bh = Math.max(240, Math.round(bh));
    W = bw; HH = bh;
    renderer.setPixelRatio(pr);
    renderer.setSize(bw, bh);
    camera.aspect = bw / bh;
    if (lanes) camera.fov = camera.aspect < 1.5 ? 68 : 60;
    camera.updateProjectionMatrix();
    if (composer) { composer.setPixelRatio(pr); composer.setSize(bw, bh); }
    const sc = bh * pr / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    pMat.uniforms.uScale.value = sc;
    [snow, flies].forEach((f) => { if (f) f.material.uniforms.uScale.value = sc; });
    if (state !== 'run') { animate(0); render(); }
  }

  function destroy() {
    destroyed = true;
    if (raf) cancelAnimationFrame(raf);
    clearTimeout(toastTimer);
    document.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVis);
    document.removeEventListener('morizo:pause', pause);
    window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
    io.disconnect(); ro.disconnect();
    clearLevel();
    scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    mats.forEach((m) => m.dispose()); geos.forEach((g) => g.dispose());
    ownTex.forEach((x) => x.dispose());
    [groundMat, pathMat, pMat].forEach((m) => m.dispose());
    if (grass) grass.material.dispose();
    [snow, flies].forEach((f) => { if (f) f.material.dispose(); });
    if (skyDome) skyDome.material.dispose();
    if (envRT) envRT.dispose();
    if (pmrem) pmrem.dispose();
    if (composer) { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); composer.passes.forEach((p) => p.dispose && p.dispose()); }
    if (sky) { sky.material.dispose(); envSky.material.dispose(); }
    renderer.dispose();
    try { renderer.forceContextLoss(); } catch (e) { /* もう失われている */ }
    modal.remove();
    root.innerHTML = '';
    root.classList.remove('g3', 'g3-' + V.key, 'idle', 'running');
  }

  // ---------------------------------------------------------------- はじまり
  if (/[?&]g3test/.test(location.search)) window.__g3 = { go(s2, x) { closeModal(); startStage(s2); if (x) px = x * stageEnd; run(); }, god() { hearts = 99; },
    dbg(k) { if (k === 'grass' && grass) grass.visible = false; if (k === 'shadow') { renderer.shadowMap.enabled = false; scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); }); } if (k === 'fog') scene.fog = null; if (k === 'bloom' && bloom) bloom.enabled = false; if (k === 'pause') state = 'pause'; } };
  soundIcon();
  startStage(0, false, true);
  showStart('title');
  resize();
  kick();
  return { destroy, pause, version: V.key };
}
