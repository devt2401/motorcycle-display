// The screens. Sums live in logic.js and saving in store.js.
{
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const today = () => Logic.toText(new Date());
let store, entries = [], tab = 'bike', sample = false, form = null, toastTimer;

const bike = () => entries.find(e => e.id === 'bike');
const newest = kind => Logic.of(entries, kind).sort((a, b) => b.date.localeCompare(a.date) || b.odo - a.odo);
const locale = () => bike()?.currency === '₹' ? 'en-IN' : undefined;
const num = (n, digits = 0) => n.toLocaleString(locale(), {minimumFractionDigits: digits, maximumFractionDigits: digits});
const km = n => num(Math.round(n)) + ' km';
const money = n => esc(bike().currency) + num(Math.round(n));
const date = text => new Date(text + 'T00:00:00').toLocaleDateString(undefined, {day: 'numeric', month: 'short', year: text.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric'});
const plural = (n, word) => `${num(n)} ${word}${n === 1 ? '' : 's'}`;

// ---------- Pieces used on several screens ----------
const figures = list => `<dl class="figures">${list.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
const item = (kind, id, cells, extra = '') => `<li><button class="open" data-form="${kind}" data-id="${esc(id)}">${cells}</button>${extra}</li>`;
const list = rows => `<ul class="list">${rows.join('')}</ul>`;
const empty = (text, button = '') => `<div class="empty"><p>${text}</p>${button}</div>`;
const add = (kind, label, main) => `<button data-form="${kind}"${main ? ' class="main"' : ''}>${label}</button>`;

function timeLeft(p) {
  const out = [];
  if (p.kmLeft !== null) out.push(p.kmLeft > 0 ? `${km(p.kmLeft)} left` : `${km(-p.kmLeft)} over`);
  if (p.daysLeft !== null) out.push(p.daysLeft > 0 ? `${plural(p.daysLeft, 'day')} left` : p.daysLeft ? `${plural(-p.daysLeft, 'day')} late` : 'due today');
  return out.join(', ');
}
const partRow = p => item('part', p.part.id,
  `<strong>${esc(p.part.name)}</strong><span class="${p.state}">${{ok: '', soon: 'Due soon', due: 'Due now'}[p.state]}</span>
   <span class="soft small">${timeLeft(p)}</span><span></span>
   <span class="life"><i class="${p.state}" style="width:${Math.min(100, p.used * 100)}%"></i></span>`,
  `<button data-form="service" data-part="${esc(p.part.id)}" aria-label="Log a change of ${esc(p.part.name)}">Changed</button>`);

// ---------- Screens ----------
const views = {
  bike() {
    const eco = Logic.economy(entries), left = Logic.rangeLeft(entries, bike().tank), m = Logic.month(entries, today());
    const parts = Logic.parts(entries, today()), alerts = parts.filter(p => p.state !== 'ok');
    return `${figures([['Range left', left === null ? 'Not known' : km(left)], ['Average', eco ? num(eco.average, 1) + ' km/L' : 'Not known'], ['Fuel per km', eco ? esc(bike().currency) + num(eco.perKm, 2) : 'Not known']])}
      ${eco ? '' : `<p class="soft">Fill the tank to the top twice and log both. The app needs the distance between them to work out fuel use and range.</p>`}
      <div class="row">${add('fuel', 'Add fuel', true)}${add('ride', 'Add ride')}</div>
      <section><h2>${alerts.length ? 'Needs attention' : 'Next due'}</h2>${parts.length ? list((alerts.length ? alerts : parts.slice(0, 2)).map(partRow)) : empty('Add the parts you replace, and the app tells you when each one is due.', add('part', 'Add a part'))}</section>
      <section><h2>This month</h2>${figures([['Distance', km(m.km)], ['Fuel', money(m.fuel)], ['Parts and service', money(m.service)]])}
      <div class="row"><button id="export">Save a copy of my log</button></div></section>`;
  },
  rides() {
    const all = newest('ride'), total = all.reduce((n, r) => n + r.km, 0), minutes = all.reduce((n, r) => n + (r.minutes || 0), 0);
    return `<div class="head"><h2>Rides</h2>${add('ride', 'Add ride', true)}</div>
      ${all.length ? figures([['Logged distance', km(total)], ['Rides', num(all.length)], ['Riding time', `${num(Math.floor(minutes / 60))} h ${minutes % 60} min`]]) +
        list(all.map(r => item('ride', r.id, `<strong>${esc(r.name || 'Ride')}</strong><strong>${num(r.km, r.km % 1 ? 1 : 0)} km</strong><span class="soft small">${date(r.date)}</span><span class="soft small">${r.minutes ? num(r.minutes) + ' min' : ''}</span>`)))
        : empty('Rides you log show up here with their distance and time.')}`;
  },
  fuel() {
    const all = newest('fuel'), tanks = Logic.tanks(entries), eco = Logic.economy(entries);
    const use = Object.fromEntries(tanks.map(t => [t.id, t.kmpl]));
    return `<div class="head"><h2>Fuel</h2>${add('fuel', 'Add fuel', true)}</div>
      ${eco ? figures([['Average', num(eco.average, 1) + ' km/L'], ['Last tank', num(eco.last, 1) + ' km/L'], ['Fuel per km', esc(bike().currency) + num(eco.perKm, 2)]]) : ''}
      ${tanks.length > 1 ? '<section class="chart"><h3>Km per litre, tank by tank</h3><svg id="chart" role="img"></svg></section>' : ''}
      ${all.length ? list(all.map(f => item('fuel', f.id, `<strong>${num(f.litres, 2)} L</strong><strong>${use[f.id] ? num(use[f.id], 1) + ' km/L' : f.full ? '' : 'Part fill'}</strong><span class="soft small">${date(f.date)} at ${km(f.odo)}</span><span class="soft small">${f.cost ? money(f.cost) : ''}</span>`)))
        : empty('Log each fill-up. After two full tanks you get your real km per litre.')}`;
  },
  parts() {
    const parts = Logic.parts(entries, today()), done = newest('service');
    return `<div class="head"><h2>Parts and reminders</h2>${add('part', 'Add a part', true)}</div>
      ${parts.length ? list(parts.map(partRow)) : empty('Add engine oil, chain lube, brake pads or anything else that wears out. Insurance and pollution certificates work too. Take the intervals from your owner’s manual.')}
      ${done.length ? `<section><h2>Changes made</h2>${list(done.map(s => item('service', s.id, `<strong>${esc(partName(s))}</strong><strong>${s.cost ? money(s.cost) : ''}</strong><span class="soft small">${date(s.date)} at ${km(s.odo)}</span><span></span>${s.note ? `<span class="soft small">${esc(s.note)}</span>` : ''}`)))}</section>` : ''}`;
  }
};
const partName = s => entries.find(e => e.id === s.partId)?.name || s.partName;
const tabs = {
  bike: ['Bike', '<path d="m12 14 4-4M3.34 19a10 10 0 1 1 17.32 0"/>'],
  rides: ['Rides', '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>'],
  fuel: ['Fuel', '<path d="M3 22h12M4 9h10M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9.83a2 2 0 0 0-.59-1.42L18 5"/>'],
  parts: ['Parts', '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/>']
};

function render() {
  const b = bike();
  for (const id of ['settings', 'odometer', 'tabs']) $(id).hidden = !b;
  $('bike-name').textContent = b?.name || 'Bike log';
  if (!b) {
    $('view').innerHTML = `<section><h2>Your motorcycle’s logbook</h2><p class="soft">Log fuel, rides and part changes. The app works out your km per litre and tells you what is due next.</p>
      <div class="row">${add('bike', 'Set up my bike', true)}<button id="try">Look around with sample data</button></div></section>`;
    return;
  }
  $('tabs').innerHTML = Object.entries(tabs).map(([id, [name, icon]]) => `<button data-tab="${id}"${id === tab ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>${name}</button>`).join('');
  $('view').innerHTML = views[tab]();
  turnOdometer(Logic.odometer(entries));
  if ($('chart')) drawChart();
}

// Each drum is a strip of ten digits, moved up to show the right one
function turnOdometer(value) {
  const digits = String(Math.floor(value)).padStart(5, '0'), box = $('odometer');
  if (box.querySelectorAll('.drum').length !== digits.length) {
    const strip = [...'0123456789'].map(d => `<b>${d}</b>`).join('');
    box.innerHTML = `<div class="drums">${`<div class="drum"><i>${strip}</i></div>`.repeat(digits.length)}</div>km`;
  }
  box.setAttribute('aria-label', `Odometer ${km(value)}`);
  box.querySelectorAll('i').forEach((strip, i) => { strip.style.transform = `translateY(${-digits[i] * 72}px)`; });
}

function drawChart() {
  const svg = $('chart'), w = svg.clientWidth, h = 220, points = Logic.tanks(entries).slice(-12), average = Logic.economy(entries).average;
  if (!w) return;
  const values = points.map(p => p.kmpl).concat(average), low = Math.min(...values), high = Math.max(...values), gap = (high - low) * .15 || 1;
  const x = i => 12 + i * (w - 24) / (points.length - 1), y = v => 172 - (v - low + gap) / (high - low + 2 * gap) * 140;
  const last = points.length - 1;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('aria-label', `Fuel use over ${points.length} tanks: from ${num(points[0].kmpl, 1)} to ${num(points[last].kmpl, 1)} km per litre, average ${num(average, 1)}`);
  svg.innerHTML = `<path d="M0 ${y(average)}H${w}" stroke="var(--soft)" stroke-dasharray="2 4"/>
    <path d="M${points.map((p, i) => x(i) + ' ' + y(p.kmpl)).join('L')}" fill="none" stroke="var(--blue)" stroke-width="2.5" stroke-linejoin="round"/>
    ${points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.kmpl)}" r="${i === last ? 6 : 4}" fill="${i === last ? 'var(--blue)' : 'var(--card)'}" stroke="var(--blue)" stroke-width="2"><title>${date(p.date)}: ${num(p.kmpl, 1)} km/L</title></circle>`).join('')}
    <text x="0" y="204">${date(points[0].date)}</text><text x="${w}" y="204" text-anchor="end">${date(points[last].date)}</text>
    <text x="${w}" y="16" text-anchor="end">Dotted line: average ${num(average, 1)}</text>`;
}

// ---------- Forms ----------
// Each form lists its fields, then `make` turns the answers into one entry.
const field = (id, label, type, more = {}) => ({id, label, type, ...more});
const when = field('date', 'Date', 'date', {half: true, need: true});
const odo = field('odo', 'Odometer, km', 'number', {half: true, need: true});
const forms = {
  bike: {title: ['Set up your bike', 'Edit bike'], fields: () => [
    field('name', 'Bike', 'text', {need: true, hint: 'Make and model, or whatever you call it'}), odo, when,
    field('tank', 'Tank size, litres', 'number', {half: true, over: 0, hint: 'Used for range left'}),
    field('currency', 'Currency', 'select', {half: true, options: [['₹', '₹'], ['$', '$'], ['€', '€'], ['£', '£']]})]},
  fuel: {title: ['Add fuel', 'Edit fuel'], fields: () => [odo, when,
    field('litres', 'Litres', 'number', {half: true, need: true, over: 0}), field('cost', 'Total cost', 'number', {half: true}),
    field('full', 'Filled to the top', 'checkbox')]},
  ride: {title: ['Add ride', 'Edit ride'], fields: () => [
    field('km', 'Distance, km', 'number', {half: true, need: true, over: 0}), field('minutes', 'Time, minutes', 'number', {half: true}),
    field('odo', 'Odometer at the end, km', 'number', {half: true, need: true}), when, field('name', 'Name', 'text', {hint: 'Optional'})]},
  part: {title: ['Add a part', 'Edit part'], fields: () => [
    field('name', 'Part or reminder', 'text', {need: true, suggest: ['Engine oil', 'Oil filter', 'Air filter', 'Spark plug', 'Chain lube', 'Chain and sprockets', 'Front brake pads', 'Rear brake pads', 'Brake fluid', 'Front tyre', 'Rear tyre', 'Battery', 'Coolant', 'Insurance', 'Pollution certificate']}),
    field('everyKm', 'Every, km', 'number', {half: true, over: 0}), field('everyMonths', 'Every, months', 'number', {half: true, over: 0, whole: true}),
    field('odo', 'Odometer at last change', 'number', {half: true, need: true}), field('date', 'Date of last change', 'date', {half: true, need: true})],
    note: 'Fill in one or both intervals from your owner’s manual. The app goes by whichever comes first.',
    check: e => e.everyKm || e.everyMonths ? '' : 'Enter an interval in km, months or both.'},
  service: {title: ['Log a change', 'Edit change'], fields: () => [
    field('partId', 'Part', 'select', {options: Logic.of(entries, 'part').map(p => [p.id, p.name])}), odo, when,
    field('cost', 'Cost', 'number'), field('note', 'Note', 'text', {hint: 'Optional: brand, grade, workshop'})],
    make: e => ({...e, partName: partName(e)})}
};
const saved = {bike: 'Bike saved', fuel: 'Fuel saved', ride: 'Ride saved', part: 'Part saved', service: 'Change saved'};

function openForm(kind, id, given = {}) {
  const old = entries.find(e => e.id === id), spec = forms[kind];
  form = {kind, id: old ? id : kind === 'bike' ? 'bike' : crypto.randomUUID(), old, odoTyped: !!old};
  const start = {date: today(), odo: bike() ? Logic.odometer(entries) : '', full: true, currency: '₹', ...old, ...given};
  form.fields = spec.fields();
  // A change logged for a part that was deleted later keeps its old name
  if (kind === 'service' && old && !entries.some(e => e.id === old.partId)) form.fields[0].options.push([old.partId, old.partName]);
  $('form').innerHTML = `<h2 id="sheet-title">${spec.title[old ? 1 : 0]}</h2>${spec.note ? `<p class="soft small">${spec.note}</p>` : ''}${form.fields.map(f => fieldHtml(f, start[f.id])).join('')}
    <p class="error" id="form-error" role="alert" hidden></p>
    <div class="buttons">${old && kind !== 'bike' ? '<button type="button" class="due" id="delete">Delete</button>' : ''}<button type="button" id="cancel">Cancel</button><button class="main">Save</button></div>`;
  if (!$('sheet').open) $('sheet').showModal();
}
function fieldHtml(f, value) {
  const id = 'f-' + f.id;
  if (f.type === 'checkbox') return `<label class="check"><input id="${id}" type="checkbox"${value ? ' checked' : ''}>${f.label}</label>`;
  const control = f.type === 'select'
    ? `<select id="${id}">${f.options.map(([v, name]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(name)}</option>`).join('')}</select>`
    : `<input id="${id}" type="${f.type}" value="${esc(value)}"${f.type === 'number' ? ' inputmode="decimal" step="any" min="0"' : ' maxlength="80"'}${f.suggest ? ' list="names"' : ''} autocomplete="off">`;
  return `<label${f.half ? ' class="half"' : ''}>${f.label}${control}${f.hint ? `<small>${f.hint}</small>` : ''}${f.suggest ? `<datalist id="names">${f.suggest.map(n => `<option value="${n}">`).join('')}</datalist>` : ''}</label>`;
}

// Returns [entry, ''] or [null, what to fix, which field]
function readForm() {
  let entry = {id: form.id, kind: form.kind};
  for (const f of form.fields) {
    const input = $('f-' + f.id), text = input.value.trim(), name = f.label.split(',')[0];
    if (f.type === 'checkbox') { entry[f.id] = input.checked; continue; }
    if (f.type !== 'number') { if (f.need && !text) return [null, `${name} is needed.`, f.id]; entry[f.id] = text; continue; }
    if (input.validity.badInput) return [null, `${name} must be a number.`, f.id];
    if (!text) { if (f.need) return [null, `${name} is needed.`, f.id]; entry[f.id] = null; continue; }
    const n = Number(text);
    if (n < 0 || (f.over === 0 && n === 0)) return [null, `${name} must be more than zero.`, f.id];
    if (f.whole && n % 1) return [null, `${name} must be a whole number.`, f.id];
    entry[f.id] = n;
  }
  if (entry.date > today()) return [null, 'The date is in the future.', 'date'];
  const problem = forms[form.kind].check?.(entry);
  if (problem) return [null, problem, 'everyKm'];
  const clash = Logic.odometerClash(entry, entries);
  if (clash) return [null, `This doesn’t fit with ${km(clash.odo)} logged on ${date(clash.date)}. Check the odometer and date.`, 'odo'];
  return [forms[form.kind].make?.(entry) || entry, ''];
}

// ---------- Actions ----------
async function write(job, message, undo) {
  try { await job(); toast(message, undo); return true; }
  catch (e) { toast(e?.code === 'quota_exceeded' ? 'Not saved. Your log is full.' : 'Not saved. Check your connection and try again.'); return false; }
}
function toast(message, undo) {
  clearTimeout(toastTimer);
  $('toast').firstElementChild.textContent = message;
  const button = $('toast').lastElementChild;
  button.hidden = !undo;
  button.onclick = () => { $('toast').hidden = true; undo(); };
  $('toast').style.paddingBlock = undo ? '' : '12px';
  $('toast').style.paddingInlineEnd = undo ? '' : '16px';
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, undo ? 8000 : 4000);
}
function status(text, button, action) {
  $('status').hidden = !text;
  $('status').textContent = text;
  if (button) { const b = document.createElement('button'); b.textContent = button; b.onclick = action; $('status').append(b); }
}
function csv() {
  const columns = ['kind', 'date', 'odo', 'name', 'km', 'minutes', 'litres', 'cost', 'full', 'partName', 'everyKm', 'everyMonths', 'note'];
  const cell = v => `"${String(v ?? '').replace(/^([=+@-])/, "'$1").replaceAll('"', '""')}"`;
  return '\ufeff' + [columns, ...[...entries].sort((a, b) => a.date.localeCompare(b.date)).map(e => columns.map(c => e[c]))].map(r => r.map(cell).join(',')).join('\r\n');
}
async function exportLog() {
  const filename = `bike-log-${today()}.csv`, data = csv();
  if (window.claude?.use) {
    const downloads = await claude.use('downloads');
    if (!downloads) return toast('Saving files isn’t available here.');
    return downloads.save({filename, data}).then(() => toast('Copy saved'), () => toast('No copy was saved.'));
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], {type: 'text/csv'}));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.tab) { tab = b.dataset.tab; render(); scrollTo(0, 0); $('tabs').querySelector('[aria-current]').focus({preventScroll: true}); }
  else if (b.dataset.form) openForm(b.dataset.form, b.dataset.id, b.dataset.part ? {partId: b.dataset.part} : {});
  else if (b.id === 'settings') openForm('bike', 'bike');
  else if (b.id === 'cancel') $('sheet').close();
  else if (b.id === 'export') exportLog();
  else if (b.id === 'try') startSample();
  else if (b.id === 'delete') {
    const old = form.old;
    $('sheet').close();
    write(() => store.remove(old.id), 'Deleted', () => write(() => store.save(old), 'Put back'));
  }
});
$('form').addEventListener('input', e => {
  if (e.target.id === 'f-odo') form.odoTyped = true;
  // A new ride moves the odometer on by its distance, until you type your own reading
  if (e.target.id === 'f-km' && !form.odoTyped) $('f-odo').value = Math.round((Logic.odometer(entries) + Number(e.target.value)) * 10) / 10;
});
$('form').addEventListener('submit', async e => {
  e.preventDefault();
  const [entry, problem, at] = readForm(), save = $('form').querySelector('.main');
  $('form-error').hidden = !problem;
  $('form-error').textContent = problem;
  if (problem) return $('f-' + at)?.focus();
  save.disabled = true;
  if (await write(() => store.save(entry), saved[entry.kind])) $('sheet').close();
  save.disabled = false;
});
$('sheet').addEventListener('close', () => { form = null; $('form').innerHTML = ''; });
new ResizeObserver(() => { if ($('chart')) drawChart(); }).observe($('view'));

// ---------- Start ----------
function show(next, confirmed) {
  entries = next;
  if (confirmed && !sample) status('');
  if (confirmed || bike()) render();
}
function startSample() {
  sample = true;
  store = Store.memory(Store.sample());
  store.start(show);
  status('Sample data. Nothing you change here is saved.', 'Leave', () => location.reload());
}
async function start(kept) {
  try { store = await Store.open(); } catch { store = null; }
  if (!store) {
    entries = [];
    render();
    $('view').querySelector('[data-form]').remove();
    status('Your log can’t be opened here. Sign in to Claude and open this page again to save anything.');
  } else store.start(show, status);
  if (kept?.kind && store) { openForm(kept.kind, kept.id); Object.entries(kept.values).forEach(([id, v]) => { const i = $(id); if (i) i.type === 'checkbox' ? i.checked = v : i.value = v; }); }
}
// If a new version of the page loads while a form is open, bring back what was typed
window.claude?.hot?.snapshot(() => form ? {kind: form.kind, id: form.old?.id, values: Object.fromEntries([...$('form').querySelectorAll('input,select')].map(i => [i.id, i.type === 'checkbox' ? i.checked : i.value]))} : {});
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data);
}
