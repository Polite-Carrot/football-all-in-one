/* Football Tenable — name the ten answers on the board. A wrong answer costs
 * one of four lives; two hints show an empty slot's initials. Find all ten
 * and it's Tenable. */
(function (g) {
  'use strict';

  var UI = g.UI, Games = g.Games;
  var LIVES = 4;
  var HINTS = 2;

  function initials(name) {
    return name.split(/[\s-]+/).filter(Boolean).map(function (w) { return w.charAt(0).toUpperCase() + '.'; }).join(' ');
  }

  var DUEL_LIVES = 3;

  /* Same-phone Versus: one board, one guess each in turn. A right answer
     scores for whoever found it; three wrong and you are out. */
  function duel(ctx) {
    var def = ctx.pick(g.Footy.lists(), function (d) { return d.id; }, function (d) { return d.weight || 120; });
    var root = UI.el('div', 'tn', ctx.root);
    var D = Games.duel(ctx, root);
    Games.questionCard(root, 'Take turns \u00b7 one guess each', def.q, def.note);
    var found = {};
    var points = [0, 0], lives = [DUEL_LIVES, DUEL_LIVES];
    var tried = [];
    var over = false, busy = false;
    var box = UI.searchBox({ parent: root, kind: def.type, placeholder: 'Name a ' + Games.kindWord(def.type) + '\u2026', onPick: answer });
    var board = Games.board(root, def);
    var wrongEl = UI.el('div', 'chips', root);
    var giveUp = UI.el('button', 'btn btn--quiet btn--small tn__giveup', root, 'End the round');
    giveUp.type = 'button';
    giveUp.addEventListener('click', function () { end(); });
    sync();
    setTimeout(box.focus, 350);

    function sync() {
      [0, 1].forEach(function (p) { D.set(p, points[p], lives[p] ? UI.plural(lives[p], 'life', 'lives') : 'Out'); });
      ctx.setMeta(Object.keys(found).length + '/10');
    }

    function answer(entry) {
      if (over || busy) return;
      var p = D.now();
      var i = Games.matchAnswer(def, entry);
      if (i >= 0 && found[i] !== undefined) { UI.toast('Already on the board'); return; }
      if (i < 0 && tried.indexOf(entry.label) >= 0) { UI.toast('Already tried'); return; }
      ctx.moved();
      var line;
      if (i >= 0) {
        found[i] = p;
        points[p] += 1;
        var li = board.reveal(i, 'hit');
        if (li) { li.classList.add('is-by'); li.style.setProperty('--by', D.color(p)); }
        g.Sfx.play('good');
        g.Sfx.haptic('success');
        line = D.name(p) + ' found ' + entry.label + (def.unranked ? '' : ' at No. ' + (i + 1)) + '.';
      } else {
        tried.push(entry.label);
        lives[p] -= 1;
        var chip = UI.el('span', 'chip chip--bad is-by', wrongEl, entry.label);
        chip.style.setProperty('--by', D.color(p));
        UI.pulse(root, 'is-shake');
        g.Sfx.play('bad');
        g.Sfx.haptic('error');
        line = entry.label + ' isn\u2019t on the board.' + (lives[p] ? '' : ' ' + D.name(p) + ' is out of lives.');
      }
      sync();
      if (Object.keys(found).length === 10 || (!lives[0] && !lives[1])) { end(); return; }
      var next = lives[1 - p] ? 1 - p : p;
      if (next === p) return;
      busy = true;
      box.setDisabled(true);
      D.pass(line, next).then(function () { busy = false; if (!over) { box.setDisabled(false); box.focus(); } });
    }

    function end() {
      if (over) return;
      over = true;
      D.close();
      box.setDisabled(true);
      giveUp.hidden = true;
      def.a.forEach(function (pair, i) { if (found[i] === undefined) board.reveal(i, 'miss'); });
      var results = [0, 1].map(function (p) {
        return { score: points[p], display: points[p] + '/10', headline: points[p] === 1 ? '1 answer' : points[p] + ' answers', perfect: false };
      });
      ctx.finish({ duel: results, score: 0, display: '', share: '' });
    }

    return { quit: function () { end(); }, stop: function () { over = true; D.close(); } };
  }

  Games.register({
    id: 'tenable',
    name: 'Football Tenable',
    short: 'Tenable',
    color: '#3d8bff',
    tagline: 'Name the top ten. Four lives.',
    icon: '<svg viewBox="0 0 24 24"><rect x="4" y="2.5" width="16" height="19" rx="2.5"/><path d="M8 7h8M8 11h8M8 15h8M8 19h4"/></svg>',
    rules: [
      'There are ten answers on the board. Type a name and pick it from the list.',
      'Every right answer drops into its place on the board.',
      'A wrong answer costs a life. You have four.',
      'Stuck? Two hints show the initials of an empty slot.',
      'Find all ten before you run out and it\u2019s Tenable!'
    ],
    better: 'high',

    start: function (ctx) {
      if (ctx.duel) return duel(ctx);
      var saved = ctx.saved;
      var lists = g.Footy.lists();
      var def = saved && lists.filter(function (d) { return d.id === saved.id; })[0];
      if (!def) { saved = null; def = ctx.pick(lists, function (d) { return d.id; }, function (d) { return d.weight || 120; }); }
      var found = new Set();
      var wrong = [];
      var lives = LIVES;
      var over = false;

      var root = UI.el('div', 'tn', ctx.root);
      Games.questionCard(root, 'Name the ten', def.q, def.note);

      var status = UI.el('div', 'tn__status', root);
      var livesEl = UI.el('div', 'lives', status);
      var balls = [];
      for (var i = 0; i < LIVES; i++) {
        balls.push(UI.svg('<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 7l4 3-1.5 4.5h-5L8 10z"/></svg>', 'life', livesEl));
      }
      var tally = UI.el('div', 'tn__tally', status);
      var tallyNum = UI.el('b', null, tally, '0');
      UI.el('span', null, tally, '/10');

      var box = UI.searchBox({
        parent: root,
        kind: def.type,
        placeholder: 'Name a ' + Games.kindWord(def.type) + '\u2026',
        onPick: answer
      });

      var board = Games.board(root, def);
      var wrongEl = UI.el('div', 'chips', root);
      var tools = UI.el('div', 'tn__tools', root);
      var hints = HINTS;
      var hinted = new Set();
      var hintBtn = UI.el('button', 'btn btn--ghost btn--small', tools, '');
      hintBtn.type = 'button';
      var giveUp = UI.el('button', 'btn btn--quiet btn--small tn__giveup', tools, 'Give up');
      giveUp.type = 'button';
      giveUp.addEventListener('click', function () { end(); });
      hintBtn.addEventListener('click', hint);
      syncHint();
      if (saved) restore(saved);
      ctx.setMeta(lives + ' lives');
      setTimeout(box.focus, 350);

      function restore(s) {
        (s.found || []).forEach(function (i) { if (def.a[i]) { found.add(i); board.reveal(i, 'hit'); } });
        (s.wrong || []).forEach(function (label) { wrong.push(label); UI.el('span', 'chip chip--bad', wrongEl, label); });
        lives = Math.max(1, Math.min(LIVES, s.lives));
        for (var k = lives; k < LIVES; k++) balls[k].classList.add('is-lost');
        hints = Math.max(0, Math.min(HINTS, s.hints));
        (s.hinted || []).forEach(function (i) {
          if (!def.a[i] || found.has(i)) return;
          hinted.add(i);
          if (!def.unranked) board.hint(i, initials(def.type === 'club' ? g.Footy.prettyClub(def.a[i][1]) : def.a[i][1]));
        });
        tallyNum.textContent = String(found.size);
        syncHint();
      }

      function syncHint() {
        hintBtn.textContent = 'Hint (' + hints + ')';
        hintBtn.disabled = hints <= 0 || over;
      }

      /* Unranked boards fill in answer order, so a slot hint would point at the wrong row: those get a toast. */
      function hint() {
        if (over || hints <= 0) return;
        var open = [];
        def.a.forEach(function (pair, i) { if (!found.has(i) && !hinted.has(i)) open.push(i); });
        if (!open.length) return;
        var i = open[Math.floor(ctx.rand() * open.length)];
        ctx.moved();
        hints -= 1;
        hinted.add(i);
        var text = initials(def.type === 'club' ? g.Footy.prettyClub(def.a[i][1]) : def.a[i][1]);
        if (def.unranked) UI.toast('One of them: ' + text);
        else board.hint(i, text);
        g.Sfx.play('tap');
        syncHint();
      }

      function answer(entry) {
        if (over) return;
        ctx.moved();
        var i = Games.matchAnswer(def, entry);
        if (i >= 0 && found.has(i)) {
          UI.toast('Already on the board');
          g.Sfx.play('tap');
          return;
        }
        if (i >= 0) {
          found.add(i);
          board.reveal(i, 'hit');
          tallyNum.textContent = String(found.size);
          UI.pulse(tally, 'is-bump');
          g.Sfx.play(found.size === 10 ? 'great' : 'good');
          g.Sfx.haptic('success');
          if (found.size === 10) end();
          return;
        }
        if (wrong.indexOf(entry.label) >= 0) { UI.toast('Already tried'); return; }
        wrong.push(entry.label);
        lives -= 1;
        UI.el('span', 'chip chip--bad', wrongEl, entry.label);
        balls[lives].classList.add('is-lost');
        UI.pulse(root, 'is-shake');
        g.Sfx.play('bad');
        g.Sfx.haptic('error');
        ctx.setMeta(UI.plural(lives, 'life', 'lives'));
        if (lives <= 0) end();
      }

      function end() {
        if (over) return;
        over = true;
        box.setDisabled(true);
        tools.hidden = true;
        def.a.forEach(function (pair, i) { if (!found.has(i)) board.reveal(i, 'miss'); });
        var n = found.size;
        var squares = def.a.map(function (p, i) { return found.has(i) ? '\uD83D\uDFE9' : '\u2B1B'; }).join('');
        ctx.finish({
          score: n,
          display: n + '/10',
          headline: n === 10 ? 'TENABLE!' : n >= 8 ? 'So close' : n >= 5 ? 'Solid' : 'Tough board',
          sub: def.q,
          perfect: n === 10,
          detail: function (parent) {
            var b = Games.board(parent, def);
            def.a.forEach(function (pair, i) { if (found.has(i)) b.reveal(i, 'hit'); });
            def.a.forEach(function (pair, i) { if (!found.has(i)) b.reveal(i, 'miss'); });
          },
          share: squares + ' ' + n + '/10' + (n === 10 ? ' \uD83C\uDFC6' : ''),
          track: { list: def.id, found: n, lives: lives, hints: HINTS - hints }
        });
      }

      return {
        quit: function () { if (!over) end(); },
        stop: function () { over = true; },
        snapshot: function () {
          if (over) return null;
          return { id: def.id, found: Array.from(found), wrong: wrong.slice(), lives: lives, hints: hints, hinted: Array.from(hinted) };
        }
      };
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
