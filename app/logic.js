// All the sums the app makes. No screen code here, so logic.test.js can check it.
//
// Everything saved is one entry:
//   fuel     date, odo, litres, cost, full (filled to the top?)
//   ride     date, odo (at the end), km, minutes, name
//   part     name, everyKm, everyMonths, odo and date it was last changed
//   service  date, odo, partId, cost, note
//   bike     name, odo, date, tank, currency
const Logic = (() => {
  const SOON = 0.85; // warn once 85% of a part's life is used
  const DAY = 86400000;
  const day = text => new Date(text + 'T00:00:00');
  const daysBetween = (a, b) => Math.round((day(b) - day(a)) / DAY);
  const toText = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  const of = (entries, kind) => entries.filter(e => e.kind === kind);
  const readings = entries => entries.filter(e => e.date && Number.isFinite(e.odo)).sort((a, b) => a.date.localeCompare(b.date) || a.odo - b.odo);

  function addMonths(text, months) {
    const from = day(text), to = new Date(from.getFullYear(), from.getMonth() + months, 1);
    const last = new Date(to.getFullYear(), to.getMonth() + 1, 0).getDate();
    to.setDate(Math.min(from.getDate(), last)); // 31 January + 1 month is the end of February
    return toText(to);
  }

  const odometer = entries => Math.max(0, ...readings(entries).map(e => e.odo));

  // Fuel use is only known between two full tanks. Part fills in between
  // are added to the next full one.
  function tanks(entries) {
    const out = [];
    let from = null, litres = 0, cost = 0;
    for (const f of of(entries, 'fuel').sort((a, b) => a.odo - b.odo)) {
      litres += f.litres;
      cost += f.cost || 0;
      if (!f.full) continue;
      if (from && f.odo > from.odo) out.push({id: f.id, date: f.date, km: f.odo - from.odo, litres, cost, kmpl: (f.odo - from.odo) / litres});
      from = f;
      litres = cost = 0;
    }
    return out;
  }

  function economy(entries) {
    const all = tanks(entries);
    if (!all.length) return null;
    const sum = key => all.reduce((n, t) => n + t[key], 0);
    return {average: sum('km') / sum('litres'), last: all.at(-1).kmpl, perKm: sum('cost') / sum('km')};
  }

  function rangeLeft(entries, tank) {
    const eco = economy(entries);
    const fills = of(entries, 'fuel').sort((a, b) => a.odo - b.odo);
    const at = fills.findLastIndex(f => f.full);
    if (!eco || !tank || at < 0) return null;
    const added = fills.slice(at + 1).reduce((n, f) => n + f.litres, 0);
    const used = (odometer(entries) - fills[at].odo) / eco.average;
    return Math.max(0, Math.min(tank, tank + added - used) * eco.average);
  }

  // How much life a part has left, counted from its latest change
  function partStatus(part, entries, today) {
    const last = of(entries, 'service').filter(s => s.partId === part.id).concat(part)
      .sort((a, b) => a.odo - b.odo || a.date.localeCompare(b.date)).at(-1);
    const kmLeft = part.everyKm ? last.odo + part.everyKm - odometer(entries) : null;
    const dueDate = part.everyMonths ? addMonths(last.date, part.everyMonths) : null;
    const daysLeft = dueDate ? daysBetween(today, dueDate) : null;
    const used = Math.max(0,
      part.everyKm ? 1 - kmLeft / part.everyKm : 0,
      dueDate ? 1 - daysLeft / daysBetween(last.date, dueDate) : 0);
    return {part, last, kmLeft, daysLeft, dueDate, used, state: used >= 1 ? 'due' : used >= SOON ? 'soon' : 'ok'};
  }
  const parts = (entries, today) => of(entries, 'part').map(p => partStatus(p, entries, today)).sort((a, b) => b.used - a.used);

  function month(entries, today) {
    const key = today.slice(0, 7), all = readings(entries);
    const inside = all.filter(e => e.date.startsWith(key));
    const before = all.filter(e => e.date < key).at(-1) || inside[0];
    const spent = kind => of(entries, kind).filter(e => e.date.startsWith(key)).reduce((n, e) => n + (e.cost || 0), 0);
    return {km: inside.length ? Math.max(...inside.map(e => e.odo)) - before.odo : 0, fuel: spent('fuel'), service: spent('service')};
  }

  // The odometer can't go backwards. Returns the clashing entry, if any.
  function odometerClash(entry, entries) {
    return readings(entries).find(e => e.id !== entry.id && e.kind !== 'part' &&
      ((e.date < entry.date && e.odo > entry.odo) || (e.date > entry.date && e.odo < entry.odo))) || null;
  }

  return {addMonths, daysBetween, toText, of, odometer, tanks, economy, rangeLeft, partStatus, parts, month, odometerClash};
})();
if (typeof module !== 'undefined') module.exports = Logic;
