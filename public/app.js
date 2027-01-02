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
  ideas: [], events: [], memories: [], albums: [], album: null,
  tab: 'home', status: 'all', cat: 'all', settings: {}, counterMode: 0, modId: null,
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
  mountScene();
  await refresh();
  scrollSceneToUs();
  requestAnimationFrame(() => FX.movePill($('#tabs')));
  if (document.fonts) document.fonts.ready.then(() => FX.movePill($('#tabs')));
}

async function refresh() {
  const [ideas, events, memories, albums, settings, notes] = await Promise.all([api('/api/ideas'), api('/api/events'), api('/api/memories'), api('/api/albums'), api('/api/settings'), api('/api/notes').catch(() => S.notes || [])]);
  S.ideas = ideas; S.events = events; S.memories = memories; S.albums = albums; S.settings = settings; S.notes = notes;
  render();
  renderNotesBadge();
  Cycle.load().catch(() => {});
  loadDaily().catch(() => {});
}

function render() {
  renderIdeas(); renderCalendar(); renderMemories(); renderHome();
}

// ---------- tabs ----------
$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('.tab'); if (!b) return;
  setTab(b.dataset.tab);
});
function setTab(t) {
  const changed = S.tab !== t;
  S.tab = t;
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x.dataset.tab === t));
  for (const id of ['home', 'ideas', 'calendar', 'memories', 'cycle']) $('#tab-' + id).hidden = id !== t;
  $('#homeFab').hidden = t === 'home';
  layoutHome();
  FX.movePill($('#tabs'));
  if (changed) {
    const panel = $('#tab-' + t);
    panel.classList.remove('enter'); void panel.offsetWidth; panel.classList.add('enter');
    if (t === 'home') { renderHome(true); requestAnimationFrame(scrollSceneToUs); }
  }
  window.scrollTo({ top: 0 });
}
addEventListener('resize', () => FX.movePill($('#tabs')));
$('#brandBtn').onclick = () => setTab('home');
$('#homeFab').onclick = () => setTab('home');
FX.initTilt();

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
      : el('button', { class: 'btn ghost sm', onclick: () => memoryModal({ idea_id: i.id, title: i.title }) }, '📸 Add photos');
  return el('article', { class: 'idea tilt', 'data-id': i.id },
    photo,
    el('div', { class: 'idea-body' },
      el('div', { class: 'idea-top' },
        el('h3', {}, i.title),
        el('button', { class: 'fav' + (i.fav ? ' on' : ''), title: 'Favourite', onclick: e => { if (!i.fav) { FX.burst(e.clientX, e.clientY); FX.pop(e.currentTarget); } patchIdea(i.id, { fav: i.fav ? '0' : '1' }); } }, i.fav ? '♥' : '♡')),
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
  FX.confetti();
  openModal(el('div', {},
    el('h2', {}, 'Yay! 🎉'),
    el('p', { class: 'muted' }, `Mark "${i.title}" as done? You can add photos from it to Memories.`),
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn ghost', onclick: async () => { await patchIdea(i.id, { status: 'done' }); closeModal(); toast('Marked as done'); } }, 'Just mark done'),
      el('div', { class: 'right' },
        el('button', { class: 'btn primary', onclick: () => memoryModal({ idea_id: i.id, title: i.title }) }, '📸 Add photos')))));
}

// ---------- calendar ----------
const slideCal = dir => { const g = $('#calGrid'); g.classList.remove('slide-l', 'slide-r'); void g.offsetWidth; g.classList.add(dir); };
$('#prevMonth').onclick = () => { S.month = new Date(S.month.getFullYear(), S.month.getMonth() - 1, 1); renderCalendar(); slideCal('slide-r'); };
$('#nextMonth').onclick = () => { S.month = new Date(S.month.getFullYear(), S.month.getMonth() + 1, 1); renderCalendar(); slideCal('slide-l'); };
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
      Cycle.mark(key) ? el('span', { class: 'cyc-mark ' + Cycle.mark(key), title: Cycle.mark(key) === 'on' ? 'Period' : 'Period expected' }) : null,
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
        past || idea?.status === 'planned' ? el('button', { class: 'btn sm', onclick: () => memoryModal({ idea_id: e.idea_id, date: e.date, title: e.title }) }, '📸 Photos') : null)));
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

// ---------- memories (albums) ----------
$('#addMemBtn').onclick = () => memoryModal();
$('#memBack').onclick = () => openAlbum(null);

const photoUrl = m => `/uploads/${encodeURIComponent(m.photo)}`;
const albumPhotos = id => S.memories.filter(m => m.album_id === id);
function albumCover(a) {
  const ps = albumPhotos(a.id);
  return ps.find(m => m.id === a.cover) || ps[0] || null;
}

function openAlbum(id) {
  S.album = id;
  renderMemories();
  window.scrollTo({ top: 0 });
}

function renderMemories() {
  if (S.album && !S.albums.some(a => a.id === S.album)) S.album = null;
  $('#memListHead').hidden = !!S.album;
  $('#memAlbumHead').hidden = !S.album;
  return S.album ? renderAlbum(S.albums.find(a => a.id === S.album)) : renderAlbumList();
}

function renderAlbumList() {
  const n = S.memories.length, k = S.albums.length;
  $('#memCount').textContent = k ? `${k} album${k > 1 ? 's' : ''} · ${n} photo${n !== 1 ? 's' : ''} of us` : 'Our story, one date at a time';
  const grid = $('#memGrid'); grid.className = 'album-grid'; grid.replaceChildren();
  if (!k) {
    grid.append(el('div', { class: 'empty-state' }, el('div', { class: 'big' }, '📸'), 'No memories yet. Make an album for your first date!'));
    return;
  }
  for (const a of S.albums) {
    const ps = albumPhotos(a.id), cover = albumCover(a);
    const stack = cover ? [cover, ...ps.filter(m => m !== cover).slice(0, 2)] : [];
    grid.append(el('article', { class: 'album tilt', onclick: () => openAlbum(a.id) },
      el('div', { class: 'stack' },
        stack.length ? stack.map((m, k) => el('img', { class: `st st${k}`, src: photoUrl(m), alt: '', loading: 'lazy' })).reverse()
          : el('div', { class: 'album-empty' }, '📷'),
        el('span', { class: 'album-count' }, `${ps.length} 📷`)),
      el('div', { class: 'album-body' },
        el('h3', {}, a.title),
        el('span', { class: 'when' }, [a.date ? nice(a.date) : '', a.added_by ? `by ${a.added_by}` : ''].filter(Boolean).join(' · ')))));
  }
}

function renderAlbum(a) {
  const ps = albumPhotos(a.id);
  $('#albumTitle').textContent = a.title;
  $('#albumMeta').textContent = [a.date ? nice(a.date) : '', `${ps.length} photo${ps.length !== 1 ? 's' : ''}`].filter(Boolean).join(' · ');
  $('#albumNotes').textContent = a.notes || '';
  $('#albumNotes').hidden = !a.notes;
  $('#albumAdd').onclick = () => memoryModal({ album_id: a.id });
  $('#albumEdit').onclick = () => albumModal(a);
  const grid = $('#memGrid'); grid.className = 'mem-grid'; grid.replaceChildren();
  if (!ps.length) {
    grid.append(el('div', { class: 'empty-state', style: 'column-span:all' }, el('div', { class: 'big' }, '📷'), 'No photos in this album yet.'));
    return;
  }
  const coverId = albumCover(a)?.id;
  ps.forEach((m, idx) => grid.append(el('figure', { class: 'mem', onclick: () => openLightbox(ps, idx) },
    el('img', { src: photoUrl(m), alt: m.caption || '', loading: 'lazy' }),
    el('div', { class: 'mem-tools' },
      el('button', { class: 'tool' + (m.id === coverId ? ' on' : ''), title: 'Use as album cover', onclick: async ev => {
        ev.stopPropagation();
        const up = await api(`/api/albums/${a.id}`, { method: 'PATCH', body: { cover: m.id } });
        S.albums = S.albums.map(x => (x.id === up.id ? up : x)); renderMemories(); toast('Cover updated');
      } }, '★'),
      el('button', { class: 'tool', title: 'Delete photo', onclick: async ev => {
        ev.stopPropagation();
        if (!confirm('Delete this photo?')) return;
        await api(`/api/memories/${m.id}`, { method: 'DELETE' });
        S.memories = S.memories.filter(x => x.id !== m.id); renderMemories();
      } }, '🗑')),
    m.caption ? el('figcaption', { class: 'mem-cap' }, el('p', {}, m.caption)) : null)));
}

function albumModal(a) {
  const title = el('input', { type: 'text', value: a.title, maxlength: 200, required: true });
  const date = el('input', { type: 'date', value: a.date || '' });
  const notes = el('textarea', { placeholder: 'What made it special…' }, a.notes || '');
  const place = placeInput(a.place || '');
  const err = el('p', { class: 'err', hidden: true });
  openModal(el('form', { onsubmit: async e => {
    e.preventDefault();
    try {
      const pl = findPlace(place.value);
      const up = await api(`/api/albums/${a.id}`, { method: 'PATCH', body: { title: title.value, date: date.value, notes: notes.value,
        place: pl ? pl[0] : place.value.trim(), lat: pl ? pl[1] : null, lng: pl ? pl[2] : null } });
      S.albums = S.albums.map(x => (x.id === up.id ? up : x));
      closeModal(); await refresh(); toast('Saved');
    } catch (ex) { err.textContent = ex.message; err.hidden = false; }
  } },
    el('h2', {}, 'Edit album'),
    el('div', { class: 'field' }, el('label', {}, 'Name'), title),
    el('div', { class: 'field' }, el('label', {}, 'Date'), date),
    el('div', { class: 'field' }, el('label', {}, 'Notes'), notes),
    el('div', { class: 'field' }, el('label', {}, 'Where was this? 📍'), place,
      el('p', { class: 'muted hint' }, 'Pick a place from the list to pin it on the travel globe.')),
    err,
    el('div', { class: 'modal-actions' },
      el('button', { type: 'button', class: 'btn danger', onclick: async () => {
        const n = albumPhotos(a.id).length;
        if (!confirm(`Delete "${a.title}" and its ${n} photo${n !== 1 ? 's' : ''}? This can't be undone.`)) return;
        await api(`/api/albums/${a.id}`, { method: 'DELETE' });
        closeModal(); S.album = null; await refresh(); toast('Album deleted');
      } }, 'Delete album'),
      el('div', { class: 'right' }, el('button', { type: 'button', class: 'btn ghost', 'data-close': true }, 'Cancel'),
        el('button', { class: 'btn primary', type: 'submit' }, 'Save')))));
}

// Places for the travel globe (list in places.js, so trip names never leave the site)
const findPlace = v => { const q = (v || '').trim().toLowerCase(); return q ? (window.PLACES || []).find(p => p[0].toLowerCase() === q || p[0].split(',')[0].toLowerCase() === q) : null; };
function placeInput(value) {
  if (!document.getElementById('placesList')) {
    document.body.append(el('datalist', { id: 'placesList' }, ...(window.PLACES || []).map(p => el('option', { value: p[0] }))));
  }
  return el('input', { type: 'text', value, list: 'placesList', maxlength: 120, placeholder: 'e.g. Tokyo, Japan', autocomplete: 'off' });
}

// p: { album_id } to add to an album, or { idea_id, title, date } to prefill a new one
function memoryModal(p = {}) {
  if (!p.album_id && p.idea_id) {
    const existing = S.albums.find(a => a.idea_id === p.idea_id);
    if (existing) p = { album_id: existing.id };
  }
  const fixed = p.album_id ? S.albums.find(a => a.id === p.album_id) : null;
  let files = [];
  const prev = el('div', { class: 'previews' });
  const pickLabel = el('span', {}, '📷 Choose photos (up to 30)');
  const fileIn = el('input', { type: 'file', accept: 'image/*', multiple: true, onchange: async e => {
    const picked = [...e.target.files].slice(0, 30);
    if (!picked.length) return;
    pickLabel.textContent = `Preparing ${picked.length} photo${picked.length > 1 ? 's' : ''}…`;
    files = await Promise.all(picked.map(f => compress(f)));
    prev.replaceChildren(...files.map(f => el('img', { src: URL.createObjectURL(f), alt: '' })));
    pickLabel.textContent = `📷 ${files.length} selected (tap to change)`;
  } });

  const albumSel = el('select', { class: 'select' },
    el('option', { value: '' }, '＋ New album'),
    ...S.albums.map(a => el('option', { value: a.id }, a.title + (a.date ? ` · ${nice(a.date)}` : ''))));
  const title = el('input', { type: 'text', value: p.title || '', placeholder: 'e.g. Our first date 💕', maxlength: 200 });
  const date = el('input', { type: 'date', value: p.date || todayISO() });
  const ideaSel = el('select', { class: 'select' }, el('option', { value: '' }, '— none —'),
    ...S.ideas.map(i => el('option', { value: i.id, selected: i.id === p.idea_id }, i.title)));
  ideaSel.onchange = () => { const i = S.ideas.find(x => x.id === +ideaSel.value); if (i && !title.value) title.value = i.title; };
  const newFields = el('div', {},
    el('div', { class: 'field' }, el('label', {}, 'Album name'), title),
    el('div', { class: 'row2' },
      el('div', { class: 'field' }, el('label', {}, 'When'), date),
      el('div', { class: 'field' }, el('label', {}, 'Which date idea?'), ideaSel)));
  albumSel.onchange = () => (newFields.hidden = !!albumSel.value);

  const err = el('p', { class: 'err', hidden: true });
  const save = el('button', { class: 'btn primary', type: 'submit' }, 'Upload');
  const form = el('form', { onsubmit: async e => {
    e.preventDefault();
    if (!files.length) { err.textContent = 'Pick at least one photo'; err.hidden = false; return; }
    const albumId = fixed ? fixed.id : albumSel.value;
    if (!albumId && !title.value.trim()) { err.textContent = 'Give the album a name'; err.hidden = false; return; }
    save.disabled = true; save.textContent = 'Uploading…'; err.hidden = true;
    const fd = new FormData();
    files.forEach(f => fd.append('photos', f));
    if (albumId) fd.append('album_id', albumId);
    else { fd.append('title', title.value); fd.append('date', date.value); if (ideaSel.value) fd.append('idea_id', ideaSel.value); }
    try {
      const r = await api('/api/memories', { method: 'POST', form: fd });
      closeModal(); await refresh(); setTab('memories'); openAlbum(r.album_id); toast('Photos added 💕');
    } catch (ex) { err.textContent = ex.message; err.hidden = false; save.disabled = false; save.textContent = 'Upload'; }
  } },
    el('h2', {}, fixed ? `Add to "${fixed.title}"` : 'Add memories'),
    el('div', { class: 'field' }, el('label', { class: 'drop' }, fileIn, pickLabel), prev),
    fixed ? null : el('div', { class: 'field' }, el('label', {}, 'Album'), albumSel),
    fixed ? null : newFields,
    err,
    el('div', { class: 'modal-actions' }, el('div', { class: 'right' }, el('button', { type: 'button', class: 'btn ghost', 'data-close': true }, 'Cancel'), save)));
  openModal(form);
}

// ---------- lightbox ----------
let lbList = [], lbIdx = 0;
function openLightbox(list, i) { lbList = list; lbIdx = i; showLb(); $('#lightbox').hidden = false; }
function showLb() {
  const m = lbList[lbIdx]; if (!m) return;
  $('#lbImg').src = photoUrl(m);
  const a = S.albums.find(x => x.id === m.album_id);
  $('#lbCap').textContent = [m.caption || a?.title, `${lbIdx + 1} / ${lbList.length}`].filter(Boolean).join(' · ');
}
const lbMove = d => { lbIdx = (lbIdx + d + lbList.length) % lbList.length; showLb(); };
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

// ---------- home ----------
const COUNTER_MODES = ['days', 'weeks', 'months', 'hours'];
const longDate = s => parseISO(s).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
const daysTogether = since => Math.round((parseISO(todayISO()) - parseISO(since)) / 864e5) + 1;
function monthsTogether(since) {
  const s = parseISO(since), t = new Date();
  let m = (t.getFullYear() - s.getFullYear()) * 12 + t.getMonth() - s.getMonth();
  if (t.getDate() < s.getDate()) m--;
  return Math.max(0, m);
}

function renderHome(animate = false) {
  const since = S.settings.together_since;
  $('#homeSetup').hidden = !!since;
  $('#homeMain').hidden = !since;
  layoutHome();
  if (!since) return;

  const h = new Date().getHours();
  $('#heroHi').textContent = `${h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}, ${S.me} ${h < 5 || h >= 19 ? '🌙' : '☀️'}`;
  $('#sinceText').textContent = `since ${longDate(since)}`;
  renderCounter(animate);

  // Anniversaries and milestones
  const s = parseISO(since), t = new Date(), days = daysTogether(since), months = monthsTogether(since);
  let msg = '';
  if (iso(t) !== since && t.getDate() === s.getDate() && months > 0)
    msg = months % 12 === 0 ? `Happy ${months / 12}-year anniversary! 🎉` : `Happy ${months}-month anniversary! 💕`;
  else if (days % 100 === 0) msg = `Day ${days.toLocaleString()}! Something new just appeared on our island 🌱`;
  const sn = seasonNow();
  if (sn.bday?.length) msg = `Happy birthday, ${sn.bday.map(i => S.config.names[i]).join(' & ')}! 🎂`;
  else if (!msg && sn.xmasDay) msg = 'Merry Christmas! 🎄';
  else if (!msg && sn.newyear) msg = 'Happy New Year! 🎆';
  else if (!msg && sn.newyearEve) msg = "Happy New Year's Eve! 🥂";
  else if (!msg && sn.cnyDay) msg = 'Happy Lunar New Year! 🧧';
  else if (!msg && sn.valentineDay) msg = "Happy Valentine's Day! 💘";
  $('#anniv').textContent = msg;
  $('#anniv').hidden = !msg;
  const next = Math.ceil(days / 100) * 100 === days ? days + 100 : Math.ceil(days / 100) * 100, left = next - days;
  $('#growHint').textContent = `🌱 Something new grows on our island in ${left} day${left === 1 ? '' : 's'}`;
  $('#growHint').hidden = !active3d() && view !== '3d';

  updateScene();
}

let sceneTod = null, sceneKey = '';
// Home is full screen: measure the header and phone tab bar, then fit the world to what's left.
function layoutHome() {
  const on = S.tab === 'home' && !!S.settings.together_since && !!S.me;
  document.body.classList.toggle('home-mode', on);
  const tabs = $('#tabs'), fixedTabs = getComputedStyle(tabs).position === 'fixed';
  document.documentElement.style.setProperty('--header-h', $('.top').offsetHeight + 'px');
  document.documentElement.style.setProperty('--tabbar-h', (fixedTabs ? tabs.offsetHeight : 0) + 'px');
  if (on) { Scene.fit(); }
  syncChrome();
}
// Tint the phone's status bar / overscroll with the sky on Home, cream elsewhere.
const SKY_TOP = { morning: '#ffc4ad', day: '#8fc8f2', evening: '#8a74c4', night: '#0b1233' };
function syncChrome() {
  const home = document.body.classList.contains('home-mode');
  const c = home ? (SKY_TOP[sceneTod || Scene.timeOfDay()] || '#fbf5ef') : '#fbf5ef';
  let m = document.querySelector('meta[name=theme-color]');
  if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.append(m); }
  if (m.content !== c) m.content = c;
  document.documentElement.style.background = c;
  document.body.style.background = home ? c : '';
}
addEventListener('resize', () => { layoutHome(); scrollSceneToUs(); });
// Home world: real 3D (Three.js) by default, the 2.5D drawing as a switchable fallback.
let view = '3d', W3 = null; // 2D is only a fallback when 3D can't run
localStorage.removeItem('ds-view');
const can3d = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } };
function sceneHandlers() {
  return {
      memories: () => setTab('memories'),
      ideas: () => setTab('ideas'),
      calendar: () => setTab('calendar'),
      newAlbum: () => memoryModal(),
      album: id => { setTab('memories'); openAlbum(id); },
      notes: () => notesModal(),
  };
}
let mounting = null;
function mountScene() {
  sceneTod = Scene.timeOfDay(); sceneKey = '';
  const is3d = view === '3d' && can3d();
  $('#sceneWrap').className = 'scene-wrap tod-' + sceneTod + (is3d ? ' is-3d' : '');
  syncChrome();
  $('#sceneScroll').hidden = is3d; $('#world3d').hidden = !is3d;
  $('#helpText').textContent = is3d ? 'Drag to spin · tap around our little world ✨' : 'Tap around our little world ✨';
  $('#helpPhone').hidden = is3d;
  $('#growHint').hidden = !is3d;
  if (is3d) {
    mounting = (W3 ? Promise.resolve(W3) : import('./world3d.js').then(m => (W3 = m.default)))
      .then(w => { w.mount($('#world3d'), { names: S.config.names, handlers: sceneHandlers(), tod: sceneTod }); mounting = null; updateScene(); })
      .catch(err => { console.error(err); view = '2d'; mounting = null; mountScene(); });
    $('#scene').innerHTML = '';
  } else {
    W3?.unmount();
    Scene.mount($('#scene'), { names: S.config.names, handlers: sceneHandlers() });
    Scene.fit();
  }
}
const active3d = () => view === '3d' && W3 && !$('#world3d').hidden;
function updateScene() {
  if (mounting) return;
  if (Scene.timeOfDay() !== sceneTod) {
    if (active3d()) { sceneTod = Scene.timeOfDay(); W3.setTime(sceneTod); $('#sceneWrap').className = 'scene-wrap is-3d tod-' + sceneTod; syncChrome(); }
    else return mountScene();
  }
  const V = active3d() ? W3 : Scene;
  const key = JSON.stringify(S.albums.map(a => [a.id, a.title, a.date, albumCover(a)?.id, a.place, a.lat, a.lng, albumPhotos(a.id).length]));
  if (key !== sceneKey) { sceneKey = key; V.setAlbums(S.albums, a => (albumCover(a) ? photoUrl(albumCover(a)) : null), S.albums.flatMap(a => albumPhotos(a.id).map(m => ({ url: photoUrl(m), title: a.title })))); }
  V.setIdeasCount(S.ideas.filter(i => i.status === 'idea').length);
  if (V === W3) {
    const since = S.settings.together_since;
    W3.setGrowth({ done: S.ideas.filter(i => i.status === 'done').length, albums: S.albums.length, days: since ? daysTogether(since) : 0 });
    W3.setSeason(seasonNow());
    W3.setNotes(unreadNotes().length);
  }
}
function scrollSceneToUs() {
  const sc = $('#sceneScroll');
  if (sc.scrollWidth > sc.clientWidth + 4) sc.scrollLeft = Scene.avatarFrac() * sc.scrollWidth - sc.clientWidth / 2;
}

function renderCounter(animate) {
  const since = S.settings.together_since; if (!since) return;
  const days = daysTogether(since), mode = COUNTER_MODES[S.counterMode];
  let pre = '', num = days, sub = '';
  if (mode === 'days') { pre = 'Day'; sub = 'together 💕'; }
  if (mode === 'weeks') {
    num = Math.floor((days - 1) / 7); const r = (days - 1) % 7;
    sub = `week${num !== 1 ? 's' : ''}${r ? ` + ${r} day${r > 1 ? 's' : ''}` : ''} together 🌷`;
  }
  if (mode === 'months') { num = monthsTogether(since); sub = `month${num !== 1 ? 's' : ''} together 🌙`; }
  if (mode === 'hours') { num = Math.max(0, Math.floor((Date.now() - parseISO(since)) / 36e5)); sub = 'hours together ⏳'; }
  $('#counterPre').textContent = pre;
  $('#counterPre').hidden = !pre;
  $('#counterSub').textContent = sub;
  const n = $('#counterNum');
  if (animate) n.dataset.val = 0;
  FX.countUp(n, num, { dur: animate ? 900 : 1100 });
}

$('#counter').addEventListener('click', e => {
  S.counterMode = (S.counterMode + 1) % COUNTER_MODES.length;
  renderCounter(true);
  FX.pop($('#counter'));
  const r = $('#counter').getBoundingClientRect();
  FX.hearts(e.clientX || r.left + r.width / 2, e.clientY || r.top + r.height / 2, 9);
});

function goToIdea(id) {
  S.status = 'all'; S.cat = 'all';
  document.querySelectorAll('#statusChips .chip').forEach(x => x.classList.toggle('active', x.dataset.status === 'all'));
  $('#catFilter').value = 'all';
  renderIdeas(); setTab('ideas');
  const card = document.querySelector(`.idea[data-id="${id}"]`);
  if (card) { card.scrollIntoView({ behavior: 'smooth', block: 'center' }); card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash'); }
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-go]'); if (b) setTab(b.dataset.go);
});

async function saveSince(v) {
  await api('/api/settings', { method: 'PATCH', body: { together_since: v } });
  S.settings.together_since = v;
}
$('#sinceForm').onsubmit = async e => {
  e.preventDefault();
  const v = $('#sinceInput').value; if (!v) return;
  await saveSince(v);
  renderHome(true);
  requestAnimationFrame(scrollSceneToUs);
  FX.confetti();
};
$('#sinceInput').max = todayISO();
$('#sinceEdit').onclick = () => {
  const input = el('input', { type: 'date', value: S.settings.together_since || '', max: todayISO(), required: true });
  openModal(el('form', { onsubmit: async e => { e.preventDefault(); await saveSince(input.value); closeModal(); renderHome(true); toast('Updated 💕'); } },
    el('h2', {}, 'When did it all start?'),
    el('div', { class: 'field' }, el('label', {}, 'Together since'), input),
    el('div', { class: 'modal-actions' }, el('div', { class: 'right' },
      el('button', { type: 'button', class: 'btn ghost', 'data-close': true }, 'Cancel'),
      el('button', { class: 'btn primary', type: 'submit' }, 'Save')))));
};

// ---------- daily check ----------
const HABITS = [
  { icon: '🧴', ask: 'Have you put on sunblock today?', done: 'Sunblock on today', theirs: n => `${n} hasn't put on sunblock yet`, theirsDone: n => `${n} put on sunblock` },
  { icon: '💧', ask: 'Have you drunk 2L of water today?', done: '2L of water done', theirs: n => `${n} hasn't drunk 2L yet`, theirsDone: n => `${n} drank 2L of water` },
];
let dailyOpen = false, dailyKey = '', dailyNudge = null;
const dailyUrl = (p = '') => `/api/daily${p}?today=${todayISO()}`;
const loadDaily = () => api(dailyUrl()).then(takeDaily);
function resetDaily() { dailyKey = ''; dailyNudge = null; dailyOpen = false; $('#daily').hidden = true; $('#daily').replaceChildren(); }
function takeDaily(d) {
  if (d.mine.nudged && !d.mine.done && d.mine.nudged !== dailyNudge) toast(`${HABITS[d.mine.habit]?.icon || '💕'} ${d.partner.name} is reminding you!`);
  dailyNudge = d.mine.nudged;
  const key = JSON.stringify(d); if (key === dailyKey) return;
  dailyKey = key; renderDaily(d);
}
function renderDaily(d) {
  const box = $('#daily'), { mine, partner } = d, H = HABITS[mine.habit], P = partner && HABITS[partner.habit];
  box.hidden = !H; if (!H) return;
  const act = (method, path, body, after) => async e => {
    const b = e.currentTarget, r = b.getBoundingClientRect(); b.disabled = true;
    try { takeDaily(await api(dailyUrl(path), { method, body })); after?.(r.left + r.width / 2, r.top); } catch (ex) { toast(ex.message); b.disabled = false; }
  };
  const allDone = mine.done && (!partner || partner.done);
  if (!allDone) dailyOpen = false;
  box.classList.toggle('small', allDone && !dailyOpen);
  if (allDone && !dailyOpen) {
    box.replaceChildren(el('button', { class: 'daily-all', type: 'button', onclick: () => { dailyOpen = true; renderDaily(d); } }, `${H.icon}${P ? P.icon : ''} All done today ✓`));
    return;
  }
  const nudged = mine.nudged && !mine.done;
  box.replaceChildren(
    el('div', { class: 'daily-row' + (nudged ? ' nudged' : '') }, el('span', { class: 'daily-i' }, H.icon),
      el('span', { class: 'daily-t' }, mine.done ? H.done : H.ask, nudged ? el('small', {}, `${partner.name} is reminding you 💕`) : null),
      mine.done ? el('button', { class: 'daily-tick on', type: 'button', 'aria-label': 'Done. Tap to undo', title: 'Tap to undo', onclick: act('PUT', '', { done: false }) }, '✓')
        : el('button', { class: 'btn primary sm', type: 'button', onclick: act('PUT', '', { done: true }, (x, y) => FX.hearts(x, y, 9, [H.icon, '💕', '✨'])) }, 'Yes ✓')),
    partner && P ? el('div', { class: 'daily-row' }, el('span', { class: 'daily-i' }, P.icon),
      el('span', { class: 'daily-t' }, partner.done ? P.theirsDone(partner.name) : P.theirs(partner.name)),
      partner.done ? el('span', { class: 'daily-tick on', 'aria-hidden': 'true' }, '✓')
        : el('button', { class: 'btn ghost sm', type: 'button', disabled: !partner.canNudge, onclick: act('POST', '/nudge', {}, (x, y) => { FX.hearts(x, y, 9, [P.icon, '💌', '💕']); toast(`Reminded ${partner.name} 💌`); }) }, partner.canNudge ? 'Remind' : 'Reminded')) : null);
}

// ---------- seasons & special days ----------
const CNY = { 2026: '2026-02-17', 2027: '2027-02-06', 2028: '2028-01-26', 2029: '2029-02-13', 2030: '2030-02-03', 2031: '2031-01-23', 2032: '2032-02-11' };
const sameMD = (a, b) => a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
function seasonNow(t = new Date()) {
  const m = t.getMonth() + 1, d = t.getDate(), out = {};
  if (m === 12) { out.xmas = true; out.xmasDay = d === 24 || d === 25; }
  if (m === 12 && d === 31) out.newyearEve = true; // greeting only; the fireworks wait for midnight
  if (m === 1 && d <= 2) out.newyear = true;
  for (const y of [t.getFullYear(), t.getFullYear() - 1]) {
    if (!CNY[y]) continue;
    const diff = Math.round((parseISO(iso(t)) - parseISO(CNY[y])) / 864e5);
    if (diff >= -3 && diff <= 14) { out.cny = true; out.cnyDay = diff === 0; }
  }
  if (m === 2 && d >= 13 && d <= 15) { out.valentine = true; out.valentineDay = d === 14; }
  const since = S.settings.together_since;
  if (since && sameMD(parseISO(since), t) && iso(t) !== since) out.anniv = true;
  const b = [0, 1].filter(i => S.settings['bday_' + i] && sameMD(parseISO(S.settings['bday_' + i]), t));
  if (b.length) out.bday = b;
  return out;
}

// ---------- love notes ----------
const unreadNotes = () => (S.notes || []).filter(n => n.to_name === S.me && !n.read_at);
const otherName = () => (S.config.names || []).find(n => n !== S.me) || 'you';
let lastUnread = null;
function renderNotesBadge() {
  const n = unreadNotes().length, b = $('#notesBadge');
  b.hidden = !n; b.textContent = n;
  $('#notesBtn').classList.toggle('has-mail', n > 0);
  if (lastUnread !== null && n > lastUnread) toast(`💌 New love note from ${otherName()}`);
  lastUnread = n;
  if (active3d()) W3.setNotes(n);
}
const ago = s => {
  const t = new Date(s.replace(' ', 'T') + 'Z'), mins = Math.round((Date.now() - t) / 6e4);
  if (mins < 1) return 'just now'; if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60); if (h < 24) return `${h} hr${h > 1 ? 's' : ''} ago`;
  return t.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: t.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined });
};
function notesModal() {
  const fresh = new Set(unreadNotes().map(n => n.id));
  const text = el('textarea', { rows: 3, maxlength: 1000, placeholder: `Write something sweet for ${otherName()}…`, required: true });
  const list = el('div', { class: 'notes-list' });
  const draw = () => {
    list.replaceChildren(...(S.notes.length ? S.notes.map(n => {
      const mine = n.from_name === S.me;
      return el('div', { class: `note ${mine ? 'mine' : 'theirs'} ${fresh.has(n.id) ? 'fresh' : ''}` },
        el('div', { class: 'note-head' },
          el('span', {}, mine ? `To ${n.to_name}` : `From ${n.from_name}`, fresh.has(n.id) ? el('b', { class: 'note-new' }, 'new') : null),
          el('span', { class: 'muted' }, ago(n.created_at),
            mine ? el('button', { class: 'note-del', type: 'button', title: 'Delete', onclick: async () => {
              if (!confirm('Delete this note?')) return;
              await api('/api/notes/' + n.id, { method: 'DELETE' }); S.notes = S.notes.filter(x => x.id !== n.id); draw();
            } }, '×') : null)),
        el('p', { class: 'note-body' }, n.body));
    }) : [el('p', { class: 'muted notes-empty' }, 'No notes yet. Be the first to leave one 💕')]));
  };
  draw();
  openModal(el('div', { class: 'lovenotes' },
    el('h2', {}, 'Love notes 💌'),
    el('p', { class: 'muted' }, `Little letters between you and ${otherName()}. They show up in the pink postbox on our island.`),
    el('form', { class: 'note-compose', onsubmit: async e => {
      e.preventDefault(); const body = text.value.trim(); if (!body) return;
      const btn = e.target.querySelector('button'); btn.disabled = true;
      try {
        const n = await api('/api/notes', { method: 'POST', body: { body } });
        S.notes.unshift(n); text.value = ''; draw();
        const r = btn.getBoundingClientRect(); FX.hearts(r.left + r.width / 2, r.top, 10, ['💌', '💕', '💗']);
        toast(`Sent to ${otherName()} 💌`);
      } finally { btn.disabled = false; }
    } }, text, el('button', { class: 'btn primary', type: 'submit' }, 'Send 💌')),
    list));
  if (fresh.size) {
    setTimeout(() => FX.hearts(innerWidth / 2, innerHeight / 3, 14, ['💌', '💕', '💗']), 150);
    api('/api/notes/read', { method: 'POST' }).then(() => {
      S.notes.forEach(n => { if (fresh.has(n.id)) n.read_at = 'now'; }); lastUnread = 0; renderNotesBadge();
    }).catch(() => {});
  }
}
$('#notesBtn').onclick = () => notesModal();
Cycle.init();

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
    el('h3', { style: 'margin-top:22px' }, 'Birthdays 🎂'),
    el('p', { class: 'muted' }, 'Our island throws a little party on these days.'),
    el('div', { class: 'bday-row' }, ...[0, 1].map(i => el('div', { class: 'field' },
      el('label', {}, `${(S.config.names || [])[i] || 'Partner'}'s birthday`),
      el('input', { type: 'date', value: S.settings['bday_' + i] || '', onchange: async e => {
        await api('/api/settings', { method: 'PATCH', body: { ['bday_' + i]: e.target.value } });
        S.settings['bday_' + i] = e.target.value; toast('Saved 🎂'); renderHome();
      } })))),
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn danger', onclick: async () => { await api('/api/logout', { method: 'POST' }); Cycle.reset(); resetDaily(); setTab('home'); closeModal(); showLogin(); } }, 'Log out'))));
};

// Special days (and the New Year fireworks) start right at midnight.
(function atMidnight() {
  const n = new Date(), next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
  setTimeout(() => { if (S.me) { renderHome(); loadDaily().catch(() => {}); } atMidnight(); }, next - n + 50);
})();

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
