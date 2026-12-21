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
</defs>
<g class="stars">${stars}</g>
${night
    ? `<g class="moon" transform="translate(1080 90)"><mask id="moonM"><circle r="34" fill="#fff"/><circle cx="14" cy="-8" r="30" fill="#000"/></mask><circle r="44" fill="#fdf3d6" opacity=".12"/><g mask="url(#moonM)"><circle r="34" fill="#fdf3d6"/><circle cx="-14" cy="10" r="4" fill="#efe2bb"/></g></g>`
    : `<g transform="translate(1080 ${tod === 'day' ? 80 : 150})"><g class="sun"><circle r="60" fill="#fff3c4" opacity=".45"/><circle r="38" fill="${tod === 'day' ? '#ffd86b' : '#ffb27a'}"/></g></g>`}
<g class="clouds">
  ${[[0, 70, 1, 0], [1, 150, .7, -40], [2, 40, .85, -80], [3, -120, .9, -20], [4, -280, .75, -60], [5, -450, 1, -100]].map(([k, y, s, d]) =>
    `<g class="cloud" style="animation-duration:${70 + k * 25}s;animation-delay:${d}s"><g transform="translate(0 ${y}) scale(${s})"><ellipse cx="0" cy="0" rx="46" ry="18"/><ellipse cx="-26" cy="4" rx="26" ry="14"/><ellipse cx="28" cy="2" rx="30" ry="15"/><ellipse cx="4" cy="-12" rx="26" ry="16"/></g></g>`).join('')}
</g>
<path class="hill far" d="M0 340 Q 180 250 400 320 T 820 290 T 1200 300 V600 H0Z"/>
<path class="hill near" d="M0 420 Q 260 350 560 410 T 1200 380 V600 H0Z"/>
${flowers}
<path d="${roadD}" class="road-edge"/>
<path d="${roadD}" class="road"/>
<path d="${roadD}" class="road-line"/>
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
    <g class="swing"><line x1="24" y1="-70" x2="24" y2="-22" stroke="#6b5444" stroke-width="1.5"/><line x1="46" y1="-70" x2="46" y2="-22" stroke="#6b5444" stroke-width="1.5"/><rect x="20" y="-23" width="30" height="5" rx="2" fill="#b9806a"/></g>`;
  const LAMP = `
    <rect x="-2.5" y="-74" width="5" height="74" fill="#5b5560"/><path d="M-10 -74 h20 l-4 -12 h-12z" fill="#5b5560"/>
    <circle cy="-70" r="6" class="bulb"/><circle cy="-66" r="46" fill="url(#glowG)" class="lamp-glow"/>`;
  const BALLOON = `
    <path d="M0 -60 C -34 -60 -38 -22 -10 0 H10 C 38 -22 34 -60 0 -60Z" fill="#f6a5b5"/>
    <path d="M0 -60 C -12 -60 -14 -22 -4 0 H4 C 14 -22 12 -60 0 -60Z" fill="#fbd48a"/>
    <line x1="-8" y1="0" x2="-6" y2="14" stroke="#8a5c3c"/><line x1="8" y1="0" x2="6" y2="14" stroke="#8a5c3c"/>
    <rect x="-9" y="14" width="18" height="13" rx="3" fill="#b9806a"/>`;
  const WISHSTAR = `
    <circle r="26" fill="url(#glowG)" class="wish-glow"/>
    <path d="M0 -16 L4.5 -5 L16 -5 L7 2.5 L10.5 14 L0 7 L-10.5 14 L-7 2.5 L-16 -5 L-4.5 -5Z" fill="#ffe27a"/>`;

  // ---------- avatars ----------
  const SKIN = '#f3d1b6', SKIN_SH = '#e5b99c';
  // Justin: tall, thick wavy dark-brown hair with curls on top and over the forehead, black crew-neck tee.
  function avatarHim() {
    const HAIR = '#2b1f1b';
    return `<g class="person him">
      <g class="leg l1"><rect x="-9" y="-27" width="7.5" height="27" rx="3.5" fill="#34323c"/><ellipse cx="-5" cy="-1" rx="6" ry="3" fill="#f4f2ef"/></g>
      <g class="leg l2"><rect x="1.5" y="-27" width="7.5" height="27" rx="3.5" fill="#34323c"/><ellipse cx="5.5" cy="-1" rx="6" ry="3" fill="#f4f2ef"/></g>
      <rect x="-21" y="-56" width="6.5" height="26" rx="3.2" fill="${SKIN}" transform="rotate(14 -18 -56)"/>
      <rect x="14.5" y="-56" width="6.5" height="26" rx="3.2" fill="${SKIN}" transform="rotate(-10 18 -56)"/>
      <path d="M-16.5 -25 L-17.5 -51 Q-17 -60 -8 -61 L8 -61 Q17 -60 17.5 -51 L16.5 -25 Z" fill="#1c1a1f"/>
      <path d="M-17.5 -51 Q-21 -51 -22 -46 L-17 -44 Z M17.5 -51 Q21 -51 22 -46 L17 -44 Z" fill="#1c1a1f"/>
      <rect x="-4" y="-67" width="8" height="8" fill="${SKIN_SH}"/>
      <path d="M-6.5 -61 Q0 -56 6.5 -61" stroke="#2e2b32" stroke-width="2" fill="none"/>
      <circle cx="-17.5" cy="-80" r="3.6" fill="${SKIN}"/><circle cx="17.5" cy="-80" r="3.6" fill="${SKIN}"/>
      <ellipse cy="-81" rx="17.5" ry="19" fill="${SKIN}"/>
      <g fill="${HAIR}">
        <path d="M-18.5 -80 Q-21 -100 -6 -105 Q4 -109 13 -103 Q21 -98 19 -80 Q17 -90 12 -93 L-12 -93 Q-17 -90 -18.5 -80Z"/>
        <circle cx="-15" cy="-96" r="7"/><circle cx="-7" cy="-103" r="8"/><circle cx="3" cy="-105" r="8.5"/>
        <circle cx="12" cy="-100" r="7.5"/><circle cx="17.5" cy="-91" r="5.5"/><circle cx="-19" cy="-88" r="4.5"/>
        <path d="M-15 -93 Q-15 -85 -9 -84 Q-7 -91 -2 -90 Q-1 -83 5 -84 Q6 -90 11 -90 Q13 -86 16 -87 Q15 -97 3 -98 Q-9 -98 -15 -93Z"/>
        <path d="M-19 -84 Q-20 -78 -18 -74 L-16.5 -80Z M19 -84 Q20 -78 18 -74 L16.5 -80Z"/>
      </g>
      <path d="M-6 -95 q-3 3 -1 6 M4 -97 q-2 3 0 6 M-12 -99 q-2 3 0 5" stroke="#4a372f" stroke-width="1.1" fill="none" stroke-linecap="round"/>
      <path d="M-11.5 -84.5 q4 -2.4 7.5 -.4 M4 -84.9 q3.6 -2 7.5 .4" stroke="${HAIR}" stroke-width="2.3" fill="none" stroke-linecap="round"/>
      <ellipse cx="-7.5" cy="-79" rx="2" ry="2.5" fill="#24180f"/><ellipse cx="7.5" cy="-79" rx="2" ry="2.5" fill="#24180f"/>
      <circle cx="-6.8" cy="-79.9" r=".7" fill="#fff"/><circle cx="8.2" cy="-79.9" r=".7" fill="#fff"/>
      <path d="M.3 -77 q1.6 3.2 -1 4" stroke="${SKIN_SH}" stroke-width="1.3" fill="none" stroke-linecap="round"/>
      <path d="M-4.8 -70.5 q4.8 3 9.6 0" stroke="#a9604f" stroke-width="1.7" fill="none" stroke-linecap="round"/>
      <circle cx="-11.5" cy="-73.5" r="3" fill="#f0a0a8" opacity=".35"/><circle cx="11.5" cy="-73.5" r="3" fill="#f0a0a8" opacity=".35"/>
    </g>`;
  }
  // Tammy: long straight black hair past the shoulders, soft curtain bangs, red lip tint, black tee, brown bag strap.
  function avatarHer() {
    const HAIR = '#141011';
    return `<g class="person her">
      <path d="M-19 -80 Q-24 -52 -21 -27 Q-11 -23 0 -24 Q11 -23 21 -27 Q24 -52 19 -80 Z" fill="${HAIR}"/>
      <g class="leg l1"><rect x="-8" y="-25" width="7" height="25" rx="3.3" fill="#3d4256"/><ellipse cx="-4.5" cy="-1" rx="5.5" ry="2.8" fill="#f4f2ef"/></g>
      <g class="leg l2"><rect x="1" y="-25" width="7" height="25" rx="3.3" fill="#3d4256"/><ellipse cx="4.5" cy="-1" rx="5.5" ry="2.8" fill="#f4f2ef"/></g>
      <rect x="-18.5" y="-52" width="5.8" height="23" rx="2.9" fill="${SKIN}" transform="rotate(10 -15.5 -52)"/>
      <rect x="12.7" y="-52" width="5.8" height="23" rx="2.9" fill="${SKIN}" transform="rotate(-12 15.5 -52)"/>
      <path d="M-14.5 -23 L-15.5 -48 Q-15 -56 -7 -57 L7 -57 Q15 -56 15.5 -48 L14.5 -23 Z" fill="#1c1a1f"/>
      <path d="M-15.5 -48 Q-19 -48 -19.5 -44 L-15 -42 Z M15.5 -48 Q19 -48 19.5 -44 L15 -42 Z" fill="#1c1a1f"/>
      <path d="M-9 -57 L12 -30" stroke="#6b4630" stroke-width="2.6" stroke-linecap="round"/>
      <rect x="9" y="-33" width="11" height="9" rx="2.5" fill="#7a5038"/>
      <rect x="-3.5" y="-62" width="7" height="7" fill="${SKIN_SH}"/>
      <ellipse cy="-76" rx="16.5" ry="17.5" fill="${SKIN}"/>
      <g fill="${HAIR}">
        <path d="M-18 -76 Q-19.5 -97 0 -97 Q19.5 -97 18 -76 Q17 -85 12 -88 Q6 -90 0 -88 Q-6 -90 -12 -88 Q-17 -85 -18 -76Z"/>
        <path d="M-15.5 -81 Q-15 -95 0 -96 Q15 -95 15.5 -81 Q12.5 -85.5 9 -83.5 Q5.5 -87.5 1.5 -84.5 Q-2.5 -87.5 -6 -83.8 Q-10.5 -86.5 -15.5 -81Z"/>
        <path d="M-15.5 -84 Q-17.5 -73 -14.5 -64 Q-13.5 -75 -11.5 -82Z"/>
        <path d="M15.5 -84 Q17.5 -74 15 -66 Q14 -75 12 -82Z"/>
        <path d="M-17.5 -80 Q-21.5 -60 -19.5 -38 Q-17 -36 -14.5 -38 Q-16 -56 -14.5 -70 Z"/>
        <path d="M17.5 -80 Q21.5 -60 19.5 -40 Q17 -38 14.5 -40 Q16 -56 14.5 -70 Z"/>
      </g>
      <path d="M-10 -80 q3.3 -2.2 6.6 0 M3.4 -80 q3.3 -2.2 6.6 0" stroke="#3a2a24" stroke-width="1.5" fill="none" stroke-linecap="round"/>
      <ellipse cx="-6.8" cy="-74.5" rx="2.1" ry="2.6" fill="#24180f"/><ellipse cx="6.8" cy="-74.5" rx="2.1" ry="2.6" fill="#24180f"/>
      <circle cx="-6" cy="-75.5" r=".75" fill="#fff"/><circle cx="7.6" cy="-75.5" r=".75" fill="#fff"/>
      <path d="M.2 -72 q1.3 2.6 -.8 3.3" stroke="${SKIN_SH}" stroke-width="1.2" fill="none" stroke-linecap="round"/>
      <path d="M-3.8 -66.4 Q0 -63.4 3.8 -66.4 Q0 -64.6 -3.8 -66.4Z" fill="#c43d55" stroke="#c43d55" stroke-width="1.2" stroke-linejoin="round"/>
      <circle cx="-10.5" cy="-69.5" r="3.2" fill="#f29aa8" opacity=".5"/><circle cx="10.5" cy="-69.5" r="3.2" fill="#f29aa8" opacity=".5"/>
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
    root.append(landmark('tree', 95, roadY(95) - 26, TREE, null, 0, 'tree'));
    root.append(landmark('lamp', 255, roadY(255) - 26, LAMP, null, 0, 'lamp'));
    root.append(landmark('clock', 690, 318, CLOCK, 'Our plans', 22, 'calendar'));
    root.append(landmark('mailbox', 985, roadY(985) - 24, MAILBOX, 'Date ideas', 18, 'ideas'));
    root.append(landmark('house', 1088, 437, HOUSE, 'Memories', 22, 'memories'));
    root.append(tod === 'night'
      ? landmark('sky-thing wish', 560, 110, WISHSTAR, 'Make a wish', 38, 'surprise')
      : landmark('sky-thing balloon', 560, 140, BALLOON, 'Surprise me', 46, 'surprise'));

    root.append(svgEl('g', { class: 'pins' }));

    // the two of us
    avatars = svgEl('g', { class: 'avatars', tabindex: 0, role: 'button', 'aria-label': 'Us' });
    avatars.innerHTML = `
      <ellipse cx="-13" cy="1" rx="34" ry="5" fill="#000" opacity=".12"/>
      <g class="av-flip"><g class="av-bob">
        <g>${avatarHim()}</g>
        <g transform="translate(-32 0) scale(.9)"><g class="her-tilt">${avatarHer()}</g></g>
      </g></g>
      <g class="name-tags"></g>`;
    const tags = avatars.querySelector('.name-tags');
    tags.append(svgEl('text', { x: -44, y: -100, 'text-anchor': 'end', class: 'name-tag' }, names[1] || ''));
    tags.append(svgEl('text', { x: 8, y: -112, 'text-anchor': 'start', class: 'name-tag' }, names[0] || ''));
    root.append(avatars);
    curLen = lenAtX(REST_X);
    place(curLen, 1);

    root.addEventListener('click', onClick);
    root.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(e); } });
    tickClock(); clearInterval(clockTimer); clockTimer = setInterval(tickClock, 30000);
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
    herTag.setAttribute('x', dir < 0 ? 44 : -44); herTag.setAttribute('text-anchor', dir < 0 ? 'start' : 'end');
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
    if (act === 'surprise') { const r = lm.getBoundingClientRect(); FX.hearts(r.left + r.width / 2, r.top + r.height / 2, 8, ['✨', '⭐', '💫']); return setTimeout(() => handlers.surprise?.(), 350); }
    await walkTo(+lm.dataset.x); hop();
    setTimeout(() => handlers[act]?.(), 280);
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
