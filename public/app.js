// ---------- tiny helpers ----------
const $ = s => document.querySelector(s);
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'style') n.style.cssText = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return n;
}
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const todayISO = () => iso(new Date());
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const nice = s => parseISO(s).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: parseISO(s).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined });
const niceTime = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : null;

const CATS = [
  ['Food & drinks', '🍜'], ['Cafés', '☕'], ['Outdoors', '🌿'], ['Chill at home', '🛋️'],
  ['Adventure', '🎢'], ['Culture & arts', '🎨'], ['Travel', '✈️'], ['Special occasion', '🥂'], ['Other', '💫']
];
const catEmoji = c => (CATS.find(x => x[0] === c) || CATS[CATS.length - 1])[1];
const STATUS_LABEL = { idea: 'Wishlist', planned: 'Planned', done: 'Done' };

// ---------- state ----------
const S = {
  config: { names: [], title: 'Our Little Space' }, me: null, icsPath: '',
  ideas: [], events: [], memories: [],
  tab: 'ideas', status: 'all', cat: 'all',
  month: new Date(new Date().getFullYear(), new Date().getMonth(), 1), selected: null,
};

async function api(path, { method = 'GET', body, form } = {}) {
  const opts = { method, credentials: 'same-origin', headers: {} };
  if (form) opts.body = form;
  else if (body !== undefined) { opts.body = JSON.stringify(body); opts.headers['Content-Type'] = 'application/json'; }
  const r = await fetch(path, opts);
  if (r.status === 401 && path !== '/api/login') { showLogin(); throw new Error('Not logged in'); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 2400);
}

// Shrink photos on the phone before upload: faster and saves space.
async function compress(file, max = 1800) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 1.5e6 && file.type === 'image/jpeg') return file;
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; }
}

// ---------- login ----------
function showLogin() {
  $('#app').hidden = true; $('#login').hidden = false;
  const box = $('#nameChoices'); box.replaceChildren();
  let chosen = localStorage.getItem('ds-name') || S.config.names[0];
  for (const n of S.config.names) {
    const b = el('button', { type: 'button', class: n === chosen ? 'active' : '', onclick: () => {
      chosen = n; box.querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b));
    } }, n);
    box.append(b);
  }
  $('#loginForm').onsubmit = async e => {
    e.preventDefault();
    $('#loginErr').hidden = true;
    try {
      await api('/api/login', { method: 'POST', body: { name: chosen, passcode: $('#passcode').value } });
      localStorage.setItem('ds-name', chosen);
      $('#passcode').value = '';
      start();
    } catch (err) { $('#loginErr').textContent = err.message; $('#loginErr').hidden = false; }
  };
}

async function start() {
  try {
    const me = await api('/api/me');
    S.me = me.name; S.icsPath = me.icsPath;
  } catch { return; }
  $('#login').hidden = true; $('#app').hidden = false;
  $('#meBtn').textContent = S.me.slice(0, 1).toUpperCase();
  await refresh();
}

async function refresh() {
  const [ideas, events, memories] = await Promise.all([api('/api/ideas'), api('/api/events'), api('/api/memories')]);
  S.ideas = ideas; S.events = events; S.memories = memories;
  render();
}

function render() {
  renderIdeas(); renderCalendar(); renderMemories();
}

// ---------- tabs ----------
$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('.tab'); if (!b) return;
  setTab(b.dataset.tab);
});
function setTab(t) {
  S.tab = t;
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x.dataset.tab === t));
  for (const id of ['ideas', 'calendar', 'memories']) $('#tab-' + id).hidden = id !== t;
  window.scrollTo({ top: 0 });
}

// ---------- ideas ----------
$('#statusChips').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b) return;
  S.status = b.dataset.status;
  document.querySelectorAll('#statusChips .chip').forEach(x => x.classList.toggle('active', x === b));
  renderIdeas();
});
$('#catFilter').append(el('option', { value: 'all' }, 'All categories'), ...CATS.map(([c, e]) => el('option', { value: c }, `${e}  ${c}`)));
$('#catFilter').addEventListener('change', e => { S.cat = e.target.value; renderIdeas(); });
$('#addIdeaBtn').onclick = () => ideaModal();
$('#surpriseBtn').onclick = surprise;

function filteredIdeas() {
  return S.ideas.filter(i =>
    (S.status === 'all' || (S.status === 'fav' ? i.fav : i.status === S.status)) &&
    (S.cat === 'all' || i.category === S.cat));
}

function costEl(n) {
  return el('span', { class: 'cost', title: ['Cheap', 'Moderate', 'Splurge'][n - 1] },
    '$'.repeat(n), el('span', { class: 'off' }, '$'.repeat(3 - n)));
}

function renderIdeas() {
  const list = filteredIdeas();
  const wish = S.ideas.filter(i => i.status === 'idea').length;
  const done = S.ideas.filter(i => i.status === 'done').length;
  $('#ideasCount').textContent = S.ideas.length ? `${wish} on the wishlist · ${done} done together` : 'Start your list ✨';
  const grid = $('#ideasGrid'); grid.replaceChildren();
  if (!list.length) {
    grid.append(el('div', { class: 'empty-state' },
      el('div', { class: 'big' }, S.ideas.length ? '🔍' : '💡'),
      S.ideas.length ? 'Nothing matches that filter.' : 'No ideas yet. Add the first one!'));
    return;
  }
  for (const i of list) grid.append(ideaCard(i));
}

function ideaCard(i) {
  const photo = i.photo
    ? el('div', { class: 'idea-photo', style: `background-image:url('/uploads/${encodeURIComponent(i.photo)}')` })
    : el('div', { class: 'idea-photo empty' }, catEmoji(i.category));
  const link = safeUrl(i.link);
  const next = i.status === 'idea'
    ? el('button', { class: 'btn ghost sm', onclick: () => eventModal({ title: i.title, idea_id: i.id }) }, '📅 Plan it')
    : i.status === 'planned'
      ? el('button', { class: 'btn ghost sm', onclick: () => doneModal(i) }, '✓ We did it')
      : el('button', { class: 'btn ghost sm', onclick: () => memoryModal({ idea_id: i.id }) }, '📸 Add photos');
  return el('article', { class: 'idea', 'data-id': i.id },
    photo,
    el('div', { class: 'idea-body' },
      el('div', { class: 'idea-top' },
        el('h3', {}, i.title),
        el('button', { class: 'fav' + (i.fav ? ' on' : ''), title: 'Favourite', onclick: () => patchIdea(i.id, { fav: i.fav ? '0' : '1' }) }, i.fav ? '♥' : '♡')),
      el('div', { class: 'meta' },
        el('span', { class: 'tag ' + i.status }, STATUS_LABEL[i.status]),
        el('span', { class: 'tag' }, `${catEmoji(i.category)} ${i.category}`),
        costEl(i.cost)),
      i.notes ? el('p', { class: 'notes' }, i.notes) : null,
      link ? el('a', { class: 'idea-link', href: link, target: '_blank', rel: 'noopener noreferrer' }, '🔗 ' + new URL(link).hostname.replace(/^www\./, '')) : null,
      el('div', { class: 'idea-foot' },
        el('span', { class: 'by' }, i.added_by ? `added by ${i.added_by}` : ''),
        el('div', { class: 'idea-actions' },
          next,
          el('button', { class: 'btn ghost sm', title: 'Edit', onclick: () => ideaModal(i) }, '✎')))));
}

async function patchIdea(id, fields) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  const updated = await api(`/api/ideas/${id}`, { method: 'PATCH', form: fd });
  S.ideas = S.ideas.map(x => (x.id === id ? updated : x));
  renderIdeas();
  return updated;
}

function surprise() {
  const pool = S.ideas.filter(i => i.status === 'idea');
  if (!pool.length) return toast('Add some wishlist ideas first!');
  const pick = pool[Math.floor(Math.random() * pool.length)];
  openModal(el('div', { class: 'surprise' },
    el('div', { class: 'big' }, catEmoji(pick.category)),
    el('p', { class: 'muted' }, 'How about…'),
    el('h2', {}, pick.title),
    pick.notes ? el('p', { class: 'notes' }, pick.notes) : null,
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn ghost', onclick: surprise }, '🎲 Another'),
      el('div', { class: 'right' },
        el('button', { class: 'btn primary', onclick: () => eventModal({ title: pick.title, idea_id: pick.id }) }, '📅 Plan it')))));
}

function ideaModal(i = null) {
  let cost = i?.cost || 1;
  let file = null, removePhoto = false;
  const title = el('input', { type: 'text', value: i?.title || '', placeholder: 'e.g. Sunset picnic at Marina Barrage', maxlength: 200, required: true });
  const cat = el('select', { class: 'select' }, ...CATS.map(([c, e]) => el('option', { value: c, selected: (i?.category || 'Food & drinks') === c }, `${e}  ${c}`)));
  const link = el('input', { type: 'url', value: i?.link || '', placeholder: 'https:// (optional)' });
  const notes = el('textarea', { placeholder: 'Details, where, what to bring…' }, i?.notes || '');
  const seg = el('div', { class: 'seg' }, ...[1, 2, 3].map(n => el('button', { type: 'button', class: n === cost ? 'active' : '', onclick: e => {
    cost = n; seg.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === e.currentTarget));
  } }, '$'.repeat(n))));
  const prev = el('div', { class: 'previews' });
  if (i?.photo) prev.append(el('img', { src: `/uploads/${encodeURIComponent(i.photo)}`, alt: '' }));
  const fileIn = el('input', { type: 'file', accept: 'image/*', onchange: async e => {
    const f = e.target.files[0]; if (!f) return;
    file = await compress(f); removePhoto = false;
    prev.replaceChildren(el('img', { src: URL.createObjectURL(file), alt: '' }));
  } });
  const err = el('p', { class: 'err', hidden: true });
  const save = el('button', { class: 'btn primary', type: 'submit' }, i ? 'Save' : 'Add idea');

  const form = el('form', { onsubmit: async e => {
    e.preventDefault();
    save.disabled = true; err.hidden = true;
    const fd = new FormData();
    fd.append('title', title.value); fd.append('category', cat.value); fd.append('cost', cost);
    fd.append('link', link.value.trim()); fd.append('notes', notes.value);
    if (file) fd.append('photo', file);
    if (removePhoto) fd.append('removePhoto', '1');
    try {
      const saved = await api(i ? `/api/ideas/${i.id}` : '/api/ideas', { method: i ? 'PATCH' : 'POST', form: fd });
      S.ideas = i ? S.ideas.map(x => (x.id === saved.id ? saved : x)) : [saved, ...S.ideas];
      closeModal(); renderIdeas(); toast(i ? 'Saved' : 'Idea added ✨');
    } catch (ex) { err.textContent = ex.message; err.hidden = false; save.disabled = false; }
  } },
    el('h2', {}, i ? 'Edit idea' : 'New date idea'),
    el('div', { class: 'field' }, el('label', {}, 'What'), title),
    el('div', { class: 'row2' },
      el('div', { class: 'field' }, el('label', {}, 'Category'), cat),
      el('div', { class: 'field' }, el('label', {}, 'Cost'), seg)),
    el('div', { class: 'field' }, el('label', {}, 'Link'), link),
    el('div', { class: 'field' }, el('label', {}, 'Notes'), notes),
    el('div', { class: 'field' }, el('label', {}, 'Inspo photo'),
      el('label', { class: 'drop' }, fileIn, '📷 Choose a photo'),
      prev,
      i?.photo ? el('button', { type: 'button', class: 'btn sm danger', onclick: () => { removePhoto = true; file = null; prev.replaceChildren(); } }, 'Remove photo') : null),
    err,
    el('div', { class: 'modal-actions' },
      i ? el('button', { type: 'button', class: 'btn danger', onclick: async () => {
        if (!confirm(`Delete "${i.title}"?`)) return;
        await api(`/api/ideas/${i.id}`, { method: 'DELETE' });
        S.ideas = S.ideas.filter(x => x.id !== i.id); closeModal(); renderIdeas(); toast('Deleted');
      } }, 'Delete') : null,
      el('div', { class: 'right' }, el('button', { type: 'button', class: 'btn ghost', 'data-close': true }, 'Cancel'), save)));
  openModal(form);
  if (!i) title.focus();
}

function doneModal(i) {
  openModal(el('div', {},
    el('h2', {}, 'Yay! 🎉'),
    el('p', { class: 'muted' }, `Mark "${i.title}" as done? You can add photos from it to Memories.`),
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn ghost', onclick: async () => { await patchIdea(i.id, { status: 'done' }); closeModal(); toast('Marked as done'); } }, 'Just mark done'),
      el('div', { class: 'right' },
        el('button', { class: 'btn primary', onclick: () => memoryModal({ idea_id: i.id, caption: i.title }) }, '📸 Add photos')))));
}

// ---------- calendar ----------
$('#prevMonth').onclick = () => { S.month = new Date(S.month.getFullYear(), S.month.getMonth() - 1, 1); renderCalendar(); };
$('#nextMonth').onclick = () => { S.month = new Date(S.month.getFullYear(), S.month.getMonth() + 1, 1); renderCalendar(); };
$('#todayBtn').onclick = () => { const n = new Date(); S.month = new Date(n.getFullYear(), n.getMonth(), 1); S.selected = null; renderCalendar(); };
$('#addEventBtn').onclick = () => eventModal({ date: S.selected || todayISO() });

function renderCalendar() {
  const m = S.month, today = todayISO();
  $('#monthLabel').textContent = `${MONTHS[m.getMonth()]} ${m.getFullYear()}`;
  const upcoming = S.events.filter(e => e.date >= today);
  if (upcoming.length) {
    const days = Math.round((parseISO(upcoming[0].date) - parseISO(today)) / 864e5);
    $('#nextDate').textContent = days === 0 ? `Today: ${upcoming[0].title} 💕` : `Next date in ${days} day${days > 1 ? 's' : ''}: ${upcoming[0].title}`;
  } else $('#nextDate').textContent = 'Nothing planned yet. Pick a day!';

  const byDay = {};
  for (const e of S.events) (byDay[e.date] ||= []).push(e);
  const grid = $('#calGrid'); grid.replaceChildren();
  const start = new Date(m); start.setDate(1 - ((m.getDay() + 6) % 7));
  for (let k = 0; k < 42; k++) {
    const d = new Date(start); d.setDate(start.getDate() + k);
    if (k >= 35 && d.getMonth() !== m.getMonth()) break;
    const key = iso(d), evs = byDay[key] || [], past = key < today;
    grid.append(el('button', {
      class: ['day', d.getMonth() !== m.getMonth() && 'other', key === today && 'today', key === S.selected && 'selected'].filter(Boolean).join(' '),
      onclick: () => { S.selected = S.selected === key ? null : key; renderCalendar(); },
      ondblclick: () => eventModal({ date: key }),
    },
      el('span', { class: 'num' }, d.getDate()),
      ...evs.slice(0, 2).map(e => el('span', { class: 'ev-pill' + (past ? ' past' : '') }, e.title)),
      evs.length > 2 ? el('span', { class: 'ev-more' }, `+${evs.length - 2} more`) : null,
      evs.length ? el('span', { class: 'ev-dot' }, ...evs.slice(0, 3).map(() => el('i', { class: past ? 'past' : '' }))) : null));
  }

  const list = $('#agendaList'); list.replaceChildren();
  let items;
  if (S.selected) {
    $('#agendaTitle').textContent = nice(S.selected);
    items = byDay[S.selected] || [];
  } else {
    $('#agendaTitle').textContent = 'Coming up';
    items = upcoming.slice(0, 10);
  }
  if (!items.length) list.append(el('p', { class: 'ag-empty' }, S.selected ? 'Nothing on this day.' : 'No plans yet.'));
  for (const e of items) list.append(agendaItem(e, e.date < today));
  if (S.selected) list.append(el('button', { class: 'btn ghost sm', style: 'margin-top:10px', onclick: () => eventModal({ date: S.selected }) }, '+ Add plan on this day'));
}

function agendaItem(e, past) {
  const d = parseISO(e.date);
  const idea = e.idea_id ? S.ideas.find(i => i.id === e.idea_id) : null;
  return el('div', { class: 'ag-item' + (past ? ' past' : '') },
    el('div', { class: 'ag-date' }, el('span', { class: 'd' }, d.getDate()), el('span', { class: 'm' }, MONTHS[d.getMonth()].slice(0, 3))),
    el('div', { class: 'ag-main' },
      el('div', { class: 'ag-title' }, e.title),
      el('div', { class: 'ag-sub' }, [e.time ? niceTime(e.time) : 'Any time', e.added_by ? `by ${e.added_by}` : ''].filter(Boolean).join(' · ')),
      e.notes ? el('div', { class: 'ag-sub' }, e.notes) : null,
      el('div', { class: 'ag-btns' },
        el('button', { class: 'btn sm', onclick: () => eventModal(e) }, 'Edit'),
        past || idea?.status === 'planned' ? el('button', { class: 'btn sm', onclick: () => memoryModal({ idea_id: e.idea_id, date: e.date, caption: e.title }) }, '📸 Photos') : null)));
}

function eventModal(e = {}) {
  const editing = !!e.id;
  const title = el('input', { type: 'text', value: e.title || '', placeholder: 'e.g. Dinner at that new place', maxlength: 200, required: true });
  const date = el('input', { type: 'date', value: e.date || todayISO(), required: true });
  const time = el('input', { type: 'time', value: e.time || '' });
  const notes = el('textarea', { placeholder: 'Reservation, address, dress code…' }, e.notes || '');
  const ideaSel = el('select', { class: 'select', disabled: editing },
    el('option', { value: '' }, '— none —'),
    ...S.ideas.filter(i => i.status !== 'done' || i.id === e.idea_id).map(i => el('option', { value: i.id, selected: i.id === e.idea_id }, i.title)));
  ideaSel.onchange = () => { const i = S.ideas.find(x => x.id === +ideaSel.value); if (i && !title.value) title.value = i.title; };
  const err = el('p', { class: 'err', hidden: true });
  const save = el('button', { class: 'btn primary', type: 'submit' }, editing ? 'Save' : 'Add to calendar');
  const form = el('form', { onsubmit: async ev => {
    ev.preventDefault(); save.disabled = true; err.hidden = true;
    const body = { title: title.value, date: date.value, time: time.value, notes: notes.value, idea_id: ideaSel.value || null };
    try {
      await api(editing ? `/api/events/${e.id}` : '/api/events', { method: editing ? 'PATCH' : 'POST', body });
      closeModal(); await refresh();
      S.month = new Date(parseISO(date.value).getFullYear(), parseISO(date.value).getMonth(), 1);
      renderCalendar(); toast(editing ? 'Saved' : 'Added to calendar 📅');
    } catch (ex) { err.textContent = ex.message; err.hidden = false; save.disabled = false; }
  } },
    el('h2', {}, editing ? 'Edit plan' : 'Plan a date'),
    el('div', { class: 'field' }, el('label', {}, 'What'), title),
    el('div', { class: 'row2' },
      el('div', { class: 'field' }, el('label', {}, 'Date'), date),
      el('div', { class: 'field' }, el('label', {}, 'Time (optional)'), time)),
    el('div', { class: 'field' }, el('label', {}, 'From our ideas'), ideaSel),
    el('div', { class: 'field' }, el('label', {}, 'Notes'), notes),
    err,
    el('div', { class: 'modal-actions' },
      editing ? el('button', { type: 'button', class: 'btn danger', onclick: async () => {
        if (!confirm('Delete this plan?')) return;
        await api(`/api/events/${e.id}`, { method: 'DELETE' }); closeModal(); await refresh(); toast('Deleted');
      } }, 'Delete') : null,
      el('div', { class: 'right' }, el('button', { type: 'button', class: 'btn ghost', 'data-close': true }, 'Cancel'), save)));
  openModal(form);
}

// ---------- memories ----------
$('#addMemBtn').onclick = () => memoryModal();

function renderMemories() {
  $('#memCount').textContent = S.memories.length ? `${S.memories.length} photo${S.memories.length > 1 ? 's' : ''} of us` : 'Our story, one photo at a time';
  const grid = $('#memGrid'); grid.replaceChildren();
  if (!S.memories.length) {
    grid.append(el('div', { class: 'empty-state', style: 'column-span:all' }, el('div', { class: 'big' }, '📸'), 'No memories yet. Add your favourite photo of you two!'));
    return;
  }
  S.memories.forEach((m, idx) => grid.append(el('figure', { class: 'mem', onclick: () => openLightbox(idx) },
    el('img', { src: `/uploads/${encodeURIComponent(m.photo)}`, alt: m.caption || '', loading: 'lazy' }),
    el('button', { class: 'del', title: 'Delete', onclick: async ev => {
      ev.stopPropagation();
      if (!confirm('Delete this photo?')) return;
      await api(`/api/memories/${m.id}`, { method: 'DELETE' });
      S.memories = S.memories.filter(x => x.id !== m.id); renderMemories();
    } }, '🗑'),
    (m.caption || m.date) ? el('figcaption', { class: 'mem-cap' },
      m.caption ? el('p', {}, m.caption) : null,
      el('span', { class: 'when' }, [m.date ? nice(m.date) : '', m.added_by ? `by ${m.added_by}` : ''].filter(Boolean).join(' · '))) : null)));
}

function memoryModal(p = {}) {
  let files = [];
  const prev = el('div', { class: 'previews' });
  const fileIn = el('input', { type: 'file', accept: 'image/*', multiple: true, onchange: async e => {
    const picked = [...e.target.files].slice(0, 20);
    pickLabel.textContent = `Preparing ${picked.length} photo${picked.length > 1 ? 's' : ''}…`;
    files = await Promise.all(picked.map(f => compress(f)));
    prev.replaceChildren(...files.map(f => el('img', { src: URL.createObjectURL(f), alt: '' })));
    pickLabel.textContent = `📷 ${files.length} selected (tap to change)`;
  } });
  const pickLabel = el('span', {}, '📷 Choose photos (up to 20)');
  const caption = el('input', { type: 'text', value: p.caption || '', placeholder: 'A little caption', maxlength: 500 });
  const date = el('input', { type: 'date', value: p.date || todayISO() });
  const ideaSel = el('select', { class: 'select' }, el('option', { value: '' }, '— none —'),
    ...S.ideas.map(i => el('option', { value: i.id, selected: i.id === p.idea_id }, i.title)));
  const err = el('p', { class: 'err', hidden: true });
  const save = el('button', { class: 'btn primary', type: 'submit' }, 'Save memories');
  const form = el('form', { onsubmit: async e => {
    e.preventDefault();
    if (!files.length) { err.textContent = 'Pick at least one photo'; err.hidden = false; return; }
    save.disabled = true; save.textContent = 'Uploading…'; err.hidden = true;
    const fd = new FormData();
    files.forEach(f => fd.append('photos', f));
    fd.append('caption', caption.value); fd.append('date', date.value);
    if (ideaSel.value) fd.append('idea_id', ideaSel.value);
    try {
      await api('/api/memories', { method: 'POST', form: fd });
      closeModal(); await refresh(); setTab('memories'); toast('Memories saved 💕');
    } catch (ex) { err.textContent = ex.message; err.hidden = false; save.disabled = false; save.textContent = 'Save memories'; }
  } },
    el('h2', {}, 'Add memories'),
    el('div', { class: 'field' }, el('label', { class: 'drop' }, fileIn, pickLabel), prev),
    el('div', { class: 'field' }, el('label', {}, 'Caption'), caption),
    el('div', { class: 'row2' },
      el('div', { class: 'field' }, el('label', {}, 'When'), date),
      el('div', { class: 'field' }, el('label', {}, 'Which date idea?'), ideaSel)),
    err,
    el('div', { class: 'modal-actions' }, el('div', { class: 'right' }, el('button', { type: 'button', class: 'btn ghost', 'data-close': true }, 'Cancel'), save)));
  openModal(form);
}

// ---------- lightbox ----------
let lbIdx = 0;
function openLightbox(i) { lbIdx = i; showLb(); $('#lightbox').hidden = false; }
function showLb() {
  const m = S.memories[lbIdx]; if (!m) return;
  $('#lbImg').src = `/uploads/${encodeURIComponent(m.photo)}`;
  $('#lbCap').textContent = [m.caption, m.date ? nice(m.date) : ''].filter(Boolean).join(' · ');
}
const lbMove = d => { lbIdx = (lbIdx + d + S.memories.length) % S.memories.length; showLb(); };
$('#lbClose').onclick = () => ($('#lightbox').hidden = true);
$('#lbPrev').onclick = () => lbMove(-1);
$('#lbNext').onclick = () => lbMove(1);
$('#lightbox').addEventListener('click', e => { if (e.target.id === 'lightbox') $('#lightbox').hidden = true; });
let touchX = null;
$('#lightbox').addEventListener('touchstart', e => (touchX = e.touches[0].clientX), { passive: true });
$('#lightbox').addEventListener('touchend', e => {
  if (touchX == null) return; const dx = e.changedTouches[0].clientX - touchX; touchX = null;
  if (Math.abs(dx) > 50) lbMove(dx < 0 ? 1 : -1);
});

// ---------- modal ----------
function openModal(content) { $('#modalBody').replaceChildren(content); $('#modal').hidden = false; }
function closeModal() { $('#modal').hidden = true; $('#modalBody').replaceChildren(); }
$('#modal').addEventListener('click', e => { if (e.target.closest('[data-close]')) closeModal(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('#lightbox').hidden) $('#lightbox').hidden = true; else closeModal(); }
  if (!$('#lightbox').hidden && e.key === 'ArrowLeft') lbMove(-1);
  if (!$('#lightbox').hidden && e.key === 'ArrowRight') lbMove(1);
});

// ---------- settings ----------
$('#meBtn').onclick = () => {
  const url = location.origin + S.icsPath;
  const input = el('input', { type: 'text', value: url, readonly: true, onclick: e => e.target.select() });
  openModal(el('div', { class: 'settings' },
    el('h2', {}, `Hi ${S.me} 👋`),
    el('h3', { style: 'margin-top:18px' }, 'See our plans in your phone calendar'),
    el('p', { class: 'muted' }, 'Copy this link and subscribe to it. iPhone: Settings → Calendar → Accounts → Add Account → Other → Add Subscribed Calendar. Google Calendar: Other calendars → + → From URL. Keep this link private.'),
    el('div', { class: 'copybox' }, input, el('button', { class: 'btn ghost sm', onclick: async () => {
      try { await navigator.clipboard.writeText(url); toast('Copied'); } catch { input.select(); }
    } }, 'Copy')),
    el('p', { class: 'muted', style: 'margin-top:16px' }, 'Tip: on your phone, use "Add to Home Screen" so this opens like an app.'),
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn danger', onclick: async () => { await api('/api/logout', { method: 'POST' }); closeModal(); showLogin(); } }, 'Log out'))));
};

// Keep in sync with what the other person adds.
setInterval(() => { if (S.me && document.visibilityState === 'visible' && $('#modal').hidden) refresh().catch(() => {}); }, 20000);
document.addEventListener('visibilitychange', () => { if (S.me && document.visibilityState === 'visible') refresh().catch(() => {}); });

// ---------- boot ----------
(async () => {
  try {
    S.config = await (await fetch('/api/config')).json();
    document.title = S.config.title;
    document.querySelectorAll('.site-title').forEach(n => (n.textContent = S.config.title));
  } catch {}
  const r = await fetch('/api/me', { credentials: 'same-origin' });
  if (r.ok) start(); else showLogin();
})();
