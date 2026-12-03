const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

const ctx = vm.createContext({ console, Math, Date, Set, Map, JSON, Promise, parseInt, Number, String, Object, Array });
ctx.window = ctx;
ctx.UI = {};
ctx.Games = { register: d => { ctx.T38 = d; } };
for (const f of ['js/daily.js', 'js/data/seasons.js', 'js/data/plseasons.js', 'js/games/thirtyeight.js']) {
  vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
}
const { T38 } = ctx;
const all = { from: 1992, to: 2026 };

test('every Premier League season from 1992-93 to 2026-27 has its clubs', () => {
  const seasons = T38.seasonsFor(all);
  for (let y = 1992; y <= 2026; y++) {
    const n = seasons.filter(s => s.y === y).length;
    assert.ok(n >= 18, y + ' has ' + n + ' club-seasons');
  }
  assert.ok(seasons.length >= 680, seasons.length + ' club-seasons');
});

test('each squad has a keeper, an XI and sensible season and prime ratings', () => {
  for (const s of T38.seasonsFor(all)) {
    assert.ok(s.p.length >= 12, s.club + ' ' + s.season);
    assert.ok(s.p.some(p => p[1] === 'G' || p[1] === 'GK'), s.club + ' ' + s.season + ' has a keeper');
    for (const [name, , season, prime] of s.p) {
      assert.ok(season >= 50 && season <= 99, name + ' season ' + season);
      assert.ok(prime >= season && prime <= 99, name + ' prime ' + prime);
    }
  }
});

test('the era slider narrows the spins to those seasons', () => {
  const nineties = T38.seasonsFor({ from: 1992, to: 1999 });
  assert.ok(nineties.length >= 150);
  assert.ok(nineties.every(s => s.y >= 1992 && s.y <= 1999));
  assert.equal(T38.seasonsFor({ from: 2026, to: 2026 }).filter(s => s.y !== 2026).length, 0);
});

test('the hand-rated classics stand in for their own club-season', () => {
  const arsenal = T38.seasonsFor({ from: 2003, to: 2003 }).filter(s => s.club === 'Arsenal');
  assert.equal(arsenal.length, 1);
  assert.ok(arsenal[0].p.some(p => p[0] === 'Thierry Henry' && p[1] === 'ST'));
});

test('versus scores league points and position out of 100', () => {
  assert.equal(T38.versusScore(114, 1), 100);
  assert.equal(T38.versusScore(0, 20), 0);
  assert.ok(T38.versusScore(80, 1) > T38.versusScore(80, 2), 'a higher finish breaks a points tie');
  assert.ok(T38.versusScore(81, 2) > T38.versusScore(80, 2), 'more points wins at the same position');
});

test('the same versus seed plays the same season for the same XI', () => {
  const a = T38.simulate(82, ctx.Daily.rng('match:0'));
  const b = T38.simulate(82, ctx.Daily.rng('match:0'));
  assert.deepEqual(a.mine, b.mine);
  assert.equal(a.position, b.position);
});
