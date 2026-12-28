// ---------- period tracker page ----------
// Uses the helpers in app.js ($, el, api, openModal, toast…). The server decides what each person may see.
const Cycle = (() => {
  const FEEL = { cramps: ['😣', 'Cramps'], headache: ['🤕', 'Headache'], tired: ['😴', 'Tired'], bloated: ['🎈', 'Bloated'], tender: ['💗', 'Tender'], backache: ['🔥', 'Backache'], spots: ['🫧', 'Spots'], cravings: ['🍫', 'Cravings'], moody: ['🌪️', 'Moody'], sad: ['🥺', 'Sad'], calm: ['🌿', 'Calm'], happy: ['😊', 'Happy'], energetic: ['⚡', 'Energetic'] };
  const FLOW = ['None', 'Light', 'Medium', 'Heavy'];
  const SHARE = {
    none: ['🔒', 'Only me', o => `${o} sees nothing, not even that you use this.`],
    basics: ['🌸', 'Just the basics', o => `${o} sees when your period is on or due. No logs, no feelings.`],
    full: ['💞', 'Almost everything', o => `${o} also sees your past periods, flow, feelings and fertile days. Your written notes stay private.`],
  };
  let data = null, seen = '', view = 'mine', month = null;
  const add = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
  const gap = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5);
  const short = s => parseISO(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const span = (a, b) => (a === b ? short(a) : `${short(a)} – ${short(b)}`);
  const days = n => `${n} day${n === 1 ? '' : 's'}`;
  const q = path => `/api/cycle${path}?today=${todayISO()}`;
  const within = (d, r) => d >= r.start && d <= r.end;
  const shown = () => (view === 'mine' && data?.mine ? data.mine : data?.partner || data?.mine || null);

  function take(d) {
    data = d;
    const key = JSON.stringify(d) + todayISO(); if (key === seen) return;
    seen = key; render(); renderCalendar(); dot();
  }
  const load = () => api(q('')).then(take);
  const send = async (method, path, body) => take(await api(q(path), { method, body }));
  function reset() { data = null; seen = ''; view = 'mine'; month = null; $('#cycleBody').replaceChildren(); dot(); } // nothing left behind after logging out

  function dot() { // a small dot when a period is due within two days, or late
    const f = (data?.mine || data?.partner)?.forecast;
    $('#cycleDot').hidden = !(f && ((f.phase === 'soon' && f.until <= 2) || f.phase === 'late'));
  }

  // One quiet mark on the shared calendar, only for someone who may see it.
  function mark(date) {
    const p = data?.mine || data?.partner; if (!p) return null;
    const f = p.forecast, real = (p.periods || []).some(x => within(date, { start: x.start, end: x.end || (x.start === f.lastStart ? f.lastEnd : x.start) })) || (f.phase === 'period' && within(date, { start: f.lastStart, end: f.lastEnd }));
    if (real) return 'on';
    return f.upcoming.some(u => within(date, u)) ? 'maybe' : null;
  }

  // ---------- what to say ----------
  function headline(p, own) {
    const f = p.forecast, n = p.name;
    if (f.phase === 'empty') return ['🌱', 'Ready when you are', own ? "Log your last period and I'll work out the next one." : 'Nothing logged yet.'];
    if (f.phase === 'stale') return ['🌙', "It's been a while", own ? 'Log your latest period to get predictions going again.' : 'No recent period logged.'];
    const when = f.from === f.to ? `around ${short(f.due)}` : `around ${short(f.due)}, give or take (${span(f.from, f.to)})`;
    if (f.phase === 'period') return ['🌸', `Period, day ${f.day}`, `Next one ${when}`];
    if (f.phase === 'late') return ['⏳', `${days(-f.until)} late`, `It was expected ${when}. A few days either way is common.`];
    if (f.phase === 'soon') return ['🌷', f.until === 0 ? 'Period due today' : `Period in ${days(f.until)}`, `Expected ${when}`];
    return [f.phase === 'fertile' ? '🌿' : '☁️', `Period in ${days(f.until)}`, `Expected ${when}${f.phase === 'fertile' ? '. Likely fertile days now' : ''}`];
  }
  const TIPS = {
    period: ['🍵', 'Warm drinks, a hot water bottle and an easy plan go a long way. Ask what would help.'],
    soon: ['🍫', 'Good time to stock up on snacks and pads, and keep plans flexible.'],
    late: ['🤍', 'Cycles shift with stress, travel and sleep. No need to make it a big thing.'],
  };

  // ---------- drawing ----------
  function ring(p) {
    const f = p.forecast, NS = 'http://www.w3.org/2000/svg', C = 110, RAD = 92, len = Math.max(f.cycle || 28, 15), svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 220 220'); svg.setAttribute('aria-hidden', 'true');
    const pt = d => { const a = (d / len) * Math.PI * 2 - Math.PI / 2; return [C + Math.cos(a) * RAD, C + Math.sin(a) * RAD]; };
    const arc = (from, to, cls) => { const e = document.createElementNS(NS, 'path'), [x1, y1] = pt(from), [x2, y2] = pt(Math.min(to, from + len - .01)); e.setAttribute('d', `M${x1} ${y1}A${RAD} ${RAD} 0 ${to - from > len / 2 ? 1 : 0} 1 ${x2} ${y2}`); e.setAttribute('class', cls); svg.append(e); };
    arc(0, len - .01, 'cy-track');
    if (f.lastStart && f.phase !== 'stale') {
      arc(.25, Math.max(1, Math.min(len - 1, gap(f.lastStart, f.lastEnd) + 1)) - .25, 'cy-arc-period');
      const w = (f.fertile || [])[0]; if (w) { const a = gap(f.lastStart, w.start), b = gap(f.lastStart, w.end) + 1; if (a > 0 && b < len) arc(a + .25, b - .25, 'cy-arc-fertile'); }
      const [x, y] = pt(Math.min(f.day - .5, len - .5)), c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', 11); c.setAttribute('class', 'cy-now'); svg.append(c);
    }
    return el('div', { class: 'cy-ring' }, svg, el('div', { class: 'cy-ring-mid' }, f.day && f.phase !== 'stale' ? [el('span', { class: 'cy-ring-sm' }, 'Day'), el('span', { class: 'cy-ring-n' }, f.day), el('span', { class: 'cy-ring-sm' }, `of about ${f.cycle}`)] : el('span', { class: 'cy-ring-n' }, '🌸')));
  }

  function hero(p, own) {
    const f = p.forecast, [icon, big, small] = headline(p, own), today = todayISO();
    const log = own ? p.days.find(d => d.date === today) : null;
    return el('section', { class: 'cy-card cy-hero' },
      p.share === 'basics' && !own ? el('div', { class: 'cy-blob' }, icon) : ring(p),
      el('div', { class: 'cy-hero-txt' },
        el('h3', {}, big), el('p', { class: 'muted' }, small),
        own ? el('div', { class: 'cy-actions' },
          f.ongoing ? el('button', { class: 'btn primary', type: 'button', onclick: () => endModal(p) }, 'Period ended')
            : el('button', { class: 'btn primary', type: 'button', onclick: () => periodModal() }, f.phase === 'empty' ? 'Log last period' : 'Period started'),
          el('button', { class: 'btn ghost', type: 'button', onclick: () => dayModal(today) }, log ? '✎ Today' : 'How are you today?')) : null,
        log ? chips(log) : null,
        !own && TIPS[f.phase] ? el('p', { class: 'cy-tip' }, el('span', {}, TIPS[f.phase][0]), TIPS[f.phase][1]) : null));
  }
  const chips = d => el('div', { class: 'cy-chips' }, d.flow ? el('span', {}, `🩸 ${FLOW[d.flow]}`) : null, ...d.feelings.map(k => el('span', {}, FEEL[k].join(' '))));

  function calendar(p, own) {
    month ||= new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const f = p.forecast, today = todayISO(), start = new Date(month); start.setDate(1 - ((month.getDay() + 6) % 7));
    const logs = Object.fromEntries((p.days || []).map(d => [d.date, d])), grid = el('div', { class: 'cy-grid' });
    const spans = (p.periods || (f.phase === 'period' ? [{ start: f.lastStart, end: f.lastEnd }] : [])).map(x => ({ start: x.start, end: x.end || (x.start === f.lastStart ? f.lastEnd : x.start) }));
    const move = n => { month = new Date(month.getFullYear(), month.getMonth() + n, 1); render(); };
    for (const w of ['M', 'T', 'W', 'T', 'F', 'S', 'S']) grid.append(el('span', { class: 'cy-dow' }, w));
    for (let k = 0; k < 42; k++) {
      const d = new Date(start); d.setDate(start.getDate() + k); if (k >= 35 && d.getMonth() !== month.getMonth()) break;
      const key = iso(d), real = spans.find(s => within(key, s)), guess = !real && f.upcoming.find(u => within(key, u)), fert = !real && !guess && (f.fertile || []).find(u => within(key, u));
      const state = real ? (key > today ? 'maybe' : 'on') : guess ? 'maybe' : fert ? 'fert' : '', run = real || guess || fert, log = logs[key];
      const label = [nice(key), state === 'on' ? 'period' : state === 'maybe' ? 'period expected' : state === 'fert' ? 'likely fertile' : '', log ? 'logged' : ''].filter(Boolean).join(', ');
      grid.append(el(own && key <= today ? 'button' : 'span', { type: own && key <= today ? 'button' : null, 'aria-label': label, title: label,
        class: ['cy-day', state, run && key === run.start && 'first', run && key === run.end && 'last', d.getMonth() !== month.getMonth() && 'other', key === today && 'today'].filter(Boolean).join(' '),
        onclick: own && key <= today ? () => dayModal(key) : null }, el('b', {}, d.getDate()), log ? el('i') : null));
    }
    return el('section', { class: 'cy-card' },
      el('div', { class: 'cy-cal-head' }, el('h3', {}, `${MONTHS[month.getMonth()]} ${month.getFullYear()}`), el('div', {},
        el('button', { class: 'btn ghost icon', type: 'button', 'aria-label': 'Previous month', onclick: () => move(-1) }, '‹'), el('button', { class: 'btn ghost icon', type: 'button', 'aria-label': 'Next month', onclick: () => move(1) }, '›'))),
      grid,
      el('div', { class: 'cy-legend' }, el('span', {}, el('i', { class: 'on' }), 'Period'), el('span', {}, el('i', { class: 'maybe' }), 'Expected'), f.fertile?.length ? el('span', {}, el('i', { class: 'fert' }), 'Likely fertile') : null, p.days ? el('span', {}, el('i', { class: 'log' }), 'Logged') : null),
      own ? el('p', { class: 'cy-small' }, 'Tap any past day to log it.') : null);
  }

  function history(p, own) {
    const f = p.forecast, ps = [...p.periods].reverse(); if (!ps.length) return null;
    const tally = {}; for (const d of p.days) for (const k of d.feelings) tally[k] = (tally[k] || 0) + 1;
    const top = Object.entries(tally).filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return el('section', { class: 'cy-card' }, el('h3', {}, 'Past periods'),
      el('div', { class: 'cy-stats' }, el('div', {}, el('b', {}, f.cycle), f.learned ? 'day cycle, on average' : 'day cycle, for now'), el('div', {}, el('b', {}, f.period), f.learned ? 'day period, on average' : 'day period'),
        f.learned > 1 ? el('div', {}, el('b', {}, f.shortest === f.longest ? f.shortest : `${f.shortest}–${f.longest}`), 'days, shortest to longest') : null),
      f.learned < 3 ? el('p', { class: 'cy-small' }, 'Predictions get better after about three cycles are logged.') : null,
      f.learned >= 3 && (f.cycle < 21 || f.cycle > 35 || f.longest - f.shortest > 9) ? el('p', { class: 'cy-small' }, 'These cycles vary or fall outside the usual 21 to 35 days. Often that is nothing, but it is worth mentioning to a doctor.') : null,
      top.length ? el('p', { class: 'cy-small' }, 'Logged most often: ', top.map(([k, n]) => `${FEEL[k].join(' ')} (${n})`).join(', ')) : null,
      el('div', { class: 'cy-list' }, ...ps.slice(0, 12).map((x, i) => {
        const next = ps[i - 1], c = next ? gap(x.start, next.start) : null, L = x.end ? gap(x.start, x.end) + 1 : null;
        const open = !x.end && !(x.start === f.lastStart && f.ongoing);
        const inner = [el('span', {}, x.end ? span(x.start, x.end) : `${short(x.start)}${open ? ' – no end date yet' : ' – now'}`), el('span', { class: 'muted' }, [L ? days(L) : '', c ? `${c}-day cycle` : ''].filter(Boolean).join(' · '))];
        return own ? el('button', { class: 'cy-row', type: 'button', onclick: () => periodModal(x) }, ...inner, el('span', { class: 'cy-go' }, '✎')) : el('div', { class: 'cy-row' }, ...inner);
      })));
  }

  // ---------- page ----------
  function setup() {
    const o = otherName();
    const cyc = el('input', { type: 'number', inputmode: 'numeric', min: 15, max: 60, placeholder: '28' }), per = el('input', { type: 'number', inputmode: 'numeric', min: 1, max: 15, placeholder: '5' }), last = el('input', { type: 'date', max: todayISO() });
    let share = 'none'; const err = el('p', { class: 'err', hidden: true });
    return el('form', { class: 'cy-card cy-setup', onsubmit: async e => {
      e.preventDefault(); err.hidden = true;
      try {
        await api(q('/profile'), { method: 'PUT', body: { share, cycle_len: cyc.value, period_len: per.value } });
        if (last.value) await api(q('/periods'), { method: 'POST', body: { start: last.value } });
        view = 'mine'; await load(); toast('All set 🌸');
      } catch (ex) { err.textContent = ex.message; err.hidden = false; }
    } },
      el('h3', {}, 'Track my period'), el('p', { class: 'muted' }, 'Only you can add or change anything here. Skip whatever you are not sure about.'),
      el('div', { class: 'field' }, el('label', {}, 'First day of my last period'), last),
      el('div', { class: 'row2' }, el('div', { class: 'field' }, el('label', {}, 'Usual cycle (days)'), cyc), el('div', { class: 'field' }, el('label', {}, 'Period lasts (days)'), per)),
      el('div', { class: 'field' }, el('label', {}, `What can ${o} see?`), sharePick(share, v => (share = v))), err,
      el('button', { class: 'btn primary wide', type: 'submit' }, 'Start tracking'));
  }
  function sharePick(value, onpick) {
    const box = el('div', { class: 'cy-share', role: 'radiogroup' });
    for (const [k, [icon, title, text]] of Object.entries(SHARE)) box.append(el('button', { type: 'button', role: 'radio', 'aria-checked': String(k === value), class: k === value ? 'active' : '', onclick: e => {
      box.querySelectorAll('button').forEach(b => { const on = b === e.currentTarget; b.classList.toggle('active', on); b.setAttribute('aria-checked', String(on)); }); onpick(k);
    } }, el('span', { class: 'cy-share-i' }, icon), el('span', {}, el('b', {}, title), el('small', {}, text(otherName())))));
    return box;
  }

  let wantSetup = false;
  function render() {
    const body = $('#cycleBody'); if (!data || !S.me) return;
    const { mine, partner } = data, o = otherName(), p = shown(), own = p && p === mine;
    $('#cycleTitle').textContent = !p || own ? 'My cycle' : `${p.name}'s cycle`;
    $('#cycleSub').textContent = own ? `${SHARE[mine.share][0]} ${mine.share === 'none' ? 'Only you can see this' : `Shared with ${o}: ${SHARE[mine.share][1].toLowerCase()}`}` : p ? `Shared with you by ${p.name}` : 'Private by default';
    $('#cycleSettings').hidden = !own;
    const out = [];
    if (mine && partner) out.push(el('div', { class: 'chips cy-switch' }, ...[['mine', 'Mine'], ['partner', partner.name]].map(([k, t]) => el('button', { type: 'button', class: 'chip' + ((k === 'mine') === !!own ? ' active' : ''), onclick: () => { view = k; render(); } }, t))));
    if (p) {
      out.push(el('div', { class: 'cy-cols' }, el('div', { class: 'cy-col' }, hero(p, own), p.periods ? history(p, own) : null), el('div', { class: 'cy-col' }, calendar(p, own))));
      out.push(el('p', { class: 'cy-small cy-foot' }, 'Dates are estimates from past cycles. They are not birth control or medical advice.'));
    }
    if (!mine) {
      if (!p && !wantSetup) out.push(el('div', { class: 'empty-state cy-empty' }, el('div', { class: 'big' }, '🌸'),
        el('p', {}, `Nothing here yet. If ${o} wants to track, ${o} can set it up from their own login and choose what you see.`),
        el('button', { class: 'btn primary', type: 'button', onclick: () => { wantSetup = true; render(); } }, 'Track my own period')));
      else if (wantSetup) out.push(setup());
      else out.push(el('button', { class: 'link-btn', type: 'button', onclick: () => { wantSetup = true; render(); } }, 'Track my own too'));
    } else wantSetup = false;
    body.replaceChildren(...out);
  }

  // ---------- forms ----------
  function form(title, sub, fields, { onsave, ondelete, save = 'Save' }) {
    const err = el('p', { class: 'err', hidden: true }), btn = el('button', { class: 'btn primary', type: 'submit' }, save);
    const run = async (fn, msg) => { btn.disabled = true; err.hidden = true; try { await fn(); closeModal(); toast(msg); } catch (ex) { err.textContent = ex.message; err.hidden = false; btn.disabled = false; } };
    openModal(el('form', { onsubmit: e => { e.preventDefault(); run(onsave, 'Saved 🌸'); } }, el('h2', {}, title), sub ? el('p', { class: 'muted' }, sub) : null, ...fields, err,
      el('div', { class: 'modal-actions' }, ondelete ? el('button', { type: 'button', class: 'btn danger', onclick: () => { if (confirm(ondelete[1])) run(ondelete[0], 'Deleted'); } }, 'Delete') : null,
        el('div', { class: 'right' }, el('button', { type: 'button', class: 'btn ghost', 'data-close': true }, 'Cancel'), btn))));
  }
  const field = (label, input) => el('div', { class: 'field' }, el('label', {}, label), input);
  function periodModal(x = null, startDate = null) {
    const today = todayISO(), a = el('input', { type: 'date', max: today, value: x?.start || startDate || today, required: true }), b = el('input', { type: 'date', max: today, value: x?.end || '' });
    form(x ? 'Edit period' : 'Period started', x ? '' : 'Leave the last day empty if it is still going.', [el('div', { class: 'row2' }, field('First day', a), field('Last day', b))], {
      onsave: () => send(x ? 'PATCH' : 'POST', '/periods' + (x ? '/' + x.id : ''), { start: a.value, end: b.value || null }),
      ondelete: x ? [() => send('DELETE', '/periods/' + x.id), 'Delete this period?'] : null });
  }
  function endModal(p) {
    const x = p.periods.at(-1), b = el('input', { type: 'date', min: x.start, max: todayISO(), value: todayISO(), required: true });
    form('Period ended', `It started on ${nice(x.start)}.`, [field('Last day of bleeding', b)], { onsave: () => send('PATCH', '/periods/' + x.id, { end: b.value }) });
  }
  function dayModal(date) {
    const p = data.mine, log = p.days.find(d => d.date === date) || { flow: 0, feelings: [], note: '' }, on = new Set(log.feelings); let flow = log.flow;
    const f = p.forecast, inPeriod = p.periods.some(x => within(date, { start: x.start, end: x.end || (x.start === f.lastStart ? f.lastEnd : x.start) }));
    const seg = el('div', { class: 'seg' }, ...FLOW.map((t, i) => el('button', { type: 'button', class: i === flow ? 'active' : '', onclick: e => { flow = i; seg.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === e.currentTarget)); } }, t)));
    const pick = el('div', { class: 'cy-pick' }, ...Object.entries(FEEL).map(([k, v]) => el('button', { type: 'button', 'aria-pressed': String(on.has(k)), class: on.has(k) ? 'active' : '', onclick: e => { on.has(k) ? on.delete(k) : on.add(k); e.currentTarget.classList.toggle('active', on.has(k)); e.currentTarget.setAttribute('aria-pressed', String(on.has(k))); } }, v.join(' '))));
    const note = el('textarea', { placeholder: 'Anything to remember…', maxlength: 1000 }, log.note), had = p.days.includes(log);
    form(date === todayISO() ? 'How are you today?' : nice(date), '', [
      inPeriod ? null : el('button', { type: 'button', class: 'btn ghost sm cy-started', onclick: () => periodModal(null, date) }, '🌸 My period started this day'),
      field('Flow', seg), field('Feeling', pick), field('Note (only you ever see this)', note)], {
      onsave: () => send('PUT', '/days/' + date, { flow, feelings: [...on], note: note.value }),
      ondelete: had ? [() => send('PUT', '/days/' + date, {}), 'Clear what you logged for this day?'] : null });
  }
  function settingsModal() {
    const p = data.mine, o = otherName(); let share = p.share;
    const cyc = el('input', { type: 'number', inputmode: 'numeric', min: 15, max: 60, value: p.cycle_len }), per = el('input', { type: 'number', inputmode: 'numeric', min: 1, max: 15, value: p.period_len }), fert = el('input', { type: 'checkbox', checked: p.show_fertile });
    form('Tracker settings', '', [
      field(`What can ${o} see?`, sharePick(share, v => (share = v))),
      el('p', { class: 'cy-small' }, `You two share one passcode, so ${o} could still log in under your name. This keeps things out of sight, not locked away.`),
      el('div', { class: 'row2' }, field('Usual cycle (days)', cyc), field('Period lasts (days)', per)),
      el('p', { class: 'cy-small' }, 'Used until there are enough logged periods to work it out.'),
      el('label', { class: 'cy-check' }, fert, 'Show likely fertile days'),
      el('button', { type: 'button', class: 'btn sm danger cy-wipe', onclick: async () => {
        if (!confirm("Delete your whole tracker: every period, log and note? This can't be undone.")) return;
        await send('DELETE', ''); closeModal(); toast('Everything deleted');
      } }, 'Delete all my tracker data')], {
      onsave: () => send('PUT', '/profile', { share, cycle_len: cyc.value, period_len: per.value, show_fertile: fert.checked }) });
  }
  function init() { $('#cycleBtn').onclick = () => setTab('cycle'); $('#cycleSettings').onclick = settingsModal; }
  return { init, load, reset, mark, render };
})();
