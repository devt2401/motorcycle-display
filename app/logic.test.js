// Run with: node --test
const test = require('node:test'), assert = require('node:assert/strict'), L = require('./logic.js');
const fuel = (date, odo, litres, full = true, cost = 0) => ({kind: 'fuel', id: date, date, odo, litres, full, cost});

test('fuel use counts part fills with the next full tank', () => {
  const log = [fuel('2026-01-01', 1000, 10), fuel('2026-01-05', 1200, 4, false, 400), fuel('2026-01-09', 1400, 6, true, 600)];
  assert.deepEqual(L.tanks(log).map(t => [t.km, t.litres, t.kmpl]), [[400, 10, 40]]);
  assert.deepEqual(L.economy(log), {average: 40, last: 40, perKm: 2.5});
});
test('one full tank is not enough to work out fuel use', () => assert.equal(L.economy([fuel('2026-01-01', 1000, 10)]), null));
test('the average weighs long tanks more than short ones', () => {
  const log = [fuel('2026-01-01', 0, 5), fuel('2026-01-02', 400, 10), fuel('2026-01-03', 420, 1)];
  assert.equal(L.economy(log).average, 420 / 11);
});
test('range falls with distance and never goes below zero', () => {
  const log = [fuel('2026-01-01', 1000, 10), fuel('2026-01-09', 1400, 10)];
  const ride = odo => ({kind: 'ride', id: 'r', date: '2026-01-10', odo, km: 1});
  assert.equal(L.rangeLeft([...log, ride(1500)], 12), 380);
  assert.equal(L.rangeLeft([...log, ride(9000)], 12), 0);
  assert.equal(L.rangeLeft(log, null), null);
});
test('a part is due by distance or by date, whichever comes first', () => {
  const oil = {kind: 'part', id: 'oil', name: 'Oil', everyKm: 5000, everyMonths: 6, odo: 1000, date: '2026-01-01'};
  const at = odo => ({kind: 'ride', id: 'r', date: '2026-02-01', odo});
  assert.equal(L.partStatus(oil, [oil, at(2000)], '2026-02-01').state, 'ok');
  assert.equal(L.partStatus(oil, [oil, at(5400)], '2026-02-01').state, 'soon');
  assert.equal(L.partStatus(oil, [oil, at(6000)], '2026-02-01').state, 'due');
  assert.equal(L.partStatus(oil, [oil, at(2000)], '2026-07-01').state, 'due');
});
test('changing a part starts its life again', () => {
  const oil = {kind: 'part', id: 'oil', name: 'Oil', everyKm: 5000, odo: 1000, date: '2026-01-01'};
  const change = {kind: 'service', id: 's', partId: 'oil', odo: 6100, date: '2026-05-01'};
  assert.equal(L.partStatus(oil, [oil, change], '2026-05-01').kmLeft, 5000);
});
test('adding months stops at the end of a short month', () => {
  assert.equal(L.addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(L.addMonths('2026-11-15', 3), '2027-02-15');
});
test('monthly distance starts from the last reading before the month', () => {
  const log = [fuel('2026-01-20', 1000, 5, true, 500), fuel('2026-02-10', 1300, 5, true, 550)];
  assert.deepEqual(L.month(log, '2026-02-15'), {km: 300, fuel: 550, service: 0});
  assert.deepEqual(L.month([], '2026-02-15'), {km: 0, fuel: 0, service: 0});
});
test('an odometer reading that goes backwards is caught', () => {
  const log = [fuel('2026-01-20', 1000, 5)];
  assert.ok(L.odometerClash({id: 'x', date: '2026-01-25', odo: 900}, log));
  assert.equal(L.odometerClash({id: 'x', date: '2026-01-25', odo: 1100}, log), null);
});
