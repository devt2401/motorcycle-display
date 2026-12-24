// Where the log is kept. The app only calls start, save and remove.
//   on claude.ai  the page's database, in a part only you can read
//   on your PC    this browser's own storage
//   sample        memory only, gone on reload
const Store = {
  async open() {
    if (!window.claude?.use) return Store.local();
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    const id = db && await user?.id();
    return id ? Store.online(db.collection('data/users/' + id)) : null;
  },

  online(log) {
    return {
      start(show, fail) {
        const slow = setTimeout(() => fail('Your log is taking a while to load. It will appear when the connection returns.'), 10000);
        log.onSnapshot(snap => {
          const confirmed = !snap.metadata.fromCache;
          if (confirmed) clearTimeout(slow);
          show(snap.docs.map(d => ({...d.data(), id: d.id})), confirmed);
        }, () => { clearTimeout(slow); fail('The connection to your log was lost. Reload the page to continue.'); });
      },
      save: ({id, ...data}) => log.doc(id).set(data),
      remove: id => log.doc(id).delete()
    };
  },

  local() {
    const KEY = 'bike-log';
    const store = Store.memory(JSON.parse(localStorage.getItem(KEY) || '[]'));
    store.changed = entries => localStorage.setItem(KEY, JSON.stringify(entries));
    return store;
  },

  memory(entries) {
    let show;
    const update = next => { entries = next; store.changed?.(entries); show(entries, true); };
    const store = {
      start(callback) { show = callback; show(entries, true); },
      save: async entry => update([...entries.filter(e => e.id !== entry.id), entry]),
      remove: async id => update(entries.filter(e => e.id !== id))
    };
    return store;
  },

  sample() {
    const ago = days => { const d = new Date(); d.setDate(d.getDate() - days); return Logic.toText(d); };
    const list = [{kind: 'bike', name: 'Sample bike', odo: 11200, date: ago(120), tank: 13, currency: '₹'}];
    let odo = 11640;
    [[96, 12.1, 0], [80, 11.6, 418], [63, 12.4, 431], [47, 11.2, 379], [30, 12.0, 428], [14, 11.9, 407], [4, 9.8, 352]]
      .forEach(([days, litres, km]) => list.push({kind: 'fuel', date: ago(days), odo: odo += km, litres, cost: Math.round(litres * 100), full: true}));
    list.push(
      {kind: 'ride', name: 'Lake road loop', date: ago(3), odo: odo + 86, km: 86, minutes: 130},
      {kind: 'ride', name: 'College and back', date: ago(1), odo: odo + 110, km: 24, minutes: 55},
      {kind: 'part', id: 'oil', name: 'Engine oil', everyKm: 3000, everyMonths: 6, odo: 11300, date: ago(110)},
      {kind: 'part', id: 'chain', name: 'Chain lube', everyKm: 500, everyMonths: null, odo: 13400, date: ago(20)},
      {kind: 'part', id: 'pads', name: 'Front brake pads', everyKm: 9000, everyMonths: null, odo: 11300, date: ago(110)},
      {kind: 'part', id: 'cover', name: 'Insurance', everyKm: null, everyMonths: 12, odo: 11200, date: ago(118)},
      {kind: 'service', partId: 'chain', partName: 'Chain lube', date: ago(9), odo: 13800, cost: 60, note: ''});
    return list.map((e, i) => ({id: e.kind === 'bike' ? 'bike' : 's' + i, ...e}));
  }
};
