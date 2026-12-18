// Oso Blanco v2 hero: a 4K impasto painting under a slowly moving gallery light,
// with a brush that trails the cursor and works the wet paint: carrying, mixing and combing it.
(() => {
const IMG = { w: 1344, h: 756 };            // geometry in the painting's own units
const FOCUS = { x: 668, y: 386 };           // the bear; kept in view when the screen crops the painting
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cv = document.getElementById('paint');
const gl = cv.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false });
if (!gl) return;                            // no WebGL: the still painting behind the canvas stays
const N = 32;                               // bristles
let vw = 0, vh = 0, dpr = 1, s = 1, ox = 0, oy = 0, W = 0, H = 0, map = [0, 0, 0, 0];

const LIB = `
vec3 mod289(vec3 x){ return x - floor(x*(1.0/289.0))*289.0; } vec2 mod289(vec2 x){ return x - floor(x*(1.0/289.0))*289.0; }
vec3 permute(vec3 x){ return mod289(((x*34.0) + 1.0)*x); }
float snoise(vec2 v){ const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
 vec2 i = floor(v + dot(v, C.yy)), x0 = v - i + dot(i, C.xx), i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0); vec4 x12 = x0.xyxy + C.xxzz; x12.xy -= i1; i = mod289(i);
 vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0)), m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0); m = m*m; m = m*m;
 vec3 x = 2.0*fract(p*C.www) - 1.0, h = abs(x) - 0.5, ox = floor(x + 0.5), a0 = x - ox; m *= 1.79284291400159 - 0.85373472095314*(a0*a0 + h*h);
 vec3 g; g.x = a0.x*x0.x + h.x*x0.y; g.yz = a0.yz*x12.xz + h.yz*x12.yw; return 130.0*dot(m, g); }
float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y)*p3.z); }
uniform vec4 uMap; uniform vec2 uRes;
vec3 localCol(sampler2D tx, vec2 px, float r){ vec3 c = vec3(0.0);
 for (int i = 0; i < 9; i++) { float a = float(i)*2.39996, d = r*sqrt((float(i) + 0.5)/9.0); c += texture2D(tx, (px + vec2(cos(a), sin(a))*d)/uRes).rgb; }
 return c/9.0; }
vec2 paintUV(vec2 px){ return vec2(px.x*uMap.x + uMap.y, px.y*uMap.z + uMap.w); }   // screen pixel -> painting texture position
`;
const VS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
// the painting, prepared once at the screen's own resolution (a clean multi-sample downscale): rgb colour, alpha thickness
const BASE = `precision highp float;` + LIB + `
uniform sampler2D uOrig, uH0; uniform float uTaps;
void main(){ vec3 c = vec3(0.0); float n = 0.0;
 for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) { if (float(i) >= uTaps || float(j) >= uTaps) continue;
  vec2 o = (vec2(float(i), float(j)) + 0.5)/uTaps - 0.5; c += texture2D(uOrig, paintUV(gl_FragCoord.xy + o)).rgb; n += 1.0; }
 gl_FragColor = vec4(c/n, texture2D(uH0, paintUV(gl_FragCoord.xy)).r); }`;
const COPY = `precision highp float; uniform sampler2D uSrc; uniform vec2 uRes; void main(){ gl_FragColor = texture2D(uSrc, gl_FragCoord.xy/uRes); }`;
// each bristle's load: the colour it carries and how much paint is left on it
const LOAD = `precision highp float;` + LIB + `
uniform sampler2D uState, uPrev, uProt; uniform vec2 uB, uDir; uniform float uR, uFirst, uStep;
vec4 st(vec2 t){ return texture2D(uState, t/uRes); }
void main(){
 float side = (gl_FragCoord.x/${N}.0)*2.0 - 1.0; vec2 nrm = vec2(-uDir.y, uDir.x), pos = uB + nrm*side*uR*0.92;
 vec4 u = vec4(localCol(uState, pos, uR*0.35), st(pos).a);
 float keep = 1.0 - texture2D(uProt, paintUV(pos)).r;
 vec4 pr = texture2D(uPrev, vec2(gl_FragCoord.x/${N}.0, 0.5));
 if (uFirst > 0.5) { gl_FragColor = vec4(u.rgb, 0.85); return; }
 // per brush-width travelled: the bristles pick up some of what is under them and slowly run dry (after ~30 widths)
 float pick = clamp((0.16 + 0.2*clamp((u.a - 0.45)*4.0, 0.0, 1.0))*uStep, 0.0, 1.0)*keep;
 gl_FragColor = vec4(mix(pr.rgb, u.rgb, pick), clamp(pr.a*pow(0.965, uStep) + pick*0.08, 0.0, 1.0));
}`;
const STROKE = `precision highp float;` + LIB + `
uniform sampler2D uState, uLoad, uProt; uniform vec2 uA, uB, uNrm; uniform float uR, uK, uSeed, uStep;
vec4 st(vec2 t){ return texture2D(uState, t/uRes); }
float keep(vec2 t){ return 1.0 - texture2D(uProt, paintUV(t)).r; }
void main(){
 vec2 p = gl_FragCoord.xy, ab = uB - uA, dir = normalize(ab + 1e-5);
 float h = clamp(dot(p - uA, ab)/max(dot(ab, ab), 1e-4), 0.0, 1.0); vec2 q = p - (uA + ab*h);
 float side = clamp(dot(q, uNrm)/uR, -1.0, 1.0);                 // across the brush, which turns smoothly rather than snapping
 float edge = 1.0 + 0.14*snoise(p*0.03 + uSeed) + 0.05*snoise(p*0.12);
 float foot = 1.0 - smoothstep(0.62, 1.0, length(q)/(uR*edge));
 vec4 cur = st(p);
 if (foot <= 0.0) { gl_FragColor = cur; return; }
 float u = side*0.5 + 0.5, bh = hash(vec2(floor(u*11.0), uSeed));
 vec4 L = texture2D(uLoad, vec2(u, 0.5)); float amt = L.a*(0.6 + 0.4*bh);
 float kp = keep(p);
 // the wet paint under the bristles is dragged along with them: each bristle pulls the paint from just behind it,
 // so the painted texture streaks out in the stroke's direction; near the rims it is shoved sideways into a bank
 float sgn = side >= 0.0 ? 1.0 : -1.0, bank = smoothstep(0.55, 0.95, abs(side));
 vec2 from = p - dir*uStep*(0.8 + 0.5*bh) - uNrm*sgn*bank*min(uStep, uR*0.08);
 vec4 behind = st(from); float drag = foot*foot*kp*keep(from)*(0.55 + 0.35*bh)*clamp(uK*1.6, 0.0, 1.0);
 vec3 base = mix(cur.rgb, behind.rgb, drag); float hb = mix(cur.a, behind.a, drag);
 // a loaded brush covers everything; as it runs dry it only catches the raised peaks (dry brush)
 float thr = 0.62 - amt*0.7, surf = hb + 0.04*snoise(p*0.35 + uSeed);
 float cover = smoothstep(thr - 0.05, thr + 0.05, surf);
 float dep = clamp(uK*foot*cover*(0.6 + 0.4*bh)*kp, 0.0, 1.0);
 float streak = 0.5 + 0.5*snoise(vec2(u*20.0, dot(p, dir)*0.025 + uSeed));
 dep *= 0.5 + 0.5*streak;
 // the carried paint shifts the colour here towards its own, keeping the fine light and shade of the paint surface
 vec3 here = localCol(uState, p, uR*0.35);
 vec3 shift = (L.rgb - here)*dep; shift = vec3(dot(shift, vec3(0.3333)))*0.35 + shift*0.65;   // lean towards an even shift so no coloured fringes appear
 vec3 rgb = clamp(base + shift, 0.0, 1.0);
 // the brush reshapes the surface: the old ridges (baked into the photo as light and shade) are flattened out,
 // and the new structure is built in thickness below, to be lit afresh
 vec3 flatCol = localCol(uState, p, uR*0.2) + shift;
 rgb = mix(rgb, flatCol, clamp(foot*0.5*uK*1.6*kp, 0.0, 1.0));
 // thickness: uneven combed ridges, lumps, paint piled at the rims, a scraped track where the brush runs dry
 float comb = 0.5 + 0.5*cos(6.28318*(u*11.0 - 0.5 + 0.35*snoise(vec2(u*9.0, uSeed))));
 float fine = snoise(vec2(u*22.0, uSeed + 3.0));
 float lump = snoise(p*0.02 + uSeed)*0.6 + snoise(p*0.06 - uSeed)*0.4;
 float tgt = 0.5 + amt*0.1 + (comb - 0.5)*0.17*(0.5 + 0.5*amt)*(0.6 + 0.8*bh) + fine*0.02 + lump*0.05*amt;
 float rim = exp(-pow((abs(side) - 0.95)/0.11, 2.0))*foot;
 // paint is shoved ahead of the brush; where the brush stops, that bow wave stays as a pile
 float front = smoothstep(0.0, 0.5, dot(p - uB, dir)/uR)*(1.0 - smoothstep(0.5, 1.0, dot(p - uB, dir)/uR))*(1.0 - abs(side));
 float ht = mix(hb, tgt, clamp(dep + foot*0.35*uK, 0.0, 1.0)) + rim*0.07*uK*kp + front*0.09*uK*kp - (1.0 - amt)*0.04*foot*uK*kp*(1.0 - cover);
 gl_FragColor = vec4(rgb, clamp(ht, 0.1, 0.9));
}`;
// touched paint settles back to the painting; deterministic, at least one 8-bit step at a time
const HEAL = `precision highp float;` + LIB + `
uniform sampler2D uState, uBase; uniform float uRate;
void main(){ vec2 t = gl_FragCoord.xy/uRes; vec4 c = texture2D(uState, t), o = texture2D(uBase, t), d = o - c;
 gl_FragColor = c + sign(d)*max(abs(d)*uRate, min(abs(d), vec4(1.0/255.0))); }`;
// what you see: the paint under a slowly moving gallery light
const SHOW = `precision highp float;` + LIB + `
uniform sampler2D uState, uBase, uProt, uBear; uniform float uT;
// cloud motion: the paint turns slowly like a storm around the eye of the navy swirl, billows curl at the edges,
// and the whole deck drifts along the strokes. Flow is shown with two offset phases so it moves forever without smearing.
const vec2 IMG = vec2(1344.0, 756.0), EYE = vec2(205.0, 160.0);
vec2 curl(vec2 p){ float e = 1.0; return vec2(snoise(p + vec2(0.0, e)) - snoise(p - vec2(0.0, e)), -(snoise(p + vec2(e, 0.0)) - snoise(p - vec2(e, 0.0))))/(2.0*e); }
vec2 vel(vec2 P, float t){                                  // painting pixels per second, y down
 vec2 d = P - EYE; float r = length(d), R = 260.0, k = r/R;
 vec2 spin = vec2(d.y, -d.x)/max(r, 1.0)*3.5*2.0*k/(1.0 + k*k);              // the storm turns around its eye
 vec2 drift = vec2(0.83, -0.55)*0.7;                                           // the deck drifts along the strokes
 vec2 billow = curl(P/190.0 + vec2(t*0.0105, -t*0.007))*2.6 + curl(P/70.0 - vec2(t*0.021, 0.0))*0.9;   // billows curl
 return (spin + drift + billow)*0.7;
}
vec2 toScreen(vec2 dP){ return vec2(dP.x/(uMap.x*IMG.x), dP.y/(uMap.z*IMG.y)); }  // painting px -> screen px
vec3 colAt(vec2 q){ return texture2D(uState, q/uRes).rgb; }
vec3 meanAt(vec2 q){ return (colAt(q + vec2(5.0, 3.0)) + colAt(q - vec2(5.0, 3.0)) + colAt(q + vec2(-3.0, 5.0)) + colAt(q + vec2(3.0, -5.0)))*0.25; }
float hgt(vec2 q){ vec2 t = q/uRes; vec4 c = texture2D(uState, t); float a0 = texture2D(uBase, t).a; return a0*1.6 + (c.a - a0)*8.0 + dot(c.rgb, vec3(0.299, 0.587, 0.114))*0.5; }
vec3 nrm(vec2 q){ float e = 1.5, hx = hgt(q + vec2(e, 0.0)) - hgt(q - vec2(e, 0.0)), hy = hgt(q + vec2(0.0, e)) - hgt(q - vec2(0.0, e)); return normalize(vec3(-hx*3.2, -hy*3.2, 1.0)); }
void main(){
 vec2 px = gl_FragCoord.xy, t = px/uRes;
 float keep = 1.0 - texture2D(uProt, paintUV(px)).r;
 vec2 P = paintUV(px)*IMG;
 float PER = 7.0, off = snoise(P/420.0)*0.5 + 0.5;                     // neighbouring areas change phase at different moments
 float fa = fract(uT/PER + off), fb = fract(uT/PER + off + 0.5), wa = 1.0 - abs(2.0*fa - 1.0), wb = 1.0 - wa;
 vec4 bm = texture2D(uBear, P/IMG); float still = bm.r;
 vec2 v = vel(P, uT)*bm.g;
 vec2 qa = px - toScreen(v*(fa - 0.5)*PER), qb = px - toScreen(v*(fb - 0.5)*PER);
 vec3 ca = colAt(qa), cb = colAt(qb), m = wa*meanAt(qa) + wb*meanAt(qb);
 vec3 col = m + (wa*ca + wb*cb - m)/sqrt(wa*wa + wb*wb);                // keep the paint's full contrast while phases blend
 vec3 Nn = normalize(wa*nrm(qa) + wb*nrm(qb));
 vec4 c = texture2D(uState, (wa > wb ? qa : qb)/uRes);
 // a studio lamp drifts slowly over the canvas: a soft pool of warm light, raking low across the paint
 float asp = uRes.x/uRes.y; vec2 uv = vec2(t.x*asp, t.y);
 vec2 lp = vec2((0.5 + 0.42*cos(uT*0.26) + 0.06*cos(uT*0.09))*asp, 0.55 + 0.3*sin(uT*0.21));
 vec2 d = lp - uv; float pool = exp(-dot(d, d)/0.11);
 vec3 L = normalize(vec3(d*1.4, 0.45)), Hv = normalize(L + vec3(0.0, 0.0, 1.0));
 float rake = dot(Nn, L) - dot(vec3(0.0, 0.0, 1.0), L);
 float spec = pow(max(dot(Nn, Hv), 0.0), 26.0);
 vec3 lamp = vec3(1.0, 0.965, 0.9);
 col *= mix(0.98, 0.8 + 0.36*pool, keep)*(1.0 + (0.32 + 0.4*pool)*rake*keep);
 col += lamp*spec*(0.025 + 0.1*pool)*keep;
 // fresh, wet paint: its new ridges carry a soft sheen
 float wet = clamp(abs(c.a - texture2D(uBase, (wa > wb ? qa : qb)/uRes).a)*10.0, 0.0, 1.0)*keep;
 col += lamp*(pow(max(dot(Nn, Hv), 0.0), 14.0)*0.22 + max(dot(Nn, L) - L.z, 0.0)*0.38)*wet*(0.6 + 0.4*pool);
 // the bear never moves: inside it and along its cut edge, show the painting exactly as it is
 vec3 fixedCol = texture2D(uState, t).rgb*mix(0.98, 0.8 + 0.36*pool, keep);
 col = mix(col, fixedCol, still);
 gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;
const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
const prog = (fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); p.u = {}; return p; };
const P = { base: prog(BASE), copy: prog(COPY), load: prog(LOAD), stroke: prog(STROKE), heal: prog(HEAL), show: prog(SHOW) };
const U = (p, n) => (n in p.u ? p.u[n] : (p.u[n] = gl.getUniformLocation(p, n)));
const use = (p) => { gl.useProgram(p); gl.uniform2f(U(p, 'uRes'), W, H); gl.uniform4f(U(p, 'uMap'), ...map); };
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
const draw = () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

// ---------- textures ----------
const params = () => { [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR)); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)); };
const tex = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
const target = () => ({ t: gl.createTexture(), f: gl.createFramebuffer() });
const size = (F, w, h) => { tex(7, F.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); params(); gl.bindFramebuffer(gl.FRAMEBUFFER, F.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, F.t, 0); };
const orig = gl.createTexture(), h0 = gl.createTexture(), prot = gl.createTexture(), bearT = gl.createTexture(), base = target(), state = target(), scratch = target(), loads = [target(), target()];
loads.forEach((F) => size(F, N, 1)); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
let TW = 0, got = 0, ready = false; const NEED = 4;   // painting, thickness, protection and bear mask
const image = (t, src, fmt, onload) => { const im = new Image(); im.onload = () => { tex(0, t); gl.texImage2D(gl.TEXTURE_2D, 0, fmt, fmt, gl.UNSIGNED_BYTE, im); params(); if (onload) onload(im); if (++got === NEED) prepare(); }; im.src = src; };
const big = Math.max(screen.width, screen.height)*(devicePixelRatio || 1) > 2200 && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096;
image(orig, big ? 'assets/hero-4k.jpg?v=8' : 'assets/hero-2k.jpg?v=8', gl.RGB, (im) => { TW = im.naturalWidth; });
image(h0, 'assets/thickness.jpg?v=6', gl.LUMINANCE); image(bearT, 'assets/bear.png?v=1', gl.RGB); image(prot, 'assets/protect.png?v=6', gl.LUMINANCE);

function layout() {
  vw = cv.clientWidth || innerWidth; vh = cv.clientHeight || innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
  s = Math.max(vw/IMG.w, vh/IMG.h);
  ox = Math.min(0, Math.max(vw - IMG.w*s, vw/2 - FOCUS.x*s)); oy = Math.min(0, Math.max(vh - IMG.h*s, vh/2 - FOCUS.y*s));
  const w2 = Math.round(vw*dpr), h2 = Math.round(vh*dpr); if (w2 === W && h2 === H && ready) return;   // same size: keep the paint as it is
  W = cv.width = w2; H = cv.height = h2;
  // screen pixel (y up) -> painting texture position
  map = [1/(dpr*s*IMG.w), -ox/(s*IMG.w), -1/(dpr*s*IMG.h), (vh - oy)/(s*IMG.h)];
  [base, state, scratch].forEach((F) => size(F, W, H)); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (got === NEED) prepare(); else ready = false;   // resizing clears the buffers, so the paint is laid again
}
function prepare() {
  if (!W || !H) return;
  use(P.base); gl.bindFramebuffer(gl.FRAMEBUFFER, base.f); gl.viewport(0, 0, W, H); tex(0, orig); tex(1, h0);
  gl.uniform1i(U(P.base, 'uOrig'), 0); gl.uniform1i(U(P.base, 'uH0'), 1); gl.uniform1f(U(P.base, 'uTaps'), Math.min(4, Math.max(1, Math.ceil(TW/(IMG.w*s*dpr))))); draw();
  use(P.copy); gl.bindFramebuffer(gl.FRAMEBUFFER, state.f); tex(0, base.t); gl.uniform1i(U(P.copy, 'uSrc'), 0); draw();
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); ready = true; dirty = null; document.body.classList.add('ready');
}
// run a pass over a box of the paint: draw into scratch, then copy the box back into the paint state
function pass(p, box, set) {
  const x0 = Math.max(0, Math.floor(box[0])), y0 = Math.max(0, Math.floor(box[1])), x1 = Math.min(W, Math.ceil(box[2])), y1 = Math.min(H, Math.ceil(box[3]));
  if (x1 <= x0 || y1 <= y0) return;
  use(p); gl.bindFramebuffer(gl.FRAMEBUFFER, scratch.f); gl.viewport(0, 0, W, H); gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, x1 - x0, y1 - y0);
  tex(1, state.t); tex(2, prot); tex(3, base.t); tex(5, loads[cur].t); gl.uniform1i(U(p, 'uState'), 1); set(); draw(); gl.disable(gl.SCISSOR_TEST);
  tex(1, state.t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x0, y0, x0, y0, x1 - x0, y1 - y0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

// ---------- the brush: it trails the cursor like a hand following through ----------
let aim = null, pos = null, vel = [0, 0], dir = [1, 0], press = 0, cur = 0, fresh = true, dirty = null, lastStroke = -1e9, seed = Math.random()*100, still = 0;
// pointer positions are taken relative to the painting's own panel
const local = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const aimAt = (x, y) => { if (!aim) fresh = true; aim = [x*dpr, (vh - y)*dpr]; if (!pos) { pos = aim.slice(); vel = [0, 0]; fresh = true; seed = Math.random()*100; } };
cv.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) aimAt(...local(e)); }, { passive: true });
cv.addEventListener('pointerdown', (e) => { pos = null; aimAt(...local(e)); }, { passive: true });
cv.addEventListener('pointerleave', () => { aim = null; });
document.documentElement.addEventListener('pointerleave', () => { aim = null; });
function brush(now, dt) {
  if (!ready || reduce || !pos) return;
  const goal = aim || pos, w = 9, R = 28*dpr;          // spring rate: about a fifth of a second behind the cursor
  // critically damped follow, in small steps so it stays smooth
  const steps = Math.max(1, Math.ceil(dt/0.004)), h = dt/steps;
  for (let k = 0; k < steps; k++) {
    const prev = pos.slice();
    vel[0] += (w*w*(goal[0] - pos[0]) - 2*w*vel[0])*h; vel[1] += (w*w*(goal[1] - pos[1]) - 2*w*vel[1])*h;
    pos[0] += vel[0]*h; pos[1] += vel[1]*h;
    const dx = pos[0] - prev[0], dy = pos[1] - prev[1], L = Math.hypot(dx, dy), spd = Math.hypot(vel[0], vel[1])/dpr;   // CSS px per second
    // the brush presses as it gets going and lifts off as it slows to a stop
    press += (Math.min(1, Math.max(0, (spd - 20)/180)) - press)*Math.min(1, h*7);
    if (L < 0.01) continue;
    // a flat brush turns gradually towards where it is travelling
    const tx = dx/L, ty = dy/L, turn = Math.min(1, L/(R*0.6)); dir = [dir[0] + (tx - dir[0])*turn, dir[1] + (ty - dir[1])*turn]; const dl = Math.hypot(...dir) || 1; dir = [dir[0]/dl, dir[1]/dl];
    if (press < 0.04) { fresh = true; continue; }
    acc.push([prev, pos.slice(), press, dir.slice()]);
  }
  // lay the paint along the path the brush travelled this frame
  let seg = []; const flush = () => { seg.forEach(([A, B, pr, d]) => paint(A, B, pr, d, R)); seg = []; };
  acc.forEach((x) => seg.push(x)); acc = []; flush();
  if (Math.hypot(vel[0], vel[1]) < 2 && !aim) pos = null;
  if (dirty) { if (now - lastStroke > 120000) dirty = null;
    else pass(P.heal, dirty, () => { gl.uniform1i(U(P.heal, 'uBase'), 3); gl.uniform1f(U(P.heal, 'uRate'), now - lastStroke < 10000 ? 0 : 0.0012); }); }
}
let acc = [], gap = 0;
function paint(A, B, pr, d, R) {
  gap += Math.hypot(B[0] - A[0], B[1] - A[1]); const r = R*(0.55 + 0.45*pr);
  if (gap < r*0.1) return; const step = gap/(2*r), stepPx = gap; gap = 0;
  // the bristles pick up what is under them and give up some of their paint
  const src = loads[cur], dst = loads[1 - cur];
  use(P.load); gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, N, 1); tex(1, state.t); tex(5, src.t); tex(2, prot);
  gl.uniform1i(U(P.load, 'uState'), 1); gl.uniform1i(U(P.load, 'uPrev'), 5); gl.uniform1i(U(P.load, 'uProt'), 2);
  gl.uniform2f(U(P.load, 'uB'), B[0], B[1]); gl.uniform2f(U(P.load, 'uDir'), d[0], d[1]); gl.uniform1f(U(P.load, 'uR'), r); gl.uniform1f(U(P.load, 'uFirst'), fresh ? 1 : 0); gl.uniform1f(U(P.load, 'uStep'), step);
  draw(); cur = 1 - cur; fresh = false;
  const S = stroke0 || A; stroke0 = B;
  const box = [Math.min(S[0], B[0]) - r - 4, Math.min(S[1], B[1]) - r - 4, Math.max(S[0], B[0]) + r + 4, Math.max(S[1], B[1]) + r + 4];
  pass(P.stroke, box, () => { gl.uniform1i(U(P.stroke, 'uProt'), 2); gl.uniform1i(U(P.stroke, 'uLoad'), 5); gl.uniform2f(U(P.stroke, 'uA'), S[0], S[1]); gl.uniform2f(U(P.stroke, 'uB'), B[0], B[1]);
    gl.uniform2f(U(P.stroke, 'uNrm'), -d[1], d[0]); gl.uniform1f(U(P.stroke, 'uR'), r); gl.uniform1f(U(P.stroke, 'uK'), 0.6*pr); gl.uniform1f(U(P.stroke, 'uSeed'), seed); gl.uniform1f(U(P.stroke, 'uStep'), Math.max(1, stepPx)); });
  dirty = dirty ? [Math.min(dirty[0], box[0]), Math.min(dirty[1], box[1]), Math.max(dirty[2], box[2]), Math.max(dirty[3], box[3])] : box.slice();
  lastStroke = performance.now();
}
let stroke0 = null;

// ---------- run ----------
let t0 = performance.now(), fixedT = null, prevNow = t0;
const frame = (now) => {
  const dt = Math.min(0.05, (now - prevNow)/1000) || 0.016; prevNow = now;
  const t = fixedT !== null ? fixedT : reduce ? 0 : (now - t0)/1000;
  if (!pos) stroke0 = null;
  brush(now, dt);
  if (ready) { use(P.show); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); tex(1, state.t); tex(2, prot); tex(3, base.t); tex(6, bearT); gl.uniform1i(U(P.show, 'uBear'), 6);
    gl.uniform1i(U(P.show, 'uState'), 1); gl.uniform1i(U(P.show, 'uProt'), 2); gl.uniform1i(U(P.show, 'uBase'), 3); gl.uniform1f(U(P.show, 'uT'), t); draw(); }
  if ((!reduce || fixedT !== null) && visible) requestAnimationFrame(frame); else running = false;
};
let visible = true, running = true;
new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !running) { running = true; prevNow = performance.now(); requestAnimationFrame(frame); } }).observe(cv);
new ResizeObserver(() => layout()).observe(cv);
addEventListener('pageshow', (e) => { if (e.persisted && got === NEED) { prepare(); if (!running) { running = true; prevNow = performance.now(); requestAnimationFrame(frame); } } });
cv.addEventListener('webglcontextlost', (e) => e.preventDefault());
cv.addEventListener('webglcontextrestored', () => location.reload());
layout(); requestAnimationFrame(frame);
window.__hero = { freeze: (t) => { fixedT = t; }, brush: aimAt, lift: () => { aim = null; pos = null; } };   // for checking frames
})();
