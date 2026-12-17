// EaseSpend pages: scroll reveals, hero parallax + tilt, sticky header state, reading progress.
// All motion is skipped when the visitor prefers reduced motion; CSS shows content regardless.
declare global { interface Window { __esReady?: boolean } }
window.__esReady = true;

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;

// Reveal on scroll
const targets = document.querySelectorAll<HTMLElement>('[data-reveal]');
if ('IntersectionObserver' in window && !reduce) {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    }
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.12 });
  targets.forEach((t) => io.observe(t));
} else {
  targets.forEach((t) => t.classList.add('is-in'));
}

// Header state, reading progress, hero parallax: one rAF-throttled scroll handler
const header = document.querySelector<HTMLElement>('.es-top');
const progress = document.querySelector<HTMLElement>('.es-progress');
const hero = document.querySelector<HTMLElement>('.es-hero');
const layers = [...document.querySelectorAll<HTMLElement>('[data-parallax]')];
const tiltBox = document.querySelector<HTMLElement>('[data-tilt]');
let tiltX = 0, tiltY = 0, ticking = false;

function frame() {
  ticking = false;
  const y = window.scrollY;
  header?.classList.toggle('is-scrolled', y > 24);
  if (progress) {
    const max = root.scrollHeight - window.innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
  }
  if (!reduce && hero && y < hero.offsetTop + hero.offsetHeight) {
    for (const l of layers) {
      const k = parseFloat(l.dataset['parallax'] || '0');
      const depth = l.classList.contains('es-layer-phone') ? 1 : 0.5;
      l.style.transform =
        `translate3d(${(tiltX * 10 * depth).toFixed(2)}px, ${(y * k + tiltY * 8 * depth).toFixed(2)}px, 0) ` +
        `rotateY(${(tiltX * 6 * depth).toFixed(2)}deg) rotateX(${(-tiltY * 6 * depth).toFixed(2)}deg)`;
    }
  }
}
const request = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
window.addEventListener('scroll', request, { passive: true });
window.addEventListener('resize', request);
frame();

// Gentle 3D tilt of the hero phone following a fine pointer
if (!reduce && tiltBox && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
  hero?.addEventListener('pointermove', (e) => {
    const r = tiltBox.getBoundingClientRect();
    tiltX = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 1.2)));
    tiltY = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height / 1.2)));
    request();
  });
  hero?.addEventListener('pointerleave', () => { tiltX = 0; tiltY = 0; request(); });
}

export {};
