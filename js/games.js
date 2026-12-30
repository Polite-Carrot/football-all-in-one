/* games.js — the registry the seven games join, and the pieces two or more
 * of them share: the question card and the Top-10 board.
 *
 * A game is { id, name, color, tagline, icon, rules[], start(ctx) }. start()
 * builds the round inside ctx.root and returns { quit(), stop() }; it calls
 * ctx.finish(result) once when the round is over. The app owns everything
 * around a round: lobby, results, progress, ads and reminders. */
(function (g) {
  'use strict';

  var UI = g.UI;
  var list = [];
  var byId = {};

  function register(def) {
    list.push(def);
    byId[def.id] = def;
  }

  function questionCard(parent, kicker, text, note) {
    var card = UI.el('div', 'qcard', parent);
    UI.el('span', 'qcard__kicker', card, kicker);
    UI.el('h2', 'qcard__text', card, text);
    if (note) UI.el('p', 'qcard__note', card, note);
    return card;
  }

  /* The ten-slot board used by Football Tenable and Tension. */
  function board(parent, def, opts) {
    opts = opts || {};
    var root = UI.el('ol', 'board' + (def.unranked ? ' board--unranked' : ''), parent);
    var slots = def.a.map(function (pair, i) {
      var li = UI.el('li', 'slot', root);
      li.style.setProperty('--i', i);
      UI.el('span', 'slot__n', li, def.unranked ? '' : String(i + 1));
      var face = UI.el('span', 'slot__face', li);
      var label = UI.el('span', 'slot__label', face, pair[0]);
      var nameEl = UI.el('span', 'slot__name', face, '');
      if (!pair[0]) label.hidden = true;
      if (opts.killers && opts.killers.indexOf(i) >= 0) li.classList.add('slot--killer');
      return { li: li, name: nameEl, label: label };
    });
    /* Unranked boards fill from the top in the order answers arrive; the
       misses shown at the end simply take the slots that are left. */
    var filled = 0;
    return {
      root: root,
      /* how: 'hit' | 'miss' | 'killer' | 'killed' */
      reveal: function (i, how, text) {
        var s = def.unranked ? slots[filled++] : slots[i];
        if (!s) return;
        var answer = def.a[i][1];
        s.name.textContent = text || (def.type === 'club' ? g.Footy.prettyClub(answer) : answer);
        s.li.classList.remove('is-hint');
        s.li.classList.add('is-open', 'is-' + how);
        return s.li;
      },
      hint: function (i, text) {
        var s = slots[i];
        if (!s || def.unranked) return;
        s.name.textContent = text;
        s.li.classList.add('is-hint');
      }
    };
  }

  /* Which board answer (if any) a picked search entry is. Boards worked out
     from the squads know their players, so the right Neto is the only Neto. */
  function matchAnswer(def, entry) {
    if (def.ids) return def.ids.indexOf(entry.id);
    for (var i = 0; i < def.a.length; i++) {
      if (g.Footy.same(def.type, entry, def.a[i][1])) return i;
    }
    return -1;
  }

  var KIND_WORD = { player: 'player', club: 'club', nation: 'country', manager: 'manager' };

  /* Same-phone Versus, turn by turn: a scoreboard both players see during
     the round, and a pass-the-phone screen with the scores after every turn.
     ctx.duel = { names, colors, first, turn(p) } comes from the app. */
  function duel(ctx, parent) {
    var d = ctx.duel;
    var cur = d.first;
    var cover = null;
    var bar = UI.el('div', 'duel', parent);
    var sides = [0, 1].map(function (p) {
      var s = UI.el('div', 'duel__side', bar);
      s.style.setProperty('--p', d.colors[p]);
      UI.el('span', 'duel__name', s, d.names[p]);
      return { el: s, score: UI.el('b', 'duel__score', s, '0'), note: UI.el('small', 'duel__note', s, '') };
    });
    function mark() {
      sides.forEach(function (s, p) { s.el.classList.toggle('is-turn', p === cur); });
      d.turn(cur);
    }
    function close() { if (cover) { cover.remove(); cover = null; } }
    mark();
    return {
      now: function () { return cur; },
      name: function (p) { return d.names[p === undefined ? cur : p]; },
      color: function (p) { return d.colors[p === undefined ? cur : p]; },
      set: function (p, score, note) {
        sides[p].score.textContent = String(score);
        if (note !== undefined) sides[p].note.textContent = note;
      },
      /* Hands the phone to player p (the other one by default) behind a screen showing the scores. */
      pass: function (line, p) {
        cur = p === undefined ? 1 - cur : p;
        mark();
        close();
        cover = UI.el('div', 'overlay handoff duel__pass', document.body);
        cover.style.setProperty('--p', d.colors[cur]);
        var card = UI.el('div', 'handoff__card', cover);
        UI.el('span', 'handoff__kicker', card, 'Scores');
        var board = bar.cloneNode(true);
        board.classList.add('duel--big');
        card.appendChild(board);
        if (line) UI.el('p', 'handoff__note duel__line', card, line);
        UI.el('p', 'handoff__pass', card, 'Pass the phone to');
        UI.el('h2', 'handoff__name', card, d.names[cur]);
        var go = UI.el('button', 'btn btn--primary btn--wide', card, 'I\u2019m ' + d.names[cur] + ' \u2014 go');
        go.type = 'button';
        g.Sfx.haptic('medium');
        try { go.focus({ preventScroll: true }); } catch (e) { /* older engines */ }
        return new Promise(function (resolve) {
          go.addEventListener('click', function () { close(); g.Sfx.play('whistle'); resolve(); });
        });
      },
      close: close
    };
  }

  g.Games = {
    list: list,
    byId: byId,
    register: register,
    questionCard: questionCard,
    board: board,
    matchAnswer: matchAnswer,
    duel: duel,
    kindWord: function (k) { return KIND_WORD[k] || 'answer'; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
