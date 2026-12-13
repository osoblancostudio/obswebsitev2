// Oso Blanco v2 hero: a 4K impasto painting whose paint drifts slowly, like liquid,
// and the cursor acts as a brush that drags the paint into a soft new stroke.
(() => {
const IMG = { w: 1344, h: 756 };            // geometry in the painting's own pixel units
const FOCUS = { x: 664, y: 384 };           // keep the bear in view when the screen crops the painting
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cv = document.getElementById('paint');
const gl = cv.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false });
let vw = 0, vh = 0, dpr = 1, s = 1, ox = 0, oy = 0, fw = 0, fh = 0;
const FS_DIV = 3;                           // the brush field runs at a third of the screen size (in CSS pixels)

// ---------- programs ----------
const VS = 'attribute vec2 p; varying vec2 v; void main(){ v = p*0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';
// brush field: each pixel holds how far the paint there has been dragged (in CSS pixels)
const FIELD = `precision highp float; varying vec2 v;
uniform sampler2D uPrev; uniform vec2 uA, uB, uDir, uSize; uniform float uR, uAmt, uDecay, uMax, uByte;
vec2 dec(vec4 c){ return uByte > 0.5 ? (c.rg - 0.5)*2.0*uMax : c.rg; }
vec4 enc(vec2 d){ return uByte > 0.5 ? vec4(d/(2.0*uMax) + 0.5, 0.0, 1.0) : vec4(d, 0.0, 1.0); }
void main(){
 vec2 px = v*uSize;
 vec2 d = dec(texture2D(uPrev, v));
 // let the dragged paint settle back slowly
 float l = length(d), k = uByte > 0.5 ? max(l*uDecay, uMax/180.0) : l*uDecay;
 d = l > 0.0 ? d*max(0.0, l - k)/l : d;
 // the new stroke: a soft-edged band along the cursor's path, with bristle streaks running along it
 if (uAmt > 0.0) {
  vec2 ab = uB - uA; float h = clamp(dot(px - uA, ab)/max(dot(ab, ab), 1e-4), 0.0, 1.0); vec2 q = px - (uA + ab*h);
  float dist = length(q), fall = exp(-dist*dist/(uR*uR)), side = dot(q, vec2(-uDir.y, uDir.x));
  float bristle = 0.72 + 0.28*sin(side*2.1) * sin(side*0.63 + 1.7);
  d += uDir*uAmt*fall*bristle;
 }
 float L = length(d); if (L > uMax) d *= uMax/L;
 gl_FragColor = enc(d);
}`;
const PAINT = `precision highp float; varying vec2 v;
uniform sampler2D uImg, uField, uProt; uniform vec2 uRes, uOff, uTex; uniform float uS, uT, uMax, uByte, uDpr;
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
 vec2 p = (fc - uOff)/uS;                                       // position on the painting
 float keep = 1.0 - texture2D(uProt, clamp(p/vec2(1344.0, 756.0), 0.0, 1.0)).r;   // the bear stays crisp
 // slow liquid drift: noise that folds into itself
 vec2 q = p/300.0; float t = uT*0.055;
 vec2 w = vec2(snoise(q + vec2(t, -0.7*t)), snoise(q + vec2(5.2 - 0.6*t, 1.3 + t)));
 w += 0.6*vec2(snoise(q*2.2 + w*1.1 + vec2(0.0, 1.4*t)), snoise(q*2.2 + w.yx*1.1 - vec2(1.1*t, 0.0)));
 vec2 drift = w*2.4;
 // the brush: sample the paint from behind the stroke, so it reads as paint dragged forward
 vec4 fv = texture2D(uField, vec2(v.x, v.y));
 vec2 brush = uByte > 0.5 ? (fv.rg - 0.5)*2.0*uMax : fv.rg; brush.y = -brush.y;   // CSS pixels, y down
 vec2 off = (drift - brush*uDpr/uS)*keep;
 vec2 uv = (p + off)/vec2(1344.0, 756.0);
 vec3 col = texture2D(uImg, uv).rgb;
 // the relief catches a slowly travelling light; freshly dragged paint catches a little more
 vec2 e = 1.0/uTex; float l0 = lum(uv), lx = lum(uv + vec2(e.x, 0.0)), ly = lum(uv + vec2(0.0, e.y));
 vec3 N = normalize(vec3((l0 - lx)*9.0, (l0 - ly)*9.0, 1.0)), L = normalize(vec3(cos(uT*0.11)*0.6, -0.5 + sin(uT*0.09)*0.2, 1.0));
 float fresh = clamp(length(brush)/uMax, 0.0, 1.0);
 col *= 1.0 + (0.2 + 0.25*fresh)*(dot(N, L) - L.z)*keep;
 gl_FragColor = vec4(col, 1.0);
}`;
const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
const prog = (fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); return p; };
const fieldP = prog(FIELD), paintP = prog(PAINT);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
[fieldP, paintP].forEach((p) => { const a = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0); });
const loc = {}; const U = (p, n) => (loc[n + (p === fieldP ? 'F' : 'P')] ??= gl.getUniformLocation(p, n));

// ---------- textures ----------
let loaded = 0, texW = 1920, texH = 1080;
const image = (unit, src, fmt, onload) => { const t = gl.createTexture(), im = new Image(); im.onload = () => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, fmt, fmt, gl.UNSIGNED_BYTE, im); [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR));
  [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)); if (onload) onload(im); if (++loaded === 2) document.body.classList.add('ready'); }; im.src = src; };
const big = Math.max(screen.width, screen.height)*(devicePixelRatio || 1) > 2200 && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096;
image(0, big ? 'assets/hero-4k.jpg' : 'assets/hero-2k.jpg', gl.RGB, (im) => { texW = im.naturalWidth; texH = im.naturalHeight; });
image(2, 'assets/protect.png', gl.LUMINANCE);

// brush field: half-float where the device can render to it, otherwise 8-bit
const hf = gl.getExtension('OES_texture_half_float'); gl.getExtension('OES_texture_half_float_linear'); gl.getExtension('EXT_color_buffer_half_float');
let ftype = hf ? hf.HALF_FLOAT_OES : gl.UNSIGNED_BYTE, byte = 0; const MAX = 26;
const fields = [0, 1].map(() => ({ t: gl.createTexture(), f: gl.createFramebuffer() }));
function makeFields() {
  fw = Math.max(2, Math.round(vw/FS_DIV)); fh = Math.max(2, Math.round(vh/FS_DIV));
  const alloc = (type) => fields.every((F) => { gl.bindTexture(gl.TEXTURE_2D, F.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fw, fh, 0, gl.RGBA, type, null);
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR)); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, F.t, 0); return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; });
  if (!(ftype !== gl.UNSIGNED_BYTE && alloc(ftype))) { ftype = gl.UNSIGNED_BYTE; byte = 1; alloc(ftype); }
  fields.forEach((F) => { gl.bindFramebuffer(gl.FRAMEBUFFER, F.f); gl.clearColor(byte ? 0.5 : 0, byte ? 0.5 : 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
function layout() {
  vw = innerWidth; vh = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
  s = Math.max(vw/IMG.w, vh/IMG.h);
  ox = Math.min(0, Math.max(vw - IMG.w*s, vw/2 - FOCUS.x*s)); oy = Math.min(0, Math.max(vh - IMG.h*s, vh/2 - FOCUS.y*s));
  cv.width = Math.round(vw*dpr); cv.height = Math.round(vh*dpr); makeFields();
}

// ---------- the cursor as a brush ----------
let last = null, pend = null;
const brushAt = (x, y) => { pend = [x, y]; };
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) brushAt(e.clientX, e.clientY); }, { passive: true });
addEventListener('pointerdown', (e) => { last = [e.clientX, e.clientY]; }, { passive: true });
document.addEventListener('pointerleave', () => { last = null; });

// ---------- run ----------
let cur = 0, t0 = performance.now(), fixedT = null, prevNow = t0;
const frame = (now) => {
  const t = fixedT !== null ? fixedT : reduce ? 0 : (now - t0)/1000, dt = Math.min(0.05, (now - prevNow)/1000) || 0.016; prevNow = now;
  // update the brush field
  let A = [0, 0], B = [0, 0], dir = [0, 0], amt = 0;
  if (pend && !reduce) { if (last) { const dx = pend[0] - last[0], dy = pend[1] - last[1], l = Math.hypot(dx, dy);
      if (l > 0.5) { dir = [dx/l, dy/l]; amt = Math.min(1, l/40)*9; A = [last[0]/FS_DIV, last[1]/FS_DIV]; B = [pend[0]/FS_DIV, pend[1]/FS_DIV]; } }
    last = pend; pend = null; }
  const src = fields[cur], dst = fields[1 - cur];
  gl.useProgram(fieldP); gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, fw, fh);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform1i(U(fieldP, 'uPrev'), 1);
  gl.uniform2f(U(fieldP, 'uA'), A[0], fh - A[1]); gl.uniform2f(U(fieldP, 'uB'), B[0], fh - B[1]); gl.uniform2f(U(fieldP, 'uDir'), dir[0], -dir[1]); gl.uniform2f(U(fieldP, 'uSize'), fw, fh);
  gl.uniform1f(U(fieldP, 'uR'), 70/FS_DIV); gl.uniform1f(U(fieldP, 'uAmt'), amt); gl.uniform1f(U(fieldP, 'uDecay'), 1 - Math.pow(0.35, dt)); gl.uniform1f(U(fieldP, 'uMax'), MAX); gl.uniform1f(U(fieldP, 'uByte'), byte);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); cur = 1 - cur;
  // draw the painting
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height);
  if (loaded === 2) { gl.useProgram(paintP); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dst.t);
    gl.uniform1i(U(paintP, 'uImg'), 0); gl.uniform1i(U(paintP, 'uField'), 1); gl.uniform1i(U(paintP, 'uProt'), 2);
    gl.uniform2f(U(paintP, 'uRes'), cv.width, cv.height); gl.uniform2f(U(paintP, 'uOff'), ox*dpr, oy*dpr); gl.uniform1f(U(paintP, 'uS'), s*dpr); gl.uniform1f(U(paintP, 'uT'), t);
    gl.uniform2f(U(paintP, 'uTex'), texW, texH); gl.uniform1f(U(paintP, 'uMax'), MAX); gl.uniform1f(U(paintP, 'uByte'), byte); gl.uniform1f(U(paintP, 'uDpr'), dpr);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  if (!reduce || fixedT !== null) requestAnimationFrame(frame);
};
addEventListener('resize', () => { layout(); if (reduce) requestAnimationFrame(frame); });
layout(); requestAnimationFrame(frame);
window.__hero = { freeze: (t) => { fixedT = t; }, brush: brushAt };   // for checking frames
})();
