// もりぞうラン: 「2D / 3D / CG」の切り替え。3D・CG版は選んだときだけ読み込む(ページを重くしない)
// もりぞうクイズの「3Dパネルバトル」も、選んだときだけ読み込む(minigames.js から呼ぶ)
window.mzQuiz3d = async (el, api) => (await import('./quiz3d.js')).mount(el, api);

const bar = document.querySelector('.gm-ver');
const g2 = document.getElementById('game');
const g3 = document.getElementById('game3d');
const KEY = 'morizo-ver';

function canGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}
function save(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* 保存できない環境 */ } }
function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }

if (bar && g2 && g3 && canGL()) {
  let cur = '2d', ctl = null, token = 0, mod = null;
  const btns = [...bar.querySelectorAll('[data-ver]')];
  const toast = document.getElementById('gm-toast');
  bar.hidden = false;

  const mark = (v) => btns.forEach((b) => { const on = b.dataset.ver === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  const say = (msg) => { if (!toast) return; toast.textContent = msg; toast.classList.add('on'); setTimeout(() => toast.classList.remove('on'), 3200); };

  async function select(v, auto) {
    if (v === cur) return;
    const my = ++token;
    cur = v; mark(v);
    document.dispatchEvent(new CustomEvent('morizo:pause'));
    if (ctl) { try { ctl.destroy(); } catch (e) { /* もう片づいている */ } ctl = null; }
    if (!auto) save(v);
    if (window.mzTrack && !auto) window.mzTrack('game_version', { ver: v });
    if (v === '2d') {
      g3.hidden = true; g3.innerHTML = ''; g2.hidden = false;
      window.dispatchEvent(new Event('resize'));
      return;
    }
    g2.hidden = true; g3.hidden = false;
    g3.classList.add('g3-loading');
    g3.innerHTML = '<div class="g3-wait"><span class="g3-spin"></span><p>' + (v === 'cg' ? 'CGハイグラフィック版' : '3D版') + 'を読み込み中…</p></div>';
    try {
      mod = mod || await import('./game3d.js');
      if (my !== token) return;
      const c = await mod.mount(g3, v);
      if (my !== token) { c.destroy(); return; }
      ctl = c;
    } catch (err) {
      console.error(err);
      if (my !== token) return;
      say('この端末では' + (v === 'cg' ? 'CG' : '3D') + '版を表示できませんでした。2D版で遊んでね');
      cur = '?'; save('2d');
      select('2d', true);
    } finally {
      g3.classList.remove('g3-loading');
    }
  }

  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ver]');
    if (b) select(b.dataset.ver);
  });
  const h = location.hash.replace('#', '');
  const first = h === '3d' || h === 'cg' ? h : saved();
  if (first === '3d' || first === 'cg') select(first, true);
}
