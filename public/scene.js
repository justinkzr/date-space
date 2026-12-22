// The little world on the Home page: a road with our albums, the two of us, a house and clickable places.
const Scene = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const W = 1200, H = 600;
  const svgEl = (tag, attrs = {}, ...kids) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
    for (const c of kids) if (c != null) n.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return n;
  };

  // ---------- the road, as sampled points (no DOM geometry needed) ----------
  const cubic = (p0, c1, c2, p1, steps, out) => {
    for (let i = out.length ? 1 : 0; i <= steps; i++) {
      const t = i / steps, u = 1 - t;
      out.push([
        u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p1[0],
        u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p1[1]]);
    }
  };
  const ROAD = [];
  cubic([-40, 560], [150, 540], [250, 470], [420, 480], 50, ROAD);
  cubic([420, 480], [590, 490], [700, 540], [820, 500], 50, ROAD);
  cubic([820, 500], [940, 460], [980, 432], [1100, 440], 50, ROAD);
  ROAD.push([1240, 440]);
  const CUM = [0];
  for (let i = 1; i < ROAD.length; i++) CUM.push(CUM[i - 1] + Math.hypot(ROAD[i][0] - ROAD[i - 1][0], ROAD[i][1] - ROAD[i - 1][1]));
  const LEN = CUM[CUM.length - 1];
  function pointAt(len) {
    len = Math.max(0, Math.min(LEN, len));
    let i = 1; while (i < CUM.length - 1 && CUM[i] < len) i++;
    const t = (len - CUM[i - 1]) / (CUM[i] - CUM[i - 1] || 1);
    return [ROAD[i - 1][0] + (ROAD[i][0] - ROAD[i - 1][0]) * t, ROAD[i - 1][1] + (ROAD[i][1] - ROAD[i - 1][1]) * t];
  }
  function lenAtX(x) {
    let best = 0, bd = Infinity;
    for (let i = 0; i < ROAD.length; i++) { const d = Math.abs(ROAD[i][0] - x); if (d < bd) { bd = d; best = i; } }
    return CUM[best];
  }
  const roadY = x => pointAt(lenAtX(x))[1];
  const roadD = 'M' + ROAD.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L');

  // ---------- time of day ----------
  function timeOfDay(d = new Date()) {
    const h = d.getHours() + d.getMinutes() / 60;
    return h < 5.5 ? 'night' : h < 9 ? 'morning' : h < 17 ? 'day' : h < 19.5 ? 'evening' : 'night';
  }

  // Soft "clay" look: highlight on the top-left rim, shade on the bottom-right rim, and a drop shadow.
  function clayFilter(id, dim, night) {
    const src = dim < 1
      ? `<feComponentTransfer in="SourceGraphic" result="src"><feFuncR type="linear" slope="${dim}"/><feFuncG type="linear" slope="${dim}"/><feFuncB type="linear" slope="${dim}"/></feComponentTransfer>`
      : '<feOffset in="SourceGraphic" result="src"/>';
    return `<filter id="${id}" x="-30%" y="-30%" width="160%" height="170%" color-interpolation-filters="sRGB">
      ${src}
      <feGaussianBlur in="SourceAlpha" stdDeviation="2.2" result="b"/>
      <feOffset in="b" dx="-2" dy="-2.6" result="o1"/><feComposite in="SourceAlpha" in2="o1" operator="out" result="rimS"/>
      <feFlood flood-color="#2c1420" flood-opacity="${night ? .38 : .24}"/><feComposite in2="rimS" operator="in" result="inS"/>
      <feOffset in="b" dx="1.6" dy="2" result="o2"/><feComposite in="SourceAlpha" in2="o2" operator="out" result="rimH"/>
      <feFlood flood-color="#fff" flood-opacity="${night ? .14 : .42}"/><feComposite in2="rimH" operator="in" result="inH"/>
      <feGaussianBlur in="SourceAlpha" stdDeviation="3.2" result="b2"/><feOffset in="b2" dx="2.5" dy="5" result="o3"/>
      <feFlood flood-color="#2c1420" flood-opacity="${night ? .3 : .18}"/><feComposite in2="o3" operator="in" result="drop"/>
      <feMerge><feMergeNode in="drop"/><feMergeNode in="src"/><feMergeNode in="inS"/><feMergeNode in="inH"/></feMerge>
    </filter>`;
  }
  const layer = name => root.querySelector('.L-' + name);
  function groundShadow(g, rx, cy = 0, op = .14) {
    g.insertBefore(svgEl('ellipse', { cx: 0, cy, rx, ry: rx * .2, fill: '#1d1418', opacity: op, class: 'gshadow' }), g.firstChild);
    return g;
  }

  // ---------- static art ----------
  function art(tod) {
    const night = tod === 'night';
    const stars = night ? Array.from({ length: 110 }, (_, i) => {
      const x = (i * 263) % W, y = ((i * 97) % 1040) - 720, r = (i % 3) * 0.5 + 0.8;
      return `<circle class="star" cx="${x}" cy="${y}" r="${r}" style="animation-delay:${(i % 7) * 0.45}s"/>`;
    }).join('') : '';
    const flowers = Array.from({ length: 26 }, (_, i) => {
      const x = 20 + ((i * 149) % 1160), base = roadY(x), y = base + 40 + ((i * 37) % 50);
      if (y > 592) return '';
      const c = ['#f6a5b5', '#fff', '#f9d48a', '#c3a6f0'][i % 4];
      return `<g transform="translate(${x} ${y})"><g class="flower" style="animation-delay:${(i % 5) * -0.7}s"><line y2="8" stroke="#5f8f5f" stroke-width="1.5"/><circle r="3.6" fill="${c}"/><circle r="1.4" fill="#f2b64a"/></g></g>`;
    }).join('');
    return `
<defs>
  <linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" class="sky1"/><stop offset="1" class="sky2"/>
  </linearGradient>
  <radialGradient id="glowG"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".9"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>
  <clipPath id="pinClip"><rect x="-17" y="-17" width="34" height="34" rx="2"/></clipPath>
  ${clayFilter('clay', 1, night)}
  ${clayFilter('clayDim', night ? .72 : tod === 'evening' ? .92 : 1, night)}
  <filter id="puff" x="-20%" y="-30%" width="140%" height="160%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="4" result="b"/><feOffset in="b" dy="-5" result="o"/>
    <feComposite in="SourceAlpha" in2="o" operator="out" result="rim"/>
    <feFlood flood-color="${night ? '#000' : '#b9a9c9'}" flood-opacity=".35"/><feComposite in2="rim" operator="in" result="sh"/>
    <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="sh"/></feMerge>
  </filter>
  <linearGradient id="hillShade" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity="${night ? .04 : .16}"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/>
    <stop offset="1" stop-color="#14261a" stop-opacity="${night ? .3 : .2}"/>
  </linearGradient>
  <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${night ? '#1b2456' : '#fff'}" stop-opacity="0"/>
    <stop offset=".7" stop-color="${night ? '#1b2456' : '#fff'}" stop-opacity="${night ? .35 : .28}"/>
    <stop offset="1" stop-color="${night ? '#1b2456' : '#fff'}" stop-opacity="0"/>
  </linearGradient>
</defs>
<g class="L L-sky" data-d=".25">
<g class="stars">${stars}</g>
${night
    ? `<g class="moon" transform="translate(1080 90)"><mask id="moonM"><circle r="34" fill="#fff"/><circle cx="14" cy="-8" r="30" fill="#000"/></mask><circle r="44" fill="#fdf3d6" opacity=".12"/><g mask="url(#moonM)"><circle r="34" fill="#fdf3d6"/><circle cx="-14" cy="10" r="4" fill="#efe2bb"/></g></g>`
    : `<g transform="translate(1080 ${tod === 'day' ? 80 : 150})"><g class="sun"><circle r="60" fill="#fff3c4" opacity=".45"/><circle r="38" fill="${tod === 'day' ? '#ffd86b' : '#ffb27a'}"/></g></g>`}
<g class="clouds">
  ${[[0, 70, 1, 0], [1, 150, .7, -40], [2, 40, .85, -80], [3, -120, .9, -20], [4, -280, .75, -60], [5, -450, 1, -100]].map(([k, y, s, d]) =>
    `<g class="cloud" style="animation-duration:${70 + k * 25}s;animation-delay:${d}s"><g transform="translate(0 ${y}) scale(${s})"><ellipse cx="0" cy="0" rx="46" ry="18"/><ellipse cx="-26" cy="4" rx="26" ry="14"/><ellipse cx="28" cy="2" rx="30" ry="15"/><ellipse cx="4" cy="-12" rx="26" ry="16"/></g></g>`).join('')}
</g>
</g>
<g class="L L-far" data-d=".5">
<path class="hill far" d="M-120 352 L0 340 Q 180 250 400 320 T 820 290 T 1200 300 L1320 306 V720 H-120Z"/>
<path d="M-120 352 L0 340 Q 180 250 400 320 T 820 290 T 1200 300 L1320 306 V720 H-120Z" fill="url(#hillShade)"/>
<path d="M-120 352 L0 340 Q 180 250 400 320 T 820 290 T 1200 300 L1320 306" class="rim"/>
</g>
<rect x="-150" y="250" width="1500" height="200" fill="url(#haze)" class="haze"/>
<g class="L L-near" data-d=".75">
<path class="hill near" d="M-120 432 L0 420 Q 260 350 560 410 T 1200 380 L1320 386 V720 H-120Z"/>
<path d="M-120 432 L0 420 Q 260 350 560 410 T 1200 380 L1320 386 V720 H-120Z" fill="url(#hillShade)"/>
<path d="M-120 432 L0 420 Q 260 350 560 410 T 1200 380 L1320 386" class="rim"/>
${flowers}
</g>
<g class="L L-front" data-d="1">
<path d="${roadD}" class="road-shadow" transform="translate(0 6)"/>
<path d="${roadD}" class="road-edge"/>
<path d="${roadD}" class="road"/>
<path d="${roadD}" class="road-line"/>
</g>
`;
  }

  // ---------- landmarks ----------
  function label(text, y) {
    const w = text.length * 7.4 + 22;
    return svgEl('g', { class: 'sign', transform: `translate(0 ${y})` },
      svgEl('rect', { x: -w / 2, y: -12, width: w, height: 24, rx: 12 }),
      svgEl('text', { y: 4.5, 'text-anchor': 'middle' }, text));
  }
  function landmark(cls, x, y, inner, signText, signY, act) {
    const g = svgEl('g', { class: `lm ${cls}`, transform: `translate(${x} ${y})`, tabindex: 0, role: 'button', 'aria-label': signText, 'data-act': act, 'data-x': x });
    const body = svgEl('g', { class: 'lm-body' }); body.innerHTML = inner; g.append(body);
    if (signText) g.append(label(signText, signY));
    return g;
  }

  const HOUSE = `
    <rect x="-8" y="-2" width="16" height="6" rx="3" fill="#000" opacity=".08"/>
    <rect x="58" y="-150" width="18" height="40" fill="#b9806a"/>
    <g class="smoke"><circle cx="67" cy="-160" r="7"/><circle cx="72" cy="-176" r="9"/><circle cx="64" cy="-196" r="11"/></g>
    <rect x="-70" y="-100" width="140" height="100" rx="6" class="house-wall"/>
    <path d="M-86 -96 L0 -168 L86 -96 Z" fill="#d6546f" stroke="#b73f5a" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="0" cy="-124" r="13" class="win"/><path d="M0 -118 l-6 -6 a3.5 3.5 0 0 1 6 -4 a3.5 3.5 0 0 1 6 4z" fill="#d6546f"/>
    <rect x="-56" y="-78" width="32" height="30" rx="4" class="win"/><rect x="24" y="-78" width="32" height="30" rx="4" class="win"/>
    <path d="M-40 -78 V-48 M-56 -63 H-24 M40 -78 V-48 M24 -63 H56" stroke="#fff" stroke-width="3"/>
    <rect x="-15" y="-46" width="30" height="46" rx="15" fill="#8a5c3c"/><circle cx="8" cy="-22" r="2.5" fill="#f2c14e"/>
    <circle cx="-26" cy="-36" r="9" class="porch"/>`;
  const MAILBOX = `
    <rect x="-3" y="-34" width="6" height="34" fill="#8a5c3c"/>
    <path d="M-20 -34 V-54 a20 16 0 0 1 40 0 V-34 Z" fill="#6e9a7f"/>
    <rect x="-20" y="-40" width="40" height="6" fill="#5a826a"/>
    <g class="flag"><rect x="18" y="-62" width="3" height="24" fill="#6b6b6b"/><rect x="21" y="-62" width="14" height="9" fill="#d6546f"/></g>
    <g class="letter"><rect x="-13" y="-62" width="20" height="14" rx="2" fill="#fff" stroke="#e0cfc2"/><path d="M-13 -62 l10 8 l10 -8" fill="none" stroke="#e0cfc2"/></g>`;
  const CLOCK = `
    <rect x="-22" y="-92" width="44" height="92" fill="#f3e6d6" stroke="#d8c3ad" stroke-width="2"/>
    <path d="M-30 -90 L0 -126 L30 -90 Z" fill="#7d6bb8"/>
    <circle cy="-62" r="15" fill="#fff" stroke="#7d6bb8" stroke-width="3"/>
    <line class="hand-h" x1="0" y1="-62" x2="0" y2="-70" stroke="#2c2226" stroke-width="2.6" stroke-linecap="round"/>
    <line class="hand-m" x1="0" y1="-62" x2="0" y2="-74" stroke="#2c2226" stroke-width="1.8" stroke-linecap="round"/>
    <rect x="-8" y="-26" width="16" height="26" rx="8" fill="#b9806a"/>`;
  const TREE = `
    <rect x="-7" y="-70" width="14" height="70" rx="4" fill="#8a5c3c"/>
    <g class="canopy"><circle cx="0" cy="-96" r="40" fill="#7fb47a"/><circle cx="-28" cy="-80" r="26" fill="#8cc286"/><circle cx="30" cy="-82" r="28" fill="#74a96f"/>
      <circle cx="-14" cy="-104" r="5" fill="#f6a5b5"/><circle cx="18" cy="-94" r="5" fill="#f6a5b5"/><circle cx="-2" cy="-78" r="5" fill="#f6a5b5"/></g>
    <g class="swing">
      <line x1="22" y1="-70" x2="22" y2="-22" stroke="#6b5444" stroke-width="1.5"/><line x1="48" y1="-70" x2="48" y2="-22" stroke="#6b5444" stroke-width="1.5"/>
      <g class="pet nailong" data-pet="nailong">
        <rect x="16" y="-62" width="38" height="44" fill="transparent"/>
        <path d="M45 -27 q7 -2 8 -8 q-5 1 -8 3z" fill="#f2c531"/>
        <path d="M24.5 -24 Q22.6 -36 24.2 -45 C 23 -62.5 47 -62.5 45.8 -45 Q47.6 -36 45.5 -24 Z" fill="#f7cf3d" stroke="#e2b42a" stroke-width=".8"/>
        <ellipse cx="34" cy="-32" rx="6.2" ry="6.8" fill="#fbf0d2"/>
        <circle cx="30.5" cy="-50" r="2.6" fill="#fff"/><circle cx="30.5" cy="-50" r="2.1" fill="#1e1a1d"/><circle cx="30.6" cy="-50" r="1.3" fill="#141414"/><circle cx="30" cy="-50.8" r=".5" fill="#fff"/>
        <circle cx="40" cy="-50" r="2.6" fill="#fff"/><circle cx="40" cy="-50" r="2.1" fill="#1e1a1d"/><circle cx="40.1" cy="-50" r="1.3" fill="#141414"/><circle cx="39.5" cy="-50.8" r=".5" fill="#fff"/>
        <path d="M32.2 -45.6 Q35.2 -45 38.2 -45.6 Q37.6 -42 35.2 -41.8 Q32.8 -42 32.2 -45.6Z" fill="#d6505f"/>
        <path d="M33.2 -43.2 q2 1 4 0" stroke="#f3a3ad" stroke-width=".9" fill="none"/>
        <ellipse cx="24" cy="-38" rx="2.6" ry="4" fill="#f7cf3d" transform="rotate(-25 24 -38)"/>
        <ellipse cx="46" cy="-38" rx="2.6" ry="4" fill="#f7cf3d" transform="rotate(25 46 -38)"/>
        <g class="kick"><ellipse cx="30" cy="-21" rx="3.4" ry="2.4" fill="#f2c531"/><ellipse cx="40" cy="-21" rx="3.4" ry="2.4" fill="#f2c531"/>
          <path d="M27.5 -20 l1 1.4 M29.8 -19.4 l.3 1.6 M37.5 -20 l1 1.4 M39.8 -19.4 l.3 1.6" stroke="#8a5a3c" stroke-width=".7"/></g>
      </g>
      <rect x="18" y="-23" width="34" height="5" rx="2" fill="#b9806a"/>
    </g>
    <g class="pet pup" data-pet="pup" transform="translate(9 0)">
      <rect x="52" y="-34" width="34" height="36" fill="transparent"/>
      <g class="pup-hop">
        <path class="pup-tail" d="M79 -12 q8 -6 6 -15 q-3 5 -8 9z" fill="#b8742f"/>
        <ellipse cx="71" cy="-9" rx="11" ry="8" fill="#fbf8f3" stroke="#e8ddd2" stroke-width=".8"/>
        <path d="M70 -16 q6 -3 10 2 q-4 4 -10 2z" fill="#b8742f" opacity=".9"/>
        <rect x="62" y="-5" width="4.5" height="7" rx="2.2" fill="#fbf8f3" stroke="#e8ddd2" stroke-width=".6"/>
        <rect x="67.5" y="-5" width="4.5" height="7" rx="2.2" fill="#fbf8f3" stroke="#e8ddd2" stroke-width=".6"/>
        <rect x="74" y="-5" width="4.5" height="7" rx="2.2" fill="#f4efe8" stroke="#e8ddd2" stroke-width=".6"/>
        <g class="pup-head">
          <circle cx="60" cy="-20" r="9.5" fill="#fbf8f3" stroke="#e8ddd2" stroke-width=".8"/>
          <path d="M53 -27 Q57 -30.5 60 -29.5 L60 -23 Q56 -20 52.5 -21 Z" fill="#b8742f"/>
          <path d="M67 -27 Q63 -30.5 60 -29.5 L60 -23 Q64 -20 67.5 -21 Z" fill="#a9662a"/>
          <path d="M58.6 -29.6 Q60 -24 61.4 -29.6Z" fill="#fbf8f3"/>
          <g class="pup-ears"><ellipse cx="51.5" cy="-18.5" rx="3.6" ry="7.2" fill="#a9662a" transform="rotate(14 51.5 -18.5)"/>
            <ellipse cx="68.5" cy="-18.5" rx="3.6" ry="7.2" fill="#a9662a" transform="rotate(-14 68.5 -18.5)"/></g>
          <circle cx="56.6" cy="-21" r="1.5" fill="#1c1410"/><circle cx="63.4" cy="-21" r="1.5" fill="#1c1410"/>
          <circle cx="57" cy="-21.5" r=".45" fill="#fff"/><circle cx="63.8" cy="-21.5" r=".45" fill="#fff"/>
          <ellipse cx="60" cy="-16.3" rx="2.4" ry="1.8" fill="#141414"/>
          <path d="M58 -13.6 q2 1.4 4 0" stroke="#7a5a4a" stroke-width=".8" fill="none" stroke-linecap="round"/>
        </g>
      </g>
    </g>`;
  const LAMP = `
    <rect x="-2.5" y="-74" width="5" height="74" fill="#5b5560"/><path d="M-10 -74 h20 l-4 -12 h-12z" fill="#5b5560"/>
    <circle cy="-70" r="6" class="bulb"/><circle cy="-66" r="46" fill="url(#glowG)" class="lamp-glow"/>`;
  const BALLOON = `
    <path d="M0 -60 C -34 -60 -38 -22 -10 0 H10 C 38 -22 34 -60 0 -60Z" fill="#f6a5b5"/>
    <path d="M0 -60 C -12 -60 -14 -22 -4 0 H4 C 14 -22 12 -60 0 -60Z" fill="#fbd48a"/>
    <line x1="-8" y1="0" x2="-6" y2="14" stroke="#8a5c3c"/><line x1="8" y1="0" x2="6" y2="14" stroke="#8a5c3c"/>
    <rect x="-9" y="14" width="18" height="13" rx="3" fill="#b9806a"/>`;

  // ---------- avatars ----------
  const SKIN = '#f4d3b9';
  function avatarHim() {
    return `<g class="person him">
      <g class="leg l1"><rect x="-8" y="-25" width="7" height="25" rx="3.5" fill="#4f74a8"/><line x1="-4.5" y1="-22" x2="-4.5" y2="-3" stroke="#3f6090" stroke-width=".7"/><ellipse cx="-4.5" cy="-1" rx="5" ry="2.6" fill="#f2f0ec" stroke="#d8d2ca" stroke-width=".6"/></g>
      <g class="leg l2"><rect x="1" y="-25" width="7" height="25" rx="3.5" fill="#4a6ea2"/><line x1="4.5" y1="-22" x2="4.5" y2="-3" stroke="#3f6090" stroke-width=".7"/><ellipse cx="4.5" cy="-1" rx="5" ry="2.6" fill="#f2f0ec" stroke="#d8d2ca" stroke-width=".6"/></g>
      <path d="M-15.5 -25 L15.5 -25 L15.5 -21 L-15.5 -21 Z" fill="#4f74a8"/>
      <path d="M-15 -22 Q-16 -52 0 -54 Q16 -52 15 -22 Z" fill="#f7f5f1" stroke="#dcd5cb" stroke-width="1"/>
      <path d="M-5 -53 Q0 -49 5 -53" stroke="#dcd5cb" stroke-width="1.2" fill="none"/>
      <rect x="11" y="-50" width="6" height="22" rx="3" fill="${SKIN}" transform="rotate(-8 14 -50)"/>
      <rect x="-19" y="-49" width="6" height="22" rx="3" fill="${SKIN}" transform="rotate(28 -16 -49)"/>
      <rect x="-3" y="-57" width="6" height="6" fill="${SKIN}"/>
      <circle cy="-70" r="16" fill="${SKIN}"/>
      <circle cx="-15.5" cy="-69" r="3.2" fill="${SKIN}"/><circle cx="15.5" cy="-69" r="3.2" fill="${SKIN}"/>
      <path d="M-17 -70 Q-20 -90 -2 -91 Q19 -93 18 -71 Q15 -79 9 -78 Q6 -86 -1 -79 Q-6 -84 -11 -78 Q-14 -76 -17 -70Z" fill="#2a1e1a"/>
      <path d="M-4 -82 q-6 2 -6 9 q4 -5 9 -5z" fill="#2a1e1a"/>
      <circle cx="-5.5" cy="-69" r="1.9" fill="#2a1e1a"/><circle cx="6" cy="-69" r="1.9" fill="#2a1e1a"/>
      <path d="M-4 -62 q4 3 8 0" stroke="#a5604f" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      <circle cx="-10" cy="-64" r="2.6" fill="#f29aa8" opacity=".45"/><circle cx="11" cy="-64" r="2.6" fill="#f29aa8" opacity=".45"/>
    </g>`;
  }
  function avatarHer() {
    return `<g class="person her">
      <path d="M-17 -70 Q-21 -42 -15 -30 L15 -30 Q21 -42 17 -70 Z" fill="#171213"/>
      <g class="leg l1"><rect x="-6.5" y="-23" width="5.5" height="23" rx="2.75" fill="${SKIN}"/><ellipse cx="-3.8" cy="-1" rx="4.4" ry="2.3" fill="#2a2228"/></g>
      <g class="leg l2"><rect x="1" y="-23" width="5.5" height="23" rx="2.75" fill="${SKIN}"/><ellipse cx="3.8" cy="-1" rx="4.4" ry="2.3" fill="#2a2228"/></g>
      <path d="M-12.5 -32 L12.5 -32 L18 -12 Q0 -8.5 -18 -12 Z" fill="#eaa4b4"/>
      <path d="M-6 -31 L-8.5 -10.5 M0 -31 L0 -10 M6 -31 L8.5 -10.5" stroke="#d68798" stroke-width=".9"/>
      <path d="M-14 -30 Q-15 -48 0 -50 Q15 -48 14 -30 Z" fill="#1f1b22"/>
      <path d="M-12 -46 q-3 10 -1 22" stroke="#6b4a3a" stroke-width="2" fill="none"/>
      <rect x="10" y="-46" width="5.5" height="21" rx="2.75" fill="${SKIN}" transform="rotate(-30 13 -46)"/>
      <rect x="-16" y="-46" width="5.5" height="20" rx="2.75" fill="${SKIN}" transform="rotate(8 -13 -46)"/>
      <rect x="-3" y="-54" width="6" height="6" fill="${SKIN}"/>
      <circle cy="-66" r="15" fill="${SKIN}"/>
      <path d="M-16 -64 Q-17 -86 0 -86 Q17 -86 16 -64 Q14 -74 7 -75 Q2 -72 -3 -76 Q-8 -73 -16 -64Z" fill="#171213"/>
      <path d="M-16 -66 Q-19 -50 -16 -40" stroke="#171213" stroke-width="5" fill="none" stroke-linecap="round"/>
      <path d="M16 -66 Q19 -50 16 -40" stroke="#171213" stroke-width="5" fill="none" stroke-linecap="round"/>
      <circle cx="-5" cy="-65" r="1.9" fill="#2a1e1a"/><circle cx="5.5" cy="-65" r="1.9" fill="#2a1e1a"/>
      <path d="M-3.5 -58.5 q3.5 2.8 7 0" stroke="#c4475f" stroke-width="2" fill="none" stroke-linecap="round"/>
      <circle cx="-9.5" cy="-60" r="2.6" fill="#f29aa8" opacity=".5"/><circle cx="10" cy="-60" r="2.6" fill="#f29aa8" opacity=".5"/>
    </g>`;
  }

  // ---------- build ----------
  let root, avatars, curLen, walking = false, handlers = {}, names = ['Me', 'You'], clockTimer;
  const REST_X = 935;

  function mount(svg, opts) {
    root = svg; handlers = opts.handlers || {}; names = opts.names || names;
    const tod = timeOfDay();
    root.setAttribute('viewBox', `0 0 ${W} ${H}`);
    root.setAttribute('class', `scene t-${tod}`);
    root.innerHTML = art(tod);

    // places
    const front = layer('front');
    front.append(groundShadow(landmark('tree', 95, roadY(95) - 26, TREE, null, 0, 'tree'), 46, 1));
    front.append(groundShadow(landmark('lamp', 255, roadY(255) - 26, LAMP, null, 0, 'lamp'), 12, 1));
    const deco = svgEl('g', { class: 'balloon-deco', transform: 'translate(560 140)', 'aria-hidden': 'true' });
    deco.innerHTML = `<g class="balloon-float">${BALLOON}</g>`;
    layer('sky').append(deco);
    const knoll = svgEl('path', { d: 'M620 364 Q646 340 672 337 Q690 335 708 337 Q734 340 760 364 Z', class: 'hill far' });
    layer('far').append(knoll);
    layer('far').append(groundShadow(landmark('clock', 690, 338, CLOCK, 'Our plans', 26, 'calendar'), 22, 1, .12));
    front.append(groundShadow(landmark('mailbox', 985, roadY(985) - 24, MAILBOX, 'Date ideas', 18, 'ideas'), 18, 1));
    front.append(groundShadow(landmark('house', 1088, 437, HOUSE, 'Memories', 22, 'memories'), 96, 2, .16));

    front.append(svgEl('g', { class: 'pins' }));

    // the two of us
    avatars = svgEl('g', { class: 'avatars', tabindex: 0, role: 'button', 'aria-label': 'Us' });
    avatars.innerHTML = `
      <ellipse cx="-13" cy="1" rx="34" ry="5" fill="#000" opacity=".12"/>
      <g class="av-flip"><g class="av-bob">
        <g transform="translate(-26 0) scale(.94)">${avatarHer()}</g>
        <g>${avatarHim()}</g>
      </g></g>
      <g class="name-tags"></g>`;
    const tags = avatars.querySelector('.name-tags');
    tags.append(svgEl('text', { x: -36, y: -96, 'text-anchor': 'end', class: 'name-tag' }, names[1] || ''));
    tags.append(svgEl('text', { x: 8, y: -100, 'text-anchor': 'start', class: 'name-tag' }, names[0] || ''));
    front.append(avatars);
    curLen = lenAtX(REST_X);
    place(curLen, 1);

    root.addEventListener('click', onClick);
    root.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(e); } });
    tickClock(); clearInterval(clockTimer); clockTimer = setInterval(tickClock, 30000);
    startParallax();
  }

  // ---------- parallax: layers drift at different depths ----------
  // Computer: follows the mouse. Phone: background layers lag behind as you swipe.
  let px = 0, py = 0, tx = 0, ty = 0, scrollU = 0, rafId = 0, scroller = null, lastKey = '';
  function startParallax() {
    scroller = root.closest('.scene-scroll');
    if (!startParallax.bound) {
      startParallax.bound = true;
      addEventListener('pointermove', e => {
        if (e.pointerType !== 'mouse') return;
        tx = (e.clientX / innerWidth - .5) * 2; ty = (e.clientY / innerHeight - .5) * 2;
      }, { passive: true });
      document.addEventListener('pointerleave', () => { tx = 0; ty = 0; });
    }
    cancelAnimationFrame(rafId); lastKey = '';
    const layers = [...root.querySelectorAll('.L')].map(g => ({ g, d: +g.dataset.d }));
    const haze = root.querySelector('.haze');
    const tick = t => {
      rafId = requestAnimationFrame(tick);
      if (!root.isConnected || document.hidden || !root.clientWidth) return;
      if (FX.reduced()) return;
      // gentle idle sway so it feels alive even when nothing moves
      const sway = matchMedia('(pointer: fine)').matches;
      const ix = sway ? Math.sin(t / 4200) * .18 : 0, iy = sway ? Math.cos(t / 5300) * .12 : 0;
      px += ((tx + ix) - px) * .06; py += ((ty + iy) - py) * .06;
      const unitsPerPx = W / root.clientWidth;
      scrollU = scroller && scroller.scrollWidth > scroller.clientWidth + 4 ? scroller.scrollLeft * unitsPerPx : 0;
      // skip frames where nothing moved (keeps phones cool)
      const key = `${px.toFixed(3)},${py.toFixed(3)},${scrollU.toFixed(1)}`;
      if (key === lastKey) return; lastKey = key;
      for (const { g, d } of layers) {
        const x = -px * 18 * d + scrollU * (1 - d) * .12, y = -py * 7 * d;
        g.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
      }
      if (haze) haze.setAttribute('transform', `translate(${(-px * 11 + scrollU * .07).toFixed(2)} ${(-py * 4).toFixed(2)})`);
    };
    rafId = requestAnimationFrame(tick);
  }

  function tickClock() {
    if (!root) return;
    const d = new Date(), h = (d.getHours() % 12) * 30 + d.getMinutes() * 0.5, m = d.getMinutes() * 6;
    root.querySelector('.hand-h')?.setAttribute('transform', `rotate(${h} 0 -62)`);
    root.querySelector('.hand-m')?.setAttribute('transform', `rotate(${m} 0 -62)`);
  }

  function place(len, dir) {
    const [x, y] = pointAt(len);
    avatars.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    avatars.querySelector('.av-flip').setAttribute('transform', `scale(${dir} 1)`);
    const [herTag, hisTag] = avatars.querySelectorAll('.name-tag');
    herTag.setAttribute('x', dir < 0 ? 36 : -36); herTag.setAttribute('text-anchor', dir < 0 ? 'start' : 'end');
    hisTag.setAttribute('x', dir < 0 ? -8 : 8); hisTag.setAttribute('text-anchor', dir < 0 ? 'end' : 'start');
    avatars.dataset.dir = dir;
  }

  function walkTo(x) {
    return new Promise(res => {
      const target = lenAtX(x), from = curLen, dist = target - from;
      if (Math.abs(dist) < 12 || FX.reduced()) { curLen = target; place(curLen, Math.sign(dist) || +avatars.dataset.dir || 1); return res(); }
      const dir = Math.sign(dist), dur = Math.min(1500, 350 + Math.abs(dist) * 1.4), t0 = performance.now();
      walking = true; avatars.classList.add('walking');
      const step = t => {
        const p = Math.min(1, (t - t0) / dur), e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        curLen = from + dist * e; place(curLen, dir);
        if (p < 1) requestAnimationFrame(step);
        else { walking = false; avatars.classList.remove('walking'); res(); }
      };
      requestAnimationFrame(step);
    });
  }

  function hop() {
    const b = avatars.querySelector('.av-bob');
    b.classList.remove('hop'); void b.getBoundingClientRect(); b.classList.add('hop');
  }

  async function onClick(e) {
    if (walking) return;
    const pin = e.target.closest('.pin:not(.pin-empty)');
    if (pin) { await walkTo(+pin.dataset.x); hop(); return setTimeout(() => handlers.album?.(+pin.dataset.id), 250); }
    if (e.target.closest('.avatars')) {
      hop();
      const r = avatars.getBoundingClientRect();
      FX.hearts(r.left + r.width / 2, r.top + 10, 10);
      bubble('huss huss huss! 💕', r.left + r.width / 2, r.top);
      return;
    }
    const pet = e.target.closest('[data-pet]');
    if (pet) {
      const r = pet.getBoundingClientRect(), cx = r.left + r.width / 2;
      if (pet.dataset.pet === 'nailong') {
        const tree = pet.closest('.tree');
        tree.classList.add('wheee'); setTimeout(() => tree.classList.remove('wheee'), 3200);
        bubble('wheee! 💛', cx, r.top);
        FX.hearts(cx, r.top + 10, 6, ['💛', '✨', '💛']);
      } else {
        pet.classList.remove('yip'); void pet.getBoundingClientRect(); pet.classList.add('yip');
        setTimeout(() => pet.classList.remove('yip'), 1600);
        bubble('woof! 🐾', cx, r.top);
        FX.hearts(cx, r.top + 6, 5, ['🐾', '💗', '🐾']);
      }
      return;
    }
    const lm = e.target.closest('.lm'); if (!lm) return;
    const act = lm.dataset.act;
    const body = lm.querySelector('.lm-body');
    body.classList.remove('poke'); void body.getBoundingClientRect(); body.classList.add('poke');
    if (act === 'tree') {
      lm.classList.add('swinging'); setTimeout(() => lm.classList.remove('swinging'), 3000);
      const r = lm.getBoundingClientRect();
      FX.hearts(r.left + r.width / 2, r.top + r.height * .3, 12, ['🌸', '🍃', '💗', '🌸']);
      return;
    }
    if (act === 'lamp') { root.classList.toggle('lamp-on'); return; }
    await walkTo(+lm.dataset.x); hop();
    setTimeout(() => handlers[act]?.(), 280);
  }

  // Little speech bubble above a point on screen
  function bubble(text, x, y) {
    const b = document.createElement('div');
    b.className = 'fx-bubble'; b.textContent = text;
    b.style.left = x + 'px'; b.style.top = y + 'px';
    document.body.append(b);
    setTimeout(() => b.remove(), 1500);
  }

  // Albums as polaroid pins along the road, oldest first: our journey so far.
  function setAlbums(albums, coverUrl) {
    if (!root) return;
    const g = root.querySelector('.pins'); g.replaceChildren();
    const list = [...albums].sort((a, b) => (a.date || '').localeCompare(b.date || '')).slice(-7);
    if (!list.length) {
      const x = 560, y = roadY(x) - 28;
      const p = svgEl('g', { class: 'pin pin-empty lm', transform: `translate(${x} ${y})`, 'data-act': 'newAlbum', 'data-x': x, tabindex: 0, role: 'button' });
      p.innerHTML = `<rect x="-2" y="-34" width="4" height="34" fill="#8a5c3c"/><g transform="translate(0 -56)"><rect x="-22" y="-22" width="44" height="50" rx="3" fill="#fff" class="pin-card"/><text y="8" text-anchor="middle" font-size="22">＋</text></g>`;
      p.append(label('Our first memory', 16));
      g.append(p);
      return;
    }
    const x0 = 330, x1 = 830;
    list.forEach((a, k) => {
      const x = list.length === 1 ? 600 : x0 + (x1 - x0) * (k / (list.length - 1));
      const post = k % 2 ? 46 : 30, y = roadY(x) - 27;
      const p = svgEl('g', { class: 'pin', transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})`, 'data-id': a.id, 'data-x': x.toFixed(0), tabindex: 0, role: 'button', 'aria-label': a.title });
      const tilt = ((a.id * 41) % 11) - 5;
      p.append(svgEl('rect', { x: -1.5, y: -post, width: 3, height: post, fill: '#8a5c3c' }));
      const holder = svgEl('g', { transform: `translate(0 ${-post - 22}) rotate(${tilt})` });
      const card = svgEl('g', { class: 'pin-body' }); holder.append(card);
      card.append(svgEl('rect', { x: -21, y: -21, width: 42, height: 50, rx: 3, class: 'pin-card' }));
      const url = coverUrl(a);
      card.append(url ? svgEl('image', { href: url, x: -17, y: -17, width: 34, height: 34, preserveAspectRatio: 'xMidYMid slice', 'clip-path': 'url(#pinClip)' })
        : svgEl('rect', { x: -17, y: -17, width: 34, height: 34, fill: '#fbe3e8' }));
      card.append(svgEl('circle', { cy: -21, r: 3, fill: '#d6546f' }));
      p.append(holder);
      const t = a.title.length > 22 ? a.title.slice(0, 21) + '…' : a.title;
      const tip = label(t, -post - 64); tip.classList.add('tip'); p.append(tip);
      g.append(p);
    });
  }

  function setIdeasCount(n) {
    if (!root) return;
    root.querySelector('.mailbox')?.classList.toggle('has-mail', n > 0);
  }

  // Fill any screen: keep the ground at the bottom and add sky above when the screen is taller.
  function fit() {
    if (!root) return;
    const w = root.clientWidth || root.getBoundingClientRect().width, h = root.clientHeight || root.getBoundingClientRect().height;
    if (!w || !h) return;
    const hv = Math.max(H, W * h / w);
    root.setAttribute('viewBox', `0 ${(H - hv).toFixed(1)} ${W} ${hv.toFixed(1)}`);
    root.setAttribute('preserveAspectRatio', 'xMidYMax slice');
  }

  // Where the avatars stand, as a fraction of the scene width (for scrolling on phones)
  const avatarFrac = () => pointAt(curLen)[0] / W;

  return { mount, setAlbums, setIdeasCount, avatarFrac, timeOfDay, fit };
})();
