/* CGテーマ: トップと各ページの見出しに、リアルタイム3DCG(光る液体金属の球・ネオンのリング・反射する床)を描く。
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
    'float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}',
    'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
    'float blob(vec3 p){float t=uTime*.55;',
    ' float d=length(p-vec3(sin(t*.9)*.3,cos(t*1.1)*.2,sin(t*.7)*.16))-.62;',
    ' d=smin(d,length(p-vec3(cos(t*.8+1.3)*.56,sin(t*.6)*.34+.12,cos(t*.9)*.3))-.36,.42);',
    ' d=smin(d,length(p-vec3(sin(t*.5+2.)*.42,-cos(t*.7)*.4,.25*sin(t)))-.3,.42);',
    ' return d+.02*sin(p.x*7.+t*2.)*sin(p.y*6.+t*1.7)*sin(p.z*5.+t*1.3);}',
    'float ring1(vec3 p){float t=uTime*.32;p.xy*=rot(.5);p.yz*=rot(1.2+.2*sin(t*.7));p.xz*=rot(t);return length(vec2(length(p.xz)-1.3,p.y))-.02;}',
    'float ring2(vec3 p){float t=uTime*.24;p.yz*=rot(-.85);p.xy*=rot(.35+t*.5);return length(vec2(length(p.xz)-1.62,p.y))-.012;}',
    'float rings(vec3 p){return min(ring1(p),ring2(p));}',
    'vec2 map(vec3 p){float b=blob(p),r=rings(p);return b<r?vec2(b,1.):vec2(r,2.);}',
    'vec3 nrm(vec3 p){vec2 e=vec2(.002,0.);return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));}',
    'vec3 sky(vec3 rd){float h=rd.y;',
    ' vec3 c=mix(vec3(.01,.016,.035),vec3(.015,.04,.075),smoothstep(-.2,.7,h));',
    ' c+=vec3(.05,.6,.45)*pow(max(0.,1.-abs(h+.03)*6.),3.)*.32;',
    ' c+=vec3(1.,.98,.95)*smoothstep(.975,.992,dot(rd,normalize(vec3(-.6,.75,.45))))*2.4;',
    ' c+=vec3(.25,.75,1.)*smoothstep(.9,.975,dot(rd,normalize(vec3(.85,.3,-.1))))*1.1;',
    ' c+=vec3(.2,1.,.6)*smoothstep(.92,.985,dot(rd,normalize(vec3(-.9,.05,-.2))))*.8;',
    ' c+=vec3(.7,.4,1.)*smoothstep(.95,.99,dot(rd,normalize(vec3(.2,-.1,1.))))*.5;',
    ' return c;}',
    'vec3 pal(float t){return vec3(.2,.55,.55)+vec3(.3,.35,.4)*cos(6.2831*(t+vec3(.6,.38,.15)));}',
    'vec3 shadeBlob(vec3 p,vec3 rd){vec3 n=nrm(p),r=reflect(rd,n);',
    ' float ndv=max(dot(n,-rd),0.),fre=pow(1.-ndv,3.);',
    ' vec3 base=pal(ndv*.7+p.y*.22+uTime*.025);',
    ' vec3 L1=normalize(vec3(-.6,.75,.45)),L2=normalize(vec3(.85,.3,-.1));',
    ' float dif=max(dot(n,L1),0.)*.55+max(dot(n,L2),0.)*.3;',
    ' float spc=pow(max(dot(r,L1),0.),80.)*2.2+pow(max(dot(r,L2),0.),36.)*.9;',
    ' vec3 c=base*(.06+dif*.45);',
    ' c+=sky(r)*mix(vec3(.9),base*1.7,.55)*(.35+fre*1.3);',
    ' c+=spc;c+=fre*vec3(.15,1.,.72)*.55;',
    ' c+=vec3(.05,.35,.3)*max(-n.y,0.)*.6;',
    ' return c;}',
    'vec3 ringCol(){return vec3(.45,1.,.82)*2.2;}',
    'vec3 floorCol(vec3 p,vec3 rd,float dist){',
    ' vec2 f=abs(fract(p.xz*1.1)-.5);float w=.012+dist*.005;',
    ' float ln=1.-smoothstep(0.,w,min(f.x,f.y));float fade=exp(-dist*.17);',
    ' vec3 c=vec3(.006,.011,.02);',
    ' c+=vec3(.12,.85,.62)*ln*.32*fade;',
    ' c+=vec3(.08,.55,.48)*exp(-length(p.xz)*1.1)*.4;',
    ' vec3 rr=reflect(rd,vec3(0.,1.,0.));float t=.02,hit=0.,mm=0.;',
    ' for(int i=0;i<36;i++){vec2 h=map(p+rr*t);if(h.x<.003){hit=1.;mm=h.y;break;}t+=h.x;if(t>6.)break;}',
    ' if(hit>.5){vec3 q=p+rr*t;vec3 rc=mm>1.5?ringCol():shadeBlob(q,rr);c+=rc*.32*exp(-t*.35);}',
    ' else c+=sky(rr)*.12;',
    ' return mix(c,sky(rd)*.7,1.-fade);}',
    'vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}',
    'void main(){vec2 fc=gl_FragCoord.xy;',
    ' vec2 uv=(fc-uFocus*uRes)/uRes.y/uScale;',
    ' vec3 ro=vec3(0.,.2,4.3);ro.xz*=rot(uMouse.x*.22);ro.y+=uMouse.y*.3;',
    ' vec3 ta=vec3(0.,-.05,0.);vec3 ww=normalize(ta-ro),uu=normalize(cross(ww,vec3(0.,1.,0.))),vv=cross(uu,ww);',
    ' vec3 rd=normalize(uv.x*uu+uv.y*vv+1.9*ww);',
    ' float t=0.,m=0.,glow=0.;',
    ' for(int i=0;i<72;i++){vec3 p=ro+rd*t;vec2 h=map(p);float rg=rings(p);glow+=.0009/(.0004+rg*rg);',
    '  if(h.x<.0015){m=h.y;break;}t+=h.x*.92;if(t>13.)break;}',
    ' float fy=-1.28;float tf=rd.y<0.?(fy-ro.y)/rd.y:-1.;',
    ' vec3 c=sky(rd);',
    ' if(m>.5&&(tf<0.||t<tf)){vec3 p=ro+rd*t;c=m>1.5?ringCol():shadeBlob(p,rd);}',
    ' else if(tf>0.){c=floorCol(ro+rd*tf,rd,tf);}',
    ' c+=vec3(.25,1.,.72)*min(glow,40.)*.006;',
    ' c=aces(c*1.05);c=pow(c,vec3(.4545));',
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
    if (isTop) return narrow ? [0.7, 0.8, 0.5] : [0.68, 0.54, 0.62];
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
