// Oso Blanco v2 hero: a 4K impasto painting. The paint drifts slowly like liquid, and the cursor is a real brush:
// its bristles drag wet paint along the path, carry colour forward and mix it where navy meets cream, then the paint slowly settles back.
(() => {
const IMG = { w: 1344, h: 756 };            // geometry in the painting's own units
const FOCUS = { x: 668, y: 386 };           // the bear; kept in view when the screen crops the painting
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
// the paint state lives in a texture laid out like the painting (row 0 = top): rgb is the paint colour, alpha its thickness
const N = 32;                               // bristles
// each bristle's load: the colour it carries (rgb) and how much paint is left on it (a)
const LOAD = `precision highp float;` + NOISE + `
uniform sampler2D uState, uPrev, uProt; uniform vec2 uSize, uB, uDir; uniform float uR, uFirst, uN;
vec4 st(vec2 t){ return texture2D(uState, t/uSize); }
void main(){
 float side = (gl_FragCoord.x/uN)*2.0 - 1.0; vec2 nrm = vec2(-uDir.y, uDir.x), pos = uB + nrm*side*uR*0.92;
 vec4 u = (st(pos) + st(pos - uDir*2.0) + st(pos + nrm*1.5) + st(pos - nrm*1.5))*0.25;
 float keep = 1.0 - texture2D(uProt, pos/uSize).r;
 vec4 pr = texture2D(uPrev, vec2(gl_FragCoord.x/uN, 0.5));
 if (uFirst > 0.5) { gl_FragColor = vec4(u.rgb, 0.85); return; }
 float pick = (0.035 + 0.1*clamp((u.a - 0.45)*4.0, 0.0, 1.0))*keep;   // thick paint loads the brush more
 gl_FragColor = vec4(mix(pr.rgb, u.rgb, pick), clamp(pr.a*0.986 + pick*0.06, 0.0, 1.0));
}`;
const STROKE = `precision highp float;` + NOISE + `
uniform sampler2D uState, uLoad, uProt; uniform vec2 uSize, uA, uB; uniform float uR, uK, uSeed;
vec4 st(vec2 t){ return texture2D(uState, t/uSize); }
float keep(vec2 t){ return 1.0 - texture2D(uProt, t/uSize).r; }
void main(){
 vec2 p = gl_FragCoord.xy, ab = uB - uA, dir = normalize(ab + 1e-5), nrm = vec2(-dir.y, dir.x);
 float h = clamp(dot(p - uA, ab)/max(dot(ab, ab), 1e-4), 0.0, 1.0); vec2 q = p - (uA + ab*h);
 float side = dot(q, nrm)/uR;
 float edge = 1.0 + 0.14*snoise(p*0.06 + uSeed) + 0.06*snoise(p*0.25);
 float foot = 1.0 - smoothstep(0.8, 1.0, length(q)/(uR*edge));
 if (foot <= 0.0) { gl_FragColor = st(p); return; }
 float u = clamp(side*0.5 + 0.5, 0.0, 1.0), bh = hash(vec2(floor(u*14.0), uSeed));
 vec4 L = texture2D(uLoad, vec2(u, 0.5)); float amt = L.a*(0.6 + 0.4*bh);
 float kp = keep(p);
 vec4 cur = st(p);
 // the existing wet paint is pushed along a little by the bristles
 vec2 bp = floor(p - dir*min(length(ab), 3.0)) + 0.5; vec4 behind = st(bp); float push = foot*0.35*kp*keep(bp);
 vec3 base = mix(cur.rgb, behind.rgb, push); float hb = mix(cur.a, behind.a, push);
 // a loaded brush covers everything; as it runs dry it only catches the raised peaks of the paint (dry brush)
 float thr = 0.62 - amt*0.7, surf = hb + 0.05*(hash(p + uSeed) - 0.5);
 float cover = smoothstep(thr - 0.04, thr + 0.04, surf);
 float dep = clamp(uK*foot*cover*(0.55 + 0.45*bh)*kp, 0.0, 1.0);
 vec3 rgb = mix(base, L.rgb*(0.97 + 0.06*bh), dep);
 // thickness: new paint lies in combed ridges, the track is scraped where the brush runs dry, paint piles up at the rims
 float comb = 0.5 + 0.5*cos(6.28318*(u*14.0 - 0.5 + 0.35*snoise(vec2(u*9.0, uSeed))));        // bristles of uneven width
 float fine = snoise(vec2(u*55.0, uSeed + 3.0));                                                 // finer hair streaks
 float lump = snoise(p*0.035 + uSeed)*0.6 + snoise(p*0.11 - uSeed)*0.4;                         // paint is never laid evenly
 float tgt = 0.47 + amt*0.1 + (comb - 0.5)*0.14*(0.4 + 0.6*amt)*(0.6 + 0.8*bh) + fine*0.025 + lump*0.045*amt;
 float rim = exp(-pow((abs(side) - 0.95)/0.09, 2.0))*foot;
 float ht = mix(hb, tgt, dep) + rim*0.06*uK*kp - (1.0 - amt)*0.04*foot*uK*kp*(1.0 - cover);
 gl_FragColor = vec4(rgb, clamp(ht, 0.1, 0.9));
}`;
// the paint slowly settles back to the original painting (stochastic rounding so 8-bit values still converge)
const HEAL = `precision highp float;` + NOISE + `
uniform sampler2D uState, uOrig, uH0; uniform vec2 uSize; uniform float uRate, uT;
void main(){ vec2 p = gl_FragCoord.xy; vec4 c = texture2D(uState, p/uSize), o = vec4(texture2D(uOrig, p/uSize).rgb, texture2D(uH0, p/uSize).r);
 gl_FragColor = c + (o - c)*uRate + (hash(p + uT) - 0.5)/255.0; }`;
const SHOW = `precision highp float;` + NOISE + `
uniform sampler2D uState, uProt, uH0; uniform vec2 uRes, uOff, uTex; uniform float uS, uT;
vec4 st(vec2 uv){ return texture2D(uState, uv); }
// the painting's own relief is baked into its colours; brushed paint adds its change in thickness on top
float fresh(vec2 uv){ return st(uv).a - texture2D(uH0, uv).r; }
float relief(vec2 uv){ vec4 c = st(uv); return dot(c.rgb, vec3(0.299, 0.587, 0.114)) + (c.a - texture2D(uH0, uv).r)*6.0; }
void main(){
 vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y), p = (fc - uOff)/uS;       // position on the painting
 float keep = 1.0 - texture2D(uProt, clamp(p/vec2(1344.0, 756.0), 0.0, 1.0)).r;   // the bear never moves
 vec2 q = p/300.0; float t = uT*0.055;                                             // slow liquid drift
 vec2 w = vec2(snoise(q + vec2(t, -0.7*t)), snoise(q + vec2(5.2 - 0.6*t, 1.3 + t)));
 w += 0.6*vec2(snoise(q*2.2 + w*1.1 + vec2(0.0, 1.4*t)), snoise(q*2.2 + w.yx*1.1 - vec2(1.1*t, 0.0)));
 vec2 uv = (p + w*2.4*keep)/vec2(1344.0, 756.0);
 vec3 col = st(uv).rgb;
 vec2 e = 1.0/uTex; float l0 = relief(uv), lx = relief(uv + vec2(e.x, 0.0)), ly = relief(uv + vec2(0.0, e.y));
 vec3 Nn = normalize(vec3((l0 - lx)*9.0, (l0 - ly)*9.0, 1.0)), L = normalize(vec3(cos(uT*0.11)*0.6, -0.5 + sin(uT*0.09)*0.2, 1.0));
 col *= 1.0 + 0.26*(dot(Nn, L) - L.z)*keep;
 // freshly brushed paint is still wet, so its ridges carry a soft sheen
 float wet = clamp(abs(fresh(uv))*12.0, 0.0, 1.0)*keep; vec3 Hv = normalize(L + vec3(0.0, 0.0, 1.0));
 col += vec3(1.0, 0.98, 0.94)*pow(max(dot(Nn, Hv), 0.0), 40.0)*0.22*wet;
 gl_FragColor = vec4(col, 1.0);
}`;
const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
const prog = (fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); p.u = {}; return p; };
const strokeP = prog(STROKE), healP = prog(HEAL), showP = prog(SHOW), loadP = prog(LOAD);
const U = (p, n) => (n in p.u ? p.u[n] : (p.u[n] = gl.getUniformLocation(p, n)));
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

// ---------- textures: 0 original, 1 paint state, 2 bear protection, 3 scratch, 4 original thickness, 5 brush load ----------
const params = (wrap) => { [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR)); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)); };
const big = Math.max(screen.width, screen.height)*(devicePixelRatio || 1) > 2200 && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096;
let TW = 0, TH = 0, ready = false, protReady = false, h0Ready = false;
const orig = gl.createTexture(), prot = gl.createTexture(), h0 = gl.createTexture(), loads = [0, 1].map(() => ({ t: gl.createTexture(), f: gl.createFramebuffer() })), state = { t: gl.createTexture(), f: gl.createFramebuffer() }, scratch = { t: gl.createTexture(), f: gl.createFramebuffer() };
const bindAt = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
const pim = new Image(); pim.onload = () => { bindAt(2, prot); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, pim); params(); protReady = true; init(); }; pim.src = 'assets/protect.png';
const him = new Image(); him.onload = () => { bindAt(4, h0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, him); params(); h0Ready = true; init(); }; him.src = 'assets/thickness.jpg';
loads.forEach((F) => { bindAt(5, F.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); params();
  gl.bindFramebuffer(gl.FRAMEBUFFER, F.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, F.t, 0); }); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
const im = new Image(); im.onload = () => { TW = im.naturalWidth; TH = im.naturalHeight; bindAt(0, orig); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); params();
  [state, scratch].forEach((F) => { bindAt(3, F.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, TW, TH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); params();
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, F.t, 0); });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); init(); };
im.src = big ? 'assets/hero-4k.jpg' : 'assets/hero-2k.jpg';
function init() { if (!TW || !protReady || !h0Ready || ready) return;
  // the paint starts as the painting itself
  gl.useProgram(healP); gl.bindFramebuffer(gl.FRAMEBUFFER, state.f); gl.viewport(0, 0, TW, TH); bindAt(0, orig); bindAt(1, scratch.t);
  bindAt(4, h0); gl.uniform1i(U(healP, 'uState'), 1); gl.uniform1i(U(healP, 'uOrig'), 0); gl.uniform1i(U(healP, 'uH0'), 4); gl.uniform2f(U(healP, 'uSize'), TW, TH); gl.uniform1f(U(healP, 'uRate'), 1); gl.uniform1f(U(healP, 'uT'), 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); ready = true; document.body.classList.add('ready'); }

// run a pass over a box of the paint: draw into scratch, then copy the box back into the paint state
function pass(p, box, set) {
  const x0 = Math.max(0, Math.floor(box[0])), y0 = Math.max(0, Math.floor(box[1])), x1 = Math.min(TW, Math.ceil(box[2])), y1 = Math.min(TH, Math.ceil(box[3]));
  if (x1 <= x0 || y1 <= y0) return;
  gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, scratch.f); gl.viewport(0, 0, TW, TH); gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, x1 - x0, y1 - y0);
  bindAt(1, state.t); bindAt(0, orig); bindAt(2, prot); bindAt(4, h0); bindAt(5, loads[curLoad].t); gl.uniform1i(U(p, 'uState'), 1); gl.uniform2f(U(p, 'uSize'), TW, TH); set();
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.SCISSOR_TEST);
  bindAt(1, state.t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x0, y0, x0, y0, x1 - x0, y1 - y0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

// ---------- the brush ----------
let last = null, pend = [], dirty = null, curLoad = 0, fresh = true, lastStroke = -1e9, seed = Math.random()*100, speed = 0;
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
    if (!last) { last = P; fresh = true; continue; }
    const dx = P[0] - last[0], dy = P[1] - last[1], L = Math.hypot(dx, dy); if (L < 0.5) continue;
    speed = speed*0.8 + L*0.2;
    // a light, quick flick presses less and drags less paint; the brush tapers at the ends of a movement
    const press = Math.min(1, 0.45 + speed/(R*0.6)), r = R*(0.7 + 0.3*press), n = Math.ceil(L/(r*0.12));
    const dir = [dx/L, dy/L];
    for (let i = 0; i < n; i++) {
      const A = [last[0] + dx*i/n, last[1] + dy*i/n], B = [last[0] + dx*(i + 1)/n, last[1] + dy*(i + 1)/n];
      // the bristles pick up what is under them and give up some of their paint
      const src = loads[curLoad], dst = loads[1 - curLoad];
      gl.useProgram(loadP); gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, N, 1); bindAt(1, state.t); bindAt(5, src.t); bindAt(2, prot);
      gl.uniform1i(U(loadP, 'uState'), 1); gl.uniform1i(U(loadP, 'uPrev'), 5); gl.uniform1i(U(loadP, 'uProt'), 2); gl.uniform2f(U(loadP, 'uSize'), TW, TH);
      gl.uniform2f(U(loadP, 'uB'), B[0], B[1]); gl.uniform2f(U(loadP, 'uDir'), dir[0], dir[1]); gl.uniform1f(U(loadP, 'uR'), r); gl.uniform1f(U(loadP, 'uN'), N); gl.uniform1f(U(loadP, 'uFirst'), fresh ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); curLoad = 1 - curLoad; fresh = false;
      const box = [Math.min(A[0], B[0]) - r - 4, Math.min(A[1], B[1]) - r - 4, Math.max(A[0], B[0]) + r + 4, Math.max(A[1], B[1]) + r + 4];
      pass(strokeP, box, () => { gl.uniform1i(U(strokeP, 'uProt'), 2); gl.uniform1i(U(strokeP, 'uLoad'), 5); gl.uniform2f(U(strokeP, 'uA'), A[0], A[1]); gl.uniform2f(U(strokeP, 'uB'), B[0], B[1]);
        gl.uniform1f(U(strokeP, 'uR'), r); gl.uniform1f(U(strokeP, 'uK'), 0.55*press); gl.uniform1f(U(strokeP, 'uSeed'), seed); });
      dirty = dirty ? [Math.min(dirty[0], box[0]), Math.min(dirty[1], box[1]), Math.max(dirty[2], box[2]), Math.max(dirty[3], box[3])] : box.slice();
    }
    last = P; lastStroke = now;
  }
  pend = [];
  // let the touched paint settle back over roughly twenty seconds
  if (dirty) { if (now - lastStroke > 40000) dirty = null;
    else pass(healP, dirty, () => { gl.uniform1i(U(healP, 'uOrig'), 0); gl.uniform1i(U(healP, 'uH0'), 4); gl.uniform1f(U(healP, 'uRate'), now - lastStroke < 1500 ? 0 : 0.0045); gl.uniform1f(U(healP, 'uT'), now % 1000); }); }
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
  if (ready) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(showP); bindAt(1, state.t); bindAt(2, prot); bindAt(4, h0); gl.uniform1i(U(showP, 'uH0'), 4);
    gl.uniform1i(U(showP, 'uState'), 1); gl.uniform1i(U(showP, 'uProt'), 2); gl.uniform2f(U(showP, 'uRes'), cv.width, cv.height); gl.uniform2f(U(showP, 'uOff'), ox*dpr, oy*dpr);
    gl.uniform1f(U(showP, 'uS'), s*dpr); gl.uniform1f(U(showP, 'uT'), t); gl.uniform2f(U(showP, 'uTex'), TW, TH); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  if (!reduce || fixedT !== null) requestAnimationFrame(frame);
};
addEventListener('resize', () => { layout(); if (reduce) requestAnimationFrame(frame); });
layout(); requestAnimationFrame(frame);
window.__hero = { freeze: (t) => { fixedT = t; }, brush: brushAt, lift: () => { last = null; } };   // for checking frames
})();
