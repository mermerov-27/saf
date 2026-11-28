// Parçacık efektleri: altın sekiz köşeli yıldızlar ve konfeti.
const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let canvas, cx, parts = [], raf = 0;

function setup() {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.className = 'fx-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  cx = canvas.getContext('2d');
  const rs = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
    canvas.style.width = innerWidth + 'px'; canvas.style.height = innerHeight + 'px';
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  rs();
  addEventListener('resize', rs);
}

function star8(r) {
  cx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI / 8) * i;
    const rr = i % 2 === 0 ? r : r * 0.62;
    cx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  cx.closePath();
}

function loop() {
  cx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter((p) => p.life > 0);
  for (const p of parts) {
    p.vy += p.g; p.vx *= p.drag; p.vy *= p.drag;
    p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= 1;
    const a = Math.min(1, p.life / 30);
    cx.save();
    cx.globalAlpha = a;
    cx.translate(p.x, p.y);
    cx.rotate(p.rot);
    cx.fillStyle = p.c;
    if (p.shape === 'star') { star8(p.s); cx.fill(); }
    else if (p.shape === 'rect') { cx.scale(1, Math.cos(p.rot * 3)); cx.fillRect(-p.s, -p.s / 2.5, p.s * 2, p.s / 1.25); }
    else { cx.beginPath(); cx.arc(0, 0, p.s / 2, 0, Math.PI * 2); cx.fill(); }
    cx.restore();
  }
  if (parts.length) raf = requestAnimationFrame(loop);
  else { raf = 0; cx.clearRect(0, 0, innerWidth, innerHeight); }
}
function kick() { if (!raf) raf = requestAnimationFrame(loop); }

const GOLD = ['#C9A14A', '#E4C77A', '#F3DFA2', '#B98A2F'];
const ALL = ['#C9A14A', '#E4C77A', '#17805F', '#2FA57E', '#F5EFDF', '#0E4D3C'];

export function burst(x, y, { n = 26, colors = GOLD, power = 7 } = {}) {
  if (reduce()) return;
  setup();
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = power * (0.4 + Math.random() * 0.8);
    parts.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, g: 0.18, drag: 0.95,
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3,
      s: 4 + Math.random() * 6, c: colors[i % colors.length],
      shape: i % 3 === 0 ? 'dot' : 'star', life: 50 + Math.random() * 30,
    });
  }
  kick();
}

export function confetti({ n = 140 } = {}) {
  if (reduce()) return;
  setup();
  for (let i = 0; i < n; i++) {
    parts.push({
      x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.5,
      vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3, g: 0.05, drag: 0.995,
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.2,
      s: 4 + Math.random() * 5, c: ALL[i % ALL.length],
      shape: i % 4 === 0 ? 'star' : 'rect', life: 180 + Math.random() * 80,
    });
  }
  kick();
}

export function floatText(x, y, text, cls = '') {
  const el = document.createElement('div');
  el.className = 'float-xp ' + cls;
  el.textContent = text;
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1300);
}
