// Little interactive effects: hearts, confetti, tilt, count-up, sliding tab pill.
const FX = (() => {
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = () => matchMedia('(hover: hover) and (pointer: fine)').matches;

  let layer;
  function getLayer() {
    if (!layer) { layer = document.createElement('div'); layer.className = 'fx-layer'; document.body.append(layer); }
    return layer;
  }

  // Floating hearts rising from a point
  function hearts(x, y, n = 8, chars = ['💗', '💕', '💖', '❤️', '💘']) {
    if (reduced()) return;
    for (let k = 0; k < n; k++) {
      const h = document.createElement('span');
      h.className = 'fx-heart';
      h.textContent = chars[k % chars.length];
      const dx = (Math.random() - 0.5) * 160, dy = -(90 + Math.random() * 140), rot = (Math.random() - 0.5) * 60;
      h.style.cssText = `left:${x}px;top:${y}px;--dx:${dx}px;--dy:${dy}px;--rot:${rot}deg;--s:${0.7 + Math.random() * 0.8};animation-delay:${k * 35}ms`;
      getLayer().append(h);
      setTimeout(() => h.remove(), 1500 + k * 35);
    }
  }

  // Burst of small hearts around a point (for favouriting)
  function burst(x, y) {
    if (reduced()) return;
    for (let k = 0; k < 10; k++) {
      const p = document.createElement('span');
      p.className = 'fx-burst';
      p.textContent = '♥';
      const a = (k / 10) * Math.PI * 2, r = 34 + Math.random() * 18;
      p.style.cssText = `left:${x}px;top:${y}px;--dx:${Math.cos(a) * r}px;--dy:${Math.sin(a) * r}px`;
      getLayer().append(p);
      setTimeout(() => p.remove(), 700);
    }
  }

  // Confetti shower (for "we did it")
  function confetti(x = innerWidth / 2, y = innerHeight / 3) {
    if (reduced()) return;
    const colors = ['#d6546f', '#f6a5b5', '#f9d48a', '#6e9a7f', '#9ad0ec', '#c3a6f0'];
    for (let k = 0; k < 70; k++) {
      const c = document.createElement('span');
      c.className = 'fx-confetti';
      const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 260;
      c.style.cssText = `left:${x}px;top:${y}px;background:${colors[k % colors.length]};` +
        `--dx:${Math.cos(a) * v}px;--dy:${Math.sin(a) * v - 120}px;--fall:${260 + Math.random() * 260}px;` +
        `--rot:${Math.random() * 720 - 360}deg;width:${6 + Math.random() * 6}px;height:${8 + Math.random() * 8}px;` +
        `border-radius:${Math.random() > .6 ? '50%' : '2px'}`;
      getLayer().append(c);
      setTimeout(() => c.remove(), 1700);
    }
  }

  // Animate a number counting up inside an element
  function countUp(node, to, { dur = 1100, format = n => n.toLocaleString() } = {}) {
    const from = Number(node.dataset.val || 0);
    node.dataset.val = to;
    if (reduced() || from === to) { node.textContent = format(to); return; }
    const t0 = performance.now();
    const step = t => {
      const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      node.textContent = format(Math.round(from + (to - from) * e));
      if (p < 1 && node.dataset.val == to) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // 3D tilt + glare on cards marked .tilt (desktop only)
  function initTilt() {
    let cur = null;
    document.addEventListener('pointermove', e => {
      if (!fine() || reduced()) return;
      const card = e.target.closest?.('.tilt');
      if (cur && cur !== card) reset(cur);
      cur = card;
      if (!card) return;
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `perspective(800px) rotateX(${(-py * 12).toFixed(2)}deg) rotateY(${(px * 15).toFixed(2)}deg) translateY(-6px) scale(1.02)`;
      card.style.setProperty('--gx', `${(px + 0.5) * 100}%`);
      card.style.setProperty('--gy', `${(py + 0.5) * 100}%`);
      card.classList.add('tilting');
    });
    document.addEventListener('pointerout', e => {
      if (cur && !cur.contains(e.relatedTarget)) { reset(cur); cur = null; }
    });
    function reset(c) { c.style.transform = ''; c.classList.remove('tilting'); }
  }

  // Sliding highlight behind the active tab
  function movePill(nav) {
    const pill = nav.querySelector('.tab-pill'), act = nav.querySelector('.tab.active');
    if (!pill || !act) return;
    pill.style.width = act.offsetWidth + 'px';
    pill.style.height = act.offsetHeight + 'px';
    pill.style.transform = `translate(${act.offsetLeft}px, ${act.offsetTop}px)`;
  }

  // Press "pop" on any element
  function pop(node) {
    node.classList.remove('fx-pop'); void node.offsetWidth; node.classList.add('fx-pop');
  }

  return { hearts, burst, confetti, countUp, initTilt, movePill, pop, reduced };
})();
