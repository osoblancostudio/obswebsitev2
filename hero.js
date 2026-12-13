// Oso Blanco v2 hero: a 4K impasto painting whose strokes drift like slow liquid,
// and the white bear walking in place on it, like on a treadmill.
(() => {
const IMG = { w: 1344, h: 756 };            // all drawing is in the painting's own pixel units
const FOCUS = { x: 625, y: 378 };           // keep the bear in view when the screen crops the painting
const BEAR_BOX = [500, 305, 750, 446];      // the paint holds still under the bear so its paws don't slide
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const glc = document.getElementById('paint'), bc = document.getElementById('bear');
let vw = 0, vh = 0, dpr = 1, s = 1, ox = 0, oy = 0;
function layout() {
  vw = innerWidth; vh = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
  s = Math.max(vw/IMG.w, vh/IMG.h);
  ox = Math.min(0, Math.max(vw - IMG.w*s, vw/2 - FOCUS.x*s)); oy = Math.min(0, Math.max(vh - IMG.h*s, vh/2 - FOCUS.y*s));
  [glc, bc].forEach((c) => { c.width = Math.round(vw*dpr); c.height = Math.round(vh*dpr); });
  if (gl) gl.viewport(0, 0, glc.width, glc.height);
}

// ---------- the painting, flowing ----------
const gl = glc.getContext('webgl', { antialias: false, alpha: false });
const VS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
const FS = `precision highp float;
uniform sampler2D uImg; uniform vec2 uRes, uOff, uTex; uniform float uS, uT; uniform vec4 uBox;
vec3 mod289(vec3 x){ return x - floor(x*(1.0/289.0))*289.0; } vec2 mod289(vec2 x){ return x - floor(x*(1.0/289.0))*289.0; }
vec3 permute(vec3 x){ return mod289(((x*34.0) + 1.0)*x); }
float snoise(vec2 v){ const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
 vec2 i = floor(v + dot(v, C.yy)), x0 = v - i + dot(i, C.xx), i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0); vec4 x12 = x0.xyxy + C.xxzz; x12.xy -= i1; i = mod289(i);
 vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0)), m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0); m = m*m; m = m*m;
 vec3 x = 2.0*fract(p*C.www) - 1.0, h = abs(x) - 0.5, ox = floor(x + 0.5), a0 = x - ox; m *= 1.79284291400159 - 0.85373472095314*(a0*a0 + h*h);
 vec3 g; g.x = a0.x*x0.x + h.x*x0.y; g.yz = a0.yz*x12.xz + h.yz*x12.yw; return 130.0*dot(m, g); }
float lum(vec2 uv){ return dot(texture2D(uImg, uv).rgb, vec3(0.299, 0.587, 0.114)); }
void main(){
 vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
 vec2 p = (fc - uOff)/uS;                                   // position on the painting
 // slow liquid drift: noise that warps itself, a couple of painting-pixels at most
 vec2 q = p/320.0; float t = uT*0.06;
 vec2 w = vec2(snoise(q + vec2(t, -0.7*t)), snoise(q + vec2(5.2 - 0.6*t, 1.3 + t)));
 w += 0.55*vec2(snoise(q*2.3 + w*0.9 + vec2(0.0, 1.4*t)), snoise(q*2.3 + w.yx*0.9 - vec2(1.1*t, 0.0)));
 vec2 d = max(vec2(0.0), max(uBox.xy - p, p - uBox.zw)); float hold = smoothstep(0.0, 45.0, length(d));
 vec2 uv = (p + w*1.9*hold)/vec2(1344.0, 756.0);
 vec3 col = texture2D(uImg, uv).rgb;
 // the paint's relief catches a slowly travelling light, so the strokes glint as they move
 vec2 e = 1.0/uTex; float l0 = lum(uv), lx = lum(uv + vec2(e.x, 0.0)), ly = lum(uv + vec2(0.0, e.y));
 vec3 N = normalize(vec3((l0 - lx)*9.0, (l0 - ly)*9.0, 1.0)), L = normalize(vec3(cos(uT*0.11)*0.6, -0.5 + sin(uT*0.09)*0.2, 1.0));
 col *= 1.0 + 0.22*(dot(N, L) - L.z);
 gl_FragColor = vec4(col, 1.0);
}`;
const mk = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
const prog = gl.createProgram(); gl.attachShader(prog, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, mk(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
const ap = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
const U = (n) => gl.getUniformLocation(prog, n);
let texReady = false, texW = 1920, texH = 1080;
const big = Math.max(screen.width, screen.height)*(devicePixelRatio || 1) > 2200 && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096;
const img = new Image(); img.onload = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  texW = img.naturalWidth; texH = img.naturalHeight; texReady = true; document.body.classList.add('ready'); };
img.src = big ? 'assets/hero-4k.jpg' : 'assets/hero-2k.jpg';

// ---------- the bear ----------
const ctx = bc.getContext('2d');
const BODY0 = [[729.38, 391.0], [727.88, 384.5], [727.88, 366.38], [726.88, 363.5], [726.88, 359.38], [724.62, 350.38], [720.38, 341.0], [717.38, 336.0], [711.88, 329.5], [707.5, 326.25], [693.5, 319.25], [690.12, 318.12], [686.0, 318.88], [684.25, 317.75], [673.75, 317.88], [670.75, 317.12], [667.75, 317.88], [664.75, 317.12], [662.5, 318.0], [657.38, 318.0], [655.38, 318.75], [641.38, 320.0], [639.12, 320.88], [635.75, 321.12], [633.38, 322.5], [622.5, 324.0], [621.0, 323.88], [618.38, 322.0], [611.38, 322.0], [608.5, 321.0], [601.38, 321.0], [598.5, 320.0], [592.12, 320.38], [589.88, 319.25], [583.75, 319.88], [581.62, 319.38], [580.25, 320.25], [578.25, 319.62], [576.5, 319.75], [574.75, 320.62], [572.88, 318.25], [571.0, 318.38], [568.62, 319.75], [567.38, 318.25], [565.12, 318.12], [563.12, 318.88], [561.88, 318.12], [560.62, 318.12], [556.38, 320.0], [551.88, 319.62], [548.5, 321.0], [539.5, 321.25], [531.38, 325.25], [529.88, 326.5], [527.5, 327.38], [522.12, 333.12], [518.88, 334.0], [515.0, 336.5], [513.12, 338.75], [512.88, 342.12], [511.62, 344.38], [512.5, 345.62], [516.75, 346.75], [522.5, 346.88], [525.38, 347.88], [528.5, 347.88], [536.5, 350.12], [566.12, 363.0], [567.5, 364.88], [569.88, 366.75], [571.88, 369.75], [573.12, 377.12], [574.0, 379.38], [574.0, 391.0], [663.12, 391.0], [669.38, 388.88], [672.88, 389.0], [675.88, 391.0]];
// the traced outline runs up the rump, over the back and head, down the chest to the belly; the belly is replaced by a soft curve
const BODY = (() => { const o = []; for (let i = 1; i < BODY0.length; i++) { if (BODY0[i][1] >= 390.5 && BODY0[i][0] < 600) break; o.push(BODY0[i]); }
  for (let i = 0; i <= 14; i++) { const x = 574 + i*(729 - 574)/14; o.push([x, 393 + 3*Math.sin(Math.PI*(x - 574)/155)]); } return o; })();
const NAVY = '#16233a';
// canvas-weave fill, like the white primed canvas in the painting (and a cooler, shaded copy for the far legs)
const mkWeave = (base, tint) => { const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'), im = g.createImageData(96, 96);
  for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) { const i = (y*96 + x)*4, v = base + ((x % 3 === 0) ? -7 : 0) + ((y % 3 === 1) ? -5 : 0) + (Math.random()*8 - 4);
    im.data[i] = v - tint[0]; im.data[i + 1] = v - tint[1]; im.data[i + 2] = v - tint[2]; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); return c; };
const weave = mkWeave(239, [0, 2, 7]), weaveFar = mkWeave(222, [6, 4, 0]);
// four legs: shoulder or hip, two segments, which way the elbow or knee bends, and where each sits in the walk cycle
const LEGS = [
  { hip: [690, 372], L1: 32, L2: 33, w: [34, 23, 18], bend: 1, phase: 0.5, near: false, foot: -2 },
  { hip: [622, 376], L1: 29, L2: 30, w: [28, 20, 17], bend: -1, phase: 0.75, near: false, foot: -3 },
  { hip: [718, 370], L1: 33, L2: 34, w: [36, 24, 18], bend: 1, phase: 0.0, near: true, foot: -2 },
  { hip: [584, 376], L1: 29, L2: 30, w: [30, 21, 17], bend: -1, phase: 0.25, near: true, foot: -3 } ];
const GROUND = 433, STRIDE = 12, LIFT = 9, PERIOD = 1.55;
const ease = (u) => u*u*(3 - 2*u);
// a leg as joints with widths, drawn as round-capped strokes so it reads as one soft limb
function leg(L, t, dy) {
  const H = [L.hip[0], L.hip[1] + dy], ph = ((t/PERIOD + L.phase) % 1 + 1) % 1, nx = L.hip[0] + L.foot;
  let fx, fy, tilt = 0;
  if (ph < 0.6) { const u = ph/0.6; fx = nx + STRIDE - 2*STRIDE*u; fy = GROUND; }                     // paw planted, sliding back as the body passes over
  else { const u = (ph - 0.6)/0.4; fx = nx - STRIDE + 2*STRIDE*ease(u); fy = GROUND - LIFT*Math.sin(Math.PI*u); tilt = -Math.sin(Math.PI*u)*0.35; }   // lifted and swung forward
  const A = [fx, fy - 5], dx = A[0] - H[0], dyy = A[1] - H[1], D = Math.hypot(dx, dyy), d = Math.min(D, L.L1 + L.L2 - 0.5), a = (L.L1*L.L1 - L.L2*L.L2 + d*d)/(2*d), hh = Math.sqrt(Math.max(0, L.L1*L.L1 - a*a));
  const ux = dx/D, uy = dyy/D, K = [H[0] + ux*a - uy*hh*L.bend, H[1] + uy*a + ux*hh*L.bend];
  return { H, K, A, w: L.w, tilt };
}
function strokeLeg(g, pad) {   // pad > 0 draws the outline
  const seg = (P, Q, w0, w1) => { for (let i = 0; i <= 6; i++) { const u = i/6; ctx.lineWidth = w0 + (w1 - w0)*u + pad; ctx.beginPath(); ctx.moveTo(P[0] + (Q[0] - P[0])*u, P[1] + (Q[1] - P[1])*u); ctx.lineTo(P[0] + (Q[0] - P[0])*Math.min(1, u + 1/6), P[1] + (Q[1] - P[1])*Math.min(1, u + 1/6)); ctx.stroke(); } };
  seg(g.H, g.K, g.w[0], g.w[1]); seg(g.K, g.A, g.w[1], g.w[2]);
  ctx.beginPath(); ctx.ellipse(g.A[0] - 4, g.A[1] + 2.5, 11 + pad/2, 5.5 + pad/2, g.tilt, 0, Math.PI*2); ctx.fill();   // the paw, toes forward
}
function bodyPath(t, dy) {
  const nod = Math.sin(t/PERIOD*Math.PI*2*2 + 0.6)*0.022, cx = 592, cy = 348, p = new Path2D();
  BODY.forEach(([x, y], i) => { const k = Math.max(0, Math.min(1, (600 - x)/30)), a = nod*k, X = cx + (x - cx)*Math.cos(a) - (y - cy)*Math.sin(a), Y = cy + (x - cx)*Math.sin(a) + (y - cy)*Math.cos(a) + dy;
    i ? p.lineTo(X, Y) : p.moveTo(X, Y); });
  p.closePath(); return p;
}
function drawBear(t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, bc.width, bc.height);
  ctx.setTransform(s*dpr, 0, 0, s*dpr, ox*dpr, oy*dpr); ctx.lineJoin = ctx.lineCap = 'round';
  const dy = -1.1*Math.abs(Math.sin(t/PERIOD*Math.PI*2)), sc = new DOMMatrix().scale(1/(s*dpr)), pat = ctx.createPattern(weave, 'repeat'), patFar = ctx.createPattern(weaveFar, 'repeat'); pat.setTransform(sc); patFar.setTransform(sc);
  const nod = Math.sin(t/PERIOD*Math.PI*2*2 + 0.6)*0.022, ear = [584 - Math.sin(nod)*30, 324 + dy - nod*8];
  const far = LEGS.filter((l) => !l.near).map((l) => leg(l, t, dy)), near = LEGS.filter((l) => l.near).map((l) => leg(l, t, dy)), body = bodyPath(t, dy);
  const OUT = 3.0;
  // pass 1: the navy outline of everything, with a soft shadow on the paint
  ctx.save(); ctx.shadowColor = 'rgba(3, 8, 18, 0.55)'; ctx.shadowBlur = 6*s*dpr; ctx.shadowOffsetX = 1.4*s*dpr; ctx.shadowOffsetY = 2.6*s*dpr;
  ctx.strokeStyle = ctx.fillStyle = NAVY; far.concat(near).forEach((g) => strokeLeg(g, OUT*2)); ctx.lineWidth = OUT*2; ctx.stroke(body);
  ctx.beginPath(); ctx.arc(ear[0], ear[1], 7 + OUT, 0, Math.PI*2); ctx.fill(); ctx.restore();
  // pass 2: far legs in the canvas white, slightly shaded, then their own outline edge against the body
  ctx.strokeStyle = ctx.fillStyle = patFar; far.forEach((g) => strokeLeg(g, 0));
  // pass 3: navy edge where the near legs and body overlap the far legs, then the near side in white
  ctx.strokeStyle = ctx.fillStyle = NAVY; near.forEach((g) => strokeLeg(g, OUT*1.4));
  ctx.strokeStyle = ctx.fillStyle = pat; near.forEach((g) => strokeLeg(g, 0));
  ctx.fillStyle = pat; ctx.fill(body); ctx.beginPath(); ctx.arc(ear[0], ear[1], 7, 0, Math.PI*2); ctx.fill();
  near.forEach((g) => strokeLeg(g, 0));
}

// ---------- run ----------
let t0 = performance.now(), fixedT = null;
const frame = (now) => {
  const t = fixedT !== null ? fixedT : reduce ? 0 : (now - t0)/1000;
  if (texReady) { gl.uniform2f(U('uRes'), glc.width, glc.height); gl.uniform2f(U('uOff'), ox*dpr, oy*dpr); gl.uniform1f(U('uS'), s*dpr); gl.uniform1f(U('uT'), t);
    gl.uniform2f(U('uTex'), texW, texH); gl.uniform4f(U('uBox'), ...BEAR_BOX); gl.uniform1i(U('uImg'), 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  drawBear(t);
  if (!reduce) requestAnimationFrame(frame);
};
addEventListener('resize', () => { layout(); if (reduce) requestAnimationFrame(frame); });
layout(); requestAnimationFrame(frame);
window.__hero = { freeze: (t) => { fixedT = t; } };   // for checking single frames
})();
