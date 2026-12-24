# -*- coding: utf-8 -*-
"""多ページ版サイトの生成スクリプト。
_build/source.html(旧1枚ページ)から各ブロックを切り出し、
トップ(index.html)+テーマ別8ページを書き出す。共通CSSは assets/style.css。
"""
import io, os, re, json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://kazuma160504-art.github.io/'
# アクセス解析(Google アナリティクス 4)の測定ID(G-から始まる)。空のあいだは解析タグを出さない
GA_ID = 'G-Y8VSGD9P2F'
GA_TAG = (f'<script async src="https://www.googletagmanager.com/gtag/js?id={GA_ID}"></script>\n'
          f"<script>window.dataLayer=window.dataLayer||[];function gtag(){{dataLayer.push(arguments);}}gtag('js',new Date());gtag('config','{GA_ID}');</script>\n") if GA_ID else ''
# Google タグマネージャー(GTM)のコンテナID。GA4などの計測はGTMの管理画面で設定する
GTM_ID = 'GTM-PNG7V8FL'
GTM_HEAD = ("<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});"
            "var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;"
            "j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);"
            f"}})(window,document,'script','dataLayer','{GTM_ID}');</script>\n") if GTM_ID else ''
GTM_BODY = (f'<noscript><iframe src="https://www.googletagmanager.com/ns.html?id={GTM_ID}" height="0" width="0" '
            'style="display:none;visibility:hidden"></iframe></noscript>\n') if GTM_ID else ''
ANALYTICS = bool(GA_ID or GTM_ID)
src = io.open(os.path.join(ROOT, '_build', 'source.html'), encoding='utf-8').read()

# ---------------------------------------------------------------- アイコン
# <i data-lucide="名前"> をビルド時にインラインSVGへ置き換える(実行時のCDN読み込みをなくす)。
# 素材は lucide-static@0.469.0 の icons/*.svg から、使うものだけを _build/icons/ に置いている(ISC License)。
ICON_DIR = os.path.join(ROOT, '_build', 'icons')
ICON_ALIASES = {'bar-chart-3': 'chart-column', 'pie-chart': 'chart-pie'}  # lucide の旧名
_icon_cache = {}

def icon_svg(name, extra=''):
    if name not in _icon_cache:
        raw = io.open(os.path.join(ICON_DIR, ICON_ALIASES.get(name, name) + '.svg'), encoding='utf-8').read()
        inner = re.search(r'<svg[^>]*>(.*)</svg>', raw, re.S).group(1)
        _icon_cache[name] = ''.join(line.strip() for line in inner.splitlines())
    cls = f'lucide lucide-{name}'
    m = re.search(r' class="([^"]*)"', extra)
    if m:
        cls += ' ' + m.group(1)
        extra = extra.replace(m.group(0), '')
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" '
            'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" '
            f'data-lucide="{name}" class="{cls}" aria-hidden="true"{extra}>{_icon_cache[name]}</svg>')

def inline_icons(html):
    return re.sub(r'<i data-lucide="([a-z0-9-]+)"([^>]*)></i>', lambda m: icon_svg(m.group(1), m.group(2)), html)

def write(name, html):
    io.open(os.path.join(ROOT, name), 'w', encoding='utf-8', newline='\n').write(html)

def take(start, end, s=src, include_start=True):
    i = s.index(start)
    j = s.index(end, i + len(start))
    return s[i if include_start else i + len(start):j]

css_old = take('<style>', '</style>', include_start=False)
about_inner = take('    <div class="about-flex fade">', '  </div>\n</section>')
research = take('    <div class="act-lead fade">', '    <h3 class="works-sub fade" style="margin-top:56px">そのほかの活動</h3>')
other_orgs = take('    <h3 class="works-sub fade" style="margin-top:56px">そのほかの活動</h3>', '    <h3 class="works-sub fade" style="margin-top:56px">コミュニティ活動</h3>')
community = take('    <div class="org-grid">\n      <a class="org fade" href="https://x.com/balloonersdao" target="_blank" rel="noopener">\n        <img class="org-img" src="assets/photos/ballooners-dao.webp"', '  </div>\n</section>')
awards = take('    <div class="award-list">', '  </div>\n</section>')
hobbies = take('    <div class="hobby-grid">', '  </div>\n</section>')
gallery = take('    <div class="gallery fade">', '  </div>\n</section>')
skills = take('    <div class="skill-grid">', '  </div>\n</section>')
works = take('    <h3 class="works-sub fade">ショート動画</h3>', '  </div>\n</section>')
# Kindle出版の2冊目(占いの本。Amazonのページは未確認のためリンクなし)
KINDLE2 = '''    <div class="kindle-card fade" style="margin-top:16px">
      <div class="kindle-cover" style="display:flex;align-items:center;justify-content:center;background:linear-gradient(160deg,#22305a,#0b1020);color:#f3e7b3;font-family:'Zen Kaku Gothic New',sans-serif;font-weight:900;font-size:22px;line-height:1.5;text-align:center;letter-spacing:.08em">まるごと<br>占い大全</div>
      <div class="kindle-body">
        <span class="tag" style="align-self:flex-start">KINDLE</span>
        <h4>まるごと占い大全</h4>
        <p class="meta">占いの本 / Amazon Kindleで出版</p>
      </div>
    </div>
'''
_k = '    </a>\n\n    <h3 class="works-sub fade">note'
assert works.count(_k) == 1
works = works.replace(_k, '    </a>\n' + KINDLE2 + '\n    <h3 class="works-sub fade">note')
services = take('    <div class="svc-grid">', '  </div>\n</section>')
services = services.replace('<li>Kindle出版『ぼんやり、いいじゃない: なんでもない日の処方箋』</li>', '<li>Kindle出版『ぼんやり、いいじゃない: なんでもない日の処方箋』『まるごと占い大全』</li>')
contact_box = take('    <div class="contact-box fade">', '    <div class="hub">')
hub = take('    <div class="hub">', '  </div>\n</section>')

# 旧ギャラリーのfigureを抜き出して再利用
gal_figs = re.findall(r'      <figure>.*?</figure>', gallery)

# ---------------------------------------------------------------- CSS
css_new = css_old + '''
/* ================= multi-page additions ================= */
.nav ul{gap:16px}
.nav .logo{display:flex;align-items:center;gap:8px}
.nav .logo i{width:18px;height:18px;color:var(--accent)}
/* 写実的な草木フレーム */
.nature{position:absolute;pointer-events:none;z-index:1;filter:drop-shadow(0 10px 18px rgba(30,70,20,.18))}
.nature.tl{top:-70px;left:-90px;width:min(330px,44vw);transform-origin:10% 0;animation:sway 9s ease-in-out infinite}
.nature.br{right:-70px;bottom:-30px;width:min(420px,52vw);transform:rotate(200deg);transform-origin:90% 100%;animation:sway2 11s ease-in-out infinite}
.nature.tr{top:-30px;right:-50px;width:min(260px,40vw);transform:scaleX(-1) rotate(8deg);animation:sway3 10s ease-in-out infinite}
.nature.bl{left:-30px;bottom:-20px;width:min(200px,34vw);transform:rotate(-18deg)}
@keyframes sway{0%,100%{transform:rotate(0)}50%{transform:rotate(2.2deg)}}
@keyframes sway2{0%,100%{transform:rotate(200deg)}50%{transform:rotate(197deg)}}
@keyframes sway3{0%,100%{transform:scaleX(-1) rotate(8deg)}50%{transform:scaleX(-1) rotate(5deg)}}
@media (prefers-reduced-motion:reduce){.nature{animation:none!important}}
.hero{background:
    linear-gradient(115deg,rgba(246,251,240,.96) 0%,rgba(243,249,236,.9) 45%,rgba(236,247,226,.55) 100%),
    url(nature/canopy-light.webp) center/cover no-repeat}
.hero::before{z-index:0}
.hero .role{background:rgba(255,255,255,.85);backdrop-filter:blur(4px)}
.nav .logo b{font-weight:900}
.hero-inner{z-index:2}
section{position:relative;overflow:hidden}
.wrap{position:relative;z-index:2}
/* テーマアイコン */
.theme-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:18px}
@media (max-width:900px){.theme-grid{grid-template-columns:repeat(2,1fr)}}
@media (max-width:560px){.theme-grid{grid-template-columns:1fr;gap:10px}}
.theme{position:relative;display:flex;flex-direction:column;gap:10px;background:var(--card);border:1px solid var(--line);border-radius:20px;padding:22px 20px 18px;color:var(--text);overflow:hidden;transition:transform .35s ease,box-shadow .35s ease,border-color .35s ease}
.theme::after{content:"";position:absolute;right:-30px;bottom:-30px;width:120px;height:120px;background:url(nature/sprout.webp) center/contain no-repeat;opacity:.09;transform:rotate(-20deg);transition:opacity .35s ease,transform .35s ease}
.theme:hover{transform:translateY(-6px);box-shadow:0 18px 36px rgba(40,90,30,.14);border-color:var(--accent);opacity:1}
.theme:hover::after{opacity:.22;transform:rotate(-8deg) scale(1.08)}
.theme .ti{width:58px;height:58px;border-radius:18px;display:flex;align-items:center;justify-content:center;background:linear-gradient(140deg,#8cc63f,#3c9a3f);color:#fff;box-shadow:0 8px 18px rgba(60,154,63,.28)}
.theme .ti i,.theme .ti svg{width:28px;height:28px;stroke-width:1.8}
.theme .tn{font-size:11px;font-weight:700;color:var(--accent);letter-spacing:.2em}
.theme h3{font-size:17px;line-height:1.45}
.theme p{color:var(--muted);font-size:12.8px;line-height:1.7;flex:1}
.theme .go{display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700;color:var(--accent)}
.theme .go i,.theme .go svg{width:15px;height:15px;transition:transform .3s}
.theme:hover .go svg{transform:translateX(4px)}
/* スマホ: アイコン・見出し・説明・矢印を横に並べた1列のリスト */
@media (max-width:560px){
  .theme{display:grid;grid-template-columns:46px 1fr 18px;grid-template-areas:"ti tn go" "ti h3 go" "ti p go";gap:2px 14px;align-items:center;padding:14px 14px 14px 16px;border-radius:16px}
  .theme:hover{transform:none}
  .theme::after{width:80px;height:80px;right:-18px;bottom:-26px}
  .theme .ti{grid-area:ti;width:46px;height:46px;border-radius:14px}
  .theme .ti svg{width:23px;height:23px}
  .theme .tn{grid-area:tn;font-size:10.5px;letter-spacing:.16em}
  .theme h3{grid-area:h3;font-size:15.5px}
  .theme p{grid-area:p;font-size:12.5px;line-height:1.6}
  .theme .go{grid-area:go;font-size:0;gap:0}
  .theme .go svg{width:18px;height:18px}
}
/* ハイライト */
.news{display:grid;gap:12px;max-width:860px}
.news a{display:flex;gap:16px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 18px;color:var(--text);transition:border-color .3s,transform .3s}
.news a:hover{border-color:var(--accent);transform:translateX(4px);opacity:1}
.news time{flex:0 0 74px;color:var(--accent);font-weight:700;font-size:13px}
.news span{font-size:14.5px}
.news i,.news svg{margin-left:auto;width:16px;height:16px;color:var(--accent);flex:0 0 auto}
/* 下層ページのバナー */
.page-hero{position:relative;overflow:hidden;padding:130px 20px 64px;background:
    linear-gradient(180deg,rgba(243,249,236,.82),rgba(243,249,236,.95)),
    url(nature/canopy-sky.webp) center/cover no-repeat}
.page-hero .wrap{display:flex;gap:22px;align-items:center}
.page-hero .ti{flex:0 0 78px;width:78px;height:78px;border-radius:24px;display:flex;align-items:center;justify-content:center;background:linear-gradient(140deg,#8cc63f,#3c9a3f);color:#fff;box-shadow:0 10px 24px rgba(60,154,63,.3)}
.page-hero .ti svg{width:38px;height:38px;stroke-width:1.7}
.page-hero h1{font-size:clamp(26px,5.5vw,40px);font-weight:900;letter-spacing:.04em}
.page-hero p{color:var(--muted);margin-top:6px;max-width:640px}
.crumb{font-size:12px;color:var(--muted);margin-bottom:6px}
.crumb a{color:var(--accent)}
@media (max-width:560px){.page-hero .wrap{flex-direction:column;align-items:flex-start}.page-hero{padding-top:96px}.nav ul{display:none}.theme-tabs{top:50px}}
/* テーマ切替タブ */
.theme-tabs{position:sticky;top:53px;z-index:90;background:rgba(243,249,236,.92);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
.theme-tabs .in{max-width:1080px;margin:0 auto;display:flex;gap:6px;overflow-x:auto;padding:8px 16px;scrollbar-width:none}
.theme-tabs .in::-webkit-scrollbar{display:none}
.theme-tabs a{flex:0 0 auto;display:flex;align-items:center;gap:6px;font-size:12.5px;color:var(--muted);padding:6px 12px;border-radius:999px;border:1px solid transparent}
.theme-tabs a svg{width:15px;height:15px}
.theme-tabs a:hover{color:var(--accent);opacity:1}
.theme-tabs a.on{background:var(--accent);color:#fff}
/* 前後ナビ */
.pn{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:20px}
.pn a{display:flex;flex-direction:column;gap:4px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 20px;color:var(--text)}
.pn a:hover{border-color:var(--accent);opacity:1}
.pn small{color:var(--accent);font-size:11.5px;font-weight:700;letter-spacing:.14em}
.pn .next{text-align:right}
/* Instagram投稿 */
.ig-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:16px}
.ig{display:flex;flex-direction:column;background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden;color:var(--text);transition:transform .3s,border-color .3s}
.ig:hover{transform:translateY(-4px);border-color:var(--accent);opacity:1}
.ig img{width:100%;aspect-ratio:1;object-fit:cover;display:block}
.ig .b{padding:12px 14px 14px;display:flex;flex-direction:column;gap:4px}
.ig time{color:var(--accent);font-size:12px;font-weight:700}
.ig p{font-size:13.5px;line-height:1.65}
.ig .src{font-size:11.5px;color:var(--muted);display:flex;align-items:center;gap:4px;margin-top:2px}
.ig .src svg{width:13px;height:13px}
/* GREEN VIBES */
.yt-card{display:flex;gap:22px;align-items:center;background:linear-gradient(120deg,#1f4d24,#3c9a3f 60%,#8cc63f);color:#fff;border-radius:20px;padding:26px 28px;position:relative;overflow:hidden}
.yt-card::after{content:"";position:absolute;right:-40px;top:-30px;width:260px;height:260px;background:url(nature/branch.webp) center/contain no-repeat;opacity:.25}
.yt-card .ti{flex:0 0 70px;height:70px;border-radius:20px;background:rgba(255,255,255,.16);display:flex;align-items:center;justify-content:center}
.yt-card .ti svg{width:36px;height:36px}
.yt-card h3{font-size:20px}
.yt-card p{opacity:.9;font-size:14px;margin-top:4px}
.yt-card .btn{background:#fff;color:#1f4d24;margin-top:14px}
@media (max-width:560px){.yt-card{flex-direction:column;align-items:flex-start}}
.hub-col h3{display:flex;align-items:center;gap:6px}
footer .mini{display:flex;flex-wrap:wrap;justify-content:center;gap:14px;margin-bottom:12px}
footer .mini a{color:var(--muted);font-size:12px}
.artwork{display:grid;grid-template-columns:minmax(260px,420px) 1fr;gap:40px;align-items:center}
.art-frame{margin:0;background:#fff;padding:14px;border-radius:6px;box-shadow:0 22px 50px rgba(30,60,20,.18),0 0 0 1px var(--line);transform:rotate(-1deg);transition:transform .4s}
.art-frame:hover{transform:rotate(0) scale(1.02)}
.art-frame img{width:100%;display:block;cursor:zoom-in}
.art-body h3{font-size:clamp(22px,4vw,30px);margin:10px 0 12px;font-family:"Zen Kaku Gothic New",sans-serif}
.art-body p{color:var(--muted);font-size:14.5px}
.art-meta{list-style:none;margin-top:16px;display:grid;gap:8px;font-size:13.5px}
.art-meta li{display:flex;align-items:center;gap:8px}
.art-meta svg{width:17px;height:17px;color:var(--accent)}
@media (max-width:720px){.artwork{grid-template-columns:1fr}.art-frame{max-width:380px;margin:0 auto}}
/* 数字で見る */
.stat-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
@media (max-width:820px){.stat-grid{grid-template-columns:repeat(2,1fr)}}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:20px;display:flex;flex-direction:column;gap:6px;position:relative;overflow:hidden}
.kpi .ki{width:40px;height:40px;border-radius:12px;background:var(--accent-dim);color:var(--accent);display:flex;align-items:center;justify-content:center}
.kpi .ki svg{width:20px;height:20px}
.kpi .kv{font-family:"Zen Kaku Gothic New",sans-serif;font-weight:900;font-size:clamp(28px,5vw,40px);line-height:1.1;color:var(--text)}
.kpi .kv small{font-size:.45em;color:var(--muted);margin-left:2px;font-weight:700}
.kpi .kl{font-size:13px;font-weight:700}
.kpi .kd{font-size:11.5px;color:var(--muted);line-height:1.6}
a.kpi{color:var(--text);transition:transform .3s ease,box-shadow .3s ease,border-color .3s ease}
a.kpi:hover{transform:translateY(-4px);box-shadow:0 14px 28px rgba(40,90,30,.12);border-color:var(--accent);opacity:1}
.kpi .kgo{position:absolute;top:20px;right:18px;width:18px;height:18px;color:var(--accent);opacity:.5;transition:opacity .3s,transform .3s}
a.kpi:hover .kgo{opacity:1;transform:translateX(3px)}
/* 強み(ストレングスファインダー) */
.str-lead{font-size:14.5px;max-width:760px;margin-bottom:16px}
.str-lead b{color:#2f7fc1}
.dom-bar{display:flex;height:12px;border-radius:999px;overflow:hidden;max-width:760px;gap:2px}
.dom-legend{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:12px;color:var(--muted);margin:8px 0 26px}
.dom-legend span{display:inline-flex;align-items:center;gap:6px}
.dom-legend i{width:10px;height:10px;border-radius:3px;display:inline-block}
.str-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:14px}
@media (max-width:980px){.str-grid{grid-template-columns:repeat(2,1fr)}}
@media (max-width:560px){.str-grid{grid-template-columns:1fr}}
.str{background:var(--card);border:1px solid var(--line);border-top:4px solid var(--c);border-radius:16px;padding:18px 18px 20px;display:flex;flex-direction:column}
.str .rk{font-family:"Zen Kaku Gothic New",sans-serif;font-weight:900;font-size:30px;line-height:1;color:var(--c)}
.str h3{font-size:18px;margin-top:8px}
.str .en{font-size:11.5px;color:var(--muted);letter-spacing:.04em}
.str .dm{align-self:flex-start;font-size:11px;font-weight:700;color:#fff;background:var(--c);border-radius:999px;padding:1px 10px;margin-top:8px}
.str p{font-size:13px;color:var(--muted);line-height:1.75;margin-top:10px}
@media (max-width:560px){
  .str{display:grid;grid-template-columns:auto 1fr auto;grid-template-areas:"rk h3 dm" "rk en dm" "p p p";column-gap:12px;padding:14px 16px 16px}
  .str .rk{grid-area:rk;align-self:center;font-size:32px}
  .str h3{grid-area:h3;margin-top:0;font-size:17px}
  .str .en{grid-area:en}
  .str .dm{grid-area:dm;align-self:center;margin-top:0}
  .str p{grid-area:p;margin-top:8px}
}
.str-next{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:18px;font-size:13px}
.str-next b{color:var(--muted);font-size:12px;letter-spacing:.06em;margin-right:4px}
.str-next span{background:var(--card);border:1px solid var(--line);border-left:4px solid var(--c);border-radius:8px;padding:3px 10px}
.str-note{font-size:11.5px;color:var(--muted);margin-top:16px}
/* 文中リンク・リンク化したカード */
.il{color:inherit;text-decoration:underline;text-decoration-color:rgba(60,154,63,.45);text-decoration-thickness:1.5px;text-underline-offset:3px}
.il:hover{color:var(--accent);opacity:1}
a.hobby{display:block;color:var(--text);transition:border-color .3s ease,transform .3s ease}
a.hobby:hover{border-color:var(--accent);transform:translateY(-3px);opacity:1}
a.svc{display:block;color:var(--text)}
a.svc:hover{opacity:1}
/* 活動の広がり: 立体的な軌道の図(中心の球・傾いたリング・浮かぶカード) */
.orbit{--cx:50%;--cy:50%;position:relative;aspect-ratio:2/1;max-width:980px;margin:8px auto 4px;perspective:1000px;isolation:isolate}
.orbit::before{content:"";position:absolute;inset:2% 6%;background:radial-gradient(ellipse at 50% 52%,rgba(140,198,63,.24),rgba(140,198,63,0) 66%);z-index:-2}
.orbit-floor{position:absolute;left:var(--cx);top:var(--cy);width:70%;aspect-ratio:1;border-radius:50%;transform:translate(-50%,-50%) rotateX(74deg);background:radial-gradient(circle,rgba(60,154,63,.2),rgba(60,154,63,.07) 42%,rgba(60,154,63,0) 70%);z-index:-1}
.ring{position:absolute;left:var(--cx);top:var(--cy);aspect-ratio:1;border-radius:50%;border:1.5px solid rgba(60,154,63,.3);transform:translate(-50%,-50%) rotateX(72deg);animation:ring-spin 36s linear infinite;pointer-events:none}
.ring.r1{width:30%}
.ring.r2{width:52%;border-style:dashed;border-color:rgba(60,154,63,.38);animation-duration:64s;animation-direction:reverse}
.ring.r3{width:76%;border-color:rgba(60,154,63,.2);animation-duration:90s}
@keyframes ring-spin{from{transform:translate(-50%,-50%) rotateX(72deg) rotateZ(0)}to{transform:translate(-50%,-50%) rotateX(72deg) rotateZ(360deg)}}
.orbit-beams{position:absolute;inset:0;width:100%;height:100%;overflow:visible;z-index:0;pointer-events:none}
.orbit-beams line{stroke:var(--c);stroke-width:2;stroke-opacity:.5;stroke-linecap:round;stroke-dasharray:3 7;vector-effect:non-scaling-stroke;animation:beam-flow 1.4s linear infinite}
@keyframes beam-flow{to{stroke-dashoffset:-20}}
.orbit-core{position:absolute;left:var(--cx);top:var(--cy);width:clamp(96px,15.5%,152px);aspect-ratio:1;transform:translate(-50%,-50%);z-index:2}
.core-ball{position:absolute;inset:0;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-align:center;
  background:radial-gradient(circle at 32% 28%,#d2f7ad 0%,#86cf5f 20%,#3c9a3f 52%,#256d2b 82%,#1a4f1f 100%);
  box-shadow:inset -10px -16px 26px rgba(10,40,10,.35),inset 6px 8px 16px rgba(255,255,255,.35),0 24px 38px -12px rgba(30,90,35,.6);animation:core-float 5s ease-in-out infinite}
.core-ball::before{content:"";position:absolute;top:10%;left:19%;width:36%;height:21%;border-radius:50%;background:radial-gradient(ellipse,rgba(255,255,255,.8),rgba(255,255,255,0) 70%);transform:rotate(-24deg)}
.core-ball b{position:relative;font-family:'Zen Kaku Gothic New',sans-serif;font-weight:900;font-size:clamp(15px,2.1vw,22px);letter-spacing:.04em;text-shadow:0 2px 6px rgba(0,0,0,.25)}
.core-ball small{position:relative;font-size:11px;opacity:.92}
.core-shadow{position:absolute;left:14%;right:14%;bottom:-20%;height:14%;border-radius:50%;background:radial-gradient(ellipse,rgba(30,60,30,.38),rgba(30,60,30,0) 70%);animation:core-shadow 5s ease-in-out infinite;z-index:-1}
@keyframes core-float{50%{transform:translateY(-8px)}}
@keyframes core-shadow{50%{transform:scale(.8);opacity:.65}}
.orbit-node{position:absolute;left:calc(var(--x) * 1%);top:calc(var(--y) * 1%);width:max-content;transform:translate(-50%,-50%);z-index:3;color:var(--text)}
.orbit-node:hover{opacity:1}
.orbit-node::before{content:"";position:absolute;left:16%;right:16%;bottom:-16px;height:12px;border-radius:50%;background:radial-gradient(ellipse,var(--c),transparent 70%);opacity:.22}
.orbit-float{display:block;animation:node-float 6s ease-in-out infinite;animation-delay:var(--d)}
@keyframes node-float{50%{transform:translateY(-7px)}}
.orbit-card{position:relative;display:flex;align-items:center;gap:12px;padding:12px 30px 12px 14px;white-space:nowrap;border-radius:16px;
  background:linear-gradient(150deg,rgba(255,255,255,.98),rgba(255,255,255,.84));border:1px solid #fff;
  box-shadow:0 18px 30px -18px var(--c),0 4px 12px rgba(30,51,34,.08),inset 0 -3px 0 rgba(0,0,0,.05);
  -webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);transition:transform .35s ease,box-shadow .35s ease}
a.orbit-node:hover .orbit-card,a.orbit-node:focus-visible .orbit-card{transform:translateY(-6px) scale(1.04);box-shadow:0 26px 36px -18px var(--c),0 8px 20px rgba(30,51,34,.12),inset 0 -3px 0 rgba(0,0,0,.05)}
.orbit-ic{flex:none;width:42px;height:42px;border-radius:13px;display:grid;place-items:center;color:#fff;background:var(--c);
  background:linear-gradient(145deg,color-mix(in srgb,var(--c) 55%,#fff),var(--c) 58%,color-mix(in srgb,var(--c) 78%,#000));
  box-shadow:inset 0 2px 3px rgba(255,255,255,.45),inset 0 -3px 6px rgba(0,0,0,.18),0 8px 14px -6px var(--c)}
.orbit-ic svg{width:21px;height:21px}
.orbit-tx{min-width:0}
.orbit-tx b{display:block;font-size:15px;line-height:1.3}
.orbit-tx small{display:block;font-size:11.5px;color:var(--muted);line-height:1.4;margin-top:2px}
.orbit-go{position:absolute;right:11px;top:50%;margin-top:-.75em;line-height:1.5;color:var(--c);font-weight:700;opacity:.35;transition:opacity .3s ease,transform .3s ease}
.orbit-node:hover .orbit-go{opacity:1;transform:translateX(3px)}
.orbit-node.nolink .orbit-card{padding-right:14px}
.bm-m{display:none}
@media (max-width:800px){
  .orbit.stack{aspect-ratio:auto;height:var(--mh);--cy:var(--mcy)}
  .orbit.stack .orbit-node{left:calc(var(--mx) * 1%);top:calc(var(--my) * 1%)}
  .orbit.stack .orbit-card{padding:9px 11px 9px 10px;gap:8px;border-radius:14px}
  .orbit.stack .orbit-ic{width:32px;height:32px;border-radius:10px}
  .orbit.stack .orbit-ic svg{width:17px;height:17px}
  .orbit.stack .orbit-tx b{font-size:13px}
  .orbit.stack .orbit-tx small{font-size:10.5px}
  .orbit.stack .orbit-go{display:none}
  .orbit.stack .ring.r1{width:40%}.orbit.stack .ring.r2{width:66%}.orbit.stack .ring.r3{width:94%}
  .orbit.stack .orbit-floor{width:100%}
  .orbit.stack .bm-d{display:none}.orbit.stack .bm-m{display:block}
}
@media (max-width:640px){
  .orbit:not(.stack){aspect-ratio:1/1.22;--cy:56%}
  .orbit-node{left:calc(var(--mx) * 1%);top:calc(var(--my) * 1%)}
  .orbit-card{padding:9px 11px 9px 10px;gap:8px;border-radius:14px}
  .orbit-ic{width:32px;height:32px;border-radius:10px}
  .orbit-ic svg{width:17px;height:17px}
  .orbit-tx b{font-size:13px}
  .orbit-tx small{font-size:10.5px}
  .orbit-go{display:none}
  .ring.r1{width:40%}.ring.r2{width:66%}.ring.r3{width:94%}
  .orbit-floor{width:100%}
  .bm-d{display:none}.bm-m{display:block}
}
@media (prefers-reduced-motion:reduce){.ring,.core-ball,.core-shadow,.orbit-float,.orbit-beams line{animation:none}}
/* トップのゲーム入口 */
.game-band{position:relative;padding:34px 20px 8px}
.game-promo{display:grid;grid-template-columns:1.25fr 1fr;align-items:center;gap:28px;max-width:1000px;margin:0 auto;padding:18px;border-radius:24px;color:var(--text);
  background:linear-gradient(135deg,#ffffff,#eef8e4);border:1px solid var(--line);box-shadow:0 18px 40px -22px rgba(30,90,35,.45);transition:transform .35s ease,box-shadow .35s ease}
.game-promo:hover{opacity:1;transform:translateY(-4px);box-shadow:0 26px 48px -22px rgba(30,90,35,.55)}
.gp-img{position:relative;display:block;border-radius:16px;overflow:hidden;aspect-ratio:960/436}
.gp-img img{display:block;width:100%;height:100%;object-fit:cover;transition:transform .6s ease}
.game-promo:hover .gp-img img{transform:scale(1.04)}
.gp-play{position:absolute;left:50%;top:50%;width:62px;height:62px;margin:-31px 0 0 -31px;padding-left:4px;border-radius:50%;display:grid;place-items:center;font-size:22px;color:#fff;
  background:rgba(60,154,63,.92);box-shadow:0 0 0 8px rgba(255,255,255,.55),0 10px 24px rgba(30,90,35,.4);animation:gp-pulse 2.4s ease-in-out infinite}
@keyframes gp-pulse{50%{box-shadow:0 0 0 15px rgba(255,255,255,.2),0 10px 24px rgba(30,90,35,.4)}}
.gp-tx{display:flex;flex-direction:column;align-items:flex-start;gap:8px}
.gp-kick{font-size:11.5px;font-weight:700;letter-spacing:.2em;color:#fff;background:linear-gradient(90deg,#e07b24,#f0a43a);border-radius:999px;padding:3px 12px}
.gp-tx b{font-family:'Zen Kaku Gothic New',sans-serif;font-weight:900;font-size:clamp(26px,3.2vw,34px);color:var(--accent);line-height:1.25}
.gp-lead{font-size:14px;color:var(--muted);line-height:1.8}
.btn-game{color:#fff;background:linear-gradient(90deg,#e07b24,#f0a43a);box-shadow:0 8px 18px -8px rgba(224,123,36,.7)}
.btn-game:hover{opacity:.92}
.gp-btn{display:inline-flex;align-items:center;gap:8px;margin-top:6px;border-radius:999px}
.gp-btn svg{width:18px;height:18px}
@media (max-width:720px){.game-promo{grid-template-columns:1fr;gap:14px;padding:12px}.gp-tx{padding:0 6px 8px}}
@media (prefers-reduced-motion:reduce){.gp-play{animation:none}}
/* エフェクト: スクロールの進み具合・舞う葉っぱ・カードの立体チルト・名前の登場 */
.scroll-progress{position:fixed;top:0;left:0;right:0;height:3px;z-index:200;pointer-events:none;transform-origin:0 50%;transform:scaleX(0);background:linear-gradient(90deg,#c5e86c,#8cc63f,#3c9a3f);box-shadow:0 0 8px rgba(140,198,63,.6)}
.leaf-fx{position:absolute;inset:0;z-index:1;pointer-events:none}
.page-hero .wrap,.hero-inner{position:relative;z-index:2}
.fx-tilt:hover{transition:transform .12s ease-out,box-shadow .35s ease,border-color .35s ease}
.fx-glare{position:absolute;inset:0;border-radius:inherit;pointer-events:none;opacity:0;transition:opacity .3s ease;z-index:3}
.hero h1 .ch{display:inline-block;opacity:0;transform:translateY(.45em) rotate(-8deg);animation:ch-in .7s cubic-bezier(.2,.8,.25,1.25) forwards;animation-delay:calc(.35s + var(--i) * .12s)}
@keyframes ch-in{to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.hero h1 .ch{opacity:1;transform:none;animation:none}}
/* トップの名前: 大きな名前・マーカー線・役割のタグ・背景の英字 */
.hero-kicker{display:flex;align-items:center;gap:12px;font-size:12px;font-weight:700;letter-spacing:.42em;color:var(--accent);margin-bottom:12px;opacity:0;animation:rise .8s ease .1s forwards}
.hero-kicker::before{content:"";width:40px;height:2px;border-radius:2px;background:linear-gradient(90deg,#c5e86c,#3c9a3f)}
.hero h1{display:inline-block;position:relative;isolation:isolate;font-size:clamp(72px,11.5vw,132px);line-height:1.05;letter-spacing:.02em;color:#17301c;padding:0 .04em .04em 0}
.hero h1 .ch:nth-child(2){margin-left:.16em}
.hero h1::after{content:"";position:absolute;left:0;right:-.06em;bottom:.05em;height:.16em;border-radius:99px;z-index:-1;background:linear-gradient(90deg,rgba(197,232,108,.9),rgba(140,198,63,.5));transform-origin:0 50%;transform:scaleX(0);animation:hl-draw .9s cubic-bezier(.6,0,.2,1) 1s forwards}
@keyframes hl-draw{to{transform:scaleX(1)}}
.hero-roles{display:flex;flex-wrap:wrap;gap:8px;margin-top:22px;opacity:0;animation:rise .8s ease .45s forwards}
.hero-roles span{font-size:13px;font-weight:700;letter-spacing:.1em;padding:6px 16px;border-radius:999px;color:#2c5a31;background:rgba(255,255,255,.78);border:1px solid rgba(60,154,63,.28);backdrop-filter:blur(4px)}
.hero .copy{margin-top:20px;line-height:1.6}
.hero-bgname{position:absolute;left:0;bottom:-.14em;z-index:1;white-space:nowrap;font-size:clamp(84px,15vw,220px);font-weight:900;letter-spacing:.04em;line-height:1;color:transparent;-webkit-text-stroke:1.5px rgba(60,154,63,.17);pointer-events:none;user-select:none;animation:bg-drift 36s linear infinite alternate}
@keyframes bg-drift{to{transform:translateX(-14%)}}
@media (prefers-reduced-motion:reduce){.hero h1::after{transform:none;animation:none}.hero-bgname{animation:none}}
/* いま取り組んでいる研究(分野ごとのカード) */
.rnow-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:16px;margin-top:26px}
.rnow{position:relative;display:flex;gap:14px;align-items:flex-start;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px 18px 18px 22px;overflow:hidden;color:var(--text)}
.rnow::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--c)}
.rnow-ic{flex:none;width:42px;height:42px;border-radius:12px;display:grid;place-items:center;color:#fff;background:var(--c);box-shadow:inset 0 2px 3px rgba(255,255,255,.4),inset 0 -3px 6px rgba(0,0,0,.15),0 8px 14px -8px var(--c)}
.rnow-ic svg{width:21px;height:21px}
.rnow-f{display:block;font-weight:700;font-size:15.5px}
.rnow ul{list-style:none;padding:0;margin:6px 0 0}
.rnow li{position:relative;padding-left:14px;font-size:13.5px;color:var(--muted);line-height:1.7}
.rnow li::before{content:"";position:absolute;left:0;top:.72em;width:6px;height:6px;border-radius:50%;background:var(--c)}
.rnow a.il{color:inherit}
/* 講演会のポスター(2枚並び) */
.org-posters{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px;background:linear-gradient(135deg,#e8f1fb,#dfeaf7)}
.org-posters img{display:block;width:100%;aspect-ratio:720/1018;object-fit:cover;border-radius:8px;cursor:zoom-in;box-shadow:0 6px 14px -8px rgba(20,60,120,.5)}
/* SCSの活動の場所 */
.places{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;margin-top:26px}
.place-group{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px 20px}
.place-group h3{display:flex;align-items:center;gap:8px;font-size:15px;color:var(--accent)}
.place-group h3 svg{width:18px;height:18px}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.chips span{background:var(--accent-dim);border-radius:999px;padding:5px 12px;font-size:13px;font-weight:700;color:var(--text)}
.place-note{font-size:12.5px;color:var(--muted);margin-top:10px;line-height:1.7}
/* このページの目次(長いページの上に) */
.page-toc{padding:14px 20px 0}
.page-toc .in{max-width:1080px;margin:0 auto;display:flex;gap:8px;align-items:center;overflow-x:auto;scrollbar-width:none;padding-bottom:4px}
.page-toc .in::-webkit-scrollbar{display:none}
.page-toc .toc-label{flex:none;font-size:11px;font-weight:700;letter-spacing:.12em;color:var(--muted)}
.page-toc a{flex:none;font-size:12.5px;font-weight:700;color:var(--accent);background:#fff;border:1px solid var(--line);border-radius:999px;padding:6px 12px;white-space:nowrap}
.page-toc a:hover{border-color:var(--accent);opacity:1}
section{scroll-margin-top:110px}
@media (max-width:560px){section{padding:56px 16px}.sec-title{margin-bottom:26px}}
/* カードの絞り込み */
.filter-bar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:22px}
.filter-bar button{border:1px solid var(--line);background:#fff;border-radius:999px;padding:7px 14px;font:inherit;font-size:13px;font-weight:700;color:var(--text);cursor:pointer}
.filter-bar button small{color:var(--muted);font-weight:500;margin-left:4px}
.filter-bar button.on{background:var(--accent);border-color:var(--accent);color:#fff}
.filter-bar button.on small{color:#e9f6dc}
/* もりぞーを探せ */
.hunt-hint{max-width:1000px;margin:14px auto 0;text-align:center;font-size:13.5px;color:var(--muted);background:#fff;border:1px dashed var(--line);border-radius:14px;padding:10px 14px}
.hunt-hint b{color:var(--accent)}
.morizo{position:absolute;z-index:6;width:40px;height:50px;padding:0;border:0;background:none;cursor:pointer;filter:drop-shadow(0 3px 3px rgba(0,0,0,.2));animation:mz-bob 2.6s ease-in-out infinite;-webkit-tap-highlight-color:transparent}
.morizo svg{display:block;width:100%;height:100%}
.morizo.in-br{right:8px;bottom:6px}.morizo.in-bl{left:8px;bottom:6px}.morizo.in-tr{right:8px;top:6px}
.morizo.peek-tr{right:18px;top:-36px}.morizo.peek-tl{left:18px;top:-36px}
.morizo.done{opacity:.6}
.morizo.jump{animation:mz-jump .7s ease}
@keyframes mz-bob{50%{transform:translateY(-3px)}}
.morizo.hint{animation:mz-hint .9s ease-in-out 5}
@keyframes mz-hint{50%{transform:scale(1.4) rotate(-8deg);filter:drop-shadow(0 0 10px #ffd54f) drop-shadow(0 0 4px #ffb300)}}
.hunt-hintbtn{display:block;width:100%;margin:0 0 10px;padding:8px 10px;border:0;border-radius:10px;background:#fff6d6;color:#7a5200;font:inherit;font-weight:700;cursor:pointer}
.hunt-hintbtn:hover{background:#ffedb0}
@keyframes mz-jump{30%{transform:translateY(-20px) rotate(-12deg) scale(1.2)}65%{transform:translateY(0) rotate(8deg) scale(1)}}
.hunt-badge{position:fixed;left:12px;bottom:12px;z-index:150;display:flex;align-items:center;gap:6px;border:1px solid var(--line);background:rgba(255,255,255,.95);border-radius:999px;padding:6px 12px 6px 6px;font:inherit;font-size:12.5px;font-weight:700;color:var(--text);box-shadow:0 8px 20px -10px rgba(30,51,34,.5);cursor:pointer}
.hunt-badge svg{width:22px;height:27px}
.hunt-panel{position:fixed;left:12px;bottom:58px;z-index:150;width:min(300px,calc(100vw - 24px));max-height:60vh;overflow:auto;background:#fff;border:1px solid var(--line);border-radius:16px;padding:14px;box-shadow:0 16px 36px -12px rgba(30,51,34,.45);font-size:13px}
.hunt-panel[hidden]{display:none}
.hunt-panel p{color:var(--muted);margin-bottom:8px;line-height:1.6}
.hunt-panel ul{list-style:none;padding:0;display:grid;gap:4px}
.hunt-panel li a{display:flex;justify-content:space-between;color:var(--text);padding:4px 6px;border-radius:8px}
.hunt-panel li a:hover{background:var(--bg);opacity:1}
.hunt-toast{position:fixed;left:50%;bottom:64px;z-index:160;transform:translate(-50%,10px);opacity:0;pointer-events:none;background:rgba(30,51,34,.92);color:#fff;font-weight:700;font-size:13.5px;border-radius:12px;padding:9px 14px;transition:opacity .25s ease,transform .25s ease;max-width:calc(100vw - 32px);text-align:center}
.hunt-toast.on{opacity:1;transform:translate(-50%,0)}
.confetti{position:fixed;top:-12px;z-index:170;width:8px;height:12px;border-radius:2px;pointer-events:none;animation:cf-fall 2.6s linear forwards}
@keyframes cf-fall{to{transform:translateY(105vh) rotate(720deg);opacity:.8}}
@media (prefers-reduced-motion:reduce){.morizo,.morizo.jump{animation:none}.morizo.hint{outline:3px solid #ffb300;outline-offset:4px;border-radius:8px}}
.radio-new{margin-top:22px;background:#fff;border:1px dashed var(--line);border-radius:14px;padding:12px 16px;font-size:14px;line-height:1.7}
.radio-new b{display:inline-block;margin-right:8px;padding:1px 8px;border-radius:999px;background:#e07b24;color:#fff;font-size:11px;letter-spacing:.1em}
.conf-photos{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px;margin-top:26px;align-items:start}
.conf-photo{max-width:640px;margin:0 auto;width:100%}
.conf-photo img{display:block;width:100%;border-radius:14px;cursor:zoom-in;box-shadow:0 14px 30px -18px rgba(30,51,34,.5)}
.conf-photo figcaption{margin-top:8px;text-align:center;font-size:13px;color:var(--muted)}
/* SCS: 場所ごとに開くボタン */
.sp-lead{color:var(--muted);font-size:14px;margin:-8px 0 18px}
.spots{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));grid-auto-flow:dense;gap:10px;align-items:start}
.spot summary{display:flex;align-items:center;gap:10px;min-height:66px;padding:12px 14px;background:#fff;border:1px solid var(--line);border-radius:14px;cursor:pointer;list-style:none;transition:border-color .2s,box-shadow .2s,transform .2s}
.spot summary::-webkit-details-marker{display:none}
.spot summary:hover{border-color:var(--accent);transform:translateY(-2px);box-shadow:0 10px 20px -14px rgba(30,51,34,.45)}
.spot summary::after{content:"+";flex:none;font-size:18px;font-weight:700;color:var(--accent);transition:transform .25s ease}
.sp-ic{flex:none;width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:#eef6e6;font-size:20px}
.sp-t{flex:1;display:grid;line-height:1.35;min-width:0}
.sp-t b{font-size:14.5px}
.sp-t small{font-size:12px;color:var(--muted)}
.sp-cam{font-style:normal;font-size:13px;opacity:.75}
.spot[open]{grid-column:1/-1}
.spot[open] summary{border-color:var(--accent);background:#f1f8ea;border-radius:14px 14px 0 0;transform:none;box-shadow:none}
.spot[open] summary::after{transform:rotate(45deg)}
.sp-body{background:#fff;border:1px solid var(--accent);border-top:0;border-radius:0 0 14px 14px;padding:14px 16px 16px;animation:sp-in .3s ease}
@keyframes sp-in{from{opacity:0;transform:translateY(-6px)}}
.sp-body p{font-size:14px;line-height:1.8}
.sp-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-bottom:12px}
.sp-photos img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:10px;cursor:zoom-in}
.sp-links{margin-top:6px;display:flex;flex-wrap:wrap;gap:4px 16px;font-size:13.5px}
@media (max-width:520px){.spots{grid-template-columns:1fr 1fr;gap:8px}.spot summary{gap:8px;padding:10px;min-height:60px}.sp-ic{width:30px;height:30px;font-size:16px;border-radius:9px}.sp-t b{font-size:13.5px}.sp-t small{font-size:11px}.spot summary::after{font-size:15px}.sp-cam{display:none}}
@media (prefers-reduced-motion:reduce){.sp-body{animation:none}}
.ga-note{margin-top:30px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px 18px;font-size:13.5px;color:var(--muted);line-height:1.8}
.ga-note h3{font-size:14.5px;color:var(--text);margin-bottom:4px}
/* あゆみ(年表): 年ごとに開け閉め */
.ay-lead{color:var(--muted);font-size:14px;margin-bottom:16px}
.ayumi{display:grid;gap:10px}
.ay-year{background:#fff;border:1px solid var(--line);border-radius:14px;overflow:hidden}
.ay-year summary{display:flex;align-items:baseline;gap:10px;padding:14px 18px;cursor:pointer;list-style:none}
.ay-year summary::-webkit-details-marker{display:none}
.ay-year summary b{font-size:20px;font-weight:900;color:var(--accent);letter-spacing:.04em}
.ay-year summary small{color:var(--muted);font-size:12.5px}
.ay-year summary::after{content:"";margin-left:auto;width:9px;height:9px;border-right:2px solid var(--muted);border-bottom:2px solid var(--muted);transform:rotate(45deg);transition:transform .25s ease;align-self:center}
.ay-year[open] summary::after{transform:rotate(-135deg)}
.ay-year ol{list-style:none;margin:0;padding:2px 18px 14px;display:grid;gap:2px}
.ay-year li{display:grid;grid-template-columns:62px 1fr;gap:10px;padding:7px 0;border-top:1px dashed var(--line);font-size:14px;line-height:1.6}
.ay-year li time{color:var(--accent);font-weight:700;font-variant-numeric:tabular-nums}
/* ポッドキャスト(Spotify の埋め込み) */
.podcast{max-width:760px;border-radius:14px;overflow:hidden;background:#282828}
.podcast iframe{display:block;width:100%;height:352px;border:0}
/* ギャラリー: 写真を小さめに(スマホ2列・PC5列)、拡大時に説明文 */
.gallery{columns:5 150px;column-gap:12px}
.gallery figure{margin:0 0 12px}
.lightbox figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:12px;max-width:100%}
.lightbox img{max-height:82vh}
.lightbox figcaption{color:#fff;font-size:13.5px;text-align:center;line-height:1.6}
.lightbox figcaption:empty{display:none}
/* チャート共通 */
.chart{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:22px 24px;margin-bottom:22px}
.chart h3{font-size:16px;display:flex;align-items:center;gap:8px}
.chart h3 svg{width:18px;height:18px;color:var(--accent)}
.chart .sub{color:var(--muted);font-size:12.5px;margin:2px 0 14px}
.chart svg.viz{width:100%;height:auto;display:block;overflow:visible}
.chart svg text{font-family:"Noto Sans JP",sans-serif}
.chart details{margin-top:10px;font-size:12.5px;color:var(--muted)}
.chart details summary{cursor:pointer;color:var(--accent);font-weight:700}
.chart table{border-collapse:collapse;margin-top:8px;width:100%;max-width:520px}
.chart td,.chart th{border-bottom:1px solid var(--line);padding:5px 8px;text-align:left}
.chart td.n{text-align:right;font-variant-numeric:tabular-nums}
.chart-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:22px}
.chart-grid .chart{margin-bottom:0}
.chart-grid .wide{grid-column:1/-1}
[data-tip]{cursor:default}
.tip{position:fixed;z-index:300;pointer-events:none;background:#1e3322;color:#fff;font-size:12px;line-height:1.5;padding:6px 10px;border-radius:8px;box-shadow:0 6px 16px rgba(0,0,0,.18);opacity:0;transition:opacity .12s;max-width:240px}
.tip.on{opacity:1}
.legend{display:flex;gap:16px;flex-wrap:wrap;font-size:12.5px;color:var(--muted);margin-top:8px}
.legend span{display:inline-flex;align-items:center;gap:6px}
.legend i{width:10px;height:10px;border-radius:3px;display:inline-block}
/* 論文 */
.pub{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:26px 28px;display:flex;gap:22px}
.pub .pi{flex:0 0 64px;height:64px;border-radius:18px;background:linear-gradient(140deg,#8cc63f,#3c9a3f);color:#fff;display:flex;align-items:center;justify-content:center}
.pub .pi svg{width:32px;height:32px}
.pub .jr{color:var(--accent);font-weight:700;font-size:13px;letter-spacing:.04em}
.pub h3{font-size:18px;line-height:1.55;margin:6px 0 10px}
.pub .au{font-size:13px;color:var(--muted);line-height:1.8}
.pub .au b{color:var(--text);background:var(--accent-dim);padding:0 4px;border-radius:4px}
.pub .kw{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}
@media (max-width:560px){.pub{flex-direction:column}}
.mini-card{display:flex;gap:12px;align-items:flex-start;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 18px}
.mini-card .ki{flex:0 0 38px;height:38px;border-radius:11px;background:var(--accent-dim);color:var(--accent);display:flex;align-items:center;justify-content:center}
.mini-card .ki svg{width:19px;height:19px}
.mini-card h4{font-size:14.5px;line-height:1.5}
.mini-card p{font-size:12.5px;color:var(--muted);margin-top:2px}
.mini-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px}
.video{position:relative;aspect-ratio:16/9;border-radius:16px;overflow:hidden;border:1px solid var(--line);background:#000;max-width:760px}
.video iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.qr{display:flex;gap:24px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:22px;max-width:560px;margin:30px auto 0}
.qr img{width:150px;height:150px}
.qr p{font-size:13px;color:var(--muted)}
.qr strong{display:block;font-size:15px;color:var(--text);margin-bottom:4px}
@media (max-width:480px){.qr{flex-direction:column;text-align:center}}
.award .ic svg{width:22px;height:22px;color:var(--accent)}
.prof-col h3 svg,.hub-col h3 svg{width:16px;height:16px}
.fact dt{display:flex;align-items:center;gap:6px}
.fact dt svg{width:14px;height:14px}
/* スマホ用メニュー */
.menu-btn{display:none;align-items:center;justify-content:center;width:40px;height:40px;margin:-6px -8px -6px 0;border:0;border-radius:10px;background:none;color:var(--text);cursor:pointer}
.menu-btn:hover{background:var(--accent-dim)}
.menu-btn svg{width:22px;height:22px}
.menu-btn .i-close,.menu-btn[aria-expanded="true"] .i-open{display:none}
.menu-btn[aria-expanded="true"] .i-close{display:block}
.menu{max-width:1080px;margin:0 auto;padding:6px 20px 18px;max-height:calc(100vh - 60px);overflow-y:auto}
.menu:not([hidden]){display:grid;grid-template-columns:1fr 1fr;gap:8px}
.menu a{display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:12px;background:var(--card);border:1px solid var(--line);color:var(--text);font-size:13px;line-height:1.4}
.menu a svg{flex:0 0 16px;width:16px;height:16px;color:var(--accent)}
.menu a[aria-current="page"]{border-color:var(--accent);background:var(--accent-dim);font-weight:700}
.menu .top{grid-column:1/-1}
@media (max-width:560px){.menu-btn{display:flex}}
@media (min-width:561px){.menu{display:none!important}}
'''

THEMES = [
    ('profile',   'user-round',    'PROFILE',   'プロフィール',       '経歴・役職・資格・強み。森一真がどんな人かをひと目で。'),
    ('research',  'bell-ring',     'RESEARCH',  '研究:押しボタンPJ',  '「おはよう」ボタンで独居高齢者を見守る、10年続く地域研究。'),
    ('publications','book-open-text','PUBLICATIONS','論文・学会発表', '5分野の研究と、Am J Cardiol 掲載の共著論文・公衆衛生学会での発表。'),
    ('scs',       'hand-heart',    'SCS',       'SCS 地域交流',       '学生団体SCSの代表として、団地サロンや子どもの居場所へ。'),
    ('community', 'radio',         'COMMUNITY', 'バルーナーズDAO・ラジオ', 'DAOのモデレーター、えびすFMのラジオパーソナリティ。'),
    ('education', 'graduation-cap','OUTREACH',  '教育・発信',         '大阪・関西万博での登壇、中高生への出張授業、小学校の防煙教室、市民向けセミナーの講師。'),
    ('awards',    'trophy',        'AWARDS',    '実績・表彰',         'CSO志支援金、国際ソロプチミスト表彰、大臣からの手紙ほか。'),
    ('media',     'newspaper',     'MEDIA',     'メディア・掲載',     'サガテレビでの放映、大学の公式発表、新聞・ラジオ。'),
    ('hobbies',   'palette',       'HOBBIES',   '趣味・アート',       '切り絵(美術館展示)・詩吟(吟道摂楠流1級)・少林寺拳法(全国大会出場)・ピックルボール部の設立。'),
    ('creative',  'clapperboard',  'CREATIVE',  '動画編集・執筆',     'GREEN VIBES CHANNEL・解剖学講座・勉強まとめ・占いのアカウント運営、ショート動画編集、Kindle・note。'),
    ('gallery',   'images',        'GALLERY',   'ギャラリー',         '団地のサロン、夏祭り、小学校、地域イベント。活動の写真集。'),
    ('contact',   'mail',          'CONTACT',   '連絡先・SNS',        'メール・SNS・各種サイトへのリンクと、このページのQRコード。'),
]

def menu(cur):
    cur_attr = lambda k: ' aria-current="page"' if k == cur else ''
    links = [f'<a class="top" href="index.html"{cur_attr("index")}><i data-lucide="house"></i>トップ</a>',
             f'<a href="game.html"{cur_attr("game")}><i data-lucide="gamepad-2"></i>ゲームで遊ぶ</a>'] + [
        f'<a href="{k}.html"{cur_attr(k)}><i data-lucide="{ic}"></i>{t}</a>' for k, ic, _, t, _ in THEMES]
    return '  <nav class="menu" id="menu" aria-label="サイトメニュー" hidden>\n    ' + '\n    '.join(links) + '\n  </nav>\n'

def head(title, desc, path='', cur='', extra=''):
    url = SITE + path
    return f'''<!DOCTYPE html>
<html lang="ja" class="cg">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:site_name" content="森 一真 公式プロフィール">
<meta property="og:locale" content="ja_JP">
<meta property="og:image" content="{SITE}assets/og-image.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="森 一真 公式プロフィール — 医学生・研究員・地域活動">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#05080f">
<link rel="icon" href="favicon.ico" sizes="48x48">
<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="assets/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700&family=Zen+Kaku+Gothic+New:wght@500;700;900&family=Orbitron:wght@500;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/style.css">
<link rel="stylesheet" href="assets/cg.css">
<noscript><style>.fade{{opacity:1;transform:none}}</style></noscript>
{GTM_HEAD}{GA_TAG}{extra}</head>
<body>
{GTM_BODY}<header>
  <nav class="nav">
    <a class="logo" href="index.html"><i data-lucide="leaf"></i><b>MORI<span>.</span>KAZUMA</b></a>
    <ul>
      <li><a href="index.html#themes">Themes</a></li>
      <li><a href="awards.html">Awards</a></li>
      <li><a href="index.html#gallery">Gallery</a></li>
      <li><a href="index.html#contact">Contact</a></li>
      <li><a href="game.html">Game</a></li>
    </ul>
    <button class="menu-btn" type="button" aria-label="メニュー" aria-expanded="false" aria-controls="menu"><i data-lucide="menu" class="i-open"></i><i data-lucide="x" class="i-close"></i></button>
  </nav>
{menu(cur)}</header>
'''

FOOT = '''<footer>
  <div class="mini">''' + ''.join(f'<a href="{k}.html">{t}</a>' for k, _, _, t, _ in THEMES) + '''<a href="game.html">ゲーム</a>''' + ('<a href="contact.html#analytics">アクセス解析について</a>' if ANALYTICS else '') + '''</div>
  © 2026 Mori Kazuma — Medical Student / Researcher / Community
</footer>
<div class="lightbox" id="lightbox"><figure><img alt=""><figcaption></figcaption></figure></div>
<script src="assets/site.js"></script>
<script src="assets/cg.js"></script>
</body>
</html>
'''

def tabs(cur):
    return '<nav class="theme-tabs" aria-label="テーマ"><div class="in">' + ''.join(
        f'<a href="{k}.html"{" class=\"on\"" if k == cur else ""}><i data-lucide="{ic}"></i>{t}</a>' for k, ic, _, t, _ in THEMES) + '</div></nav>\n'

def page(key, lead, body):
    idx = [t[0] for t in THEMES].index(key)
    k, ic, en, title, desc = THEMES[idx]
    prev = THEMES[idx - 1]; nxt = THEMES[(idx + 1) % len(THEMES)]
    html = head(f'{title} | 森 一真', desc, f'{key}.html', key)
    html += f'''<section class="page-hero">
  <img class="nature tr" src="assets/nature/leaves-hanging.webp" alt="">
  <div class="wrap">
    <span class="ti"><i data-lucide="{ic}"></i></span>
    <div>
      <p class="crumb"><a href="index.html">トップ</a> / {en}</p>
      <h1>{title}</h1>
      <p>{lead}</p>
    </div>
  </div>
</section>
''' + tabs(key) + body + f'''
<section class="alt">
  <img class="nature bl" src="assets/nature/sprout.webp" alt="">
  <div class="wrap">
    <div class="pn">
      <a href="{prev[0]}.html"><small>← PREV</small>{prev[3]}</a>
      <a class="next" href="{nxt[0]}.html"><small>NEXT →</small>{nxt[3]}</a>
    </div>
    <p style="text-align:center;margin-top:26px"><a class="btn btn-ghost" href="index.html#themes">テーマ一覧へ戻る</a></p>
  </div>
</section>
''' + FOOT
    write(f'{key}.html', inline_icons(html))

def sec(inner, label='', title='', alt=False, deco=''):
    h = f'<section{" class=\"alt\"" if alt else ""}>\n{deco}  <div class="wrap">\n'
    if label: h += f'    <p class="sec-label fade">{label}</p>\n'
    if title: h += f'    <h2 class="sec-title fade">{title}</h2>\n'
    return h + inner + '  </div>\n</section>\n'

# ---------------------------------------------------------------- チャート部品
G = '#3c9a3f'; B = '#4a6fd1'; GRID = '#e3eedb'; INK = '#1e3322'; MUTED = '#5b7360'

def esc(t):
    return str(t).replace('&', '&amp;').replace('<', '&lt;')

def table(rows, head):
    return ('<details><summary>表で見る</summary><table><tr>' + ''.join(f'<th>{h}</th>' for h in head) + '</tr>' +
            ''.join('<tr>' + ''.join(f'<td{" class=\"n\"" if i else ""}>{c}</td>' for i, c in enumerate(r)) + '</tr>' for r in rows) + '</table></details>')

def chart_wrap(icon, title, sub, svg, extra=''):
    wide = ' wide' if 'class="orbit' in svg else ''
    return f'<div class="chart fade{wide}"><h3><i data-lucide="{icon}"></i>{title}</h3><p class="sub">{sub}</p>{svg}{extra}</div>\n'

def hbars(items, maxv=100, unit='%', w=520, lw=170):
    """横棒(単系列)。items=[(label, value, tip)]"""
    rh = 34; h = rh * len(items) + 24; bw = w - lw - 70
    out = [f'<svg class="viz" viewBox="0 0 {w} {h}" role="img">']
    for t in (0, 25, 50, 75, 100) if maxv == 100 else ():
        x = lw + bw * t / 100
        out.append(f'<line x1="{x:.1f}" y1="0" x2="{x:.1f}" y2="{h-20}" stroke="{GRID}" stroke-width="1"/><text x="{x:.1f}" y="{h-4}" font-size="11" fill="{MUTED}" text-anchor="middle">{t}{unit}</text>')
    for i, (lab, v, tip) in enumerate(items):
        y = i * rh + 6; bl = max(bw * v / maxv, 4)
        out.append(f'<text x="{lw-10}" y="{y+15}" font-size="12.5" fill="{INK}" text-anchor="end">{esc(lab)}</text>')
        out.append(f'<g data-tip="{esc(tip)}"><rect x="{lw}" y="{y-4}" width="{bw}" height="30" fill="transparent"/><path d="M{lw},{y} h{bl-4:.1f} a4,4 0 0 1 4,4 v12 a4,4 0 0 1 -4,4 h-{bl-4:.1f} z" fill="{G}"/></g>')
        out.append(f'<text x="{lw+bl+8:.1f}" y="{y+15}" font-size="12.5" font-weight="700" fill="{INK}">{v:g}{unit}</text>')
    out.append('</svg>')
    return ''.join(out)

def columns(items, w=520, h=220, unit=''):
    """縦棒(単系列)。items=[(label, value, tip)]"""
    n = len(items); mx = max(v for _, v, _ in items); top = 24; base = h - 30
    slot = (w - 40) / n; bw = min(24 * 1.6, slot * .5)
    out = [f'<svg class="viz" viewBox="0 0 {w} {h}" style="max-width:{w}px" role="img"><line x1="20" y1="{base}" x2="{w-20}" y2="{base}" stroke="{GRID}"/>']
    for i, (lab, v, tip) in enumerate(items):
        cx = 20 + slot * (i + .5); bh = (base - top) * v / mx if mx else 0; x = cx - bw / 2; y = base - bh
        out.append(f'<g data-tip="{esc(tip)}"><rect x="{cx-slot/2:.1f}" y="{top}" width="{slot:.1f}" height="{base-top}" fill="transparent"/>')
        if v:
            out.append(f'<path d="M{x:.1f},{base} v-{bh-4:.1f} a4,4 0 0 1 4,-4 h{bw-8:.1f} a4,4 0 0 1 4,4 v{bh-4:.1f} z" fill="{G}"/>')
        out.append(f'</g><text x="{cx:.1f}" y="{y-7:.1f}" font-size="12.5" font-weight="700" fill="{INK}" text-anchor="middle">{v:g}{unit}</text>')
        out.append(f'<text x="{cx:.1f}" y="{h-10}" font-size="12" fill="{MUTED}" text-anchor="middle">{esc(lab)}</text>')
    out.append('</svg>')
    return ''.join(out)

def donut(parts, center, sub, size=220):
    """parts=[(label, value, color)]"""
    import math
    tot = sum(v for _, v, _ in parts); r = 80; c = size / 2; sw = 26; a0 = -math.pi / 2; gap = 0.03
    out = [f'<svg class="viz" viewBox="0 0 {size} {size}" style="max-width:240px;margin:0 auto" role="img">']
    for lab, v, col in parts:
        a1 = a0 + 2 * math.pi * v / tot
        s0, s1 = a0 + gap / 2, a1 - gap / 2
        x0, y0 = c + r * math.cos(s0), c + r * math.sin(s0); x1, y1 = c + r * math.cos(s1), c + r * math.sin(s1)
        large = 1 if s1 - s0 > math.pi else 0
        out.append(f'<path data-tip="{esc(lab)}: {v:g}名" d="M{x0:.1f},{y0:.1f} A{r},{r} 0 {large} 1 {x1:.1f},{y1:.1f}" fill="none" stroke="{col}" stroke-width="{sw}"/>')
        a0 = a1
    out.append(f'<text x="{c}" y="{c+4}" text-anchor="middle" font-size="30" font-weight="900" fill="{INK}" font-family="Zen Kaku Gothic New">{center}</text><text x="{c}" y="{c+26}" text-anchor="middle" font-size="12" fill="{MUTED}">{sub}</text></svg>')
    return ''.join(out)

def gauge(v, lo=0, hi=1, label=''):
    w = 1000; x0 = 20; x1 = w - 20; px = x0 + (x1 - x0) * (v - lo) / (hi - lo)
    return (f'<svg class="viz" viewBox="0 0 {w} 70" role="img"><rect x="{x0}" y="26" width="{x1-x0}" height="12" rx="6" fill="{GRID}"/>'
            f'<rect x="{x0}" y="26" width="{px-x0:.1f}" height="12" rx="6" fill="{G}"/>'
            f'<g data-tip="{esc(label)}"><circle cx="{px:.1f}" cy="32" r="9" fill="{G}" stroke="#fff" stroke-width="3"/></g>'
            f'<text x="{px:.1f}" y="16" text-anchor="middle" font-size="15" font-weight="700" fill="{INK}">平均 {v}</text>'
            f'<text x="{x0}" y="62" font-size="13" fill="{MUTED}">0(死亡と同等)</text><text x="{x1}" y="62" font-size="13" fill="{MUTED}" text-anchor="end">1.0(完全な健康)</text></svg>')

def flow_svg():
    """押しボタンの見守りフロー図"""
    nodes = [('bell-ring', '毎朝ボタンを押す', '独居の高齢者'), ('radio-tower', '電波で知らせる', '子機 → 受信機'),
             ('user-check', '見守り担当が確認', '自治会長・民生委員'), ('phone-call', '異変時は連絡・訪問', '家族・地域包括と連携'),
             ('chart-line', '記録をデータ化', '佐賀大学が分析・改善')]
    w = 1000; bw = 172; gap = (w - bw * 5) / 4
    out = [f'<svg class="viz" viewBox="0 0 {w} 190" role="img" aria-label="押しボタンの見守りの流れ">',
           '<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#8cc63f"/></marker></defs>']
    for i, (ic, t, sub) in enumerate(nodes):
        x = i * (bw + gap)
        out.append(f'<rect x="{x:.1f}" y="20" width="{bw}" height="150" rx="18" fill="#fff" stroke="#d2e6c2"/>'
                   f'<circle cx="{x+bw/2:.1f}" cy="62" r="26" fill="#3c9a3f"/>'
                   f'<foreignObject x="{x+bw/2-13:.1f}" y="49" width="26" height="26"><i data-lucide="{ic}" style="color:#fff;width:26px;height:26px"></i></foreignObject>'
                   f'<text x="{x+bw/2:.1f}" y="118" text-anchor="middle" font-size="15" font-weight="700" fill="{INK}">{t}</text>'
                   f'<text x="{x+bw/2:.1f}" y="142" text-anchor="middle" font-size="12" fill="{MUTED}">{sub}</text>'
                   f'<text x="{x+16:.1f}" y="42" font-size="12" font-weight="700" fill="#8cc63f">0{i+1}</text>')
        if i < 4:
            out.append(f'<line x1="{x+bw+6:.1f}" y1="95" x2="{x+bw+gap-6:.1f}" y2="95" stroke="#8cc63f" stroke-width="2.5" marker-end="url(#ah)"/>')
    out.append('</svg>')
    return '<div style="overflow-x:auto"><div style="min-width:760px">' + ''.join(out) + '</div></div>'

def orbit_html(center, nodes):
    """立体的な軌道の図。nodes=[(icon,label,sub,href,color)](href=None ならリンクなし)。
    PCは中心のまわりに楕円配置。スマホは5項目で短い文字なら上下に振り分け、それ以外は縦のジグザグに並べる"""
    import math
    n = len(nodes)
    em = lambda t: sum(1 if ord(c) > 0x2000 else 0.55 for c in t)  # 全角1・半角0.55として文字幅を数える
    wide = max(98 + max(em(lab) * 15, em(sub) * 11.5) for _, lab, sub, _, _ in nodes) > 215  # PCでのカード幅が大きい図は、少し内側に寄せる
    rx = 33 if wide else 36
    pc = [(50 + rx * math.cos(a), 50 + 37 * math.sin(a)) for a in (-math.pi / 2 + 2 * math.pi * i / n for i in range(n))]
    card_w = max(61 + max(em(lab) * 13, em(sub) * 10.5) for _, lab, sub, _, _ in nodes)  # スマホでのカード幅の目安(px)
    stack = not (n == 5 and card_w <= 150)
    if stack:
        top, gap, core_y = 160, 66, 70
        mh = top + (n - 1) * gap + 48
        mcy = core_y / mh * 100
        sp = [(40 if i % 2 == 0 else 60, round((top + i * gap) / mh * 100, 1)) for i in range(n)]
        # 中心 → 1つ目 → 2つ目 … と、たどる道のように結ぶ
        chain = [(50, mcy)] + sp
        beams_m = (f'<svg class="orbit-beams bm-m" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
                   ''.join(f'<line x1="{x1}" y1="{y1:.1f}" x2="{x2}" y2="{y2:.1f}" style="--c:{nd[4]}"/>' for (x1, y1), (x2, y2), nd in zip(chain, chain[1:], nodes)) + '</svg>')
        cls, extra = 'orbit stack', f' style="--mh:{mh}px;--mcy:{mcy:.1f}%"'
    else:
        sp = [(50, 9), (76, 33), (74, 85), (26, 85), (24, 33)]  # 上・右上・右下・左下・左上
        beams_m = ('<svg class="orbit-beams bm-m" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
                   ''.join(f'<line x1="50" y1="56" x2="{x}" y2="{y}" style="--c:{nd[4]}"/>' for (x, y), nd in zip(sp, nodes)) + '</svg>')
        cls, extra = 'orbit', ''
    beams_d = ('<svg class="orbit-beams bm-d" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
               ''.join(f'<line x1="50" y1="50" x2="{x:.1f}" y2="{y:.1f}" style="--c:{nd[4]}"/>' for (x, y), nd in zip(pc, nodes)) + '</svg>')
    out = [f'<div class="{cls}"{extra}>', '<span class="orbit-floor" aria-hidden="true"></span>',
           '<span class="ring r1" aria-hidden="true"></span><span class="ring r2" aria-hidden="true"></span><span class="ring r3" aria-hidden="true"></span>',
           beams_d, beams_m,
           f'<div class="orbit-core" aria-hidden="true"><span class="core-shadow"></span><span class="core-ball"><b>{center[0]}</b><small>{center[1]}</small></span></div>']
    for i, ((ic, lab, sub, href, col), (x, y), (mx, my)) in enumerate(zip(nodes, pc, sp)):
        tag, attrs, go = ('a', f' href="{href}"', '<span class="orbit-go" aria-hidden="true">→</span>') if href else ('div', '', '')
        out.append(f'<{tag} class="orbit-node{"" if href else " nolink"}"{attrs} style="--x:{x:.1f};--y:{y:.1f};--mx:{mx};--my:{my};--c:{col};--d:{-i * 1.2:.1f}s">'
                   f'<span class="orbit-float"><span class="orbit-card"><span class="orbit-ic"><i data-lucide="{ic}"></i></span>'
                   f'<span class="orbit-tx"><b>{esc(lab)}</b><small>{esc(sub)}</small></span>{go}</span></span></{tag}>')
    out.append('</div>')
    return ''.join(out)

def year_line(events):
    """年表グラフ。2016年の運用開始〜2023年は省略記号でつなぎ、2023年以降を広く取る"""
    w = 1000; base = 200
    xs = {2016: 80, 2023: 330, 2024: 530, 2025: 730, 2026: 920}
    out = [f'<svg class="viz" viewBox="0 0 {w} 260" role="img">',
           f'<line x1="40" y1="{base}" x2="{xs[2016]+60}" y2="{base}" stroke="#cfe6bb" stroke-width="3"/>',
           f'<line x1="{xs[2016]+60}" y1="{base}" x2="{xs[2023]-60}" y2="{base}" stroke="#cfe6bb" stroke-width="3" stroke-dasharray="2 8" stroke-linecap="round"/>',
           f'<text x="{(xs[2016]+xs[2023])/2:.0f}" y="{base-12}" text-anchor="middle" font-size="12.5" fill="{MUTED}">住民主導で7年間 運用を継続</text>',
           f'<line x1="{xs[2023]-60}" y1="{base}" x2="{w-30}" y2="{base}" stroke="#cfe6bb" stroke-width="3"/>']
    for y, x in xs.items():
        out.append(f'<text x="{x}" y="{base+30}" text-anchor="middle" font-size="14" font-weight="700" fill="{MUTED}">{y}</text>')
    stack = {}
    for y, lab in events:
        k = stack.get(y, 0); stack[y] = k + 1
        yy = base - 34 - k * 40; x = xs[y]
        out.append(f'<g data-tip="{y}年:{esc(lab)}"><line x1="{x}" y1="{base}" x2="{x}" y2="{yy+12}" stroke="#d2e6c2"/><circle cx="{x}" cy="{base}" r="7" fill="{G}" stroke="#fff" stroke-width="2"/>'
                   f'<rect x="{x-88}" y="{yy-16}" width="176" height="28" rx="14" fill="#fff" stroke="#bfe0a6"/><text x="{x}" y="{yy+3}" text-anchor="middle" font-size="13" fill="{INK}">{esc(lab)}</text></g>')
    out.append('</svg>')
    return '<div style="overflow-x:auto"><div style="min-width:760px">' + ''.join(out) + '</div></div>'

# ---------------------------------------------------------------- 各ページ
# 1 プロフィール
about2 = (about_inner.replace('<dt>NICKNAME</dt>', '<dt><i data-lucide="smile"></i>NICKNAME</dt>').replace('<dt>AFFILIATION</dt>', '<dt><i data-lucide="school"></i>AFFILIATION</dt>')
          .replace('<dt>ROLE</dt>', '<dt><i data-lucide="badge-check"></i>ROLE</dt>').replace('<dt>STRENGTHS</dt>', '<dt><i data-lucide="sparkles"></i>STRENGTHS</dt>')
          .replace('<h3>経歴・役職</h3>', '<h3><i data-lucide="briefcase"></i> 経歴・役職</h3>').replace('<h3>資格・段位</h3>', '<h3><i data-lucide="award"></i> 資格・段位</h3>').replace('<li><a class="il" href="hobbies.html">少林寺拳法 初段</a></li>', '<li><a class="il" href="hobbies.html">少林寺拳法 初段</a><small>全国大会 出場(高1・高2) ／ 関東高校選抜大会 団体4位・組演武8位</small></li>'))
lang = '<div class="chart-grid">' + chart_wrap('languages', '語学スコア', '満点に対する到達度', hbars([('TOEIC 760 / 990', 76.8, 'TOEIC 760点(満点990)'), ('TOEFL iBT 80 / 120', 66.7, 'TOEFL iBT 従来スコア80相当(CEFR B2)')], lw=150),
        table([('TOEIC', '760 / 990'), ('TOEFL iBT', '80 / 120 相当')], ['試験', 'スコア'])) + \
    chart_wrap('compass', '活動の広がり', 'いま取り組んでいる5つの領域', orbit_html(('森 一真', 'もりぞう'), [('stethoscope', '医学', '佐賀大学 医学科', 'publications.html', '#2a9d8f'), ('bell-ring', '研究', '押しボタンPJ', 'research.html', '#3c9a3f'), ('hand-heart', '地域交流', 'SCS 代表', 'scs.html', '#e07b24'), ('radio', 'バルーナーズ', 'DAO・ラジオ', 'community.html', '#1592c4'), ('clapperboard', '発信', 'YouTube・執筆', 'creative.html', '#8e44ad')])) + '</div>'
about2 = about2.replace('回復思考・学習欲・共感力<small>Restorative / Learner / Empathy ・ ENFP-A</small>',
                        '<a class="il" href="#strengths">活発性・ポジティブ・個別化</a><small>ストレングスファインダー TOP3 ・ ENFP-A</small>')
# 強み(CliftonStrengths 34, 2025年3月受検)。レポート本文は転載せず、資質名と活動に結びつけた自分の言葉で書く
DOMAINS = {'影響力': '#e07b24', '人間関係構築力': '#2f7fc1', '実行力': '#7b3f98', '戦略的思考力': '#2e9e5b'}
top5 = [('活発性', 'Activator', '影響力', '「まずやってみる」が原動力。企画は話し合いだけで終わらせず、動きながら形にしていきます。'),
        ('ポジティブ', 'Positivity', '人間関係構築力', '場を明るくして、周りに元気を広げます。団地のサロンや夏祭りの健康ブースでも、笑顔が生まれる雰囲気づくりを大切にしています。'),
        ('個別化', 'Individualization', '人間関係構築力', '一人ひとりの個性や事情に目を向けます。見守りでは住民の方それぞれの「いつも」を、SCSでは仲間の得意を活かせる役割を考えます。'),
        ('適応性', 'Adaptability', '人間関係構築力', '予定どおりにいかない現場でも、状況に合わせて柔軟に動けます。地域活動の当日に起きる変化にも、落ち着いて対応します。'),
        ('成長促進', 'Developer', '人間関係構築力', '人の小さな成長に気づき、伸ばすのが好きです。SCSの後輩や、授業で出会う子どもたちの「できた」を一緒に喜びます。')]
next5 = [('達成欲', '実行力'), ('共感性', '人間関係構築力'), ('収集心', '戦略的思考力'), ('自己確信', '影響力'), ('アレンジ', '実行力')]
dom_share = [('人間関係構築力', 302), ('影響力', 153), ('実行力', 107), ('戦略的思考力', 100)]  # レポートの領域チャートの相対的な長さ
strengths = ('    <p class="str-lead fade">ストレングスファインダー(CliftonStrengths 34)で、4つの領域のうち<b>「人間関係構築力」</b>に強みがあると出ました。TOP5のうち4つがこの領域です。</p>\n'
    '    <div class="dom-bar fade" role="img" aria-label="領域ごとの相対的な分布: ' + '、'.join(d for d, _ in dom_share) + '">' +
    ''.join(f'<span style="flex:{w};background:{DOMAINS[d]}"></span>' for d, w in dom_share) + '</div>\n'
    '    <div class="dom-legend fade">' + ''.join(f'<span><i style="background:{DOMAINS[d]}"></i>{d}</span>' for d, _ in dom_share) + '</div>\n'
    '    <div class="str-grid">\n' + '\n'.join(
        f'      <div class="str fade" style="--c:{DOMAINS[dm]}"><span class="rk">{n}</span><h3>{jp}</h3><span class="en">{en}</span><span class="dm">{dm}</span><p>{t}</p></div>'
        for n, (jp, en, dm, t) in enumerate(top5, 1)) + '\n    </div>\n'
    '    <div class="str-next fade"><b>6〜10位</b>' + ''.join(f'<span style="--c:{DOMAINS[dm]}">{n}. {jp}</span>' for n, (jp, dm) in enumerate(next5, 6)) + '</div>\n'
    '    <p class="str-note">2025年3月受検。CliftonStrengths® および34の資質名は Gallup, Inc. の商標です。</p>\n')
# あゆみ(年表): カレンダーの予定から拾った活動を、年ごとに開け閉めできる形で(最新の年だけ最初から開く)
AYUMI = [
    ('2023', [('08', '西日本医科学生総合体育大会(西医体)に卓球部で出場', None),
              ('10', '城北団地のサロンに、研究チームとして毎月通いはじめる', 'research'),
              ('10', 'SCSの最初の顔合わせ。公民館へのヒアリングをはじめる', 'scs'),
              ('11', 'ダウン症の子どもと家族の会の定例会で、ボランティア(〜2024年5月)', None),
              ('11', 'AHA BLSプロバイダー講習を受講', None),
              ('12', '地域のクリスマス3世代交流会で、進行を担当', None)]),
    ('2024', [('01', '山形県南陽市の中学校で、HPVワクチンの出張授業(Vcan)。7月にも', 'education'),
              ('02', '城北団地で、押しボタンの住民説明会とアンケートを実施', 'research'),
              ('02', '大学病院の災害訓練で模擬患者を担当(10月・2026年2月にも)', None),
              ('02', 'BHELP標準コース(災害時の健康支援)を受講', None),
              ('02', '保育園の「ぬいぐるみ病院」に参加(2026年までに4回)', None),
              ('04', 'ICLSコースを修了', None),
              ('07', 'アジア医学生会議 AMSC2024 で運営委員を務める', None),
              ('07', '上高木公民館の「子どもの居場所づくり」に参加しはじめる', 'scs'),
              ('09', '切り絵を佐賀大学美術館で展示', 'hobbies'),
              ('09', '本庄公民館の地域カフェ「サンドカフェ」に参加しはじめる', 'scs'),
              ('10', '「医療人へのとびら」で高校生とディスカッション', 'education'),
              ('10', '第83回 日本公衆衛生学会総会(札幌)で発表', 'publications'),
              ('12', '第9回 西日本医学生学術フォーラム(関西医科大学)に参加', None)]),
    ('2025', [('01', '認知症カフェ「オレンジカフェ」で、医学のミニ講話', 'education'),
              ('01', 'ピックルボール部の立ち上げに向けて動きだす', 'hobbies'),
              ('02', 'Student Researcher に認定される', 'publications'),
              ('03', 'Vcan 中高ツアーで、同志社中学校・ノートルダム清心で授業', 'education'),
              ('03', '高校生にBLS(一次救命処置)を指導', None),
              ('03', 'オンライン講演会「人生手術室」を開催(6月・8月にも)', 'education'),
              ('03', '地域での活動がサガテレビで放映', 'media'),
              ('04', '東京大学 松尾研究室のデータサイエンス講座「GCI」を受講(〜8月)', None),
              ('06', '西与賀小学校で授業', 'education'),
              ('06', '大阪・関西万博で登壇(Vcan)', 'education'),
              ('08', '佐久総合病院(長野県)の夏期実習に参加', None),
              ('09', '佐賀バルーナーズDAOのモデレーターに', 'community'),
              ('09', '唐津市で、HPVワクチンの啓発', 'education'),
              ('09', '国際医療福祉大学の学生団体と、オンラインで交流会(2回)', 'scs'),
              ('10', '医大北祭り・養生ふれあい祭りで、医療体験ブース', 'scs'),
              ('10', '第84回 日本公衆衛生学会総会(静岡)でポスター発表', 'publications'),
              ('11', '「SAGAジュニアドクター」に学生スタッフとして参加', None),
              ('11', 'プレコンセプションケアのセミナーや高校の授業に協力', 'education'),
              ('11', '佐賀市市民活動プラザ「交流ゼミナール」で講師', 'education'),
              ('11', '佐賀大学同窓会フェスにブース出展', 'scs'),
              ('11', 'BLSサークルSILSとして、佐賀県と一緒に県内6市町で両親学級(〜2026年1月)', 'education'),
              ('11', '北海道の「べてるの家」を訪問', None),
              ('12', '永和システムマネジメント(福井)を訪ね、新型ボタンの共同開発を協議', 'research')]),
    ('2026', [('01', '北川副小学校で防煙教室', 'education'),
              ('01', '第36回 日本疫学会学術総会(長崎)で、英語のポスター発表', 'publications'),
              ('01', '学長に、押しボタンプロジェクトの進捗を報告', 'research'),
              ('01', '体験型イベント「プレコンクエスト」(佐賀大学美術館)に協力', 'education'),
              ('02', '佐賀子どもメディカルラリーにスタッフとして参加', 'education'),
              ('02', 'SCSが国際ソロプチミスト佐賀有明より表彰', 'awards'),
              ('03', '鹿島での音楽療法コンサートに協力', 'scs'),
              ('03', '川副小学校で防煙教室', 'education'),
              ('03', '佐賀TSUNAGIコンベンションで発表・展示。大学から記者発表', 'research'),
              ('04', '医学部の学生団体統括委員会 委員長に', None),
              ('04', '新型「いろどり+ボタン」の実証実験を開始', 'research'),
              ('05', 'えびすFMのラジオパーソナリティに', 'community'),
              ('05', '詩吟のコンクール(青年の部)に出場', 'hobbies'),
              ('06', '西与賀小学校で、2年続けて授業', 'education'),
              ('06', '城北団地で、災害時の安否確認訓練', 'research'),
              ('07', '佐賀県庁で、市町の行政向けに新型ボタンを提案', 'research'),
              ('07', '夏休みの宿題お手伝い(西川副・赤松公民館)', 'scs'),
              ('08', '佐賀県の孤独・孤立対策 官民連携プラットフォームの交流会に参加', 'research'),
              ('09', 'アバンセで、フレイル予防の健康セミナーの講師', 'education'),
              ('09', '肝臓の国際共同研究(メタ解析)に参加', 'publications'),
              ('10', '第85回 日本公衆衛生学会総会(東京)で口演(10月30日)', 'publications'),
              ('10', '西川町公民館のサロンで、詩吟を披露', 'scs'),
              ('11', '新しいラジオ番組「がばいっこ、よかよか、ラジオ」がスタート', 'community'),
              ('11', '大詫間公民館で講話', 'scs'),
              ('11', '佐賀大学同窓会フェスに、2年続けて出展', 'scs'),
              ('11', '吟剣詩舞道大会に、合吟で出場', 'hobbies'),
              ('12', 'SAGAアリーナの「若者の日」バスケ教室で、準備体操の指揮', None),
              ('12', '佐賀県のプレコンセプションケア意見交換会に、SCSとして参加', 'education'),
              ('12', '佐賀大学の教養の授業で、2・3年生に「地域に、学生がいるということ」を話す', 'education'),
              ('12', '感染症の学会(高知)で口演発表', 'publications')]),
    ('これから', [('2027.03', '日本プライマリ・ケア連合学会 九州支部の学術大会(佐賀)で、学生企画を担当', None)]),
]
def ayumi_li(m, t, k):
    t = f'<a class="il" href="{k}.html">{t}</a>' if k else t
    return f'<li><time>{m}</time><span>{t}</span></li>'
ayumi = ('    <p class="ay-lead fade">カレンダーの記録から、これまでの活動を年ごとにまとめました。年をタップすると開きます。</p>\n    <div class="ayumi">\n' +
         '\n'.join(f'      <details class="ay-year fade"{" open" if y == "2026" else ""}><summary><b>{y}</b><small>{len(items)}件</small></summary><ol>' +
                   ''.join(ayumi_li(*it) for it in items) + '</ol></details>' for y, items in AYUMI) + '\n    </div>\n')
page('profile', '医学生・研究員・地域活動家。データと共感で、人と地域をつなぐ。',
     sec(about2) + sec(strengths, 'STRENGTHS', '強み — ストレングスファインダー TOP5', alt=True).replace('<section class="alt">', '<section id="strengths" class="alt">', 1) + sec(lang, 'AT A GLANCE', 'ひと目でわかる森一真') +
     sec(ayumi, 'HISTORY', 'あゆみ — 年ごとの活動', alt=True))

# 2 研究
research_body = research.replace('    <h3 class="works-sub fade">押しボタンプロジェクト(おはようボタン)</h3>\n', '')
grant = '''    <h3 class="works-sub fade" style="margin-top:56px">関連する研究助成</h3>
    <div class="org-grid">
      <div class="org fade">
        <img class="org-img" src="assets/photos/oshibotan-danchi.webp" alt="佐賀市内の団地" loading="lazy">
        <span class="tag">GRANT</span>
        <h4>地域みらい創生プロジェクト(令和5年度)</h4>
        <p>「地域に根差した高齢者単独世帯の孤独死・突然死回避のシステム構築」に取り組みました。</p>
      </div>
    </div>
'''
sc_items = [('地域への信頼感', 56.3, '地域への信頼感が向上した参加者 56.3%'), ('社会的結束感', 56.3, '社会的結束感が向上 56.3%'),
            ('社会参加', 18.8, '社会参加が向上 18.8%'), ('互恵性', 6.3, '互恵性が向上 6.3%')]
outcome = [('ボタン押下率95%以上', 100, '参加者13名全員が有効日数の95%以上で押下'), ('生活リズム・役割意識の形成', 64.3, '14名中9名(約64%)')]
charts = (chart_wrap('workflow', '見守りの流れ', 'ボタン1つで、本人・地域・大学がつながる仕組み', flow_svg()) +
    '<div class="chart-grid">' +
    chart_wrap('activity', '参加者に見られた変化', '1年間の運用・インタビュー調査より(参加者に占める割合)', hbars(outcome, lw=200),
               table([(a, f'{b:g}%') for a, b, _ in outcome], ['項目', '割合'])) +
    chart_wrap('users', 'ソーシャルキャピタルの変化', '各項目が向上した参加者の割合', hbars(sc_items, lw=130),
               table([(a, f'{b:g}%') for a, b, _ in sc_items], ['項目', '向上した割合'])) +
    '</div><div style="height:22px"></div>' +
    chart_wrap('heart-pulse', '生活の質(QOL)', 'EQ-5D-5L 平均スコア 0.898(SD 0.060)。地域在住高齢者として良好な水準', gauge(0.898, label='平均 0.898 / SD 0.060')) +
    chart_wrap('calendar-range', '10年の歩み', '2016年の運用開始から、研究・共同開発・行政への提案へ',
               year_line([(2016, '団地で運用開始'), (2023, 'R5 地域みらい'), (2023, '研究チーム参加'), (2024, '倫理承認・研究開始'), (2024, '公衆衛生学会 発表'),
                          (2025, 'サガテレビ放映'), (2025, '公衆衛生学会 発表'), (2025, '永和システムと協議'), (2026, 'プレスリリース'), (2026, 'いろどり+実証'), (2026, '県庁で提案'), (2026, '公衆衛生学会 口演')])))
page('research', '佐賀大学医学部附属病院 救急医学講座 × 地域コミュニティ。「おはよう」でつながる見守りの輪。',
     sec(research_body + grant, 'OSHIBOTAN PROJECT', '押しボタンプロジェクト(おはようボタン)') +
     sec(charts, 'DATA', 'データで見る押しボタン', alt=True))

# 3 SCS
IG = [
    ('ig-johoku-heatstroke', '2026.08.02', '城北サロンで、熱中症・紫外線対策のお話と脳トレ。', 'Dbj-19jET-h'),
    ('ig-kids-place-2', '2026.06.17', '子どもの居場所へ。宿題のあとは外でも中でも元気いっぱい。', 'DZtk3PykbYb'),
    ('ig-johoku-hobby-talk', '2026.06.07', '城北サロンで「部員の趣味紹介」。折り紙・筋トレ・書道・演劇。', 'DZj8wuIkQhP'),
    ('ig-zaimoku-lecture', '2026.05.16', '材木町公民分館で熱中症をテーマに健康講演。', 'DYa_jAukwzG'),
    ('ig-johoku-cognicise', '2026.05.03', '城北団地の高齢者サロンでコグニサイズ(後出しジャンケン)。', 'DX3aCOPkbYL'),
    ('ig-kids-place-1', '2026.04.22', '上高木公民館での子どもの居場所づくりをサポート。', 'DXdaoOQkUf8'),
    ('ig-recruit-2026', '2026.04.06', '2026年度 新メンバー募集中!地域に飛び込み、同じ目線でつながる。', 'DWyKG7cEeQK'),
]
ig_html = '    <div class="ig-grid">\n' + '\n'.join(
    f'''      <a class="ig fade" href="https://www.instagram.com/p/{code}/" target="_blank" rel="noopener"><img src="assets/photos/{img}.webp" alt="{cap}" loading="lazy"><span class="b"><time>{d}</time><p>{cap}</p><span class="src"><i data-lucide="instagram"></i>@scs.official2025</span></span></a>'''
    for img, d, cap, code in IG) + '\n    </div>\n'
scs_intro = '''    <div class="act-lead fade">
      <p class="role-line">佐賀大学 学生地域交流の会(SCS) ／ 代表</p>
      <p>地域に飛び込み、そこに暮らす人たちと同じ目線でつながる学生ボランティア団体。医学科・看護学科の学生を中心に、団地の高齢者サロンでの健康講話や体操、子どもの居場所づくりのサポート、公民館での健康講演などを続けています。</p>
    </div>
    <div class="pill-links fade" style="margin-bottom:34px">
      <a href="https://scs-website-ten.vercel.app/" target="_blank" rel="noopener">SCS 公式サイト →</a>
      <a href="https://www.instagram.com/scs.official2025/" target="_blank" rel="noopener">Instagram @scs.official2025 →</a>
      <a href="https://scs-website-ten.vercel.app/contacts" target="_blank" rel="noopener">連絡先一覧(部員・関係者限定) →</a>
    </div>
    <div class="photo-row">
      <figure class="fade"><img src="assets/photos/salon-exercise.webp" alt="高齢者サロンで体操" loading="lazy"><figcaption>高齢者サロンで体操</figcaption></figure>
      <figure class="fade"><img src="assets/photos/scs-balloon-show.webp" alt="地域イベント" loading="lazy"><figcaption>地域イベント</figcaption></figure>
      <figure class="fade"><img src="assets/photos/ig-kids-place-1.webp" alt="子どもの居場所で" loading="lazy"><figcaption>子どもの居場所</figcaption></figure>
    </div>
'''
scs_g = '    <div class="gallery fade">\n' + '\n'.join(f for f in gal_figs if any(x in f for x in ['scs-', 'salon-', 'balloon-art', 'kids-tanabata'])) + '\n    </div>\n'
scs_map = '<div class="chart-grid">' + chart_wrap('map', 'SCSの活動フィールド', '地域のさまざまな場所へ出向いています', orbit_html(('SCS', '学生地域交流の会'),
        [('armchair', '高齢者サロン', '健康講話・体操・脳トレ', '#salon', '#3c9a3f'), ('baby', '子どもの居場所', '宿題サポート・子ども食堂', '#kids', '#e07b24'),
         ('tent', 'イベント', 'お祭り・フェス・コンサート', '#events', '#e05264'), ('school', '小学校', '性教育・防煙教室', 'education.html', '#2f7fc1'),
         ('mic', '健康講演', '公民館・認知症カフェ', 'education.html', '#8e44ad')])) + \
    chart_wrap('pie-chart', 'メンバー構成(2025年5月時点)', 'その後も仲間が増え、2026年11月時点で総勢33名になりました', donut([('医学生', 23, G), ('薬学部・理工学部', 4, B)], '27', '名') +
        '<div class="legend" style="justify-content:center"><span><i style="background:#3c9a3f"></i>医学生 23名</span><span><i style="background:#4a6fd1"></i>薬学部・理工学部 4名</span></div>' +
        table([('医学生', '23名'), ('薬学部・理工学部', '4名')], ['所属', '人数'])) + '</div>'
# SCSの活動場所: 3本柱(高齢者サロン・子どもの居場所・イベント)。場所をタップすると、くわしい内容が開く
IG_URL = 'https://www.instagram.com/p/%s/'
EXT = ' target="_blank" rel="noopener"'
def spot(ic, name, sub, body, photos=(), links=()):
    ph = ''.join(f'<img src="assets/photos/{p}.webp" alt="{a}" loading="lazy">' for p, a in photos)
    ln = ''.join(f'<a class="il" href="{u}"{EXT if u.startswith("http") else ""}>{t} →</a>' for t, u in links)
    return (f'      <details class="spot"><summary><span class="sp-ic" aria-hidden="true">{ic}</span><span class="sp-t"><b>{name}</b><small>{sub}</small></span>'
            + ('<i class="sp-cam" title="写真あり">📷</i>' if photos else '') + '</summary><div class="sp-body">'
            + (f'<div class="sp-photos">{ph}</div>' if ph else '') + f'<p>{body}</p>' + (f'<p class="sp-links">{ln}</p>' if ln else '') + '</div></details>')
def spots(lead, items):
    return f'    <p class="sp-lead fade">{lead}場所をタップすると、くわしく見られます。</p>\n    <div class="spots fade">\n' + '\n'.join(spot(*it) for it in items) + '\n    </div>\n'
SALON_BASE = '公民館のサロンで、健康講話・体操・脳トレをしています。'
SALONS = [
    ('🏢', '県営城北団地 集会所', '毎月第1日曜・2023年〜', '押しボタンプロジェクトの研究チームとしても通う、団地のサロン。熱中症・紫外線対策のお話や脳トレ、コグニサイズ(後出しジャンケン)、部員の趣味紹介など。防災訓練や鏡開き、団地のお祭りにも参加しています。',
     [('ig-johoku-heatstroke', '城北サロンで熱中症の話'), ('ig-johoku-cognicise', 'コグニサイズ'), ('ig-johoku-hobby-talk', '部員の趣味紹介')],
     [('押しボタンプロジェクト', 'research.html'), ('Instagramの投稿', IG_URL % 'Dbj-19jET-h')]),
    ('🏠', '材木町公民分館', '2026年〜', '2026年5月から通いはじめたサロン。熱中症をテーマに、健康講演をしました。',
     [('ig-zaimoku-lecture', '材木町公民分館での健康講演')], [('Instagramの投稿', IG_URL % 'DYa_jAukwzG')]),
    ('🏠', '高木瀬(辻公民館)', '毎月第3木曜・2024〜2025年', '辻公民館のサロンに、毎月通いました(2024年9月〜2025年11月)。新年の鏡開きにも参加しました。'),
    ('🧡', 'ケアポート靖寿', 'オレンジカフェ', '認知症カフェ「オレンジカフェ」で、医学のミニ講話(2025年1月)や、フレイル予防のお話とコグニサイズ(2025年9月)をしました。'),
    ('☕', '北堀端', 'カフェどこ吹く風・2024年〜', '地域のカフェ「どこ吹く風」に、2024年から毎月参加しています。'),
    ('☕', '本庄', 'サンドカフェ・2024年〜', '本庄公民館の地域カフェ「サンドカフェ」に、毎月第3土曜に参加しています(2024年〜)。',
     [('sando-cafe', 'さんどカフェで、エプロン姿の森一真')]),
    ('🏠', '医大北', '公民館', SALON_BASE + '地域の医大北祭りでは、医療体験ブースも出しました。', (), [('イベント「地域のお祭り」', '#events')]),
    ('🏠', '鍋島', '公民館', SALON_BASE + '2025年3月には、SCSの活動についてお話ししました。'),
    ('🏠', '新栄', '公民館', SALON_BASE + '(2025年6月など)'),
    ('🏠', '嘉瀬', '公民館', SALON_BASE + '(2025年10月など)'),
    ('🏠', '西川町', '公民館', SALON_BASE + '(2026年10月など)。サロンで、趣味の詩吟も披露しました。'),
    ('🏠', '大詫間', '公民館', '2026年11月に、大詫間公民館で講話をしました。'),
    ('🏠', '南川副', '公民館', SALON_BASE),
    ('🏠', '医大東', '公民館', SALON_BASE),
    ('🏠', '白石', '公民館', SALON_BASE),
]
KIDS = [
    ('🎒', '上高木公民館', '毎月・2024年〜', '毎月の「子どもの居場所づくり」をサポートしています。宿題のあとは、外でも中でも元気いっぱいに遊びます。クリスマス会やカレー会も。',
     [('ig-kids-place-1', '上高木公民館での子どもの居場所'), ('ig-kids-place-2', '子どもの居場所(神社で)')],
     [('Instagramの投稿 ①', IG_URL % 'DXdaoOQkUf8'), ('Instagramの投稿 ②', IG_URL % 'DZtk3PykbYb')]),
    ('🍛', '東高木公民館', 'ハッピーカフェ', '地域の「ハッピーカフェ」に参加。楽器の演奏をしたり、子ども食堂でカレーをつくったりしています(2026年3月)。'),
    ('✏️', '西川副公民館', '夏休みの宿題お助け隊', '夏休みに、小学生の宿題をサポートしています(2025年・2026年の夏)。'),
    ('✏️', '赤松公民館', '夏休みの宿題補助', '夏休みに、小学生の宿題をサポートしています。公民館の避難訓練にも参加しました。'),
    ('📚', 'green book', '学習サポートの会・2025年〜', '子どもたちの学習サポートの会に参加。金立教育キャンプ場での木育とスプラトゥーンごっこ(2025年10月)、立志式でのお話(2026年3月)、バルーナーズカフェ(2026年2月)など。'),
    ('🎈', '地域のイベントで', 'バルーン・七夕', '地域のイベントで、バルーンショーやバルーンのプレゼント、七夕の飾りづくりなど、子どもたちと交流しました。',
     [('scs-balloon-show', '地域イベントのバルーンショー'), ('scs-balloon-kid', 'バルーンのプレゼント'), ('kids-tanabata', '七夕イベント'), ('scs-kids-play', '子どもたちとの交流')]),
]
EVENTS = [
    ('🏮', '地域のお祭り', '医大北祭り・養生ふれあい祭り', '地域のお祭りに、SCSとして医療体験ブースを出店。血圧測定、心肺蘇生(CPR)体験、妊婦体験ジャケット、聴診器体験など、子どもから大人まで楽しみながら健康について知ってもらいました(2025年10月ほか)。',
     [('drv-matsuri-cpr', '心肺蘇生(CPR)体験'), ('drv-matsuri-bp', '血圧測定コーナー'), ('drv-matsuri-booth', 'SCSの健康ブース'), ('drv-matsuri-team', '地域の方と一緒に'), ('drv-matsuri-yagura', 'お祭りの会場'), ('drv-matsuri-selfie', 'SCSメンバーと'), ('scs-booth-cpr', 'SCSの医療体験ブース(心肺蘇生の練習人形と聴診器)')]),
    ('🍙', '子ども食堂フェス', '2026年・共催', '子ども食堂フェスを、SCSとして共催しました。', (), [('Instagramの投稿', IG_URL % 'DZ9mxiqzruf')]),
    ('🎻', '鹿島の音楽療法コンサート', '2026年3月', '鹿島で開かれた音楽療法のコンサートに、佐賀大学の室内楽部とともに、SCSとして協力しました。', [('kashima-concert', '鹿島の音楽療法コンサートで、笑顔で話す森一真')], [('Instagramの投稿', IG_URL % 'DVkx_ZEmrSq')]),
    ('🎓', '佐賀大学同窓会フェス', '2025年11月・2026年11月', '佐賀大学の同窓会フェスに、SCSとしてブースを出展しました(2025年11月)。2026年11月にも、2年続けて出展しました。', (), [('佐賀大学のイベントページ', 'https://www.saga-u.ac.jp/koho/event/2025101538735')]),
    ('🏛️', 'SAGAたてもの結び', '2025年・モラージュ佐賀', '「SAGAたてもの結び」に、SCSとしてモラージュ佐賀の会場で参加しました。', (),
     [('佐賀大学の関連記事', 'https://sagadaipress.saga-u.ac.jp/archives/tag/saga%E3%81%9F%E3%81%A6%E3%82%82%E3%81%AE%E7%B5%90%E3%81%B3/'), ('Instagramの投稿', IG_URL % 'DOH5shvDxzG')]),
    ('🩺', 'SAGAジュニアドクター', '2025年11月', '子どもたちが医療の仕事を体験するイベントに、学生スタッフとして参加しました。'),
    ('🎤', '医大祭のSCS講演会', '2025年6月', '医大祭で、SCSの講演会「こんな大学生いるんだ」を開き、メンバーが自分たちの活動を紹介しました。',
     [('scs-lecture-2025', 'SCS講演会「こんな大学生いるんだ」のポスター(題字の部分)')]),
]
def sid(html, i):
    return re.sub(r'<section( class="alt")?>', lambda m: f'<section id="{i}"{m.group(1) or ""}>', html, count=1)
page('scs', '高齢者サロン、子どもの居場所、地域のイベント。地域の「となり」にいる学生でありたい。',
     sec(scs_intro, 'SCS', 'SCS(佐賀大学学生地域交流の会)') +
     sec(scs_map, 'FIELD', '活動の全体像', alt=True) +
     sid(sec(spots('団地や公民館のサロンで、健康講話・体操・脳トレ。', SALONS), 'SALON', f'高齢者サロン({len(SALONS)}か所)'), 'salon') +
     sid(sec(spots('子どもの居場所づくりや、夏休みの宿題のサポート。', KIDS), 'KIDS', '子どもの居場所', alt=True), 'kids') +
     sid(sec(spots('お祭りやフェスに、医療体験ブースで参加。', EVENTS), 'EVENT', 'イベント'), 'events') +
     sec(ig_html, 'INSTAGRAM', '最近の活動(Instagramより)', alt=True) +
     sec(scs_g, 'GALLERY', '活動の様子'))

# 4 コミュニティ
podcast = """    <p class="fade" style="color:var(--muted);font-size:14px;margin-bottom:18px">えびすFMで放送した回を、Spotify のポッドキャストで配信しています。</p>
    <div class="podcast fade"><iframe src="https://open.spotify.com/embed/show/033UwsWpxAEcai2mrsEVtm" title="バルーナーズDAO おとなりさんラジオ(Spotify)" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe></div>
    <p style="margin-top:16px"><a class="btn btn-ghost" href="https://open.spotify.com/show/033UwsWpxAEcai2mrsEVtm" target="_blank" rel="noopener">Spotify で開く</a></p>
    <figure class="conf-photo fade" style="margin-top:22px"><img src="assets/photos/otonari-radio-20261215.webp" alt="えびすFMのスタジオで「バルーナーズDAOおとなりさんラジオ」の出演者4人" loading="lazy"><figcaption>えびすFM「バルーナーズDAOおとなりさんラジオ」のスタジオで(2026年12月15日)</figcaption></figure>
    <p class="radio-new fade"><b>NEW</b>新番組「がばいっこ、よかよか、ラジオ」が2026年11月にスタート。毎月第1・第3水曜の18:00〜19:00に放送します。</p>
    <figure class="conf-photo fade" style="margin-top:22px"><img src="assets/photos/gabaikko-radio-2026.webp" alt="えびすFMのスタジオで「がばいっこ、よかよか、ラジオ」の出演者4人" loading="lazy"><figcaption>えびすFM「がばいっこ、よかよか、ラジオ」のスタジオで(2026年12月16日)</figcaption></figure>
"""
page('community', 'スポーツの力で地域課題に挑む。ファンコミュニティとラジオで、人と人をつなぐ。',
     sec(community, 'BALLOONERS DAO', '佐賀バルーナーズDAO') + sec(podcast, 'PODCAST', 'おとなりさんラジオを聴く', alt=True))

# 5 教育・発信
other_orgs = other_orgs.replace('<p>山形県南陽市立赤湯中学校で出張授業(2024年1月・7月の2回)。</p>',
    '<p>山形県南陽市の中学校・高校で、子宮頸がんとHPVワクチンの出張授業を担当(2024年1月・7月)。7月は市内3中学校と県立南陽高校で、講師3人のひとりとして授業しました。</p>')
vcan = re.search(r'      <a class="org fade" href="https://vcan-hpv.org.*?</a>\n', other_orgs, re.S).group(0)
edu = f'''    <div class="org-grid">
      <div class="org fade">
        <img class="org-img" src="assets/photos/expo2025-inochi.webp" alt="大阪・関西万博「inochiのペイフォワードWeek」のステージで話す森一真" loading="lazy">
        <span class="tag">EXPO 2025</span>
        <h4>大阪・関西万博で登壇(2025年6月)</h4>
        <p>万博の催事「inochiのペイフォワードWeek Presented by 中外製薬」(ギャラリーWEST)のステージに、学生団体Vcanのメンバーとして登壇しました。中高生への出張授業「中高ツアー」を軸にした、子宮頸がん・HPVワクチンの啓発の取り組みを、1日2回の発表で伝えました。</p>
        <span class="card-link"><a class="il" href="https://inochi-payitforward.com/event8-details/" target="_blank" rel="noopener">イベントのページ →</a></span>
      </div>
      <div class="org fade">
        <img class="org-img" src="assets/photos/saga-u-class-2026.webp" alt="授業のスライドの表紙「地域に、学生がいるということ」(2026年12月9日)" loading="lazy">
        <span class="tag">UNIVERSITY</span>
        <h4>佐賀大学の教養の授業で講師(2026年12月)</h4>
        <p>佐賀大学の2・3年生が、プロボノ(学びや得意なことを、地域の課題の解決に活かす活動)を学ぶ教養の授業(全5回)。12月9日の第3回で、SCSとして「地域に、学生がいるということ」をテーマにお話ししました。</p>
        <p>本庄公民館の地域カフェ「さんどカフェ」の代表の方のお話、SCSの紹介、フレイル予防の体験(コグニサイズとスクワット)をまじえて、地域に出ると「ハードルが下がる」「主体性が身につく」「小さな成功体験が積み重なる」こと、地域は自己成長の場であることを伝えました。最後に、さんどカフェへの参加も呼びかけました。</p>
      </div>
{vcan}      <div class="org fade">
        <img class="org-img" src="assets/photos/doshisha-class.webp" alt="同志社中学校での授業のあと、会場で笑顔の森一真(生徒さんはぼかしています)" loading="lazy">
        <span class="tag">SCHOOL</span>
        <h4>同志社中学校での出張授業(2025年3月・5月)</h4>
        <p>Vcanの中高ツアーとして、京都の同志社中学校で2回授業を担当しました。3月は「学びプロジェクト」、5月は全校検診のプログラムで中学2年生292名に、子宮頸がんとHPVワクチンについて伝えました。</p>
      </div>      <div class="org fade">
        <img class="org-img" src="assets/photos/drv-nishiyoka-class.webp" alt="西与賀小学校での授業" loading="lazy">
        <span class="tag">SCHOOL</span>
        <h4>佐賀市立西与賀小学校での授業(2025年6月・2026年6月)</h4>
        <p>佐賀市社会福祉協議会の福祉教育プログラムの一環として、SCSで小学生向けの性教育の授業を担当しました。「自分を大切にしよう」「一人ひとり違っていて、みんな素晴らしい」をテーマに、絵本の読み聞かせとグループワークで、成長の個人差や性の多様性について子どもたちと一緒に考えました。</p>
        <p style="font-size:12px">2025年6月は2クラス約65人に実施(事前アンケートをもとに内容を準備)。翌年も同校から依頼をいただき、2026年6月にも実施しました。</p>
        <a class="card-link" href="https://www.scshakyou.jp/welfare/volunteer.html" target="_blank" rel="noopener">佐賀市社会福祉協議会(ボランティア) →</a>
      </div>
      <a class="org fade" href="scs.html">
        <img class="org-img" src="assets/photos/ig-zaimoku-lecture.webp" alt="公民館での健康講演" loading="lazy">
        <span class="tag">LECTURE</span>
        <h4>地域での健康講演</h4>
        <p>公民館や団地のサロン、認知症カフェ「オレンジカフェ」で、熱中症予防やフレイル予防など、医学部で学んだ知識を地域の方へ分かりやすくお伝えしています。2026年9月には、アバンセでフレイル予防の健康セミナーの講師を務めました。</p>
        <span class="card-link">SCSの活動を見る →</span>
      </a>
      <div class="org fade">
        <img class="org-img" src="assets/photos/koryu-seminar-2025.webp" alt="交流ゼミナールで講演する森一真" loading="lazy">
        <span class="tag">SEMINAR</span>
        <h4>佐賀市市民活動プラザ「交流ゼミナール」の講師(2025年11月)</h4>
        <p>第3回 交流ゼミナール「佐大生と創る、身も心も“ほっとする”まちづくり」で、SCS代表として講師を担当しました。心理的安全性・ラポール(信頼関係)・ウェルビーイング・D&amp;I(多様性と包摂)をテーマに、市民活動に関わる方々と、ワークを通して「ほっとできる場」のつくり方を考えました。</p>
        <p style="font-size:12px">会場12名・オンライン4名が参加し、Facebookのライブ配信は227回視聴。アンケートでは満足度が10段階で平均8.92、回答者全員が「自分の活動に取り入れてみたいことがあった」と答えました。</p>
      </div>
      <div class="org fade">
        <div class="org-posters"><img src="assets/photos/vcan-poster.webp" alt="じぶんごとcaféのチラシ" loading="lazy" style="object-fit:contain;background:#f6f0fa"><img src="assets/photos/jibungoto-cafe-2025.webp" alt="医大祭のじぶんごとcafé(2025年5月)で、マスコットと一緒に笑顔の森一真" loading="lazy"></div>
        <span class="tag">EVENT</span>
        <h4>Vcan じぶんごとcafé(佐賀)</h4>
        <p>佐賀市と連携した、Vcanの子宮頸がん・HPVワクチン啓発イベント。コーヒーを飲みながら、モヤモヤや相談ごとを医大生と話せる場です。佐賀大学で2回、アバンセで1回開催しました。</p>
        <span class="card-link"><a class="il" href="https://vcan-hpv.org/activity/8/" target="_blank" rel="noopener">Vcanの活動ページ ① →</a></span>
        <span class="card-link"><a class="il" href="https://vcan-hpv.org/activity/1/" target="_blank" rel="noopener">Vcanの活動ページ ② →</a></span>
        <span class="card-link"><a class="il" href="https://www.saga-s.co.jp/articles/-/1245508" target="_blank" rel="noopener">佐賀新聞の記事(第1回) →</a></span>
      </div>
      <div class="org fade">
        <div class="org-posters"><img src="assets/photos/ryoshin-ninpu.webp" alt="両親学級で妊婦体験ジャケットを着る森一真" loading="lazy"><img src="assets/photos/ryoshin-cpr.webp" alt="両親学級で、赤ちゃん人形を使って心肺蘇生を教える森一真" loading="lazy"></div>
        <span class="tag">BLS</span>
        <h4>佐賀県の両親学級(2025年11月〜2026年1月)</h4>
        <p>BLS(一次救命処置)のサークル「SILS」として、佐賀県と一緒に、鹿島・伊万里・多久・唐津・みやき・神埼の6市町で両親学級を開きました。妊婦体験や、赤ちゃんの心肺蘇生の練習をサポートしました。</p>
      </div>
      <div class="org fade" style="padding-top:26px">
        <span class="tag">PRECONCEPTION</span>
        <h4>プレコンセプションケアの啓発(2025年〜)</h4>
        <p>将来の妊娠・出産も見すえて、若い世代が自分の体と健康に向き合う「プレコンセプションケア」。SCSとして、SAGA CHIKAでのセミナー、致遠館高校の保健体育の授業(1年生約240名)、佐賀女子短期大学での講演会、体験型イベント「プレコンクエスト」(佐賀市青少年センター・佐賀大学美術館)に協力しました。2026年12月には、佐賀県が開いたプレコンセプションケアの意見交換会に、若者の立場からSCSとして参加しました。</p>
      </div>
      <div class="org fade" style="padding-top:26px">
        <span class="tag">CITY</span>
        <h4>佐賀市役所・唐津市役所でのHPVワクチン啓発</h4>
        <p>自治体と連携して、HPVワクチンの啓発活動を行いました。唐津市での取り組みは、地元のケーブルテレビでも放送されました。</p>
      </div>
      <div class="org fade" style="padding-top:26px">
        <span class="tag">EVENT</span>
        <h4>春フェス長崎での啓発活動</h4>
        <p>長崎のイベント「春フェス長崎」で、Vcanとして子宮頸がん・HPVワクチンの啓発活動を行いました。</p>
      </div>
      <a class="org fade" href="https://scs-website-ten.vercel.app/blog/2026-03-01-kawasoe-bouen" target="_blank" rel="noopener" style="padding-top:26px">
        <span class="tag">SCHOOL</span>
        <h4>川副小学校での防煙教室(2026年)</h4>
        <p>SCSの防煙教室の第2弾(第1弾は北川副小学校)。タバコが体に与える影響を、スライドや教材を使って医学生ならではの視点で、小学生に分かりやすく伝えました。</p>
        <span class="card-link">SCSの活動レポート →</span>
      </a>
      <a class="org fade" href="https://www.med.saga-u.ac.jp/litlit/retreat2025/abstract.html" target="_blank" rel="noopener" style="padding-top:26px">
        <span class="tag">RESEARCH</span>
        <h4>Student Researcher 研究発表会で発表(2025年)</h4>
        <p>医学科3年のとき、佐賀大学医学部の研究発表会で「エピゲノム年齢と喫煙量の関係」を発表。研究の内容とあわせて、1年生に向けて「未来の自分に時間を投資する」という大学生活のメッセージも伝えました。</p>
        <span class="card-link">発表の抄録ページ →</span>
      </a>
      <div class="org fade" style="padding-top:26px">
        <span class="tag">HIGH SCHOOL</span>
        <h4>「医療人へのとびら」で高校生とディスカッション(2024年10月)</h4>
        <p>佐賀大学医学部の高大連携プログラム「医療人へのとびら」で、医師・看護師を目指す高校生とのディスカッションに医学生として参加しました。</p>
      </div>
      <div class="org fade" style="padding-top:26px">
        <span class="tag">KIDS</span>
        <h4>佐賀子どもメディカルラリー(2026年2月)</h4>
        <p>第4回 佐賀子どもメディカルラリーにスタッフとして参加。子どもたちが、救急や災害の現場での医療を体験しながら学ぶイベントです。</p>
      </div>
      <a class="org fade" href="https://scs-website-ten.vercel.app/blog/2025-06-25-honjo-elementary-inquiry" target="_blank" rel="noopener" style="padding-top:26px">
        <span class="tag">SCHOOL</span>
        <h4>本庄小学校・BEYOND本庄での授業</h4>
        <p>本庄小学校の6年生の総合型探究学習に、SCSとしてゲスト参加。子どもたちの「なぜ？」「どうして？」に、医学生の視点で一緒に向き合いました。</p>
        <span class="card-link">SCSの活動レポート →</span>
      </a>
      <div class="org fade">
        <div class="org-posters"><img src="assets/photos/jinsei-shujutsushitsu-1.webp" alt="「人生手術室」第1弾のポスター(3月27日・Zoom)" loading="lazy"><img src="assets/photos/jinsei-shujutsushitsu-2.webp" alt="「人生手術室2」第2弾のポスター(6月7日・Zoom)" loading="lazy"></div>
        <span class="tag">WEBINAR</span>
        <h4>オンライン講演会「人生手術室」(2025年)</h4>
        <p>〜あなたの人生の選択肢にメスを入れる講演会〜。SCSで企画したZoomのウェブセミナーで、3月27日の第1弾に続き、6月7日に第2弾、8月28日に第3弾を開催しました。</p>
      </div>
    </div>
    <h3 class="works-sub fade" style="margin-top:56px">学会発表</h3>
    <ul class="timeline fade">
      <li><time>2026.10</time><span><a class="il" href="publications.html">第85回 日本公衆衛生学会総会(東京) 口演発表(筆頭演者)</a></span></li>
      <li><time>2025.10</time><span><a class="il" href="publications.html">第84回 日本公衆衛生学会総会(静岡) ポスター発表</a></span></li>
      <li><time>2024.10</time><span><a class="il" href="publications.html">第83回 日本公衆衛生学会総会(北海道) ポスター・口演発表</a></span></li>
      <li><time>2026.01</time><span><a class="il" href="publications.html">第36回 日本疫学会学術総会(長崎) ポスター発表(筆頭演者)</a></span></li>
      <li><time>2026.03</time><span><a class="il" href="https://www.suric.saga-u.ac.jp/event/contents-12075/" target="_blank" rel="noopener">佐賀TSUNAGIコンベンションで研究成果を発表・展示</a></span></li>
    </ul>
'''
# カードの見出しから分類(複数可): hpv=HPVワクチン啓発 / school=学校・子ども / talk=講演・発表 / local=地域
EDU_CATS = [('万博', 'hpv talk'), ('中高ツアー', 'hpv school'), ('同志社', 'hpv school'), ('西与賀', 'school'), ('地域での健康講演', 'local talk'), ('交流ゼミナール', 'local talk'),
            ('じぶんごとcafé', 'hpv local'), ('市役所', 'hpv local'), ('春フェス', 'hpv local'), ('防煙教室', 'school'), ('Student Researcher', 'talk'),
            ('医療人へのとびら', 'school'), ('佐賀大学の教養', 'local talk'), ('メディカルラリー', 'school local'), ('本庄小学校', 'school'), ('人生手術室', 'talk'), ('プレコンセプション', 'school local'), ('両親学級', 'local')]
def edu_cat(m):
    h4 = re.search(r'<h4>(.*?)</h4>', edu[m.end():]).group(1)
    cat = next((c for k, c in EDU_CATS if k in h4), 'local')
    return m.group(0) + f' data-cat="{cat}"'
edu = re.sub(r'<(?:div|a) class="org fade"', edu_cat, edu)
edu = edu.replace('    <div class="org-grid">', '''    <div class="filter-bar fade" role="group" aria-label="カテゴリで絞り込む">
      <button type="button" class="on" data-filter="all" aria-pressed="true">すべて</button>
      <button type="button" data-filter="hpv" aria-pressed="false">HPVワクチン啓発</button>
      <button type="button" data-filter="school" aria-pressed="false">学校・子ども</button>
      <button type="button" data-filter="talk" aria-pressed="false">講演・発表</button>
      <button type="button" data-filter="local" aria-pressed="false">地域</button>
    </div>
    <div class="org-grid">''', 1)
page('education', '学んだことを、地域と次の世代へ。授業・講演・学会での発信。', sec(edu))

# 6 実績
aw = awards
aw = aw.rstrip()
assert aw.endswith('</div>')
aw = aw[:-len('</div>')] + '''  <div class="award fade">
        <span class="ic"><i data-lucide="trophy"></i></span>
        <span><span class="when">高校1年・2年 ／ 少林寺拳法</span><h4>少林寺拳法 全国大会に出場</h4><p>高校1年で規定単独演武、高校2年で自由組演武と団体演武の全国大会に出場しました。</p></span>
      </div>
      <div class="award fade">
        <span class="ic"><i data-lucide="medal"></i></span>
        <span><span class="when">2021.12 ／ 少林寺拳法</span><h4>関東高等学校少林寺拳法選抜大会 入賞</h4><p>第24回大会(ALSOKぐんま武道館)で、男子団体演武 4位、男子自由組演武 8位。</p></span>
      </div>
      <a class="award fade" href="http://www.city.nanyo.yamagata.jp/up/files/giyousei/kouhoukoucyo/siho/pdf/1373.txt" target="_blank" rel="noopener">
        <span class="ic"><i data-lucide="newspaper"></i></span>
        <span><span class="when">2024.08 ／ 掲載</span><h4>「市報なんよう」でHPVワクチン出張授業が特集</h4><p>山形県南陽市の広報誌(No.1373)で、Vcanの講師として紹介されました。</p></span>
      </a>
    </div>
'''
for em, ic in [('💐', 'hand-coins'), ('📰', 'newspaper'), ('🏆', 'trophy'), ('✉️', 'mail-open'), ('🏀', 'medal'), ('🎤', 'presentation'), ('✂️', 'scissors'), ('🌱', 'sprout')]:
    aw = aw.replace(f'<span class="ic">{em}</span>', f'<span class="ic"><i data-lucide="{ic}"></i></span>')
yr = chart_wrap('bar-chart-3', '年ごとの実績・発表', '日付のわかる実績・表彰・発表の件数(手紙・感謝状・展示は除く)',
    columns([('2021', 2, '少林寺拳法 関東大会 団体4位・組演武8位'), ('2023', 1, '地域みらい創生プロジェクト'), ('2024', 2, '第83回 日本公衆衛生学会・市報なんよう掲載'), ('2025', 1, '第84回 日本公衆衛生学会'), ('2026', 6, 'CSO志支援金・ソロプチミスト表彰・プレスリリース・TSUNAGI発表・論文掲載・公衆衛生学会口演')], unit='件'),
    table([('2021', '2件'), ('2023', '1件'), ('2024', '2件'), ('2025', '1件'), ('2026', '6件')], ['年', '件数']))
page('awards', '団体として、個人として。これまでにいただいた評価と支援。', sec(aw) + sec(yr, 'TREND', '実績の推移', alt=True))

# 7 趣味
hobbies = hobbies.replace('<h4>少林寺拳法</h4><span class="badge2">初段</span>', '<h4>少林寺拳法</h4><span class="badge2">初段・全国大会 出場</span>')
hobbies = hobbies.replace('<span class="em">✂️</span><h4>切り絵</h4>', '<img class="em" src="assets/photos/kirie-kenuki.webp" alt="切り絵作品" style="object-position:50% 25%"><h4>切り絵</h4>')
kirie = '''    <div class="artwork fade">
      <figure class="art-frame"><img src="assets/photos/kirie-kenuki.webp" alt="切り絵作品「歌舞伎十八番 毛抜」" loading="lazy"></figure>
      <div class="art-body">
        <span class="tag">KIRIE ／ 切り絵</span>
        <h3>歌舞伎十八番「毛抜」</h3>
        <p>歌舞伎十八番のひとつ「毛抜」を題材にした切り絵作品。一枚の黒い紙から、隈取の表情、指先、着物のしわまでを切り出し、背景には花を描いた和紙を、着物の部分には千代紙を重ねて色を添えています。</p>
        <ul class="art-meta">
          <li><i data-lucide="scissors"></i>技法:切り絵(黒紙の切り抜き + 和紙・千代紙の色付け)</li>
          <li><i data-lucide="landmark"></i><a class="il" href="https://sagadaipress.saga-u.ac.jp/archives/10980/" target="_blank" rel="noopener">佐賀大学美術館での作品展示実績あり</a></li>
        </ul>
      </div>
    </div>
'''
page('hobbies', '手を動かし、声を出し、体を動かす。切り絵・詩吟・少林寺拳法・ピックルボール・カリンバ・笑い文字。',
     sec(kirie, 'ARTWORK', '切り絵作品').replace('<section>', '<section id="artwork">', 1) + sec(hobbies, 'HOBBIES', '好きなこと', alt=True))

# 8 クリエイティブ
yt = '''    <div class="yt-card fade">
      <span class="ti"><i data-lucide="youtube"></i></span>
      <div style="position:relative;z-index:1">
        <h3>GREEN VIBES CHANNEL</h3>
        <p>自分で運営しているYouTubeチャンネル。花・植物・花言葉・雑学をテーマに、ショート動画とコミュニティ投稿を発信しています。</p>
        <a class="btn" href="https://www.youtube.com/@GREENVIBESch" target="_blank" rel="noopener">チャンネルを見る →</a>
      </div>
    </div>
'''
accounts = '''    <h3 class="works-sub fade" style="margin-top:48px">運営している発信アカウント</h3>
    <p class="act-lead fade" style="margin-bottom:18px">テーマごとにアカウントを分けて、学びや読みものを発信しています。</p>
    <div class="org-grid">
      <div class="org fade" style="padding-top:26px">
        <span class="tag">ANATOMY</span>
        <h4>今日から使える解剖学</h4>
        <p>医学部で学んでいる解剖学を、図解でわかりやすく届ける講座(全16回)。noteの記事(色分けのCG図解つき)を中心に、YouTubeショートとInstagramでも発信しています。</p>
        <span class="card-link" style="display:flex;flex-wrap:wrap;gap:6px 18px"><a class="il" href="https://note.com/kyokara_anatomy" target="_blank" rel="noopener">note →</a><a class="il" href="https://www.youtube.com/@kyokara_anatomy" target="_blank" rel="noopener">YouTube →</a><a class="il" href="https://www.instagram.com/kyokara_anatomy/" target="_blank" rel="noopener">Instagram →</a></span>
      </div>
      <div class="org fade" style="padding-top:26px">
        <span class="tag">STUDY</span>
        <h4>みずきの勉強まとめ</h4>
        <p>日本史・世界史・地理・数学などの勉強のまとめを発信する学習アカウント。noteの記事とマガジン、Instagramの図解とリールのほか、Brain・Tipsで勉強まとめを、ココナラで記事作成を出品しています。BOOTHではイラスト素材を販売しています。</p>
        <span class="card-link" style="display:flex;flex-wrap:wrap;gap:6px 18px"><a class="il" href="https://note.com/study_matome_jp" target="_blank" rel="noopener">note →</a><a class="il" href="https://www.instagram.com/study_matome_jp/" target="_blank" rel="noopener">Instagram →</a><a class="il" href="https://brain-market.com/u/study_matome_jp" target="_blank" rel="noopener">Brain →</a><a class="il" href="https://tips.jp/u/study_matome_jp" target="_blank" rel="noopener">Tips →</a><a class="il" href="https://coconala.com/services/4539598" target="_blank" rel="noopener">ココナラ →</a><a class="il" href="https://studymatomejp.booth.pm/" target="_blank" rel="noopener">BOOTH →</a></span>
      </div>
      <div class="org fade" style="padding-top:26px">
        <span class="tag">FORTUNE</span>
        <h4>図星ラボ(占い)</h4>
        <p>占いの読みものを発信するアカウント。noteで九星気学のシリーズ、12星座×血液型、タロット入門などを公開し、YouTubeでは夢占いのショート動画を発信しています。</p>
        <span class="card-link" style="display:flex;flex-wrap:wrap;gap:6px 18px"><a class="il" href="https://note.com/zuboshi_lab" target="_blank" rel="noopener">note →</a><a class="il" href="https://www.youtube.com/@zuboshilab" target="_blank" rel="noopener">YouTube →</a></span>
      </div>
      <div class="org fade" style="padding-top:26px">
        <span class="tag">SHORTS</span>
        <h4>Otterly in Love</h4>
        <p>ショート動画のシリーズ「Otterly in Love」を、InstagramとYouTubeショートで発信しています。</p>
        <span class="card-link" style="display:flex;flex-wrap:wrap;gap:6px 18px"><a class="il" href="https://www.instagram.com/otterly.love.jp/" target="_blank" rel="noopener">Instagram →</a></span>
      </div>
    </div>
    <div style="height:40px"></div>
'''
pf_video = '''    <h3 class="works-sub fade">ポートフォリオ動画(デモリール)</h3>
    <p class="act-lead fade" style="margin-bottom:18px">対応できる編集を82秒にまとめたデモ映像。モザイク処理・名前テロップ・グラフアニメーション・縦型ショート・カラーグレーディング・速度ランプを収録しています。</p>
    <div class="video fade"><video controls preload="metadata" playsinline poster="" style="position:absolute;inset:0;width:100%;height:100%;background:#000" src="assets/portfolio-demo.mp4">お使いのブラウザでは動画を再生できません。</video></div>
    <div style="height:48px"></div>
'''
page('creative', '医療の知識を活かして、伝わる動画と文章を。YouTubeチャンネルも運営中。',
     sec(yt + accounts + skills) +
     sec(pf_video + works, 'WORKS', '制作実績', alt=True) +
     sec(services, 'SERVICES', '対応可能な業務') +
     sec('<div class="chart-grid">' + chart_wrap('pen-line', 'note の執筆本数', '年ごとの公開記事数(全11記事)', columns([('2025', 10, '2025年: 10記事'), ('2026', 1, '2026年: 1記事')], w=360, unit='本'),
         table([('2025', '10本'), ('2026', '1本')], ['年', '本数'])) +
         chart_wrap('layers', 'できること', '制作の流れ', orbit_html(('制作', '医療×伝わる'), [('scissors', 'カット', '不要部分を整理', None, '#3c9a3f'), ('type', 'テロップ', '読みやすく', None, '#2f7fc1'), ('music', 'BGM・SE', '雰囲気づくり', None, '#e07b24'), ('wand-sparkles', 'エフェクト', '印象に残す', None, '#8e44ad'), ('file-text', '構成・台本', 'シナリオ作成', None, '#2a9d8f')])) + '</div>', 'DATA', '数字と図で見る', alt=True))

pub = """    <div class="pub fade">
      <span class="pi"><i data-lucide="file-text"></i></span>
      <div>
        <span class="jr">The American Journal of Cardiology ／ 2026年8月 ／ Vol.277, pp.63–65</span>
        <h3>Performance of Cardiovascular Risk Equations for Cardiovascular Mortality Prediction in Adults With Metabolic Dysfunction-Associated Steatotic Liver Disease</h3>
        <p class="au">Tioh JK, Tsutsumi T, <b>Mori K</b>, Takahashi H, Muthiah M, Mehta A, Sperling L, Ng CH, Huang W, Yoneda M</p>
        <div class="kw"><span class="tag">MASLD(代謝機能障害関連脂肪性肝疾患)</span><span class="tag">心血管死亡の予測</span><span class="tag">PREVENT</span><span class="tag">Pooled Cohort Equations</span></div>
        <p style="color:var(--muted);font-size:13.5px">脂肪肝(MASLD)のある成人で、心血管リスク予測式(PREVENT・PCE)が心血管死亡をどの程度予測できるかを検証した国際共同研究。佐賀大学 肝臓・糖尿病・内分泌内科の立場で共著者として参加しました。</p>
        <p style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap"><a class="btn btn-primary" href="https://doi.org/10.1016/j.amjcard.2026.08.006" target="_blank" rel="noopener">論文を読む(DOI)</a><a class="btn btn-ghost" href="https://pubmed.ncbi.nlm.nih.gov/42600722/" target="_blank" rel="noopener">PubMed</a></p>
      </div>
    </div>
"""
confs = """    <div class="mini-grid">
      <div class="mini-card fade"><span class="ki"><i data-lucide="mic"></i></span><div><h4>第96回 日本感染症学会西日本地方会学術集会・第74回 日本化学療法学会西日本支部総会 合同学会(高知)</h4><p>2026年12月19日 ／ 口演(NS-2-6・筆頭演者・日本化学療法学会西日本支部活性化委員会推薦演題) ／ 「ESBL産生大腸菌の複雑性尿路感染症に対するホスホマイシンカルシウムの検討：セフメタゾールからのスイッチ療法との非劣性試験」</p></div></div>
      <a class="mini-card fade" href="research.html" style="color:inherit"><span class="ki"><i data-lucide="mic"></i></span><div><h4>第85回 日本公衆衛生学会総会(東京)</h4><p>2026年10月30日 ／ 口演(O7-4・筆頭演者) ／ 「高齢者向け押しボタンシステムを活用した災害時安否確認訓練の評価と地域防災への示唆」</p></div></a>
      <a class="mini-card fade" href="research.html" style="color:inherit"><span class="ki"><i data-lucide="presentation"></i></span><div><h4>第84回 日本公衆衛生学会総会(静岡)</h4><p>2025年10月 ／ ポスター発表 ／ 押しボタンプロジェクト</p></div></a>
      <a class="mini-card fade" href="https://plaza.umin.ac.jp/jsph83/" target="_blank" rel="noopener" style="color:inherit"><span class="ki"><i data-lucide="presentation"></i></span><div><h4>第83回 日本公衆衛生学会総会(北海道)</h4><p>2024年10月 ／ 口演(O13-2-4・筆頭演者)「災害時の避難意向に関する世帯の特徴：佐賀市における横断的研究」 ／ 押しボタンPJのポスター(P08-67)「無線式呼び出し機を活用した住民主体の独居高齢者の見守りシステムの効果と今後の展望」</p></div></a>
      <a class="mini-card fade" href="https://www.med.saga-u.ac.jp/litlit/retreat2025/abstract.html" target="_blank" rel="noopener" style="color:inherit"><span class="ki"><i data-lucide="mic"></i></span><div><h4>佐賀大学医学部 Student Researcher 研究発表会</h4><p>2025年 ／ 口演 ／ エピゲノム年齢と喫煙量の関係</p></div></a>
      <a class="mini-card fade" href="https://www.suric.saga-u.ac.jp/event/contents-12075/" target="_blank" rel="noopener" style="color:inherit"><span class="ki"><i data-lucide="lightbulb"></i></span><div><h4>佐賀TSUNAGIコンベンション</h4><p>2026年3月 ／ 研究成果の発表・展示</p></div></a>
      <a class="mini-card fade" href="https://joint-jea-ieawpr2026.jp/home_jp/" target="_blank" rel="noopener" style="color:inherit"><span class="ki"><i data-lucide="users"></i></span><div><h4>第36回 日本疫学会学術総会(長崎)</h4><p>2026年1月 ／ ポスター発表(P2-146・筆頭演者) ／ 喫煙の状況・量・期間とエピゲノム年齢の加速の関連(英語) ／ 国際疫学会 西太平洋地域との合同学術集会</p></div></a>
    </div>
    <div class="conf-photos">
      <figure class="conf-photo fade"><img src="assets/photos/kochi-infection-2026-oral.webp" alt="日本感染症学会西日本地方会・日本化学療法学会西日本支部の合同学会で、演台に立って口演する森一真" loading="lazy"><figcaption>日本感染症学会 西日本地方会・日本化学療法学会 西日本支部 合同学会での口演(2026年12月・高知)</figcaption></figure>
      <figure class="conf-photo fade"><img src="assets/photos/jsph85-oral.webp" alt="第85回日本公衆衛生学会総会で、演台に立って口演する森一真" loading="lazy"><figcaption>第85回 日本公衆衛生学会総会での口演(2026年10月・東京)</figcaption></figure>
      <figure class="conf-photo fade"><img src="assets/photos/jea2026-poster.webp" alt="日本疫学会学術総会で、自分のポスターの横に立つ森一真" loading="lazy"><figcaption>第36回 日本疫学会学術総会でのポスター発表(2026年1月・長崎)</figcaption></figure>
    </div>
"""
# いま取り組んでいる研究(5分野)
RESEARCH = [('heart-pulse', '心臓血管外科', '冠動脈バイパスの長期開存', '#e05264', ['冠動脈バイパス術後の長期開存率']),
            ('pill', '感染症', '尿路感染症とホスホマイシン', '#2f7fc1', ['尿路感染症とホスホマイシン(2026年12月、日本感染症学会西日本地方会・日本化学療法学会西日本支部の合同学会で口演)']),
            ('microscope', '肝臓', 'ICI後の非代償化', '#c9862b', ['免疫チェックポイント阻害薬(ICI)投与後の、肝臓の非代償化(国際共同研究チームでメタ解析を担当)']),
            ('users', '公衆衛生', 'エピゲノム年齢・災害時避難', '#3c9a3f', ['<a class="il" href="https://www.med.saga-u.ac.jp/litlit/retreat2025/abstract.html" target="_blank" rel="noopener">エピゲノム年齢と喫煙量の関係</a>(Student Researcher 研究発表会で発表、日本疫学会学術総会でポスター発表)', '災害時の避難意向調査(自主防災組織)']),
            ('siren', '救急', '見守りボタン・安否確認', '#8e44ad', ['<a class="il" href="research.html">「いろどり+ボタン」を使った見守りシステムと、災害時の安否確認</a>'])]
fields = chart_wrap('network', '研究のフィールド', '心臓血管外科・感染症・肝臓・公衆衛生・救急の5分野', orbit_html(('研究', 'Research'),
    [(ic, f, sub, 'research.html' if f == '救急' else None, c) for ic, f, sub, c, _ in RESEARCH]))
fields += '    <div class="rnow-grid">\n' + '\n'.join(
    f'      <div class="rnow fade" style="--c:{c}"><span class="rnow-ic"><i data-lucide="{ic}"></i></span><div><span class="rnow-f">{f}</span><ul>' +
    ''.join(f'<li>{t}</li>' for t in topics) + '</ul></div></div>' for ic, f, _, c, topics in RESEARCH) + '\n    </div>\n'
page('publications', '心臓血管外科・感染症・肝臓・公衆衛生・救急の5分野での研究と、論文・学会発表。',
     sec(fields, 'RESEARCH NOW', 'いま取り組んでいる研究') + sec(pub, 'PAPER', '論文', alt=True) + sec(confs, 'CONFERENCE', '学会・研究会発表'))

media = """    <div class="mini-grid">
      <a class="mini-card fade" href="hobbies.html" style="color:inherit"><span class="ki"><i data-lucide="newspaper"></i></span><div><h4>新聞「佐賀中部 エリアリポート」に掲載</h4><p>通っている詩吟の教室(吟道摂楠流 佐賀吟詠会)が紹介され、教室の仲間と一緒にコメントが載りました。「声を出す楽しさに加え、嚥下や呼吸の訓練にもなります。心身も人間力も磨かれる一生の趣味です。」</p></div></a>
      <a class="mini-card fade" href="https://www.saga-u.ac.jp/koho/%e4%bc%9a%e8%a6%8b/2026033040388" target="_blank" rel="noopener" style="color:inherit"><span class="ki"><i data-lucide="newspaper"></i></span><div><h4>佐賀大学 公式プレスリリース</h4><p>2026年3月 ／ 押しボタンプロジェクトを大学として発表</p></div></a>
      <a class="mini-card fade" href="https://www.saga-s.co.jp/articles/-/1659890" target="_blank" rel="noopener" style="color:inherit"><span class="ki"><i data-lucide="newspaper"></i></span><div><h4>佐賀新聞 掲載</h4><p>SCSの国際ソロプチミスト佐賀有明からの表彰(2026年2月)が紹介されました</p></div></a>
      <a class="mini-card fade" href="https://www.sagatv.co.jp/news/archives/2026052223359" target="_blank" rel="noopener" style="color:inherit"><span class="ki"><i data-lucide="tv"></i></span><div><h4>サガテレビ 取材</h4><p>2026年2月 ／ 住民向け説明会の様子が取材されました</p></div></a>
      <a class="mini-card fade" href="https://youtu.be/Bt9TFAmHH0I" target="_blank" rel="noopener" style="color:inherit"><span class="ki"><i data-lucide="tv"></i></span><div><h4>サガテレビ 放映</h4><p>2025年3月 ／ 地域での活動が紹介されました</p></div></a>
      <a class="mini-card fade" href="community.html" style="color:inherit"><span class="ki"><i data-lucide="radio"></i></span><div><h4>えびすFM「バルーナーズDAOおとなりさんラジオ」</h4><p>2026年5月〜 ／ パーソナリティとして出演・Spotify でも配信</p></div></a>
      <a class="mini-card fade" href="https://www.suric.saga-u.ac.jp/saga_project_map/" target="_blank" rel="noopener" style="color:inherit"><span class="ki"><i data-lucide="map-pin"></i></span><div><h4>佐賀大学 地域連携紹介マップ</h4><p>2024年9月 ／ プロジェクトが掲載</p></div></a>
      <a class="mini-card fade" href="http://www.city.nanyo.yamagata.jp/up/files/giyousei/kouhoukoucyo/siho/pdf/1373.txt" target="_blank" rel="noopener" style="color:inherit"><span class="ki"><i data-lucide="book-open"></i></span><div><h4>市報なんよう 2024年8月号(山形県南陽市)</h4><p>特集「知らないまま後悔しないで 子宮頸がんとHPVワクチン」でVcanの出張授業と講師として紹介</p></div></a>
      <a class="mini-card fade" href="https://www.saga-s.co.jp/articles/-/1245508" target="_blank" rel="noopener" style="color:inherit"><span class="ki"><i data-lucide="newspaper"></i></span><div><h4>佐賀新聞 掲載</h4><p>Vcanの「じぶんごとcafé」(第1回)が紹介されました</p></div></a>
      <div class="mini-card fade"><span class="ki"><i data-lucide="tv"></i></span><div><h4>唐津市のケーブルテレビ</h4><p>唐津市でのHPVワクチン啓発の取り組みが放送されました</p></div></div>
    </div>
"""
video = """    <div class="video fade"><iframe src="https://www.youtube-nocookie.com/embed/Bt9TFAmHH0I" title="サガテレビ おはようボタン" loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>
    <div class="photo-row" style="margin-top:22px">
      <figure class="fade"><img src="assets/photos/oshibotan-system.webp" alt="押しボタンの図解" loading="lazy"><figcaption>発表で使った見守りシステムの図解</figcaption></figure>
    </div>
"""
page('media', 'テレビ・大学の公式発表・新聞・ラジオで紹介された取り組み。', sec(media, 'MEDIA', '掲載・出演') + sec(video, 'VIDEO', 'サガテレビで紹介されました', alt=True))

all_figs = list(dict.fromkeys(gal_figs + [f'      <figure><img src="assets/photos/{n}.webp" alt="{c}" loading="lazy"><figcaption>{c}</figcaption></figure>' for n, c in
    [('kirie-kenuki', '切り絵「歌舞伎十八番 毛抜」'), ('drv-matsuri-cpr', '夏祭りでCPR体験ブース'), ('drv-matsuri-bp', '夏祭りで血圧測定'), ('drv-matsuri-booth', 'SCSの健康ブース'), ('drv-matsuri-team', '地域の方と'), ('drv-nishiyoka-team', '西与賀小学校にて'),
     ('drv-nishiyoka-class', '西与賀小学校での授業'), ('ig-johoku-heatstroke', '城北サロンで熱中症の話'), ('ig-johoku-hobby-talk', '城北サロンで趣味紹介'), ('ig-zaimoku-lecture', '公民館で健康講演'),
     ('ig-johoku-cognicise', 'コグニサイズ'), ('ig-kids-place-1', '子どもの居場所'), ('ig-kids-place-2', '子どもの居場所(神社で)'), ('oshibotan-walk', '住民の方と一緒に'), ('oshibotan-salon-talk', '押しボタンPJの説明'), ('gabaikko-radio-2026', 'えびすFM「がばいっこ、よかよか、ラジオ」'), ('otonari-radio-20261215', 'えびすFM「おとなりさんラジオ」')]]))
page('gallery', '団地のサロン、夏祭り、小学校、地域イベント。写真で振り返る活動。', sec('    <div class="gallery fade">\n' + '\n'.join(all_figs) + '\n    </div>\n', 'GALLERY', f'活動の写真 {len(all_figs)}枚'))

import segno
segno.make('https://kazuma160504-art.github.io/', error='m').save(os.path.join(ROOT, 'assets', 'qr-site.svg'), scale=6, border=2, dark='#1e3322')
qr = """    <div class="qr fade"><img src="assets/qr-site.svg" alt="このサイトのQRコード"><p><strong>このページのQRコード</strong>名刺やスライドに載せてご利用ください。<br>https://kazuma160504-art.github.io/</p></div>
"""
hub_icons = hub.replace('<h3>SNS</h3>', '<h3><i data-lucide="share-2"></i>SNS</h3>').replace('<h3>CREATIVE</h3>', '<h3><i data-lucide="clapperboard"></i>CREATIVE</h3>').replace('<h3>PROJECT / PROFILE</h3>', '<h3><i data-lucide="sprout"></i>PROJECT / PROFILE</h3>')
hub_icons = hub_icons.replace('<a href="#works">動画編集の実績<small>このページ内</small></a>', '<a href="creative.html">動画編集の実績<small>CREATIVE</small></a>')
hub_icons = hub_icons.replace('        <a href="https://scs-website-ten.vercel.app/contacts"', '        <a href="https://www.instagram.com/scs.official2025/" target="_blank" rel="noopener">SCS Instagram<small>@scs.official2025</small></a>\n        <a href="https://scs-website-ten.vercel.app/contacts"')
analytics_note = '''    <div class="ga-note fade" id="analytics"><h3>アクセス解析について</h3><p>このサイトでは、より見やすいサイトにするために Google タグマネージャーと Google アナリティクスを使って、どのページがどれくらい見られているかを調べています。Cookie を使いますが、名前など個人を特定する情報は集めていません。くわしくは <a class="il" href="https://policies.google.com/technologies/partner-sites?hl=ja" target="_blank" rel="noopener">Google のポリシー</a> をご覧ください。</p></div>
''' if ANALYTICS else ''
page('contact', '研究・地域活動、講演・取材、制作のご依頼など、お気軽にご連絡ください。', sec(contact_box + hub_icons + qr + analytics_note, 'CONTACT', '連絡先・リンク'))

# ---------------------------------------------------------------- トップ
hero = take('<section class="hero" id="top">', '</section>') + '</section>\n'
hero = hero.replace('<section class="hero" id="top">', '<section class="hero" id="top">\n  <img class="nature tl" src="assets/nature/leaves-hanging.webp" alt="">\n  <img class="nature br" src="assets/nature/branch-long.webp" alt="">\n  <span class="hero-bgname" aria-hidden="true">KAZUMA MORI</span>')
# 名前を大きく見せて、説明の文字は減らす(所属などの詳しいことはプロフィールへ)
hero_left, n = re.subn(r'    <div>\n    <span class="role">.*?\n    </div>\n    </div>\n', '''    <div>
    <p class="hero-kicker">MORI KAZUMA</p>
    <h1><span class="ch" style="--i:0">森</span><span class="ch" style="--i:1">一</span><span class="ch" style="--i:2">真</span></h1>
    <p class="hero-roles"><span>医学生</span><span>研究者</span><span>SCS代表</span></p>
    <p class="copy">「おはよう」でつながる地域を、<br>医療とデータと共感で。</p>
    <div class="cta">
      <a class="btn btn-primary" href="#themes">活動を見る</a>
      <a class="btn btn-game" href="game.html">🎮 ゲームで遊ぶ</a>
    </div>
    </div>
''', hero, flags=re.S)
assert n == 1
hero = hero_left

tiles = '    <div class="theme-grid">\n' + '\n'.join(
    f'''      <a class="theme fade" href="{k}.html"><span class="ti"><i data-lucide="{ic}"></i></span><span class="tn">{n:02d} {en}</span><h3>{t}</h3><p>{d}</p><span class="go">くわしく見る<i data-lucide="arrow-right"></i></span></a>'''
    for n, (k, ic, en, t, d) in enumerate(THEMES, 1)) + '\n    </div>\n'

news = '''    <div class="news fade">
      <a href="publications.html"><time>2026.12</time><span>日本感染症学会西日本地方会・日本化学療法学会西日本支部の合同学会(高知)で、ESBL産生大腸菌の尿路感染症に対するホスホマイシンの研究を口演発表(12月19日)</span><i data-lucide="chevron-right"></i></a>
      <a href="community.html"><time>2026.12</time><span>えびすFMで、12月15日に「バルーナーズDAOおとなりさんラジオ」、12月16日に「がばいっこ、よかよか、ラジオ」を放送しました</span><i data-lucide="chevron-right"></i></a>
      <a href="education.html"><time>2026.12</time><span>佐賀大学の教養の授業で、2・3年生に「地域に、学生がいるということ」をお話ししました</span><i data-lucide="chevron-right"></i></a>
      <a href="publications.html"><time>2026.10</time><span>第85回日本公衆衛生学会総会で、押しボタンを使った災害時の安否確認訓練について口演発表(10月30日)</span><i data-lucide="chevron-right"></i></a>
      <a href="publications.html"><time>2026.08</time><span>共著論文が The American Journal of Cardiology に掲載</span><i data-lucide="chevron-right"></i></a>
      <a href="awards.html"><time>2026.07</time><span>SCSとして佐賀県CSO"志"支援金に採択されました</span><i data-lucide="chevron-right"></i></a>
      <a href="community.html"><time>2026.05</time><span>えびすFM「バルーナーズDAOおとなりさんラジオ」パーソナリティに</span><i data-lucide="chevron-right"></i></a>
      <a href="research.html"><time>2026.04</time><span>新型「いろどり+ボタン」の実証実験を開始</span><i data-lucide="chevron-right"></i></a>
      <a href="research.html"><time>2026.03</time><span>押しボタンプロジェクトが佐賀大学から公式発表</span><i data-lucide="chevron-right"></i></a>
      <a href="awards.html"><time>2026.02</time><span>SCSが国際ソロプチミスト佐賀有明より表彰</span><i data-lucide="chevron-right"></i></a>
      <a href="publications.html"><time>2026.01</time><span>日本疫学会学術総会で、エピゲノム年齢と喫煙の研究をポスター発表</span><i data-lucide="chevron-right"></i></a>
    </div>
'''
extra_figs = [f'      <figure><img src="assets/photos/{n}.webp" alt="{c}" loading="lazy"><figcaption>{c}</figcaption></figure>' for n, c in [('drv-matsuri-cpr', '夏祭りでCPR体験ブース'), ('ig-johoku-hobby-talk', '城北サロンで趣味紹介'), ('drv-nishiyoka-team', '西与賀小学校にて'), ('ig-zaimoku-lecture', '公民館で健康講演')]]
gal_top = '    <div class="gallery fade">\n' + '\n'.join((extra_figs + gal_figs[:10])) + '\n    </div>\n    <p style="text-align:center;margin-top:20px"><a class="btn btn-ghost" href="scs.html">SCSの活動をもっと見る</a></p>\n'

hub_new = hub.replace('<h3>SNS</h3>', '<h3><i data-lucide="share-2"></i>SNS</h3>').replace('<h3>CREATIVE</h3>', '<h3><i data-lucide="clapperboard"></i>CREATIVE</h3>').replace('<h3>PROJECT / PROFILE</h3>', '<h3><i data-lucide="sprout"></i>PROJECT / PROFILE</h3>')
hub_new = hub_new.replace('<a href="#works">動画編集の実績<small>このページ内</small></a>', '<a href="creative.html">動画編集の実績<small>CREATIVE</small></a>')
hub_new = hub_new.replace('        <a href="https://scs-website-ten.vercel.app/contacts"', '        <a href="https://www.instagram.com/scs.official2025/" target="_blank" rel="noopener">SCS Instagram<small>@scs.official2025</small></a>\n        <a href="https://scs-website-ten.vercel.app/contacts"')

index_desc = '佐賀大学医学部医学科・押しボタンプロジェクト研究員・SCS代表、森一真の公式プロフィール。研究・地域活動、実績、趣味、制作、連絡先を12のテーマでまとめています。'
# 検索エンジン向けの人物情報(schema.org Person)
person = {
    '@context': 'https://schema.org', '@type': 'Person',
    'name': '森 一真', 'alternateName': ['Mori Kazuma', 'Kazuma Mori', 'もり かずま'],
    'url': SITE, 'image': SITE + 'assets/profile-photo.webp', 'description': index_desc,
    'jobTitle': '医学生・研究員',
    'affiliation': [{'@type': 'CollegeOrUniversity', 'name': '佐賀大学医学部医学科'},
                    {'@type': 'Organization', 'name': 'SCS(佐賀大学学生地域交流の会)', 'url': 'https://scs-website-ten.vercel.app/'}],
    'sameAs': ['https://www.linkedin.com/in/kazuma-mori-942446402/', 'https://x.com/jYxjTjjL9AqfgIp',
               'https://www.instagram.com/grilledsalm0ninf0il', 'https://www.threads.com/@grilledsalm0ninf0il',
               'https://www.facebook.com/profile.php?id=100095053718855', 'https://www.youtube.com/@GREENVIBESch',
               'https://note.com/tasty_bee649', 'https://my.prairie.cards/u/kazuma2004'],
}
ld = '<script type="application/ld+json">' + json.dumps(person, ensure_ascii=False) + '</script>\n'
gsc = '<meta name="google-site-verification" content="QcdspnUW68llJaSAl-r3WHO57CO5bSkfWSJb63lbNmo">\n'  # Google Search Console の所有権確認(消さない)
index = head('森 一真 | 医学生・研究員 — 公式プロフィール', index_desc, '', 'index', gsc + ld)
index += hero + '\n'
index += '''<section class="game-band">
  <a class="game-promo fade" href="game.html">
    <span class="gp-img"><img src="assets/game-thumb.webp" alt="もりぞうクエストのゲーム画面" width="960" height="436"><span class="gp-play" aria-hidden="true">▶</span></span>
    <span class="gp-tx">
      <span class="gp-kick">NEW GAME</span>
      <b>もりぞうクエスト</b>
      <span class="gp-lead">ゲームで振り返る、森一真のあゆみ。ラン・クイズ・思い出カードの3つのあそび。</span>
      <span class="btn btn-primary gp-btn"><i data-lucide="gamepad-2"></i>あそんでみる</span>
    </span>
  </a>
  <p class="hunt-hint fade">🔍 <b>もりぞーを探せ!</b> 各ページに1人ずつかくれています。画面左下のボタンからヒントも見られるよ。</p>
</section>
'''
index += sec(tiles, 'THEMES', '12のテーマで、森一真を知る', alt=True,
             deco='  <img class="nature tr" src="assets/nature/branch.webp" alt="" style="width:min(220px,30vw);opacity:.85">\n').replace('<section class="alt">', '<section id="themes" class="alt">', 1)
kpis = [('calendar-heart', 10, '年+', '見守りの継続', '2016年から団地で運用', 'research'), ('bell-ring', 95, '%+', 'ボタン押下率', '参加者13名全員', 'research'),
        ('shield-check', 0, '件', '孤立死', '研究運用の1年11か月', 'research'), ('book-open-text', 1, '本', '査読付き論文', 'Am J Cardiol 2026', 'publications'),
        ('presentation', 6, '回', '学会・研究発表', '公衆衛生学会ほか', 'publications'), ('trophy', 11, '件', '実績・表彰', '助成・表彰・掲載・大会', 'awards'),
        ('users', 27, '名', 'SCSの仲間', '2025年5月時点', 'scs'), ('pen-line', 11, '本', 'note記事', 'エッセイを発信', 'creative')]
kpi_html = '    <div class="stat-grid">\n' + '\n'.join(
    f'      <a class="kpi fade" href="{k}.html"><span class="ki"><i data-lucide="{ic}"></i></span><i data-lucide="arrow-right" class="kgo"></i><span class="kv"><span data-count="{v}">{v}</span><small>{u}</small></span><span class="kl">{l}</span><span class="kd">{d}</span></a>'
    for ic, v, u, l, d, k in kpis) + '\n    </div>\n'
index += sec(kpi_html, 'NUMBERS', '数字で見る森一真').replace('<section>', '<section id="numbers">', 1)
index += sec(news, 'HIGHLIGHTS', '最近のできごと', alt=True).replace('<section class="alt">', '<section id="news" class="alt">', 1)
index += sec(gal_top.replace('href="scs.html">SCSの活動をもっと見る', 'href="gallery.html">写真をもっと見る'), 'GALLERY', '活動の様子').replace('<section>', '<section id="gallery">', 1)
index += sec(contact_box + hub_new, 'CONTACT', '連絡先・リンク',
             alt=True, deco='  <img class="nature bl" src="assets/nature/sprout.webp" alt="">\n').replace('<section class="alt">', '<section id="contact" class="alt">', 1)
index += FOOT
write('index.html', inline_icons(index))

# ---------------------------------------------------------------- ゲーム(もりぞうクエスト)
game_desc = 'ゲームで振り返る 森一真のあゆみ。思い出を集めて走るラン(2D・3D・CGハイグラフィックから選べる)、3DCGスタジオでパネルを取り合う陣取りクイズ、思い出カード(神経衰弱)の3つのあそび。'
game = head('もりぞうクエスト | 森 一真', game_desc, 'game.html', 'game', '<link rel="stylesheet" href="assets/game.css">\n')
game += '''<section class="page-hero">
  <img class="nature tr" src="assets/nature/leaves-hanging.webp" alt="">
  <div class="wrap">
    <span class="ti"><i data-lucide="gamepad-2"></i></span>
    <div>
      <p class="crumb"><a href="index.html">トップ</a> / GAME</p>
      <h1>もりぞうクエスト</h1>
      <p>ゲームで振り返る、森一真のあゆみ。少林寺拳法の修行から、2026年の学会発表まで。</p>
    </div>
  </div>
</section>
<section class="game-sec">
  <div class="mode-tabs" role="tablist" aria-label="あそびの種類">
    <button type="button" role="tab" class="on" aria-selected="true" data-mode="run">🏃<span>もりぞうラン</span></button>
    <button type="button" role="tab" aria-selected="false" data-mode="quiz">❓<span>もりぞうクイズ</span></button>
    <button type="button" role="tab" aria-selected="false" data-mode="memory">🃏<span>思い出カード</span></button>
  </div>
  <div id="mode-run">
  <div class="gm-ver" role="group" aria-label="ランの見た目を選ぶ" hidden>
    <button type="button" class="on" aria-pressed="true" data-ver="2d"><b>2D</b><small>いつもの横スクロール</small></button>
    <button type="button" aria-pressed="false" data-ver="3d"><b>3D</b><small>奥へ走る3Dラン</small></button>
    <button type="button" aria-pressed="false" data-ver="cg"><b>CG</b><small>ハイグラフィック</small></button>
  </div>
  <div class="game" id="game">
    <canvas role="img" aria-label="もりぞうクエストのゲーム画面"></canvas>
    <div class="gm-hud"><span class="pill" id="gm-hearts"></span><span class="pill stage" id="gm-stage"></span><span class="pill" id="gm-score"></span><span class="pill" id="gm-count"></span><button class="gm-pause" id="gm-sound" type="button" aria-label="効果音">🔊</button><button class="gm-pause" id="gm-pause" type="button" aria-label="一時停止">⏸</button></div>
    <div class="gm-start" id="gm-start"></div>
  </div>
  <div class="game g3" id="game3d" hidden></div>
  <div class="gm-toast" id="gm-toast" role="status" aria-live="polite"></div>
  </div>
  <div id="mode-quiz" class="mg-panel" hidden><div class="mg-box" id="quiz-box"></div><div class="q3" id="quiz3d" hidden></div></div>
  <div id="mode-memory" class="mg-panel" hidden><div class="mg-box" id="memory-box"></div></div>
  <ul class="gm-help">
    <li><b>3つのあそび</b>🏃 ラン(思い出を集めて走る)・❓ クイズ(3Dパネルバトル / ふつうの全10問)・🃏 思い出カード(神経衰弱)。どれでも森一真のあゆみを振り返れます。</li>
    <li><b>ランのあそびかた</b>画面をタップ(パソコンはスペースキー)でジャンプ。空中でもう1回ジャンプでき、浮かぶ足場にも乗れます。コースは遊ぶたびに変わります。</li>
    <li><b>2D・3D・CGを選べる</b>ランは見た目を3種類から選べます。3Dは奥へ走るラン(左右スワイプ / ← → でレーン移動)、CGは光と影のきれいなハイグラフィック版。ルールと思い出は同じです。</li>
    <li><b>陣取りクイズ</b>3DCGのスタジオで、AIライバルとパネルを取り合うクイズ。4択に正解するとパネルを1枚とれて、相手のパネルを自分の色ではさむとひっくり返せます。数字キー1〜4でも答えられます。</li>
    <li><b>思い出アイテム</b>浮かんでいる丸いアイテムが、森一真の実際のできごと。集めると年ごとに振り返れます。</li>
    <li><b>✨とコンボ</b>✨を続けて取るとコンボがつながり、点数が最大5倍に。⭐を取ると「活発性ダッシュ」で無敵になり、障害物をなぎ倒せます。</li>
    <li><b>障害物とハート</b>締切や教科書、空飛ぶ🐝にぶつかるとハートが減ります。💖でハート回復。ゴールは2026年10月の学会発表!</li>
  </ul>
</section>
<div class="gm-modal" id="gm-modal" hidden><div class="gm-card" id="gm-card" role="dialog" aria-modal="true" aria-label="ふりかえり"></div></div>
''' + FOOT.replace('<script src="assets/site.js"></script>', '<script src="assets/site.js"></script>\n<script src="assets/game.js"></script>\n<script src="assets/minigames.js"></script>\n<script type="module" src="assets/game-switch.js"></script>')
write('game.html', inline_icons(game))

# 検索エンジン向け: サイトマップと robots.txt
write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      ''.join(f'  <url><loc>{SITE}{p}</loc></url>\n' for p in [''] + [f'{t[0]}.html' for t in THEMES] + ['game.html']) + '</urlset>\n')
write('robots.txt', f'User-agent: *\nAllow: /\n\nSitemap: {SITE}sitemap.xml\n')

io.open(os.path.join(ROOT, 'assets', 'style.css'), 'w', encoding='utf-8', newline='\n').write(css_new.strip() + '\n')
js = '''// 共通スクリプト: メニュー・スクロールフェード・写真の拡大表示
// アクセス解析: サイト内の動き(ゲームのクリアなど)をイベントとして記録。解析タグがないときは何もしない
window.mzTrack = function (name, params) { try { if (window.gtag) { gtag('event', name, params || {}); } else if (window.dataLayer) { var o = { event: name }; for (var k in (params || {})) o[k] = params[k]; dataLayer.push(o); } } catch (e) {} };
// スマホ用メニューの開閉
(function(){
  var btn=document.querySelector('.menu-btn'), menu=document.getElementById('menu'); if(!btn||!menu) return;
  function set(open){ menu.hidden=!open; btn.setAttribute('aria-expanded', open); }
  btn.addEventListener('click',function(e){ e.stopPropagation(); set(menu.hidden); });
  menu.addEventListener('click',function(e){ if(e.target.closest('a')) set(false); });
  document.addEventListener('click',function(e){ if(!menu.hidden && !menu.contains(e.target)) set(false); });
  document.addEventListener('keydown',function(e){ if(e.key==='Escape' && !menu.hidden){ set(false); btn.focus(); } });
})();
(function(){
  var els = document.querySelectorAll('.fade');
  if(!('IntersectionObserver' in window)){ els.forEach(function(el){ el.classList.add('show'); }); return; }
  // threshold は 0(少しでも画面に入ったら表示)。割合で判定すると、画面より縦に長い要素(ギャラリー等)が表示されないことがある
  var io = new IntersectionObserver(function(entries){
    entries.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add('show'); io.unobserve(e.target); } });
  }, {threshold:0, rootMargin:'0px 0px -40px 0px'});
  els.forEach(function(el){ io.observe(el); });
})();
(function(){
  var lb=document.getElementById('lightbox'); if(!lb) return; var im=lb.querySelector('img'), cap=lb.querySelector('figcaption');
  document.querySelectorAll('.gallery img,.photo-row img,.org-img,.art-frame img,.org-posters img,.conf-photo img,.sp-photos img').forEach(function(el){
    el.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();im.src=el.src;im.alt=el.alt;
      var fc=el.closest('figure')&&el.closest('figure').querySelector('figcaption'); cap.textContent=fc?fc.textContent:el.alt;
      lb.classList.add('open');});
  });
  lb.addEventListener('click',function(){lb.classList.remove('open');});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')lb.classList.remove('open');});
})();
// グラフのツールチップ
(function(){
  var tip=document.createElement('div'); tip.className='tip'; document.body.appendChild(tip);
  document.querySelectorAll('[data-tip]').forEach(function(el){
    el.addEventListener('mousemove',function(e){tip.textContent=el.getAttribute('data-tip');tip.style.left=(e.clientX+14)+'px';tip.style.top=(e.clientY+14)+'px';tip.classList.add('on');});
    el.addEventListener('mouseleave',function(){tip.classList.remove('on');});
  });
})();
// 数字のカウントアップ
(function(){
  var els=document.querySelectorAll('[data-count]'); if(!els.length||!('IntersectionObserver' in window)) return;
  var io=new IntersectionObserver(function(es){es.forEach(function(e){ if(!e.isIntersecting) return; io.unobserve(e.target);
    var el=e.target, to=+el.getAttribute('data-count'), t0=null;
    function step(t){ if(!t0) t0=t; var p=Math.min((t-t0)/1100,1); el.textContent=Math.round(to*(1-Math.pow(1-p,3))); if(p<1) requestAnimationFrame(step); }
    requestAnimationFrame(step); });},{threshold:.4});
  els.forEach(function(el){ el.textContent='0'; io.observe(el); });
})();
// 現在のテーマタブを見える位置へ
(function(){ var on=document.querySelector('.theme-tabs a.on'); if(on) on.scrollIntoView({inline:'center',block:'nearest'}); })();
// 長いページの上に「このページ」の目次
(function(){
  var tabs = document.querySelector('.theme-tabs'); if (!tabs) return;
  var heads = [].slice.call(document.querySelectorAll('section h2.sec-title'));
  if (heads.length < 3) return;
  var nav = document.createElement('nav'); nav.className = 'page-toc'; nav.setAttribute('aria-label', 'このページの内容');
  var inner = document.createElement('div'); inner.className = 'in';
  var lab = document.createElement('span'); lab.className = 'toc-label'; lab.textContent = 'このページ'; inner.appendChild(lab);
  heads.forEach(function(h, i){
    var sec = h.closest('section'); if (!sec.id) sec.id = 'sec-' + (i + 1);
    var a = document.createElement('a'); a.href = '#' + sec.id; a.textContent = h.textContent; inner.appendChild(a);
  });
  nav.appendChild(inner); tabs.parentNode.insertBefore(nav, tabs.nextSibling);
})();
// カードの絞り込み(教育・発信など)
(function(){
  document.querySelectorAll('.filter-bar').forEach(function(bar){
    var grid = bar.nextElementSibling; if (!grid) return;
    var cards = [].slice.call(grid.children);
    bar.querySelectorAll('button').forEach(function(b){
      var f = b.getAttribute('data-filter');
      var n = f === 'all' ? cards.length : cards.filter(function(c){ return (' ' + (c.getAttribute('data-cat') || '') + ' ').indexOf(' ' + f + ' ') >= 0; }).length;
      var sm = document.createElement('small'); sm.textContent = n; b.appendChild(sm);
      b.addEventListener('click', function(){
        mzTrack('filter_click', { filter: f });
        bar.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        cards.forEach(function(c){
          var show = f === 'all' || (' ' + (c.getAttribute('data-cat') || '') + ' ').indexOf(' ' + f + ' ') >= 0;
          c.style.display = show ? '' : 'none'; if (show) c.classList.add('show');
        });
      });
    });
  });
})();
document.querySelectorAll('.ay-year').forEach(function(d){
  d.addEventListener('toggle', function(){ if (d.open) mzTrack('history_year_open', { year: d.querySelector('summary b').textContent }); });
});
// SCSの場所ボタン: 同じ欄では1つずつ開く。開いた場所が画面の外なら見えるところまでスクロール
document.querySelectorAll('.spots').forEach(function(g){
  g.addEventListener('toggle', function(e){
    var d = e.target; if (!d.open) return;
    g.querySelectorAll('details.spot[open]').forEach(function(o){ if (o !== d) o.open = false; });
    mzTrack('scs_place_open', { place: (d.querySelector('summary b') || {}).textContent || '' });
    var r = d.getBoundingClientRect();
    if (r.top < 70 || r.top > innerHeight - 140) d.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, true);
});
// もりぞーを探せ: 各ページのどこかに、もりぞーが1人かくれている(見つけたページは端末に記録)
(function(){
  var PAGES = {index:'トップ',%THEMES%game:'もりぞうクエスト'};
  var key = (location.pathname.split('/').pop() || 'index.html').replace('.html', '') || 'index';
  if (!PAGES[key]) return;
  var KEYS = Object.keys(PAGES), found = {};
  try { found = JSON.parse(localStorage.getItem('morizo-found') || '{}') || {}; } catch (e) {}
  function save(){ try { localStorage.setItem('morizo-found', JSON.stringify(found)); } catch (e) {} }
  function count(){ return KEYS.filter(function(k){ return found[k]; }).length; }
  var SVG = '<svg viewBox="0 0 48 60" aria-hidden="true"><path d="M13 37 L8 47" stroke="#b0bec5" stroke-width="6" stroke-linecap="round"/><path d="M13 37 L8 47" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="7.6" cy="48" r="2.6" fill="#f6d2b0"/><path d="M35 36 L42 25" stroke="#b0bec5" stroke-width="6" stroke-linecap="round"/><path d="M35 36 L42 25" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="42.6" cy="23.6" r="2.8" fill="#f6d2b0"/><path d="M19 52 L18 58 M29 52 L30 58" stroke="#33415c" stroke-width="5" stroke-linecap="round"/><rect x="12" y="31" width="24" height="23" rx="7" fill="#fff" stroke="#b0bec5" stroke-width="1.5"/><path d="M20 31 L28 31 L24 39 Z" fill="#3c9a3f"/><path d="M19 37 a5 5 0 0 0 10 0" fill="none" stroke="#2f7fc1" stroke-width="1.6"/><circle cx="24" cy="43" r="1.7" fill="#2f7fc1"/><circle cx="24" cy="18" r="12.5" fill="#f6d2b0"/><path d="M11.5 18 C11 8 18 4.5 25 5 C32 5.5 37 10 36.5 17 C33 12.5 27 11 21 13 C17 14 14 16 11.5 18 Z" fill="#2b2b2b"/><circle cx="19.5" cy="19.5" r="1.7" fill="#2b2b2b"/><circle cx="28.5" cy="19.5" r="1.7" fill="#2b2b2b"/><path d="M20.5 24 Q24 27.5 27.5 24" stroke="#b5543c" stroke-width="1.5" fill="none" stroke-linecap="round"/><circle cx="16.5" cy="23.5" r="2" fill="#f08080" fill-opacity=".45"/><circle cx="31.5" cy="23.5" r="2" fill="#f08080" fill-opacity=".45"/></svg>';
  // CGテーマでは、3DCGで作ったもりぞー(24コマの回転画像 assets/morizo-cg.webp)を使う
  var CG = document.documentElement.classList.contains('cg');
  var REDUCE = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FIG = CG ? '<i class="mz3d" aria-hidden="true"></i>' : SVG;
  var cands = [].slice.call(document.querySelectorAll('main .theme, .theme-grid .theme, a.kpi, .org, .mini-card, .award, .rnow, .hobby, .place-group, .chart, .str, .hub-col, .spots, .gm-help li, .art-frame, .contact-box, .news, .gallery figure, .pn a'))
    .filter(function(el){ var r = el.getBoundingClientRect(); return r.width > 140 && r.height > 70; });
  if (!cands.length) return;
  var host = cands[Math.floor(Math.random() * cands.length)], cs = getComputedStyle(host);
  if (cs.position === 'static') host.style.position = 'relative';
  var spots = cs.overflow === 'visible' ? ['peek-tr', 'peek-tl', 'in-br'] : ['in-br', 'in-bl', 'in-tr'];
  var m = document.createElement('span');
  m.className = 'morizo ' + spots[Math.floor(Math.random() * spots.length)] + (found[key] ? ' done' : '');
  m.setAttribute('role', 'button'); m.setAttribute('tabindex', '0'); m.setAttribute('aria-label', 'かくれている もりぞー');
  m.innerHTML = FIG; host.appendChild(m);
  var toastEl = null, toastT = 0, badge = null, panel = null;
  function say(msg){
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'hunt-toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function(){ toastEl.classList.remove('on'); }, 2800);
  }
  function list(){
    return (found[key] ? '' : '<button type="button" class="hunt-hintbtn">🔍 このページのヒントを見る</button>') +
      '<p>各ページのどこかに、もりぞーが1人かくれています。見つけたページに ✓ がつきます。</p><ul>' + KEYS.map(function(k){
      return '<li><a href="' + k + '.html"><span>' + PAGES[k] + '</span><b class="hk' + (found[k] ? ' ok">✓' : '">?') + '</b></a></li>';
    }).join('') + '</ul>';
  }
  function showBadge(){
    if (!badge) {
      badge = document.createElement('button'); badge.type = 'button'; badge.className = 'hunt-badge'; document.body.appendChild(badge);
      panel = document.createElement('div'); panel.className = 'hunt-panel'; panel.hidden = true; document.body.appendChild(panel);
      badge.addEventListener('click', function(){ panel.innerHTML = list(); panel.hidden = !panel.hidden; });
      // ヒント: もりぞーのいる場所までスクロールして、しばらく光らせる
      panel.addEventListener('click', function(e){
        if (!e.target.closest('.hunt-hintbtn')) return;
        panel.hidden = true;
        m.scrollIntoView({ behavior: 'smooth', block: 'center' });
        m.classList.remove('hint'); void m.offsetWidth; m.classList.add('hint');
        setTimeout(function(){ m.classList.remove('hint'); }, 4600);
        say('このあたりに、もりぞーがいるよ!');
        mzTrack('morizo_hint', { page: key });
      });
    }
    badge.innerHTML = FIG + '<span>もりぞー ' + count() + '/' + KEYS.length + '</span>';
    badge.style.setProperty('--p', count() / KEYS.length);
    badge.setAttribute('aria-label', 'もりぞーを見つけたページ: ' + count() + '/' + KEYS.length);
  }
  // 見つけたとき(CG): 光の粒がはじける
  function sparks(){
    if (!CG || REDUCE) return;
    var r = m.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, C = ['#a8e65a', '#4fcf6b', '#e9f99a', '#ffd54f'];
    var ring = document.createElement('i'); ring.className = 'mz-ring'; ring.style.left = cx + 'px'; ring.style.top = cy + 'px';
    document.body.appendChild(ring); setTimeout(function(){ ring.remove(); }, 900);
    for (var i = 0; i < 18; i++) {
      var s = document.createElement('i'), a = i / 18 * Math.PI * 2, d = 36 + Math.random() * 30;
      s.className = 'mz-spark'; s.style.left = cx + 'px'; s.style.top = cy + 'px'; s.style.color = s.style.background = C[i % C.length];
      s.style.setProperty('--dx', (Math.cos(a) * d).toFixed(1) + 'px'); s.style.setProperty('--dy', (Math.sin(a) * d).toFixed(1) + 'px');
      document.body.appendChild(s); setTimeout(function(el){ el.remove(); }, 1000, s);
    }
  }
  // コンプリート(CG): 画面いっぱいの光の花火
  function fireworks(){
    var cv = document.createElement('canvas'); cv.className = 'mz-fw'; cv.setAttribute('aria-hidden', 'true'); document.body.appendChild(cv);
    var dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight; cv.width = W * dpr; cv.height = H * dpr;
    var ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
    var C = ['#a8e65a', '#4fcf6b', '#e9f99a', '#ffd54f', '#7be0a0'], P = [], t0 = 0, last = 0, next = 0;
    function burst(){
      var x = W * (0.15 + Math.random() * 0.7), y = H * (0.15 + Math.random() * 0.35), c = C[Math.floor(Math.random() * C.length)], n = 70;
      for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2, v = 110 + Math.random() * 170; P.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, c: i % 6 ? c : '#ffffff' }); }
    }
    function f(ts){
      if (!t0) t0 = last = ts;
      var dt = Math.min((ts - last) / 1000, 0.05), el = ts - t0; last = ts;
      if (el < 2600 && el >= next) { burst(); next += 360; }
      ctx.globalCompositeOperation = 'destination-out'; ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      P = P.filter(function(p){
        p.vy += 80 * dt; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt; p.l -= dt * 0.55;
        if (p.l <= 0) return false;
        ctx.fillStyle = p.c; ctx.globalAlpha = p.l * 0.22; ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, 7); ctx.fill();
        ctx.globalAlpha = p.l; ctx.beginPath(); ctx.arc(p.x, p.y, 1.8, 0, 7); ctx.fill();
        return true;
      });
      if (el < 4600) requestAnimationFrame(f); else cv.remove();
    }
    requestAnimationFrame(f);
  }
  function celebrate(){
    if (REDUCE) return;
    if (CG) { fireworks(); return; }
    var C = ['#3c9a3f', '#8cc63f', '#ffd54f', '#e07b24', '#2f7fc1', '#f06292'];
    for (var i = 0; i < 60; i++) {
      var c = document.createElement('i'); c.className = 'confetti';
      c.style.left = (Math.random() * 100) + 'vw'; c.style.background = C[i % C.length]; c.style.animationDelay = (Math.random() * 0.8) + 's';
      document.body.appendChild(c); setTimeout(function(el){ el.remove(); }, 3600, c);
    }
  }
  function hit(e){
    e.preventDefault(); e.stopPropagation();
    var first = !found[key]; found[key] = 1; save();
    if (first) mzTrack('morizo_found', { page: key, found_count: count() });
    m.classList.remove('jump'); void m.offsetWidth; m.classList.add('jump', 'done'); sparks();
    var n = count(), N = KEYS.length;
    say(first ? (n === N ? '🎉 コンプリート! 全ページのもりぞーを見つけました!' : 'もりぞーを見つけた! (' + n + '/' + N + 'ページ)') : 'このページのもりぞーは、もう見つけたよ (' + n + '/' + N + ')');
    showBadge();
    if (first && n === N) celebrate();
  }
  m.addEventListener('click', hit);
  m.addEventListener('keydown', function(e){ if (e.key === 'Enter' || e.key === ' ') hit(e); });
  // ゲームのページでは、遊ぶじゃまにならないよう、見つけるまではボタンを出さない
  if (key !== 'game' || count() > 0) showBadge();
})();
// エフェクト(動きを減らす設定の人には、進み具合のバー以外は出さない)
(function(){
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // ページのどこまで読んだかを上端の細いバーで表示
  var bar = document.createElement('div'); bar.className = 'scroll-progress'; bar.setAttribute('aria-hidden', 'true'); document.body.appendChild(bar);
  var pending = false;
  function progress(){ pending = false; var h = document.documentElement.scrollHeight - innerHeight; bar.style.transform = 'scaleX(' + (h > 0 ? Math.min(1, scrollY / h) : 0) + ')'; }
  addEventListener('scroll', function(){ if (!pending) { pending = true; requestAnimationFrame(progress); } }, { passive: true });
  addEventListener('resize', progress); progress();
  if (reduce) return;
  // 見出しの背景に、ひらひら舞う葉っぱ(画面に見えている間だけ動かす)
  var COLORS = ['#8cc63f', '#6db552', '#a6d68f', '#3c9a3f', '#c5e1a5', '#e6c75a'];
  document.querySelectorAll('.hero, .page-hero').forEach(function(sec){
    if (document.documentElement.classList.contains('cg')) return; // CGテーマでは葉っぱの代わりに3DCG(assets/cg.js)
    if (!('IntersectionObserver' in window)) return;
    var cv = document.createElement('canvas'); cv.className = 'leaf-fx'; cv.setAttribute('aria-hidden', 'true'); sec.appendChild(cv);
    var ctx = cv.getContext('2d'), W = 0, H = 0, dpr = 1, raf = 0, on = false, last = 0, leaves = [];
    function size(){ var r = sec.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    function spawn(l, first){ l.x = Math.random() * W; l.y = first ? Math.random() * H : -24; l.s = 9 + Math.random() * 10; l.vy = 16 + Math.random() * 22;
      l.sw = 18 + Math.random() * 30; l.f = 0.4 + Math.random() * 0.8; l.p = Math.random() * 6.3; l.r = Math.random() * 6.3; l.vr = (Math.random() - 0.5) * 1.2;
      l.c = COLORS[Math.floor(Math.random() * COLORS.length)]; l.a = 0.45 + Math.random() * 0.35; }
    function draw(l, t){
      ctx.save(); ctx.translate(l.x + Math.sin(t * l.f + l.p) * l.sw, l.y); ctx.rotate(l.r + Math.sin(t * l.f * 1.3 + l.p) * 0.6);
      ctx.scale(1, 0.5 + 0.5 * Math.abs(Math.cos(t * l.f + l.p))); ctx.globalAlpha = l.a; ctx.fillStyle = l.c;
      ctx.beginPath(); ctx.moveTo(0, -l.s); ctx.quadraticCurveTo(l.s * 0.8, 0, 0, l.s); ctx.quadraticCurveTo(-l.s * 0.8, 0, 0, -l.s); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -l.s * 0.8); ctx.lineTo(0, l.s * 0.9); ctx.stroke(); ctx.restore();
    }
    function frame(ts){
      raf = 0; if (!on) return;
      var dt = last ? Math.min((ts - last) / 1000, 0.05) : 0, t = ts / 1000; last = ts;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      leaves.forEach(function(l){ l.y += l.vy * dt; l.r += l.vr * dt; if (l.y > H + 24) spawn(l, false); draw(l, t); });
      raf = requestAnimationFrame(frame);
    }
    function start(){ if (on && !raf) { last = 0; raf = requestAnimationFrame(frame); } }
    size();
    var n = Math.max(4, Math.min(12, Math.round(W * H / 70000)));
    for (var k = 0; k < n; k++) { var l = {}; spawn(l, true); leaves.push(l); }
    addEventListener('resize', size);
    new IntersectionObserver(function(es){ on = es[0].isIntersecting && !document.hidden; start(); }).observe(sec);
    document.addEventListener('visibilitychange', function(){
      if (document.hidden) { on = false; return; }
      var r = sec.getBoundingClientRect(); on = r.bottom > 0 && r.top < innerHeight; start();
    });
  });
  // マウスで触れたカードが、立体的に傾いて光る(パソコンのみ)
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  document.querySelectorAll('.theme, a.kpi, .game-promo').forEach(function(el){
    var glare = document.createElement('span'); glare.className = 'fx-glare'; glare.setAttribute('aria-hidden', 'true');
    el.appendChild(glare); el.classList.add('fx-tilt');
    el.addEventListener('pointermove', function(e){
      var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.transform = 'perspective(800px) rotateX(' + ((0.5 - y) * 8).toFixed(2) + 'deg) rotateY(' + ((x - 0.5) * 10).toFixed(2) + 'deg) translateY(-6px)';
      glare.style.background = 'radial-gradient(circle at ' + (x * 100).toFixed(1) + '% ' + (y * 100).toFixed(1) + '%, rgba(255,255,255,.6), rgba(255,255,255,0) 55%)';
      glare.style.opacity = '1';
    });
    el.addEventListener('pointerleave', function(){ el.style.transform = ''; glare.style.opacity = '0'; });
  });
})();
'''
js = js.replace('%THEMES%', ''.join(f"{k}:'{t}'," for k, _, _, t, _ in THEMES))
io.open(os.path.join(ROOT, 'assets', 'site.js'), 'w', encoding='utf-8', newline='\n').write(js)
print('built', [t[0] for t in THEMES])
