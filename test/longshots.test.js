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

test('a round has seven different questions with no club twice', () => {
  for (let day = 0; day < 50; day++) {
    const qs = LS.chooseQuestions(Daily.rng('day' + day), {});
    assert.equal(qs.length, 7);
    assert.equal(new Set(qs.map(q => q.id)).size, 7);
    const clubs = qs.flatMap(q => [q.a, q.b]).filter(k => k && Footy.team(k) && !Footy.team(k).nt);
    assert.equal(new Set(clubs).size, clubs.length, qs.map(q => q.id).join(' '));
  }
});

test('nationality questions only count players of that nation', () => {
  const set = Footy.sets().find(s => s.id === 'nat-jpn-celtic');
  assert.ok(set, 'Japanese players at Celtic');
  const names = Footy.setMembers(set).map(Footy.name);
  assert.ok(names.includes('Shunsuke Nakamura'));
  assert.ok(!names.includes('Henrik Larsson'));
});

test('no single mid-table club dominates a month of rounds', () => {
  const counts = {};
  for (let day = 0; day < 30; day++) {
    for (const q of LS.chooseQuestions(Daily.rng('month' + day), {})) {
      for (const k of [q.a, q.b]) if (k && Footy.team(k) && !Footy.team(k).nt) counts[k] = (counts[k] || 0) + 1;
    }
  }
  for (const k of ['middlesbrough', 'blackburn', 'sunderland', 'fulham']) assert.ok((counts[k] || 0) <= 6, k + ' came up ' + counts[k] + ' times');
});

test('free play does not repeat a question until hundreds have been seen', () => {
  const seen = {};
  for (let round = 0; round < 40; round++) {
    for (const q of LS.chooseQuestions(Math.random, seen)) {
      assert.ok(!seen[q.id], q.id + ' repeated in round ' + round);
      seen[q.id] = 1;
    }
  }
});
