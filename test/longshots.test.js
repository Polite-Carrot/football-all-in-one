const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

const ctx = vm.createContext({ console, Math, Date, Set, Map, JSON, Promise, parseInt, Number, String, Object, Array });
ctx.window = ctx;
ctx.UI = {};
ctx.Games = { register: d => { ctx.LS = d; } };
for (const f of ['js/daily.js', 'js/data/db.js', 'js/data/categories.js', 'js/footy.js', 'js/games/longshots.js']) {
  vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
}
const { LS, Footy, Daily } = ctx;

/* The app's daily pick, without the phone's history: the shared order for that day. */
function dailyPicker(day) {
  return (pool, part, accept) => {
    const m = /^(.*)#(\d+)\/(\d+)$/.exec(part);
    return Daily.walk(pool, 'daily:longshots:' + m[1], day * Number(m[3]) + Number(m[2]), s => s.id, Footy.setWeight, s => !accept(s));
  };
}

test('a round has seven different questions with no club twice', () => {
  for (let day = 0; day < 60; day++) {
    const qs = LS.chooseQuestions(dailyPicker(day));
    assert.equal(qs.length, 7);
    assert.equal(new Set(qs.map(q => q.id)).size, 7);
    const clubs = qs.flatMap(q => [q.a, q.b]).filter(k => typeof k === 'string' && Footy.team(k) && !Footy.team(k).nt);
    assert.equal(new Set(clubs).size, clubs.length, qs.map(q => q.id).join(' '));
  }
});

test('no LONGSHOTS question comes back in a year of dailies', () => {
  /* As on a phone: every daily it has had is remembered and passed over. */
  const seen = new Set();
  for (let day = 0; day < 365; day++) {
    const picker = (pool, part, accept) => {
      const m = /^(.*)#(\d+)\/(\d+)$/.exec(part);
      return Daily.walk(pool, 'daily:longshots:' + m[1], day * Number(m[3]) + Number(m[2]), s => s.id, Footy.setWeight, s => seen.has(s.id) || !accept(s));
    };
    for (const q of LS.chooseQuestions(picker)) {
      assert.ok(!seen.has(q.id), q.id + ' repeated on day ' + day);
      seen.add(q.id);
    }
  }
});

test('nationality questions only count players of that nation', () => {
  const set = Footy.sets().find(s => s.id === 'nt-jpn-celtic' || s.id === 'nat-jpn-celtic');
  assert.ok(set, 'Japanese players at Celtic');
  const names = Footy.setMembers(set).map(Footy.name);
  assert.ok(names.includes('Shunsuke Nakamura'));
  assert.ok(!names.includes('Henrik Larsson'));
});

test('lesser clubs never get a question to themselves', () => {
  for (const s of Footy.sets()) {
    if (s.b && Footy.team(s.b)) continue;
    assert.ok(Footy.weightOf(s.a) >= 2, s.id);
  }
});
