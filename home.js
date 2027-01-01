// Oso Blanco v2 home: works grid/list, service filter, local clock and the floating nav.
(() => {
// Placeholder projects until real work is added: swap in { img: 'assets/work/....jpg' } for each.
const TONES = { navy: ['#1b2740', '#2b3a57', 1], cream: ['#f2f2f2', '#e4e4e4', 0], stone: ['#cfd0d1', '#babcbe', 0], sage: ['#a8b0b6', '#939ca3', 0], clay: ['#7d8794', '#6a7480', 1], ink: ['#24262a', '#33363b', 1] };
// Real projects only. Add a line per new project: [name, filter key, service label, tone, image, page].
const WORKS = [
  ['Mika', 'brand', 'Branding', 'sage', 'work/mika/water.jpg', 'work/mika.html'],
  ['Treasure Jewellery', 'content', 'Images & Film', 'navy', 'work/treasure/necklace.jpg', 'work/treasure-a.html'],
];
const fill = (tone) => { const [a, b] = TONES[tone]; return `radial-gradient(120% 90% at 30% 25%, ${a}, ${b})`; };
const grid = document.getElementById('grid'), rows = document.getElementById('rows'), peek = document.getElementById('peek');
WORKS.forEach(([name, key, label, tone, img, href], i) => {
  const n = String(i + 1).padStart(2, '0');
  grid.insertAdjacentHTML('beforeend', `<a class="card${TONES[tone][2] ? ' dark' : ''}" href="${href || '#'}" data-k="${key}"><div class="img"><i style="background:${img ? `center/cover url(${img})` : fill(tone)}"></i>${img ? '' : `<span class="ph meta">Image ${n}</span>`}</div><div class="cap meta"><span>${name}</span><span class="muted">${label}</span></div></a>`);
  rows.insertAdjacentHTML('beforeend', `<a class="row" href="${href || '#'}" data-k="${key}" data-tone="${tone}"${img ? ` data-img="${img}"` : ''}><span class="n meta dim">${n}</span><span class="t">${name}</span><span class="s meta muted">${label}</span><span class="meta muted">${img ? name : 'Oso Blanco Studio'}</span><span class="y meta muted">2026</span></a>`);
});
// a quiet slot after the real work, until more projects are added
grid.insertAdjacentHTML('beforeend', '<div class="card soon" aria-hidden="true"><div class="img"><span class="meta muted">More work soon</span></div></div>');
rows.insertAdjacentHTML('beforeend', '<div class="row soon"><span class="n meta dim">—</span><span class="t dim">More work soon</span></div>');
// view toggle
const view = document.getElementById('workview');
document.querySelectorAll('.toggle button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.toggle button').forEach((x) => x.setAttribute('aria-pressed', x === b));
  view.classList.toggle('view-list', b.dataset.view === 'list');
}));
// filter by service
document.querySelectorAll('.filters [data-f]').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.filters [data-f]').forEach((x) => x.setAttribute('aria-pressed', x === b));
  let shown = 0;
  document.querySelectorAll('[data-k]').forEach((el) => { const hide = b.dataset.f !== 'all' && el.dataset.k !== b.dataset.f; el.classList.toggle('hide', hide); if (!hide && el.classList.contains('card')) shown++; });
  document.getElementById('wcount').textContent = shown;
}));
// list view: a small preview follows the cursor
rows.addEventListener('pointermove', (e) => { const r = e.target.closest('.row'); if (!r) return; peek.style.background = r.dataset.img ? `center/cover url(${r.dataset.img})` : fill(r.dataset.tone); peek.style.left = e.clientX + 'px'; peek.style.top = e.clientY + 'px'; peek.classList.add('on'); });
rows.addEventListener('pointerleave', () => peek.classList.remove('on'));
// local time in Hong Kong
const clock = document.getElementById('clock');
const tick = () => { clock.textContent = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Hong_Kong', hour: '2-digit', minute: '2-digit' }).format(new Date()) + ' HKT'; };
tick(); setInterval(tick, 20000);
// the pill nav slides in once the landing has scrolled away, and marks the section in view
const pill = document.querySelector('.pill'), links = [...pill.querySelectorAll('a.l')];
new IntersectionObserver(([en]) => pill.classList.toggle('on', !en.isIntersecting), { threshold: 0.08 }).observe(document.getElementById('top'));
const secs = links.map((a) => document.querySelector(a.getAttribute('href')));
const io = new IntersectionObserver((ens) => ens.forEach((en) => { if (en.isIntersecting) links.forEach((a) => a.classList.toggle('cur', a.getAttribute('href') === '#' + en.target.id)); }), { rootMargin: '-45% 0px -50% 0px' });
secs.forEach((s) => s && io.observe(s));
})();
