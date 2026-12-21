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
    <g class="swing">
      <line x1="22" y1="-70" x2="22" y2="-22" stroke="#6b5444" stroke-width="1.5"/><line x1="48" y1="-70" x2="48" y2="-22" stroke="#6b5444" stroke-width="1.5"/>
      <g class="pet nailong" data-pet="nailong">
        <rect x="16" y="-64" width="38" height="46" fill="transparent"/>
        <path d="M45 -27 q6.5 -1.5 7.5 -7 q-4.5 1 -7.5 3z" fill="#eeac2c"/>
        <g class="kick">
          <rect x="28.4" y="-27" width="5.4" height="8" rx="2.6" fill="#f6b93a"/>
          <rect x="36.4" y="-27" width="5.4" height="8" rx="2.6" fill="#f6b93a"/>
          <circle cx="29.6" cy="-19.2" r=".75" fill="#6b3f22"/><circle cx="31.1" cy="-18.9" r=".75" fill="#6b3f22"/><circle cx="32.6" cy="-19.2" r=".75" fill="#6b3f22"/>
          <circle cx="37.6" cy="-19.2" r=".75" fill="#6b3f22"/><circle cx="39.1" cy="-18.9" r=".75" fill="#6b3f22"/><circle cx="40.6" cy="-19.2" r=".75" fill="#6b3f22"/>
        </g>
        <path d="M23 -24.5 Q21.5 -34 26.5 -41 Q35 -44.5 43.5 -41 Q48.5 -34 47 -24.5 Q35 -22 23 -24.5 Z" fill="#f8c03b"/>
        <path d="M23 -24.5 Q21.5 -34 26.5 -41 Q24.5 -33 25.6 -25 Z M47 -24.5 Q48.5 -34 43.5 -41 Q45.5 -33 44.4 -25 Z" fill="#eaa52d" opacity=".6"/>
        <ellipse cx="35" cy="-31" rx="7.4" ry="7.6" fill="#fffaf0"/>
        <ellipse cx="24.6" cy="-33.5" rx="2.4" ry="5.2" fill="#f6b93a" transform="rotate(16 24.6 -33.5)"/>
        <ellipse cx="45.4" cy="-33.5" rx="2.4" ry="5.2" fill="#f6b93a" transform="rotate(-16 45.4 -33.5)"/>
        <circle cx="22.9" cy="-29" r=".7" fill="#6b3f22"/><circle cx="24" cy="-28.4" r=".7" fill="#6b3f22"/>
        <circle cx="47.1" cy="-29" r=".7" fill="#6b3f22"/><circle cx="46" cy="-28.4" r=".7" fill="#6b3f22"/>
        <ellipse cx="35" cy="-39.8" rx="8" ry="1.6" fill="#e09a26" opacity=".22"/>
        <path d="M25.2 -45 C 23.6 -65.5 46.4 -65.5 44.8 -45 Q44.2 -39.6 35 -39.4 Q25.8 -39.6 25.2 -45 Z" fill="#f9c43f"/>
        <ellipse cx="31.5" cy="-57.5" rx="3.6" ry="2" fill="#fff" opacity=".16"/>
        <ellipse cx="29.8" cy="-50.4" rx="1.9" ry="1.7" fill="#f4f1e6"/><circle cx="30" cy="-50.4" r="1.3" fill="#2f8a78"/><circle cx="30.1" cy="-50.4" r=".7" fill="#111"/><circle cx="29.6" cy="-50.9" r=".3" fill="#fff"/>
        <ellipse cx="40.2" cy="-50.4" rx="1.9" ry="1.7" fill="#f4f1e6"/><circle cx="40" cy="-50.4" r="1.3" fill="#2f8a78"/><circle cx="39.9" cy="-50.4" r=".7" fill="#111"/><circle cx="39.4" cy="-50.9" r=".3" fill="#fff"/>
        <path d="M28 -51.7 q2 -.9 4 0 M38 -51.7 q2 -.9 4 0" stroke="#f9c43f" stroke-width="1.1" fill="none"/>
        <path d="M33.2 -46 q1.8 1.5 3.6 0" stroke="#8a4a22" stroke-width=".65" fill="none" stroke-linecap="round"/>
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
  const WISHSTAR = `
    <circle r="26" fill="url(#glowG)" class="wish-glow"/>
    <path d="M0 -16 L4.5 -5 L16 -5 L7 2.5 L10.5 14 L0 7 L-10.5 14 L-7 2.5 L-16 -5 L-4.5 -5Z" fill="#ffe27a"/>`;

  // ---------- avatars ----------
  const SKIN = '#f4d3b9';
  function avatarHim() {
    return `<g class="person him">
      <g class="leg l1"><rect x="-8" y="-25" width="7" height="25" rx="3.5" fill="#3a3340"/></g>
      <g class="leg l2"><rect x="1" y="-25" width="7" height="25" rx="3.5" fill="#3a3340"/></g>
      <path d="M-15 -22 Q-16 -52 0 -54 Q16 -52 15 -22 Z" fill="#1f1b22"/>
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
      <g class="leg l1"><rect x="-7" y="-23" width="6.5" height="23" rx="3.2" fill="#3a3340"/></g>
      <g class="leg l2"><rect x="1" y="-23" width="6.5" height="23" rx="3.2" fill="#3a3340"/></g>
      <path d="M-14 -20 Q-15 -48 0 -50 Q15 -48 14 -20 Z" fill="#1f1b22"/>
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
        <g transform="translate(-26 0) scale(.94)">${avatarHer()}</g>
        <g>${avatarHim()}</g>
      </g></g>
      <g class="name-tags"></g>`;
    const tags = avatars.querySelector('.name-tags');
    tags.append(svgEl('text', { x: -36, y: -96, 'text-anchor': 'end', class: 'name-tag' }, names[1] || ''));
    tags.append(svgEl('text', { x: 8, y: -100, 'text-anchor': 'start', class: 'name-tag' }, names[0] || ''));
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
    if (act === 'surprise') { const r = lm.getBoundingClientRect(); FX.hearts(r.left + r.width / 2, r.top + r.height / 2, 8, ['✨', '⭐', '💫']); return setTimeout(() => handlers.surprise?.(), 350); }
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
