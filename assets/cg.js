/* CGテーマ: トップと各ページの見出しに、リアルタイム3DCG(光が透ける新芽の双葉・舞う若葉・木漏れ日・反射する床)を描く。
   WebGL が使えない環境では何もしない(CSS の背景がそのまま出る)。画面に見えている間だけ動かす。 */
(function () {
  'use strict';
  if (!document.documentElement.classList.contains('cg')) return;
  var sec = document.querySelector('.hero, .page-hero');
  if (!sec) return;
  var isTop = sec.classList.contains('hero');
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  var cv = document.createElement('canvas');
  cv.className = 'cg-canvas';
  cv.setAttribute('aria-hidden', 'true');
  var opts = { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false };
  var gl = cv.getContext('webgl', opts) || cv.getContext('experimental-webgl', opts);
  if (!gl) return;

  var VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  var FS = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'uniform vec2 uRes;uniform float uTime;uniform vec2 uFocus;uniform vec2 uMouse;uniform float uScale;',
    'mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}',
    'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
    'float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}',
    // 光の向き: S = うしろ左上の太陽(葉を透かす)、K = 手前左上のやわらかい光
    'const vec3 S=vec3(-.5,.62,-.6);const vec3 K=vec3(-.45,.55,.7);',
    'float sway;vec3 gQ;float gLen;',
    // 葉の形: 根元が原点、+y に長さ len。z が厚み(表が +z)。反りとくぼみをつける
    'float vesica(vec2 p,float r,float d){p=abs(p);float b=sqrt(r*r-d*d);return ((p.y-b)*d>p.x*b)?length(p-vec2(0.,b)):length(p-vec2(-d,0.))-r;}',
    'float leaf(vec3 p,float len,float bend){p.z-=bend*p.y*p.y/len+.7*p.x*p.x/len;',
    ' float d2=vesica(p.xy/len-vec2(0.,.5),.625,.375)*len;vec2 w=vec2(d2,abs(p.z)-.007);',
    ' return min(max(w.x,w.y),0.)+length(max(w,0.))-.006;}',
    'vec3 top(){return vec3(.04*sin(.1*2.2+.6)+sway*.3,.1,0.);}',
    'float stem(vec3 p){p.x-=.04*sin(p.y*2.2+.6)+sway*(p.y+1.12)*.25;float h=clamp((p.y+1.12)/1.22,0.,1.);',
    ' return length(p-vec3(0.,-1.12+1.22*h,0.))-mix(.05,.03,h);}',
    'float ped(vec3 p){vec2 d=abs(vec2(length(p.xz),p.y+1.2))-vec2(.52,.08);return min(max(d.x,d.y),0.)+length(max(d,0.))-.02;}',
    'float ring(vec3 p){return length(vec2(length(p.xz)-.56,p.y+1.11))-.012;}',
    'vec3 orbit(float i){float a=uTime*.3+i*1.5708;return vec3(cos(a)*1.3,-.05+.3*sin(a*2.+i),sin(a)*.75);}',
    // 新芽 + まわりを舞う若葉。いちばん近い葉の「葉の中の座標」を gQ に残す(葉脈を描くため)
    'vec2 map(vec3 p){',
    ' vec2 r=vec2(ped(p),3.);float d=stem(p);if(d<r.x)r=vec2(d,2.);',
    ' d=ring(p);if(d<r.x)r=vec2(d,4.);',
    ' vec3 q=p-top();vec3 q1=q;q1.xy*=rot(-.95+sway*.3);q1.yz*=rot(-.6);q1.xz*=rot(.25);d=leaf(q1,.62,.25);if(d<r.x){r=vec2(d,1.);gQ=q1;gLen=.62;}',
    ' vec3 q2=q;q2.xy*=rot(.95+sway*.3);q2.yz*=rot(-.6);q2.xz*=rot(-.25);d=leaf(q2,.62,.25);if(d<r.x){r=vec2(d,1.);gQ=q2;gLen=.62;}',
    ' vec3 q3=q-vec3(0.,.01,.02);q3.xy*=rot(sway*.4);q3.yz*=rot(-.25);d=leaf(q3,.3,.5);if(d<r.x){r=vec2(d,1.);gQ=q3;gLen=.3;}',
    ' for(int k=0;k<4;k++){float fk=float(k);vec3 c=orbit(fk);vec3 o=p-c;float bd=length(o);',
    '  if(bd>.42){d=bd-.3;if(d<r.x)r=vec2(d,5.);continue;}',
    '  o.xy*=rot(uTime*.8+fk*1.7);o.yz*=rot(uTime*.55+fk*2.3);o.y+=.2;d=leaf(o,.4,.4);if(d<r.x){r=vec2(d,5.);gQ=o;gLen=.4;}}',
    ' return r;}',
    'vec3 nrm(vec3 p){vec2 e=vec2(.0015,-.0015);return normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x);}',
    'vec3 sky(vec3 rd){float h=rd.y;vec3 s=normalize(S);',
    ' vec3 c=mix(vec3(.004,.008,.004),vec3(.01,.024,.01),smoothstep(-.2,.8,h));',
    ' c+=vec3(.28,.6,.08)*pow(max(0.,1.-abs(h+.02)*5.),3.)*.16;',
    ' float k=max(dot(rd,s),0.);c+=vec3(1.,.97,.82)*pow(k,500.)*2.;c+=vec3(.75,.95,.45)*pow(k,10.)*.22;',
    ' vec3 a=normalize(cross(s,vec3(0.,0.,1.))),b=cross(s,a);float ang=atan(dot(rd,a),dot(rd,b));',
    ' float bm=noise(vec2(ang*7.,uTime*.07))*.6+noise(vec2(ang*17.,uTime*.05+3.))*.4;',
    ' c+=vec3(.7,.95,.4)*pow(bm,3.)*pow(k,2.5)*.55;',
    ' return c;}',
    // 葉: 光が透ける若葉色。葉脈・つや・ふちの光
    'vec3 shadeLeaf(vec3 p,vec3 rd,float tint){vec3 n=nrm(p);vec3 nf=dot(n,rd)<0.?n:-n;vec3 s=normalize(S),k=normalize(K);',
    ' vec3 q=gQ;float u=clamp(q.y/gLen,0.,1.);',
    ' float vein=smoothstep(.012,0.,abs(q.x))*(1.-u*.6);',
    ' float sv=abs(fract((q.y-abs(q.x)*.9)/gLen*6.)-.5);vein=max(vein,smoothstep(.43,.5,sv)*.55*(1.-u));',
    ' vec3 base=mix(vec3(.10,.36,.03),vec3(.42,.78,.10),u*.7+.15);base=mix(base,vec3(.6,.86,.2),tint);',
    ' float dif=max(dot(nf,k),0.);float tr=max(dot(-nf,s),0.)+max(dot(rd,s),0.)*.35;',
    ' vec3 col=base*(.04+dif*.75);',
    ' col+=vec3(.5,.92,.16)*(tr*.9+.08)*(1.+vein*1.4)*mix(.55,1.,u);',
    ' col+=pow(max(dot(reflect(rd,nf),k),0.),40.)*.35+pow(max(dot(reflect(rd,nf),s),0.),60.)*.6;',
    ' float fre=pow(1.-max(dot(nf,-rd),0.),3.);col+=vec3(.75,1.,.45)*fre*.35;',
    ' return col;}',
    'vec3 shadeStem(vec3 p,vec3 rd){vec3 n=nrm(p);float dif=max(dot(n,normalize(K)),0.);float tr=max(dot(rd,normalize(S)),0.);',
    ' float fre=pow(1.-max(dot(n,-rd),0.),2.);return vec3(.2,.5,.08)*(.06+dif*.8)+vec3(.45,.85,.15)*(tr*.4+fre*.35);}',
    'vec3 shadePed(vec3 p,vec3 rd){vec3 n=nrm(p);vec3 r=reflect(rd,n);float fre=pow(1.-max(dot(n,-rd),0.),4.);',
    ' vec3 c=vec3(.01,.014,.01)+sky(r)*(.25+fre);c+=pow(max(dot(r,normalize(K)),0.),60.)*.5;',
    ' c+=vec3(.5,.95,.25)*smoothstep(.02,.0,abs(p.y+1.12))*.4;return c;}',
    'vec3 shade(vec3 p,vec3 rd,float m){map(p);if(m<1.5)return shadeLeaf(p,rd,0.);if(m<2.5)return shadeStem(p,rd);if(m<3.5)return shadePed(p,rd);if(m<4.5)return vec3(.62,1.,.3)*2.2;return shadeLeaf(p,rd,.55);}',
    'vec3 floorCol(vec3 p,vec3 rd,float dist){',
    ' vec2 f=abs(fract(p.xz*1.1)-.5);float w=.012+dist*.005;',
    ' float ln=1.-smoothstep(0.,w,min(f.x,f.y));float fade=exp(-dist*.17);',
    ' vec3 c=vec3(.004,.008,.004);',
    ' c+=vec3(.4,.8,.2)*ln*.16*fade;',
    ' float dap=smoothstep(.55,.78,noise(p.xz*1.7+vec2(uTime*.05,uTime*.02)))*smoothstep(.45,.62,noise(p.xz*4.1-uTime*.03));',
    ' c+=vec3(.75,.95,.45)*dap*.3*exp(-length(p.xz-vec2(-.4,0.))*.45);',
    ' c+=vec3(.25,.6,.12)*exp(-length(p.xz)*1.3)*.25;',
    ' vec3 rr=reflect(rd,vec3(0.,1.,0.));float t=.02,hit=0.,mm=0.;',
    ' for(int i=0;i<34;i++){vec2 h=map(p+rr*t);if(h.x<.003){hit=1.;mm=h.y;break;}t+=h.x*.9;if(t>6.)break;}',
    ' if(hit>.5){vec3 q=p+rr*t;c+=shade(q,rr,mm)*.3*exp(-t*.35);}',
    ' else c+=sky(rr)*.12;',
    ' return mix(c,sky(rd)*.7,1.-fade);}',
    'vec3 motes(vec2 uv){vec3 c=vec3(0.);for(int i=0;i<3;i++){float fi=float(i);float sc=3.+fi*2.5;',
    ' vec2 g=uv*sc+vec2(fi*7.3+sin(uTime*.1+fi)*.3,-uTime*(.05+fi*.025));vec2 id=floor(g),f=fract(g)-.5;float h=hash(id+fi*13.);',
    ' if(h>.6){vec2 o=vec2(hash(id*1.7+3.),hash(id*2.3+5.))-.5;float r=(.06+.08*hash(id+9.))/(1.+fi*.5);',
    '  float a=smoothstep(r,r*.25,length(f-o*.6))*(.45+.55*sin(uTime*.7+h*40.));c+=vec3(.78,1.,.5)*max(a,0.)*(.16/(1.+fi*.8));}}',
    ' return c;}',
    'vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}',
    'void main(){vec2 fc=gl_FragCoord.xy;sway=sin(uTime*.7)*.08+sin(uTime*1.3)*.03;',
    ' vec2 uv=(fc-uFocus*uRes)/uRes.y/uScale;',
    ' vec3 ro=vec3(0.,.25,4.3);ro.xz*=rot(uMouse.x*.22);ro.y+=uMouse.y*.3;',
    ' vec3 ta=vec3(0.,-.25,0.);vec3 ww=normalize(ta-ro),uu=normalize(cross(ww,vec3(0.,1.,0.))),vv=cross(uu,ww);',
    ' vec3 rd=normalize(uv.x*uu+uv.y*vv+1.9*ww);',
    ' float t=0.,m=0.,glow=0.;',
    ' for(int i=0;i<80;i++){vec3 p=ro+rd*t;vec2 h=map(p);float rg=ring(p);glow+=.0006/(.0004+rg*rg);',
    '  if(h.x<.0012){m=h.y;break;}t+=h.x*.8;if(t>13.)break;}',
    ' float fy=-1.28;float tf=rd.y<0.?(fy-ro.y)/rd.y:-1.;',
    ' vec3 c=sky(rd);',
    ' if(m>.5&&(tf<0.||t<tf)){c=shade(ro+rd*t,rd,m);}',
    ' else if(tf>0.){c=floorCol(ro+rd*tf,rd,tf);}',
    ' c+=vec3(.55,1.,.3)*min(glow,40.)*.005;',
    ' c+=motes(fc/uRes.y);',
    ' c=aces(c*1.1);c=pow(c,vec3(.4545));',
    ' vec2 q=fc/uRes;c*=.45+.55*pow(16.*q.x*q.y*(1.-q.x)*(1.-q.y),.22);',
    ' c+=(hash(fc+fract(uTime)*91.)-.5)*.018;',
    ' gl_FragColor=vec4(c,1.);}'
  ].join('\n');

  function sh(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { if (window.console) console.warn('cg shader', gl.getShaderInfoLog(s)); return null; }
    return s;
  }
  var vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) return;
  var pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
  gl.useProgram(pr);
  var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  var U = {}; ['uRes', 'uTime', 'uFocus', 'uMouse', 'uScale'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });

  sec.insertBefore(cv, sec.firstChild);
  document.documentElement.classList.add('cg-gl');

  // 解像度は画面より粗く描いて拡大する(CGらしいにじみも出る)。重い端末では自動でさらに下げる
  var small = matchMedia('(max-width: 820px)').matches;
  var q = small ? 0.6 : 0.8, W = 0, H = 0;
  function focus() {
    var narrow = W < 820;
    if (isTop) return narrow ? [0.7, 0.8, 0.5] : [0.585, 0.5, 0.66];
    return narrow ? [0.86, 0.6, 0.42] : [0.84, 0.5, 0.5];
  }
  function size() {
    var r = sec.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    cv.width = Math.max(2, Math.round(W * dpr * q)); cv.height = Math.max(2, Math.round(H * dpr * q));
    gl.viewport(0, 0, cv.width, cv.height);
  }
  var mx = 0, my = 0, tx = 0, ty = 0;
  if (!reduce) addEventListener('pointermove', function (e) { tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });

  var start = performance.now(), raf = 0, on = false, frames = 0, slow = 0, last = 0;
  function draw(t) {
    var f = focus();
    mx += (tx - mx) * 0.04; my += (ty - my) * 0.04;
    gl.uniform2f(U.uRes, cv.width, cv.height);
    gl.uniform1f(U.uTime, t);
    gl.uniform2f(U.uFocus, f[0], f[1]);
    gl.uniform2f(U.uMouse, mx, -my);
    gl.uniform1f(U.uScale, f[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function frame(ts) {
    raf = 0; if (!on) return;
    if (last) {
      var dt = ts - last;
      if (frames < 90) { frames++; if (dt > 34) slow++; if (frames === 90 && slow > 30 && q > 0.3) { q = Math.max(0.3, q * 0.7); size(); frames = 0; slow = 0; } }
    }
    last = ts;
    draw((ts - start) / 1000 + 6);
    raf = requestAnimationFrame(frame);
  }
  function run() { if (on && !raf && !reduce) { last = 0; raf = requestAnimationFrame(frame); } }
  size();
  draw(8);
  addEventListener('resize', function () { size(); if (reduce || !on) draw(8); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { on = es[0].isIntersecting && !document.hidden; run(); }).observe(sec);
  } else { on = true; run(); }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { on = false; return; }
    var r = sec.getBoundingClientRect(); on = r.bottom > 0 && r.top < innerHeight; run();
  });
  cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); on = false; document.documentElement.classList.remove('cg-gl'); cv.remove(); });
})();
