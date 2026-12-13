// Oso Blanco v2 hero: a 4K impasto painting whose strokes drift like slow liquid.
// The white bear is a cut-out in the paint that shows the bare canvas, and it walks on the spot.
(() => {
const IMG = { w: 1344, h: 756 };            // all geometry is in the painting's own pixel units
const FOCUS = { x: 664, y: 384 };           // keep the bear in view when the screen crops the painting
const HOLD = [515, 290, 815, 470];          // the paint holds still around the bear so the cut-out edge stays clean
const MR = { x: 520, y: 296, w: 290, h: 170, k: 4 };   // the area of the bear mask, and its resolution per painting pixel
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const glc = document.getElementById('paint');
let vw = 0, vh = 0, dpr = 1, s = 1, ox = 0, oy = 0;
const gl = glc.getContext('webgl', { antialias: false, alpha: false });
function layout() {
  vw = innerWidth; vh = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
  s = Math.max(vw/IMG.w, vh/IMG.h);
  ox = Math.min(0, Math.max(vw - IMG.w*s, vw/2 - FOCUS.x*s)); oy = Math.min(0, Math.max(vh - IMG.h*s, vh/2 - FOCUS.y*s));
  glc.width = Math.round(vw*dpr); glc.height = Math.round(vh*dpr); gl.viewport(0, 0, glc.width, glc.height);
}

// ---------- shader ----------
const VS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
const FS = `precision highp float;
uniform sampler2D uImg, uMask, uCanvas; uniform vec2 uRes, uOff, uTex; uniform float uS, uT; uniform vec4 uHold, uMR;
vec3 mod289(vec3 x){ return x - floor(x*(1.0/289.0))*289.0; } vec2 mod289(vec2 x){ return x - floor(x*(1.0/289.0))*289.0; }
vec3 permute(vec3 x){ return mod289(((x*34.0) + 1.0)*x); }
float snoise(vec2 v){ const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
 vec2 i = floor(v + dot(v, C.yy)), x0 = v - i + dot(i, C.xx), i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0); vec4 x12 = x0.xyxy + C.xxzz; x12.xy -= i1; i = mod289(i);
 vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0)), m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0); m = m*m; m = m*m;
 vec3 x = 2.0*fract(p*C.www) - 1.0, h = abs(x) - 0.5, ox = floor(x + 0.5), a0 = x - ox; m *= 1.79284291400159 - 0.85373472095314*(a0*a0 + h*h);
 vec3 g; g.x = a0.x*x0.x + h.x*x0.y; g.yz = a0.yz*x12.xz + h.yz*x12.yw; return 130.0*dot(m, g); }
float lum(vec2 uv){ return dot(texture2D(uImg, uv).rgb, vec3(0.299, 0.587, 0.114)); }
float mask(vec2 p){ vec2 u = (p - uMR.xy)/uMR.zw; if (u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) return 0.0; return texture2D(uMask, u).r; }
void main(){
 vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
 vec2 p = (fc - uOff)/uS;                                   // position on the painting
 // slow liquid drift: noise that warps itself, under two painting-pixels
 vec2 q = p/320.0; float t = uT*0.06;
 vec2 w = vec2(snoise(q + vec2(t, -0.7*t)), snoise(q + vec2(5.2 - 0.6*t, 1.3 + t)));
 w += 0.55*vec2(snoise(q*2.3 + w*0.9 + vec2(0.0, 1.4*t)), snoise(q*2.3 + w.yx*0.9 - vec2(1.1*t, 0.0)));
 vec2 d = max(vec2(0.0), max(uHold.xy - p, p - uHold.zw)); float hold = smoothstep(0.0, 50.0, length(d));
 vec2 uv = (p + w*1.8*hold)/vec2(1344.0, 756.0);
 vec3 paint = texture2D(uImg, uv).rgb;
 // the relief catches a slowly travelling light, so the strokes glint as they move
 vec2 e = 1.0/uTex; float l0 = lum(uv), lx = lum(uv + vec2(e.x, 0.0)), ly = lum(uv + vec2(0.0, e.y));
 vec3 N = normalize(vec3((l0 - lx)*9.0, (l0 - ly)*9.0, 1.0)), L = normalize(vec3(cos(uT*0.11)*0.6, -0.5 + sin(uT*0.09)*0.2, 1.0));
 paint *= 1.0 + 0.2*(dot(N, L) - L.z);
 // the cut-out: bare canvas where the paint has been lifted away
 float m = mask(p);
 if (m > 0.0 || p.x > uMR.x - 4.0 && p.y > uMR.y - 4.0 && p.x < uMR.x + uMR.z + 4.0 && p.y < uMR.y + uMR.w + 4.0) {
  vec2 toL = vec2(-0.55, -0.83);                            // the light falls from the upper left
  float sh = 0.0; for (int i = 1; i <= 5; i++) sh = max(sh, (1.0 - mask(p + toL*float(i)*0.75))*(1.0 - float(i)*0.12));
  vec3 canvas = texture2D(uCanvas, p*(1.0/360.0)).rgb;
  canvas *= 1.0 - 0.38*sh;                                  // the paint wall casts a thin shadow into the cut
  float lit = 0.0, dark = 0.0; for (int i = 1; i <= 3; i++) { lit = max(lit, mask(p - toL*float(i)*0.7)); dark = max(dark, mask(p + toL*float(i)*0.7)); }
  paint *= 1.0 + 0.32*lit*(1.0 - m) - 0.28*dark*(1.0 - m); // the cut edge of the paint: lit where it faces the light, shaded where it turns away
  paint = mix(paint, canvas, m);
 }
 gl_FragColor = vec4(paint, 1.0);
}`;
const mk = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
const prog = gl.createProgram(); gl.attachShader(prog, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, mk(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
const ap = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
const U = (n) => gl.getUniformLocation(prog, n);
let loaded = 0, texW = 1920, texH = 1080;
const texture = (unit, src, repeat, onload) => { const t = gl.createTexture(), im = new Image(); im.onload = () => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (repeat) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  if (onload) onload(im); if (++loaded === 2) document.body.classList.add('ready'); }; im.src = src; };
const big = Math.max(screen.width, screen.height)*(devicePixelRatio || 1) > 2200 && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096;
texture(0, big ? 'assets/hero-4k.jpg' : 'assets/hero-2k.jpg', false, (im) => { texW = im.naturalWidth; texH = im.naturalHeight; });
texture(2, 'assets/canvas.jpg', true);
const maskTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, maskTex);
[gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR)); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));

// ---------- the bear, drawn as a white shape into the cut-out mask ----------
const mc = document.createElement('canvas'); mc.width = MR.w*MR.k; mc.height = MR.h*MR.k; const ctx = mc.getContext('2d');
const BODY0 = [[774.38,401.0],[773.75,397.62],[771.88,393.75],[771.88,379.12],[772.38,377.62],[771.88,375.75],[771.88,373.12],[772.38,371.62],[771.88,369.75],[771.88,366.12],[768.5,356.12],[763.25,349.75],[759.5,343.12],[752.75,336.38],[749.12,334.62],[746.75,332.38],[741.12,329.62],[739.75,328.38],[737.25,327.12],[731.25,325.12],[728.62,324.88],[726.75,324.0],[697.12,324.0],[695.25,324.88],[692.62,325.12],[688.25,326.88],[685.12,327.0],[683.25,327.88],[680.62,328.12],[675.75,330.0],[672.12,330.0],[669.75,331.0],[666.12,331.0],[663.25,330.0],[659.62,331.12],[656.25,332.88],[654.12,333.0],[651.75,334.0],[646.12,334.0],[642.62,332.88],[633.75,328.0],[612.12,328.0],[605.75,326.0],[594.62,325.88],[592.25,323.75],[591.5,321.12],[590.12,319.75],[589.0,319.62],[587.38,321.12],[586.62,322.75],[582.75,327.62],[579.12,328.0],[576.75,329.0],[572.12,329.0],[569.75,330.0],[566.62,330.12],[564.12,331.38],[559.75,336.62],[553.25,339.88],[551.62,340.12],[546.12,343.38],[543.0,347.25],[543.38,351.75],[545.12,353.5],[549.62,355.75],[551.75,355.88],[554.12,356.88],[565.25,357.0],[571.62,359.75],[573.25,360.0],[590.62,368.75],[592.25,369.0],[597.62,371.75],[602.75,373.25],[606.62,377.12],[607.88,380.62],[608.0,382.75],[609.0,385.12],[609.0,388.75],[610.0,391.12],[610.0,394.75],[611.88,401.0],[708.0,401.0],[710.25,400.75],[712.12,399.88],[715.62,399.88],[716.88,401.0]];
// the traced back, head and chest; the belly is a soft curve the legs hang from
const BODY = (() => { const o = []; for (let i = 1; i < BODY0.length; i++) { if (BODY0[i][1] >= 400.5 && BODY0[i][0] < 660) { o.push(BODY0[i]); break; } o.push(BODY0[i]); }
  const x0 = o[o.length - 1][0]; for (let i = 1; i <= 14; i++) { const x = x0 + i*(774.4 - x0)/14; o.push([x, 401 + 2.5*Math.sin(Math.PI*(x - x0)/(774.4 - x0))]); } return o; })();
// legs: shoulder or hip, upper and lower length, widths, which way the elbow or knee bends, and when each steps
const LEGS = [
  { hip: [620, 394], L1: 26, L2: 27, w: [30, 22, 19], bend: -1, phase: 0.25 },   // front, near
  { hip: [664, 394], L1: 26, L2: 27, w: [28, 21, 18], bend: -1, phase: 0.75 },   // front, far
  { hip: [732, 392], L1: 27, L2: 28, w: [36, 25, 20], bend: 1, phase: 0.0 },     // hind, near
  { hip: [768, 392], L1: 27, L2: 28, w: [32, 23, 19], bend: 1, phase: 0.5 } ];   // hind, far
const GROUND = 447, STRIDE = 8, LIFT = 5.5, PERIOD = 3.1;   // half the earlier pace: a slow, heavy walk
const ease = (u) => u*u*(3 - 2*u);
function leg(L, t, dy) {
  const H = [L.hip[0], L.hip[1] + dy], ph = ((t/PERIOD + L.phase) % 1 + 1) % 1;
  let fx, fy, tilt = 0;
  if (ph < 0.62) { const u = ph/0.62; fx = H[0] - 2 + STRIDE - 2*STRIDE*u; fy = GROUND; }                    // paw planted while the body passes over it
  else { const u = (ph - 0.62)/0.38; fx = H[0] - 2 - STRIDE + 2*STRIDE*ease(u); fy = GROUND - LIFT*Math.sin(Math.PI*u); tilt = -0.3*Math.sin(Math.PI*u); }   // lifted and swung forward
  const A = [fx, fy - 5.5], dx = A[0] - H[0], dyy = A[1] - H[1], D = Math.hypot(dx, dyy), d = Math.min(D, L.L1 + L.L2 - 0.3), a = (L.L1*L.L1 - L.L2*L.L2 + d*d)/(2*d), hh = Math.sqrt(Math.max(0, L.L1*L.L1 - a*a));
  const ux = dx/D, uy = dyy/D, K = [H[0] + ux*a - uy*hh*L.bend, H[1] + uy*a + ux*hh*L.bend];
  return { H, K, A, w: L.w, tilt };
}
function drawLeg(g) {
  const seg = (P, Q, w0, w1) => { for (let i = 0; i < 6; i++) { const u0 = i/6, u1 = (i + 1)/6; ctx.lineWidth = w0 + (w1 - w0)*(u0 + u1)/2;
    ctx.beginPath(); ctx.moveTo(P[0] + (Q[0] - P[0])*u0, P[1] + (Q[1] - P[1])*u0); ctx.lineTo(P[0] + (Q[0] - P[0])*u1, P[1] + (Q[1] - P[1])*u1); ctx.stroke(); } };
  seg(g.H, g.K, g.w[0], g.w[1]); seg(g.K, g.A, g.w[1], g.w[2]);
  ctx.beginPath(); ctx.ellipse(g.A[0] - 4.5, g.A[1] + 3, 12, 5.5, g.tilt, 0, Math.PI*2); ctx.fill();   // the paw, toes forward
}
function drawMask(t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, mc.width, mc.height);
  ctx.setTransform(MR.k, 0, 0, MR.k, -MR.x*MR.k, -MR.y*MR.k); ctx.fillStyle = ctx.strokeStyle = '#fff'; ctx.lineCap = ctx.lineJoin = 'round';
  const step = Math.sin(t/PERIOD*Math.PI*4), dy = -0.6*Math.abs(Math.sin(t/PERIOD*Math.PI*2)), nod = Math.sin(t/PERIOD*Math.PI*4 + 0.6)*0.018, cx = 625, cy = 360;
  ctx.beginPath(); BODY.forEach(([x, y], i) => { const k = Math.max(0, Math.min(1, (630 - x)/35)), a = nod*k, X = cx + (x - cx)*Math.cos(a) - (y - cy)*Math.sin(a), Y = cx === 0 ? 0 : cy + (x - cx)*Math.sin(a) + (y - cy)*Math.cos(a) + dy;
    i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.closePath(); ctx.fill();
  LEGS.forEach((L) => drawLeg(leg(L, t, dy)));
}

// ---------- run ----------
let t0 = performance.now(), fixedT = null;
const frame = (now) => {
  const t = fixedT !== null ? fixedT : reduce ? 0 : (now - t0)/1000;
  drawMask(t); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, maskTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, mc);
  if (loaded === 2) { gl.uniform2f(U('uRes'), glc.width, glc.height); gl.uniform2f(U('uOff'), ox*dpr, oy*dpr); gl.uniform1f(U('uS'), s*dpr); gl.uniform1f(U('uT'), t);
    gl.uniform2f(U('uTex'), texW, texH); gl.uniform4f(U('uHold'), ...HOLD); gl.uniform4f(U('uMR'), MR.x, MR.y, MR.w, MR.h);
    gl.uniform1i(U('uImg'), 0); gl.uniform1i(U('uMask'), 1); gl.uniform1i(U('uCanvas'), 2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  if (!reduce || fixedT !== null) requestAnimationFrame(frame);
};
addEventListener('resize', () => { layout(); if (reduce) requestAnimationFrame(frame); });
layout(); requestAnimationFrame(frame);
window.__hero = { freeze: (t) => { fixedT = t; } };   // for checking single frames
})();
