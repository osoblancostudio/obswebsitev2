// Oso Blanco v2 hero: a 4K impasto painting. The paint drifts slowly like liquid, and the cursor is a real brush:
// its bristles drag wet paint along the path, carry colour forward and mix it where navy meets cream, then the paint slowly settles back.
(() => {
const IMG = { w: 1344, h: 756 };            // geometry in the painting's own units
const FOCUS = { x: 665, y: 383 };           // the bear; kept in view when the screen crops the painting
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cv = document.getElementById('paint');
const gl = cv.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
let vw = 0, vh = 0, dpr = 1, s = 1, ox = 0, oy = 0;

const NOISE = `
vec3 mod289(vec3 x){ return x - floor(x*(1.0/289.0))*289.0; } vec2 mod289(vec2 x){ return x - floor(x*(1.0/289.0))*289.0; }
vec3 permute(vec3 x){ return mod289(((x*34.0) + 1.0)*x); }
float snoise(vec2 v){ const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
 vec2 i = floor(v + dot(v, C.yy)), x0 = v - i + dot(i, C.xx), i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0); vec4 x12 = x0.xyxy + C.xxzz; x12.xy -= i1; i = mod289(i);
 vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0)), m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0); m = m*m; m = m*m;
 vec3 x = 2.0*fract(p*C.www) - 1.0, h = abs(x) - 0.5, ox = floor(x + 0.5), a0 = x - ox; m *= 1.79284291400159 - 0.85373472095314*(a0*a0 + h*h);
 vec3 g; g.x = a0.x*x0.x + h.x*x0.y; g.yz = a0.yz*x12.xz + h.yz*x12.yw; return 130.0*dot(m, g); }
float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y)*p3.z); }`;
const VS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
// the paint state lives in a texture laid out like the painting (row 0 = top); its alpha holds extra paint height (0.5 = none)
const STROKE = `precision highp float;` + NOISE + `
uniform sampler2D uState, uProt; uniform vec2 uSize, uA, uB; uniform float uR, uK, uSeed;
float keep(vec2 t){ return 1.0 - texture2D(uProt, t/uSize).r; }
void main(){
 vec2 p = gl_FragCoord.xy, ab = uB - uA, dir = normalize(ab + 1e-5), nrm = vec2(-dir.y, dir.x);
 float h = clamp(dot(p - uA, ab)/max(dot(ab, ab), 1e-4), 0.0, 1.0); vec2 q = p - (uA + ab*h);
 float side = dot(q, nrm)/uR, along = dot(p - uA, dir);
 // the brush tip: a ragged edge and ~48 bristles, each holding its own amount of paint for the whole stroke
 float edge = 1.0 + 0.1*snoise(vec2(side*3.0 + uSeed, uSeed));
 float foot = 1.0 - smoothstep(0.78, 1.0, length(q)/(uR*edge));
 float bi = (side*0.5 + 0.5)*15.0, f = fract(bi), b0 = hash(vec2(floor(bi), uSeed)), b1 = hash(vec2(floor(bi) + 1.0, uSeed));
 float load = mix(b0, b1, smoothstep(0.35, 0.65, f));                 // how much paint this bristle carries
 float groove = 0.5 + 0.5*cos(6.28318*(bi - 0.5));                     // each bristle combs a rounded ridge with a groove beside it
 float bristle = (0.55 + 0.45*load)*(0.75 + 0.25*groove);
 vec4 cur = texture2D(uState, p/uSize);
 vec2 sp = floor(p - ab) + 0.5; vec4 src = texture2D(uState, sp/uSize);   // the paint the bristles carried, read texel-exact so it stays crisp
 float k = uK*foot*bristle*keep(p)*keep(sp);
 vec3 rgb = mix(cur.rgb, src.rgb, k);
 // relief: the bristles comb the paint into fine ridges and grooves, and paint piles up along the stroke's edges
 float rim = exp(-pow((abs(side) - 0.92)/0.1, 2.0))*foot;
 float comb = 0.5 + 0.12*(groove - 0.5)*(0.5 + 0.5*load) + 0.12*rim;
 float ht = mix(mix(cur.a, src.a, k), comb, foot*0.55*uK*keep(p));
 gl_FragColor = vec4(rgb, clamp(ht, 0.2, 0.8));
}`;
// the paint slowly settles back to the original painting (stochastic rounding so 8-bit values still converge)
const HEAL = `precision highp float;` + NOISE + `
uniform sampler2D uState, uOrig; uniform vec2 uSize; uniform float uRate, uT;
void main(){ vec2 p = gl_FragCoord.xy; vec4 c = texture2D(uState, p/uSize), o = vec4(texture2D(uOrig, p/uSize).rgb, 0.5);
 gl_FragColor = c + (o - c)*uRate + (hash(p + uT) - 0.5)/255.0; }`;
const SHOW = `precision highp float;` + NOISE + `
uniform sampler2D uState, uProt; uniform vec2 uRes, uOff, uTex; uniform float uS, uT;
vec4 st(vec2 uv){ return texture2D(uState, uv); }
float relief(vec2 uv){ vec4 c = st(uv); return dot(c.rgb, vec3(0.299, 0.587, 0.114)) + (c.a - 0.5)*3.0; }
void main(){
 vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y), p = (fc - uOff)/uS;       // position on the painting
 float keep = 1.0 - texture2D(uProt, clamp(p/vec2(1344.0, 756.0), 0.0, 1.0)).r;   // the bear never moves
 // slow liquid drift: noise that folds into itself
 vec2 q = p/300.0; float t = uT*0.055;
 vec2 w = vec2(snoise(q + vec2(t, -0.7*t)), snoise(q + vec2(5.2 - 0.6*t, 1.3 + t)));
 w += 0.6*vec2(snoise(q*2.2 + w*1.1 + vec2(0.0, 1.4*t)), snoise(q*2.2 + w.yx*1.1 - vec2(1.1*t, 0.0)));
 vec2 uv = (p + w*2.4*keep)/vec2(1344.0, 756.0);
 vec3 col = st(uv).rgb;
 // a slow travelling light picks out the relief, including ridges from fresh strokes
 vec2 e = 1.0/uTex; float l0 = relief(uv), lx = relief(uv + vec2(e.x, 0.0)), ly = relief(uv + vec2(0.0, e.y));
 vec3 N = normalize(vec3((l0 - lx)*9.0, (l0 - ly)*9.0, 1.0)), L = normalize(vec3(cos(uT*0.11)*0.6, -0.5 + sin(uT*0.09)*0.2, 1.0));
 col *= 1.0 + 0.24*(dot(N, L) - L.z)*keep;
 gl_FragColor = vec4(col, 1.0);
}`;
const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
const prog = (fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); p.u = {}; return p; };
const strokeP = prog(STROKE), healP = prog(HEAL), showP = prog(SHOW);
const U = (p, n) => (n in p.u ? p.u[n] : (p.u[n] = gl.getUniformLocation(p, n)));
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

// ---------- textures: 0 original, 1 paint state, 2 bear protection, 3 scratch ----------
const params = (wrap) => { [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR)); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)); };
const big = Math.max(screen.width, screen.height)*(devicePixelRatio || 1) > 2200 && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096;
let TW = 0, TH = 0, ready = false, protReady = false;
const orig = gl.createTexture(), prot = gl.createTexture(), state = { t: gl.createTexture(), f: gl.createFramebuffer() }, scratch = { t: gl.createTexture(), f: gl.createFramebuffer() };
const bindAt = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
const pim = new Image(); pim.onload = () => { bindAt(2, prot); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, pim); params(); protReady = true; init(); }; pim.src = 'assets/protect.png';
const im = new Image(); im.onload = () => { TW = im.naturalWidth; TH = im.naturalHeight; bindAt(0, orig); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); params();
  [state, scratch].forEach((F) => { bindAt(3, F.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, TW, TH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); params();
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, F.t, 0); });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); init(); };
im.src = big ? 'assets/hero-4k.jpg' : 'assets/hero-2k.jpg';
function init() { if (!TW || !protReady || ready) return;
  // the paint starts as the painting itself
  gl.useProgram(healP); gl.bindFramebuffer(gl.FRAMEBUFFER, state.f); gl.viewport(0, 0, TW, TH); bindAt(0, orig); bindAt(1, scratch.t);
  gl.uniform1i(U(healP, 'uState'), 1); gl.uniform1i(U(healP, 'uOrig'), 0); gl.uniform2f(U(healP, 'uSize'), TW, TH); gl.uniform1f(U(healP, 'uRate'), 1); gl.uniform1f(U(healP, 'uT'), 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); ready = true; document.body.classList.add('ready'); }

// run a pass over a box of the paint: draw into scratch, then copy the box back into the paint state
function pass(p, box, set) {
  const x0 = Math.max(0, Math.floor(box[0])), y0 = Math.max(0, Math.floor(box[1])), x1 = Math.min(TW, Math.ceil(box[2])), y1 = Math.min(TH, Math.ceil(box[3]));
  if (x1 <= x0 || y1 <= y0) return;
  gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, scratch.f); gl.viewport(0, 0, TW, TH); gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, x1 - x0, y1 - y0);
  bindAt(1, state.t); bindAt(0, orig); bindAt(2, prot); gl.uniform1i(U(p, 'uState'), 1); gl.uniform2f(U(p, 'uSize'), TW, TH); set();
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.SCISSOR_TEST);
  bindAt(1, state.t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x0, y0, x0, y0, x1 - x0, y1 - y0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

// ---------- the brush ----------
let last = null, pend = [], dirty = null, lastStroke = -1e9, seed = Math.random()*100, speed = 0;
const toTex = (x, y) => [((x - ox)/s)*TW/IMG.w, ((y - oy)/s)*TH/IMG.h];
const brushAt = (x, y) => { pend.push([x, y]); };
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) (e.getCoalescedEvents ? e.getCoalescedEvents() : [e]).forEach((c) => brushAt(c.clientX, c.clientY)); }, { passive: true });
addEventListener('pointerdown', (e) => { last = null; seed = Math.random()*100; brushAt(e.clientX, e.clientY); }, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { last = null; });
function brush(now) {
  if (!ready || reduce) { pend = []; return; }
  const R = 17*TW/IMG.w/s*(s > 0 ? 1 : 1);                   // about 17 CSS pixels wide on screen, in paint texels
  for (const pt of pend) {
    const P = toTex(pt[0], pt[1]);
    if (!last) { last = P; continue; }
    const dx = P[0] - last[0], dy = P[1] - last[1], L = Math.hypot(dx, dy); if (L < 0.5) continue;
    speed = speed*0.8 + L*0.2;
    // a light, quick flick presses less and drags less paint; the brush tapers at the ends of a movement
    const press = Math.min(1, 0.45 + speed/(R*0.6)), r = R*(0.65 + 0.35*press), n = Math.ceil(L/(r*0.14));
    for (let i = 0; i < n; i++) {
      const A = [last[0] + dx*i/n, last[1] + dy*i/n], B = [last[0] + dx*(i + 1)/n, last[1] + dy*(i + 1)/n];
      const box = [Math.min(A[0], B[0]) - r - 2, Math.min(A[1], B[1]) - r - 2, Math.max(A[0], B[0]) + r + 2, Math.max(A[1], B[1]) + r + 2];
      pass(strokeP, box, () => { gl.uniform1i(U(strokeP, 'uProt'), 2); gl.uniform2f(U(strokeP, 'uA'), A[0], A[1]); gl.uniform2f(U(strokeP, 'uB'), B[0], B[1]);
        gl.uniform1f(U(strokeP, 'uR'), r); gl.uniform1f(U(strokeP, 'uK'), 0.62*press); gl.uniform1f(U(strokeP, 'uSeed'), seed); });
      dirty = dirty ? [Math.min(dirty[0], box[0]), Math.min(dirty[1], box[1]), Math.max(dirty[2], box[2]), Math.max(dirty[3], box[3])] : box.slice();
    }
    last = P; lastStroke = now;
  }
  pend = [];
  // let the touched paint settle back over roughly twenty seconds
  if (dirty) { if (now - lastStroke > 40000) dirty = null;
    else pass(healP, dirty, () => { gl.uniform1i(U(healP, 'uOrig'), 0); gl.uniform1f(U(healP, 'uRate'), now - lastStroke < 1500 ? 0 : 0.0045); gl.uniform1f(U(healP, 'uT'), now % 1000); }); }
}

function layout() {
  vw = innerWidth; vh = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
  s = Math.max(vw/IMG.w, vh/IMG.h);
  ox = Math.min(0, Math.max(vw - IMG.w*s, vw/2 - FOCUS.x*s)); oy = Math.min(0, Math.max(vh - IMG.h*s, vh/2 - FOCUS.y*s));
  cv.width = Math.round(vw*dpr); cv.height = Math.round(vh*dpr); last = null;
}
let t0 = performance.now(), fixedT = null;
const frame = (now) => {
  const t = fixedT !== null ? fixedT : reduce ? 0 : (now - t0)/1000;
  brush(now);
  if (ready) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(showP); bindAt(1, state.t); bindAt(2, prot);
    gl.uniform1i(U(showP, 'uState'), 1); gl.uniform1i(U(showP, 'uProt'), 2); gl.uniform2f(U(showP, 'uRes'), cv.width, cv.height); gl.uniform2f(U(showP, 'uOff'), ox*dpr, oy*dpr);
    gl.uniform1f(U(showP, 'uS'), s*dpr); gl.uniform1f(U(showP, 'uT'), t); gl.uniform2f(U(showP, 'uTex'), TW, TH); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  if (!reduce || fixedT !== null) requestAnimationFrame(frame);
};
addEventListener('resize', () => { layout(); if (reduce) requestAnimationFrame(frame); });
layout(); requestAnimationFrame(frame);
window.__hero = { freeze: (t) => { fixedT = t; }, brush: brushAt, lift: () => { last = null; } };   // for checking frames
})();
