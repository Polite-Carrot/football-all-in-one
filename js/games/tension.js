/* Tension — sixty seconds to name as many of the ten on the card as you can.
 * Only answers on the card count. The twist is the killer: one or two slots
 * are announced before the whistle, and naming a killer ends your round
 * with nothing. */
(function (g) {
  'use strict';

  var UI = g.UI, Games = g.Games;
  var SECONDS = 60;

  function uniqueSlots(def) {
    var seen = {};
    def.a.forEach(function (p) { var k = p[0].trim(); seen[k] = (seen[k] || 0) + 1; });
    return def.a.map(function (p, i) { return i; }).filter(function (i) {
      var k = def.a[i][0].trim();
      return k && seen[k] === 1;
    });
  }

  function killerText(def, i) {
    return (def.kill || 'the {s}').replace('{s}', def.a[i][0].trim());
  }

  var SHOT = 15, STRIKES = 3;

  /* Same-phone Versus: one card, the same killers, one guess each in turn on
     a 15-second clock. Wrong or too slow is a strike; three and you are out.
     Name a killer and your round is worth nothing. */
  function duel(ctx) {
    var def = ctx.pick(g.Footy.lists(), function (d) { return d.id; }, function (d) { return d.weight || 120; }, '',
      function (d) { return !d.unranked && uniqueSlots(d).length >= 2; });
    var killers = g.Daily.shuffle(uniqueSlots(def), ctx.rand).slice(0, ctx.rand() < 0.4 ? 2 : 1);
    var root = UI.el('div', 'tx', ctx.root);
    var D = Games.duel(ctx, root);
    Games.questionCard(root, 'Take turns \u00b7 one guess each', def.q, def.note);
    var warn = UI.el('div', 'killers', root);
    UI.el('span', 'killers__label', warn, killers.length > 1 ? 'Double killer' : 'Killer');
    killers.forEach(function (i) {
      var k = UI.el('span', 'killers__card', warn);
      UI.el('i', 'redcard', k);
      UI.el('span', null, k, 'Don\u2019t name ' + killerText(def, i));
    });
    var bar = UI.el('div', 'tx__bar', root);
    var ring = UI.ring(bar, 'tx__ring');
    var box = UI.searchBox({ parent: root, kind: def.type, placeholder: 'Name a ' + Games.kindWord(def.type) + '\u2026', onPick: answer });
    var board = Games.board(root, def, { killers: killers });
    var giveUp = UI.el('button', 'btn btn--quiet btn--small', root, 'End the round');
    giveUp.type = 'button';
    giveUp.addEventListener('click', function () { end(); });
    var found = {}, points = [0, 0], strikes = [0, 0], dead = [false, false];
    var tried = [];
    var timer = null, over = false, live = false;
    var safe = 10 - killers.length;
    sync();
    turn();

    function out(p) { return dead[p] || strikes[p] >= STRIKES; }
    function sync() {
      [0, 1].forEach(function (p) {
        D.set(p, dead[p] ? 0 : points[p], dead[p] ? 'Killed' : strikes[p] >= STRIKES ? 'Out' : UI.plural(strikes[p], 'strike'));
      });
    }

    function turn() {
      live = true;
      box.setDisabled(false);
      box.focus();
      ctx.setMeta(D.name() + '\u2019s guess');
      if (timer) timer.stop();
      timer = UI.countdown(SHOT, function (left, all, whole) {
        ring.set(left, all);
        if (whole && left <= 5 && left > 0) g.Sfx.play('tick');
      }, function () { if (live) after(D.now(), 'Too slow: a strike for ' + D.name() + '.', 'strike'); });
      timer.start();
    }

    function answer(entry) {
      if (!live) return;
      var p = D.now();
      var i = Games.matchAnswer(def, entry);
      if (i >= 0 && found[i] !== undefined) { UI.toast('Already on the card'); return; }
      if (i < 0 && tried.indexOf(entry.label) >= 0) { UI.toast('Already tried'); return; }
      ctx.moved();
      if (i >= 0 && killers.indexOf(i) >= 0) {
        found[i] = p;
        board.reveal(i, 'killed');
        UI.pulse(root, 'is-killed');
        g.Sfx.play('killed');
        after(p, entry.label + ' was a killer! ' + D.name(p) + ' is killed.', 'dead');
        return;
      }
      if (i >= 0) {
        found[i] = p;
        points[p] += 1;
        var li = board.reveal(i, 'hit');
        if (li) { li.classList.add('is-by'); li.style.setProperty('--by', D.color(p)); }
        g.Sfx.play('good');
        after(p, D.name(p) + ' found ' + entry.label + '.', 'hit');
        return;
      }
      tried.push(entry.label);
      g.Sfx.play('bad');
      after(p, entry.label + ' isn\u2019t on the card: a strike for ' + D.name(p) + '.', 'strike');
    }

    function after(p, line, how) {
      live = false;
      timer.stop();
      box.setDisabled(true);
      if (how === 'strike') strikes[p] += 1;
      if (how === 'dead') dead[p] = true;
      sync();
      var hits = Object.keys(found).filter(function (k) { return killers.indexOf(Number(k)) < 0; }).length;
      if (hits >= safe || (out(0) && out(1))) { setTimeout(end, 700); return; }
      var next = out(1 - p) ? p : 1 - p;
      if (next === p && out(p)) { setTimeout(end, 700); return; }
      if (next === p) { turn(); return; }
      D.pass(line, next).then(function () { if (!over) turn(); });
    }

    function end() {
      if (over) return;
      over = true;
      live = false;
      if (timer) timer.stop();
      D.close();
      box.setDisabled(true);
      giveUp.hidden = true;
      def.a.forEach(function (pair, i) { if (found[i] === undefined) board.reveal(i, killers.indexOf(i) >= 0 ? 'killer' : 'miss'); });
      var results = [0, 1].map(function (p) {
        var s = dead[p] ? 0 : points[p];
        return { score: s, vs: dead[p] ? -1 : s, display: dead[p] ? 'KILLED' : s + '/' + safe, headline: dead[p] ? 'Killed' : '', perfect: false };
      });
      ctx.finish({ duel: results, score: 0, display: '', share: '' });
    }

    return { quit: function () { end(); }, stop: function () { over = true; live = false; if (timer) timer.stop(); D.close(); } };
  }

  Games.register({
    id: 'tension',
    name: 'Tension',
    short: 'Tension',
    color: '#ff3d7f',
    tagline: 'Sixty seconds. Avoid the killer.',
    icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13.5" r="8"/><path d="M12 13.5V9.2M9.5 2.5h5M12 2.5v3M18.4 6.6l1.4-1.4"/></svg>',
    rules: [
      'A card with ten answers on it, and sixty seconds on the clock.',
      'Name as many as you can. Only answers on the card count.',
      'Before the whistle you\u2019re told the killers: one or two places on the card.',
      'Name a killer and your round is over with nothing. Know your list!'
    ],
    better: 'high',

    start: function (ctx) {
      if (ctx.duel) return duel(ctx);
      var saved = ctx.saved;
      var lists = g.Footy.lists();
      var def = saved && lists.filter(function (d) { return d.id === saved.id; })[0];
      if (!def) {
        saved = null;
        def = ctx.pick(lists, function (d) { return d.id; }, function (d) { return d.weight || 120; }, '',
          function (d) { return !d.unranked && uniqueSlots(d).length >= 2; });
      }
      var options = g.Daily.shuffle(uniqueSlots(def), ctx.rand);
      var killers = saved ? saved.killers : options.slice(0, ctx.rand() < 0.4 ? 2 : 1);
      var safe = 10 - killers.length;
      var found = new Set();
      var wrong = [];
      var over = false;
      var live = false;
      var killedBy = -1;
      var timer = null;

      var root = UI.el('div', 'tx', ctx.root);
      Games.questionCard(root, 'Name the ten on the card', def.q, def.note);

      var warn = UI.el('div', 'killers', root);
      UI.el('span', 'killers__label', warn, killers.length > 1 ? 'Double killer' : 'Killer');
      killers.forEach(function (i) {
        var k = UI.el('span', 'killers__card', warn);
        UI.el('i', 'redcard', k);
        UI.el('span', null, k, 'Don\u2019t name ' + killerText(def, i));
      });

      var bar = UI.el('div', 'tx__bar', root);
      var ring = UI.ring(bar, 'tx__ring');
      ring.set(SECONDS, SECONDS);
      var tally = UI.el('div', 'tx__tally', bar);
      var tallyNum = UI.el('b', null, tally, '0');
      UI.el('span', null, tally, '/' + safe);

      var go = UI.el('button', 'btn btn--primary btn--wide tx__go', root, 'Kick off');
      go.type = 'button';
      var box = UI.searchBox({ parent: root, kind: def.type, placeholder: 'Name a ' + Games.kindWord(def.type) + '\u2026', onPick: answer });
      box.setDisabled(true);
      box.root.hidden = true;
      var board = Games.board(root, def, { killers: killers });
      var wrongEl = UI.el('div', 'chips', root);
      ctx.setMeta(SECONDS + 's');
      var startAt = SECONDS;
      if (saved) {
        (saved.found || []).forEach(function (i) { if (def.a[i]) { found.add(i); board.reveal(i, 'hit'); } });
        (saved.wrong || []).forEach(function (label) { wrong.push(label); UI.el('span', 'chip chip--bad', wrongEl, label); });
        tallyNum.textContent = String(found.size);
        startAt = Math.max(1, Math.min(SECONDS, saved.left || SECONDS));
        ring.set(startAt, SECONDS);
        ctx.setMeta(Math.ceil(startAt) + 's');
        go.textContent = 'Carry on \u00b7 ' + Math.ceil(startAt) + 's left';
      }

      go.addEventListener('click', function () {
        go.hidden = true;
        box.root.hidden = false;
        box.setDisabled(false);
        box.focus();
        live = true;
        ctx.moved();
        g.Sfx.play('whistle');
        g.Sfx.haptic('medium');
        timer = UI.countdown(SECONDS, function (left, all, whole) {
          ring.set(left, all);
          if (whole) ctx.setMeta(Math.ceil(left) + 's');
          if (whole && left <= 10 && left > 0) g.Sfx.play('tick');
        }, function () { ctx.moved(); end('time'); });
        timer.start();
        if (startAt < SECONDS) timer.add(startAt - SECONDS);
      });

      function answer(entry) {
        if (!live) return;
        ctx.moved();
        var i = Games.matchAnswer(def, entry);
        if (i >= 0 && found.has(i)) { UI.toast('Already got him'); return; }
        if (i >= 0 && killers.indexOf(i) >= 0) {
          killedBy = i;
          board.reveal(i, 'killed');
          UI.pulse(root, 'is-killed');
          g.Sfx.play('killed');
          g.Sfx.haptic('error');
          end('killed');
          return;
        }
        if (i >= 0) {
          found.add(i);
          board.reveal(i, 'hit');
          tallyNum.textContent = String(found.size);
          UI.pulse(tally, 'is-bump');
          g.Sfx.play('good');
          g.Sfx.haptic('success');
          if (found.size === safe) end('all');
          return;
        }
        if (wrong.indexOf(entry.label) >= 0) return;
        wrong.push(entry.label);
        UI.el('span', 'chip chip--bad', wrongEl, entry.label);
        g.Sfx.play('bad');
        g.Sfx.haptic('light');
      }

      function end(why) {
        if (over) return;
        over = true;
        live = false;
        var secsLeft = timer ? Math.ceil(timer.left()) : SECONDS;
        if (timer) timer.stop();
        box.setDisabled(true);
        go.hidden = true;
        def.a.forEach(function (p, i) {
          if (found.has(i) || i === killedBy) return;
          board.reveal(i, killers.indexOf(i) >= 0 ? 'killer' : 'miss');
        });
        var killed = why === 'killed';
        var n = killed ? 0 : found.size;
        ctx.finish({
          score: n,
          display: killed ? 'KILLED' : n + '/' + safe,
          headline: killed ? 'Killed by ' + killerText(def, killedBy) : why === 'all' ? 'Nerves of steel' : n >= safe - 2 ? 'Under pressure, delivered' : 'The clock won',
          sub: def.q,
          perfect: why === 'all',
          detail: function (parent) {
            var b = Games.board(parent, def, { killers: killers });
            def.a.forEach(function (p, i) {
              b.reveal(i, i === killedBy ? 'killed' : found.has(i) ? 'hit' : killers.indexOf(i) >= 0 ? 'killer' : 'miss');
            });
          },
          share: killed
            ? '\u2620\uFE0F Killed by ' + killerText(def, killedBy) + ' after ' + UI.plural(found.size, 'answer')
            : '\u23F1\uFE0F ' + n + '/' + safe + (why === 'all' ? ' with ' + secsLeft + 's to spare' : '') + ' \u00b7 ' + '\uD83D\uDFE5'.repeat(killers.length) + ' avoided',
          track: { list: def.id, found: found.size, killed: killed, killers: killers.length }
        });
      }

      return {
        quit: function () { if (!over) end('time'); },
        stop: function () { over = true; if (timer) timer.stop(); },
        snapshot: function () {
          if (over) return null;
          return { id: def.id, killers: killers.slice(), found: Array.from(found), wrong: wrong.slice(),
            left: live && timer ? timer.left() : startAt };
        }
      };
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
