// Oso Blanco motion, shared by every page. One rule: things arrive 20px from the left while fading in, and leave 20px to the right.
(() => {
const root = document.documentElement, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
if (matchMedia('(prefers-reduced-motion: reduce)').matches) { root.classList.remove('mo'); return; }
const STEP = 70;                                          // ms between neighbours

/* pieces arrive as they come into view, in reading order; afterwards every trace of the motion is removed */
const PIECES = ['.topbar', '.list li', '.foot', '.head', '.card', '.row', '.lead > *', '.olab', '.offer > div', '.svc-wrap .mood', '.svc details', '.sure',
  '.tagline', '.statement', '.origin > *', '.approach li', 'main .facts > div', '.contact > *',
  '.intro > div:first-child', '.intro .lede', '.intro .facts > div', '.tri > *', '.duo > div', '.two > *', '.chap > *', '.idea > *', '.three > *', '.credits > *', '.next'].join(',');
const eye = new IntersectionObserver((es) => es.filter((e) => e.isIntersecting).forEach((e, n) => {
  const el = e.target, d = Math.min(n * STEP, 420); eye.unobserve(el); el.style.setProperty('--d', d + 'ms'); el.classList.add('in');
  setTimeout(() => { el.classList.remove('mv', 'in'); el.style.removeProperty('--d'); }, d + 900);
}), { rootMargin: '0px 60px -6% 60px' });
$$(PIECES).forEach((el) => { el.classList.add('mv'); eye.observe(el); });
root.classList.remove('mo');

/* gliding scroll: follows the wheel and settles; touch, keyboard and the scrollbar stay native */
const glide = window.Lenis ? new Lenis({ lerp: 0.09 }) : null;
const slow = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - ((-2 * k + 2) ** 3) / 2);

/* page to page */
let leaving = false;
const outgoing = () => [...document.body.children].filter((el) => !/^(SCRIPT|STYLE)$/.test(el.tagName) && !el.matches('.trail-line,.peek'));
function leave(then) {
  leaving = true; glide?.stop();
  const runs = outgoing().map((el) => { const pinned = /fixed|sticky/.test(getComputedStyle(el).position); return el.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: pinned ? '0 0' : '20px 0' }], { duration: 450, easing: 'cubic-bezier(.45,0,.8,.55)', fill: 'forwards' }).finished; });
  Promise.all(runs).then(then);
}
addEventListener('pageshow', (e) => { if (!e.persisted) return; leaving = false; outgoing().forEach((el) => { el.getAnimations().forEach((a) => a.cancel()); el.animate([{ opacity: 0, translate: '-20px 0' }, { opacity: 1, translate: '0 0' }], { duration: 650, easing: 'cubic-bezier(.22,.61,.36,1)' }); }); glide?.resize(); glide?.start(); });
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]'); if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank') return;
  const to = new URL(a.href); if (to.origin !== location.origin || !/^http/.test(to.protocol)) return;
  if (to.pathname === location.pathname && to.hash) {     // a section on this page
    const t = document.getElementById(to.hash.slice(1)); if (!t || !glide) return; e.preventDefault();
    glide.scrollTo(Math.round(t.getBoundingClientRect().top + scrollY), { duration: 1.4, easing: slow, force: true }); history.replaceState(null, '', to.hash === '#top' ? location.pathname : to.hash); return;
  }
  e.preventDefault(); if (leaving) return;
  // "Works" on a project goes back to the exact place on the page you came from
  const from = document.referrer && new URL(document.referrer), home = (p) => p.replace(/index\.html$/, '');
  const back = to.hash === '#works' && from && from.origin === to.origin && home(from.pathname) === home(to.pathname) && history.length > 1;
  leave(() => { if (back) history.back(); else location.href = a.href; });
});

/* cursor: a hairline trails the normal pointer and settles under whatever can be clicked. It never crosses a picture. */
const line = document.createElement('div'); line.className = 'trail-line'; line.setAttribute('aria-hidden', 'true'); document.body.append(line);
let mx = -99, my = -99, hot = null, shown = false; const box = { x: 0, y: 0, w: 26 };
const PICTURE = '.art, .img, .media, .origin img, video, canvas', WORDS = '.t, .big, .cap > span:first-child, span:nth-child(2)';
function words(link) { if (link.matches('.pill a, .home, .logo, .sound')) return null; const w = link.matches('summary') ? $('.q', link) : link.matches('.card, .row, .next, .list a') ? $(WORDS, link) : link; if (!w) return null; const r = document.createRange(); r.selectNodeContents(w); const q = r.getBoundingClientRect(); return q.width ? q : null; }
function look(el) {
  const link = el?.closest?.('a[href], summary, button') || null, pic = !!el?.closest?.(PICTURE), next = link && words(link) ? link : null;
  const show = !!el && (next ? true : !pic && !el.closest('.pill, .bar'));
  if (next && next !== hot && (pic || !shown)) { const q = words(next); box.x = q.left; box.y = q.bottom + 1; box.w = 0; }   // from a picture the line simply draws itself under the name
  else if (show && !shown) { box.x = mx; box.y = my + 26; box.w = 0; }
  hot = next; shown = show; line.style.opacity = show ? 1 : 0;
}
if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
  addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; mx = e.clientX; my = e.clientY; look(e.target); });
  addEventListener('scroll', () => { if (mx >= 0) look(document.elementFromPoint(mx, my)); }, { passive: true });
  root.addEventListener('pointerleave', () => look(null));
}
const frame = (n) => {
  glide?.raf(n);
  if (shown) { const q = hot?.isConnected && words(hot), t = q ? { x: q.left, y: q.bottom + 1, w: q.width } : { x: mx - 13, y: my + 26, w: 26 }; for (const k in box) box[k] += (t[k] - box[k]) * 0.13; line.style.transform = `translate(${box.x.toFixed(2)}px,${box.y.toFixed(2)}px)`; line.style.width = box.w.toFixed(2) + 'px'; }
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
})();
