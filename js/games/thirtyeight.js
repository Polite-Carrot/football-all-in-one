/* 38-0 — spin a real Premier League club-season, take one player from that
 * squad into your formation, and repeat until all eleven shirts are filled.
 * Then play out a 38-game season against the league and chase the perfect
 * record. Before the draft: formation, ratings shown or hidden, difficulty
 * (re-spins), prime or season ratings, and the era the spins come from. */
(function (g) {
  'use strict';

  var UI = g.UI, Games = g.Games, Daily = g.Daily;

  var BACK4 = [{ k: 'GK', x: 50, y: 89 }, { k: 'RB', x: 86, y: 68 }, { k: 'CB', x: 63, y: 73 }, { k: 'CB', x: 37, y: 73 }, { k: 'LB', x: 14, y: 68 }];
  var FORMATIONS = {
    '4-3-3': BACK4.concat([
      { k: 'CM', x: 74, y: 47 }, { k: 'CM', x: 50, y: 52 }, { k: 'CM', x: 26, y: 47 },
      { k: 'RW', x: 82, y: 22 }, { k: 'ST', x: 50, y: 15 }, { k: 'LW', x: 18, y: 22 }]),
    '4-4-2': BACK4.concat([
      { k: 'RM', x: 86, y: 44 }, { k: 'CM', x: 61, y: 50 }, { k: 'CM', x: 39, y: 50 }, { k: 'LM', x: 14, y: 44 },
      { k: 'ST', x: 62, y: 17 }, { k: 'ST', x: 38, y: 17 }]),
    '4-2-3-1': BACK4.concat([
      { k: 'DM', x: 62, y: 56 }, { k: 'DM', x: 38, y: 56 },
      { k: 'RW', x: 83, y: 33 }, { k: 'AM', x: 50, y: 36 }, { k: 'LW', x: 17, y: 33 }, { k: 'ST', x: 50, y: 13 }]),
    '3-5-2': [{ k: 'GK', x: 50, y: 89 }, { k: 'CB', x: 73, y: 72 }, { k: 'CB', x: 50, y: 75 }, { k: 'CB', x: 27, y: 72 },
      { k: 'RWB', x: 88, y: 48 }, { k: 'CM', x: 66, y: 53 }, { k: 'CM', x: 34, y: 53 }, { k: 'LWB', x: 12, y: 48 }, { k: 'AM', x: 50, y: 37 },
      { k: 'ST', x: 62, y: 16 }, { k: 'ST', x: 38, y: 16 }]
  };
  var FORMATION_NAMES = Object.keys(FORMATIONS);
  var SETUP_KEY = 'footballaio.t38.v1';
  var LEVELS = { easy: 2, medium: 1, hard: 0 };
  var FIRST = 1992, LAST = 2026;

  /* Rating lost when a player fills a slot: 0 in his own position, more the
     further from it. Missing = cannot play there at all. G/D/M/F are the
     broad positions of squads built from the database. */
  var FIT = {
    GK: { GK: 0, G: 0 },
    RB: { RB: 0, LB: 4, CB: 6, DM: 8, D: 1 },
    LB: { LB: 0, RB: 4, CB: 6, DM: 8, D: 1 },
    CB: { CB: 0, DM: 4, RB: 6, LB: 6, D: 0 },
    DM: { DM: 0, CM: 1, CB: 4, AM: 6, M: 1, D: 4 },
    CM: { CM: 0, DM: 1, AM: 1, RW: 7, LW: 7, M: 0 },
    AM: { AM: 0, CM: 2, RW: 3, LW: 3, ST: 3, M: 1, F: 3 },
    RM: { RW: 1, LW: 3, CM: 4, AM: 4, RB: 6, M: 1, F: 2 },
    LM: { LW: 1, RW: 3, CM: 4, AM: 4, LB: 6, M: 1, F: 2 },
    RWB: { RB: 1, RW: 3, LB: 4, LW: 5, D: 1, M: 3 },
    LWB: { LB: 1, LW: 3, RB: 4, RW: 5, D: 1, M: 3 },
    RW: { RW: 0, LW: 3, AM: 4, ST: 5, CM: 8, F: 1, M: 3 },
    LW: { LW: 0, RW: 3, AM: 4, ST: 5, CM: 8, F: 1, M: 3 },
    ST: { ST: 0, AM: 4, RW: 5, LW: 5, F: 0, M: 5 }
  };
  var ORDER = ['GK', 'G', 'RB', 'CB', 'LB', 'D', 'DM', 'CM', 'AM', 'M', 'RW', 'LW', 'ST', 'F'];
  var POS_LABEL = { G: 'GK', D: 'DEF', M: 'MID', F: 'FWD' };

  function seasonLabel(y) { return y + '\u2013' + String(y + 1).slice(2); }

  /* Age shapes a season rating: still learning before 24, fading after 31. */
  function ageFactor(age) {
    if (!age || age < 15 || age > 45) return 0;
    return age < 24 ? Math.round((24 - age) * 1.6) : age > 31 ? Math.round((age - 31) * 2) : 0;
  }

  /* Every Premier League club-season (js/data/plseasons.js), with the 25
     hand-rated classics (js/data/seasons.js) standing in for their own
     club-season. Each player: [name, position, season rating, prime rating]. */
  var seasonCache = null;
  function allSeasons() {
    var P = g.FA_PL, C = g.FA_SEASONS || [];
    if (seasonCache && seasonCache.P === P && seasonCache.C === C) return seasonCache.list;
    var primeByName = {};
    var out = [];
    var curatedAt = {};
    C.forEach(function (s) {
      s.p.forEach(function (p) { primeByName[p[0]] = Math.max(primeByName[p[0]] || 0, p[2]); });
      curatedAt[s.club + ':' + parseInt(s.season, 10)] = s;
    });
    if (P) {
      var names = P.names.split('|');
      var two = function (str, i) { return parseInt(str.substr(i * 2, 2), 36) || 0; };
      names.forEach(function (n, i) { primeByName[n] = Math.max(primeByName[n] || 0, two(P.prime, i)); });
      P.seasons.forEach(function (row) {
        var club = P.clubs[row[0]];
        var y = row[1];
        if (!club || curatedAt[club[0] + ':' + y]) return;
        out.push({ club: club[0], season: seasonLabel(y), y: y, c: club[1], c2: club[2], p: row[2].split(',').map(function (v) {
          var i = parseInt(v, 36), prime = two(P.prime, i), born = two(P.birth, i);
          return [names[i], P.pos.charAt(i), Math.max(50, prime - ageFactor(born ? y - 1800 - born : 0)), prime];
        }) });
      });
    }
    C.forEach(function (s) {
      out.push({ club: s.club, season: s.season, y: parseInt(s.season, 10), c: s.c, c2: s.c2, p: s.p.map(function (p) {
        return [p[0], p[1], p[2], Math.max(p[2], primeByName[p[0]] || 0)];
      }) });
    });
    seasonCache = { P: P, C: C, list: out };
    return out;
  }

  function inEra(setup) {
    return allSeasons().filter(function (s) { return s.y >= setup.from && s.y <= setup.to; });
  }

  /* The other nineteen. Ratings are the game's own. */
  var LEAGUE = [
    ['Manchester City', 87], ['Liverpool', 87], ['Arsenal', 86], ['Chelsea', 83], ['Newcastle United', 81],
    ['Tottenham Hotspur', 81], ['Aston Villa', 80], ['Manchester United', 80], ['Brighton', 78], ['Crystal Palace', 77],
    ['Nottingham Forest', 77], ['Bournemouth', 76], ['Fulham', 76], ['Brentford', 76], ['West Ham United', 76],
    ['Everton', 75], ['Wolves', 74], ['Leeds United', 73], ['Sunderland', 72]
  ];
  var YOU = 'Your XI';

  function poisson(lambda, rand) {
    var limit = Math.exp(-lambda), k = 0, p = 1;
    do { k++; p *= rand(); } while (p > limit);
    return k - 1;
  }

  function play(home, away, rand) {
    var d = home - away;
    return [poisson(1.45 * Math.exp(0.08 * d + 0.1), rand), poisson(1.2 * Math.exp(-0.08 * d), rand)];
  }

  /* Every team plays every other home and away. Returns the table and the
     XI's own 38 results in fixture order. */
  function simulate(rating, rand) {
    var teams = LEAGUE.map(function (t) { return { name: t[0], r: t[1] }; }).concat([{ name: YOU, r: rating, you: true }]);
    teams.forEach(function (t) { t.p = 0; t.w = 0; t.d = 0; t.l = 0; t.gf = 0; t.ga = 0; });
    var mine = [];
    var fixtures = [];
    teams.forEach(function (h) { teams.forEach(function (a) { if (h !== a) fixtures.push([h, a]); }); });
    fixtures = Daily.shuffle(fixtures, rand);
    fixtures.forEach(function (f) {
      var h = f[0], a = f[1];
      var s = play(h.r, a.r, rand);
      h.gf += s[0]; h.ga += s[1]; a.gf += s[1]; a.ga += s[0];
      if (s[0] > s[1]) { h.w++; h.p += 3; a.l++; } else if (s[0] < s[1]) { a.w++; a.p += 3; h.l++; } else { h.d++; a.d++; h.p++; a.p++; }
      if (h.you) mine.push({ vs: a.name, home: true, f: s[0], a: s[1] });
      if (a.you) mine.push({ vs: h.name, home: false, f: s[1], a: s[0] });
    });
    teams.sort(function (x, y) { return y.p - x.p || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf; });
    return { table: teams, mine: mine, you: teams.filter(function (t) { return t.you; })[0], position: teams.findIndex(function (t) { return t.you; }) + 1 };
  }

  function ordinal(n) {
    var s = ['th', 'st', 'nd', 'rd'], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  function surname(name) {
    var parts = name.split(' ');
    return parts.length > 1 && parts[parts.length - 1].length > 2 ? parts.slice(1).join(' ') : name;
  }

  function loadSetup() {
    var setup = { formation: '4-3-3', hard: false, level: 'medium', rate: 'season', from: FIRST, to: LAST };
    try {
      var saved = JSON.parse(g.Store.read(SETUP_KEY) || 'null');
      if (saved && FORMATIONS[saved.formation]) setup.formation = saved.formation;
      if (saved && typeof saved.hard === 'boolean') setup.hard = saved.hard;
      if (saved && LEVELS[saved.level] !== undefined) setup.level = saved.level;
      if (saved && (saved.rate === 'prime' || saved.rate === 'season')) setup.rate = saved.rate;
      if (saved && saved.from >= FIRST && saved.to <= LAST && saved.from <= saved.to) { setup.from = saved.from; setup.to = saved.to; }
    } catch (e) { /* defaults */ }
    return setup;
  }

  function saveSetup(setup) {
    try { g.Store.write(SETUP_KEY, JSON.stringify(setup)); } catch (e) { /* not kept */ }
  }

  /* Out of 100: 75 for league points (114 is 38-0), 25 for position (1st to 20th). */
  function versusScore(points, position) {
    return Math.round((points / 114 * 75 + (20 - position) / 19 * 25) * 10) / 10;
  }

  /* Same-phone Versus: a spin and a pick each in turn, each building their
     own XI (4-3-3, season ratings, all eras, one re-spin each). Then both
     seasons are played; points and league position decide it. */
  function duel(ctx) {
    var SL = FORMATIONS['4-3-3'];
    var pool = inEra({ from: FIRST, to: LAST });
    var order = Daily.shuffle(pool.map(function (s, i) { return i; }), ctx.rand);
    var spinAt = 0;
    var xi = [SL.map(function () { return null; }), SL.map(function () { return null; })];
    var respins = [1, 1];
    var current = null, over = false, busy = false;
    var root = UI.el('div', 't38', ctx.root);
    var D = Games.duel(ctx, root);
    var pitch = UI.el('div', 't38__pitch', root);
    UI.el('div', 't38__lines', pitch);
    var spotLayer = UI.el('div', 't38__spots', pitch);
    var ratingEl = UI.el('div', 't38__rating', pitch);
    UI.el('span', null, ratingEl, 'XI');
    var ratingNum = UI.el('b', null, ratingEl, '\u2013');
    var panel = UI.el('div', 't38__panel', root);
    var reel = UI.el('div', 'reel', panel);
    var reelClub = UI.el('b', 'reel__club', reel, '');
    var reelSeason = UI.el('span', 'reel__season', reel, '');
    var actions = UI.el('div', 't38__actions', panel);
    var spinBtn = UI.el('button', 'btn btn--primary btn--wide', actions, 'Spin');
    spinBtn.type = 'button';
    var respinBtn = UI.el('button', 'btn btn--ghost', actions, 'Re-spin (1)');
    respinBtn.type = 'button';
    var squad = UI.el('ol', 'squad', panel);
    var season = UI.el('div', 't38__season', root);
    season.hidden = true;
    spinBtn.addEventListener('click', function () { spin(); });
    respinBtn.addEventListener('click', function () { var p = D.now(); if (respins[p] > 0) { respins[p]--; spin(); } });
    draw();
    ready();

    function filled(p) { return xi[p].filter(Boolean).length; }
    function rating(p) { var x = xi[p].filter(Boolean); return x.length ? x.reduce(function (s, y) { return s + y.eff; }, 0) / x.length : 0; }
    function sync() { [0, 1].forEach(function (p) { D.set(p, filled(p) + '/11', filled(p) ? 'Rated ' + rating(p).toFixed(1) : ''); }); }

    function bestSlot(p, pos) {
      var best = -1, cost = 99;
      SL.forEach(function (s, i) {
        if (xi[p][i]) return;
        var c = FIT[s.k][pos];
        if (c !== undefined && c < cost) { cost = c; best = i; }
      });
      return best < 0 ? null : { i: best, cost: cost };
    }

    function draw() {
      var p = D.now();
      UI.clear(spotLayer);
      SL.forEach(function (s, i) {
        var b = UI.el('div', 'spot', spotLayer);
        b.style.left = s.x + '%';
        b.style.top = s.y + '%';
        UI.el('span', 'spot__pos', b, s.k);
        var pl = xi[p][i];
        UI.el('span', 'spot__name', b, pl ? surname(pl.name) : '');
        UI.el('b', 'spot__rating', b, pl ? String(pl.eff) : '');
        if (pl) { b.classList.add('is-filled'); b.style.setProperty('--club', pl.c); b.style.setProperty('--trim', pl.c2); }
      });
      ratingNum.textContent = filled(p) ? rating(p).toFixed(1) : '\u2013';
      sync();
    }

    function ready() {
      var p = D.now();
      current = null;
      UI.clear(squad);
      reel.style.removeProperty('--club');
      reelClub.textContent = D.name(p) + ', spin for player ' + (filled(p) + 1);
      reelSeason.textContent = '';
      spinBtn.hidden = false;
      respinBtn.hidden = true;
      ctx.setMeta(D.name(p) + '\u2019s pick');
    }

    function spin() {
      if (busy || over) return;
      ctx.moved();
      current = pool[order[spinAt++ % order.length]];
      reel.style.setProperty('--club', current.c);
      reel.style.setProperty('--trim', current.c2);
      reelClub.textContent = current.club;
      reelSeason.textContent = current.season;
      UI.pulse(reel, 'is-landed');
      g.Sfx.play('whistle');
      spinBtn.hidden = true;
      var p = D.now();
      respinBtn.textContent = 'Re-spin (' + respins[p] + ')';
      respinBtn.hidden = respins[p] <= 0;
      UI.clear(squad);
      var any = false;
      current.p.slice().sort(function (a, b) { return ORDER.indexOf(a[1]) - ORDER.indexOf(b[1]) || b[2] - a[2]; }).forEach(function (pl) {
        var fit = bestSlot(p, pl[1]);
        var row = UI.el('li', 'squad__row' + (fit ? '' : ' is-off'), squad);
        UI.el('span', 'pos pos--' + pl[1], row, POS_LABEL[pl[1]] || pl[1]);
        UI.el('span', 'squad__name', row, pl[0]);
        if (fit) { any = true; UI.el('span', 'squad__fit', row, fit.cost ? SL[fit.i].k + ' \u2212' + fit.cost : SL[fit.i].k); }
        UI.el('b', 'squad__rating', row, String(pl[2]));
        if (!fit) return;
        row.tabIndex = 0;
        row.setAttribute('role', 'button');
        row.addEventListener('click', function () { pick(pl); });
      });
      if (!any) {
        UI.el('li', 'squad__none', squad, 'Nobody here fits an open slot \u2014 spin again.');
        spinBtn.textContent = 'Spin again';
        spinBtn.hidden = false;
      }
    }

    function pick(pl) {
      if (busy || over || !current) return;
      var p = D.now();
      var fit = bestSlot(p, pl[1]);
      if (!fit) return;
      ctx.moved();
      xi[p][fit.i] = { name: pl[0], eff: pl[2] - fit.cost, c: current.c, c2: current.c2, club: current.club, season: current.season };
      g.Sfx.play('good');
      draw();
      var line = D.name(p) + ' signed ' + pl[0] + ' (' + current.club + ' ' + current.season + ').';
      if (filled(0) === SL.length && filled(1) === SL.length) { play(); return; }
      var next = filled(1 - p) < SL.length ? 1 - p : p;
      busy = true;
      UI.clear(squad);
      respinBtn.hidden = true;
      var go = next === p ? Promise.resolve() : D.pass(line, next);
      go.then(function () { busy = false; if (!over) { draw(); ready(); } });
    }

    function play() {
      panel.hidden = true;
      var sims = [0, 1].map(function (p) { return simulate(rating(p), ctx.rand); });
      [0, 1].forEach(function (p) {
        var y = sims[p].you;
        D.set(p, y.p + ' pts', ordinal(sims[p].position) + ' \u00b7 ' + y.w + '-' + y.d + '-' + y.l);
      });
      season.hidden = false;
      UI.el('p', 'vs-note', season, [0, 1].map(function (p) {
        return D.name(p) + ': ' + sims[p].you.p + ' pts, finished ' + ordinal(sims[p].position);
      }).join(' \u00b7 '));
      g.Sfx.play('crowd');
      setTimeout(function () { end(sims); }, UI.reduced ? 300 : 1800);
    }

    function end(sims) {
      if (over) return;
      over = true;
      D.close();
      var results = [0, 1].map(function (p) {
        if (!sims) return { score: 0, vs: 0, display: filled(p) + '/11', headline: 'Abandoned' };
        var y = sims[p].you;
        return { score: y.p, vs: versusScore(y.p, sims[p].position), vsDisplay: y.p + ' pts \u00b7 ' + ordinal(sims[p].position),
          display: y.w + '-' + y.d + '-' + y.l, headline: sims[p].position === 1 ? 'Champions' : 'Finished ' + ordinal(sims[p].position), perfect: y.w === 38 };
      });
      ctx.finish({ duel: results, score: 0, display: '', share: '' });
    }

    return { quit: function () { end(null); }, stop: function () { over = true; D.close(); } };
  }

  Games.register({
    id: 'thirtyeight',
    name: '38-0',
    short: '38-0',
    color: '#2ee67a',
    tagline: 'Draft an XI. Go unbeaten.',
    icon: '<svg viewBox="0 0 24 24"><path d="M7.5 3.5h9v4.5a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 5.5H4.5a3 3 0 0 0 3.2 3.4M16.5 5.5h3a3 3 0 0 1-3.2 3.4M12 12.5v3.5M8.5 20.5h7M9.8 16h4.4l.6 4.5H9.2z"/></svg>',
    rules: [
      'Set up your draft: formation, ratings on or off, difficulty, prime or season ratings, and the era.',
      'Spin to land on a real Premier League club and season from that era.',
      'Take one player from that squad into an open slot. Out of position costs rating.',
      'Eleven spins, eleven players. Easy gives you two re-spins, medium one, hard none.',
      'Then play all 38 games. Can your XI win them all?',
      'In Versus, everyone gets the same spins and fixtures. Scored out of 100: 75 for league points, 25 for league position.'
    ],
    better: 'high',
    simulate: simulate,
    seasonsFor: inEra,
    versusScore: versusScore,

    start: function (ctx) {
      if (ctx.duel) return duel(ctx);
      var order = [];
      var pool = [];
      var spinIndex = 0;
      var current = null;
      var played = null;
      var versus = ctx.mode === 'versus';
      var saved = ctx.saved && ctx.saved.setup ? ctx.saved : null;
      var setup = saved ? saved.setup : loadSetup();
      /* Versus: one ruleset for everyone, so the same spins land on the same squads. */
      if (versus) { setup.level = 'medium'; setup.rate = 'season'; setup.from = FIRST; setup.to = LAST; }
      var respins = LEVELS[setup.level];
      var SLOTS = FORMATIONS[setup.formation];
      var xi = [];
      var spots = [];
      var over = false;
      var busy = false;

      var root = UI.el('div', 't38', ctx.root);
      var pitch = UI.el('div', 't38__pitch', root);
      UI.el('div', 't38__lines', pitch);
      var spotLayer = UI.el('div', 't38__spots', pitch);
      var ratingEl = UI.el('div', 't38__rating', pitch);
      UI.el('span', null, ratingEl, 'XI');
      var ratingNum = UI.el('b', null, ratingEl, '\u2013');

      var panel = UI.el('div', 't38__panel', root);
      var setupEl = UI.el('div', 'card t38__setup', panel);
      UI.el('span', 'kicker', setupEl, 'Formation');
      var formGrid = UI.el('div', 'vs-seg t38__forms', setupEl);
      var formBtns = FORMATION_NAMES.map(function (name) {
        var b = UI.el('button', 'vs-seg__btn', formGrid, name);
        b.type = 'button';
        b.addEventListener('click', function () { setup.formation = name; g.Sfx.play('tap'); syncSetup(); });
        return { el: b, name: name };
      });
      var hardRow = UI.el('div', 'settings-row settings-row--stack t38__hard', setupEl);
      var hardText = UI.el('div', null, hardRow);
      UI.el('b', null, hardText, 'Ratings');
      UI.el('p', 'settings-row__note', hardText, 'Off: pick on what you know. The numbers come out at full time.');
      var hardBtn = UI.el('button', 'btn', hardRow);
      hardBtn.type = 'button';
      hardBtn.setAttribute('aria-label', 'Show ratings');
      hardBtn.addEventListener('click', function () { setup.hard = !setup.hard; g.Sfx.play('tap'); syncSetup(); });

      var choices = UI.el('div', null, setupEl);
      choices.hidden = versus;
      if (versus) UI.el('p', 'vs-note t38__note', setupEl, 'Versus rules: one re-spin, season ratings, all eras.');

      function segment(label, options, key) {
        UI.el('span', 'kicker', choices, label);
        var seg = UI.el('div', 'vs-seg t38__seg', choices);
        seg.style.gridTemplateColumns = 'repeat(' + options.length + ', 1fr)';
        var note = UI.el('p', 'vs-note t38__note', choices, '');
        var btns = options.map(function (o) {
          var b = UI.el('button', 'vs-seg__btn', seg, o[1]);
          b.type = 'button';
          b.addEventListener('click', function () { setup[key] = o[0]; g.Sfx.play('tap'); syncSetup(); });
          return { el: b, value: o[0], note: o[2] };
        });
        return function () {
          btns.forEach(function (b) {
            b.el.setAttribute('aria-pressed', b.value === setup[key] ? 'true' : 'false');
            if (b.value === setup[key]) note.textContent = b.note;
          });
        };
      }
      var syncLevel = segment('Difficulty', [
        ['easy', 'Easy', 'Two re-spins.'], ['medium', 'Medium', 'One re-spin.'], ['hard', 'Hard', 'No re-spins. Live with every spin.']], 'level');
      var syncRate = segment('Player ratings', [
        ['season', 'Season', 'How good he was that season: young players are still raw, veterans fading.'],
        ['prime', 'Prime', 'Every player at his career best, whichever season you land on.']], 'rate');

      UI.el('span', 'kicker', choices, 'Era');
      var era = UI.el('div', 't38__era', choices);
      var eraLabel = UI.el('b', 't38__era-label', era, '');
      var eraTrack = UI.el('div', 't38__era-track', era);
      var eraFill = UI.el('span', 't38__era-fill', eraTrack);
      var eraInputs = ['from', 'to'].map(function (key) {
        var input = UI.el('input', 't38__era-input', eraTrack);
        input.type = 'range';
        input.min = String(FIRST);
        input.max = String(LAST);
        input.step = '1';
        input.setAttribute('aria-label', key === 'from' ? 'Earliest season' : 'Latest season');
        input.addEventListener('input', function () {
          var v = Number(input.value);
          if (key === 'from') setup.from = Math.min(v, setup.to);
          else setup.to = Math.max(v, setup.from);
          syncEra();
        });
        return input;
      });
      var eraNote = UI.el('p', 'vs-note t38__note', choices, '');

      function syncEra() {
        eraInputs[0].value = String(setup.from);
        eraInputs[1].value = String(setup.to);
        var span = LAST - FIRST;
        eraFill.style.left = ((setup.from - FIRST) / span * 100) + '%';
        eraFill.style.right = ((LAST - setup.to) / span * 100) + '%';
        eraLabel.textContent = setup.from === setup.to ? seasonLabel(setup.from) : seasonLabel(setup.from) + ' to ' + seasonLabel(setup.to);
        var n = inEra(setup).length;
        eraNote.textContent = n + ' club-seasons to spin.';
        draftBtn.disabled = n === 0;
      }

      var draftBtn = UI.el('button', 'btn btn--primary btn--wide', setupEl, 'Start the draft');
      draftBtn.type = 'button';
      draftBtn.addEventListener('click', beginDraft);

      var reel = UI.el('div', 'reel', panel);
      var reelClub = UI.el('b', 'reel__club', reel, 'Spin for your first player');
      var reelSeason = UI.el('span', 'reel__season', reel, '');
      reel.hidden = true;
      var actions = UI.el('div', 't38__actions', panel);
      var spinBtn = UI.el('button', 'btn btn--primary btn--wide', actions, 'Spin');
      spinBtn.type = 'button';
      var respinBtn = UI.el('button', 'btn btn--ghost', actions, 'Re-spin (1)');
      respinBtn.type = 'button';
      respinBtn.hidden = true;
      actions.hidden = true;
      var squad = UI.el('ol', 'squad', panel);
      var playBtn = UI.el('button', 'btn btn--gold btn--wide t38__play', panel, 'Play the season');
      playBtn.type = 'button';
      playBtn.hidden = true;
      var season = UI.el('div', 't38__season', root);
      season.hidden = true;

      spinBtn.addEventListener('click', function () { spin(false); });
      respinBtn.addEventListener('click', function () { if (respins > 0) { respins--; spin(true); } });
      playBtn.addEventListener('click', function () { runSeason(); });
      syncSetup();
      if (saved) restore(saved);

      function restore(s) {
        pool = inEra(setup);
        if (!pool.length || !Array.isArray(s.order) || s.order.some(function (i) { return i >= pool.length; })) return;
        order = s.order;
        spinIndex = s.spinIndex;
        respins = s.respins;
        panel.removeChild(setupEl);
        reel.hidden = false;
        actions.hidden = false;
        (s.xi || []).forEach(function (p, i) { if (p && SLOTS[i]) place(i, p); });
        if (!setup.hard) ratingNum.textContent = filled() ? rating().toFixed(1) : '\u2013';
        ctx.setMeta(filled() + '/11');
        if (s.played) { played = s.played; runSeason(); return; }
        if (filled() === SLOTS.length) { ready(); return; }
        current = s.cur >= 0 ? pool[s.cur] : null;
        spinBtn.textContent = 'Spin';
        if (!current) { spinBtn.hidden = false; return; }
        showReel(current);
        renderSquad();
        respinBtn.textContent = 'Re-spin (' + respins + ')';
        respinBtn.hidden = respins <= 0;
      }

      function syncSetup() {
        formBtns.forEach(function (b) { b.el.setAttribute('aria-pressed', b.name === setup.formation ? 'true' : 'false'); });
        hardBtn.textContent = setup.hard ? 'Off' : 'On';
        hardBtn.setAttribute('aria-pressed', setup.hard ? 'false' : 'true');
        syncLevel();
        syncRate();
        syncEra();
        SLOTS = FORMATIONS[setup.formation];
        xi = SLOTS.map(function () { return null; });
        UI.clear(spotLayer);
        spots = SLOTS.map(function (s) {
          var b = UI.el('div', 'spot', spotLayer);
          b.style.left = s.x + '%';
          b.style.top = s.y + '%';
          UI.el('span', 'spot__pos', b, s.k);
          UI.el('span', 'spot__name', b, '');
          UI.el('b', 'spot__rating', b, '');
          return b;
        });
        ratingNum.textContent = setup.hard ? '?' : '\u2013';
        ctx.setMeta(setup.formation + ' \u00b7 ' + setup.level.charAt(0).toUpperCase() + setup.level.slice(1));
      }

      function modeText() {
        return setup.formation + ' \u00b7 ' + setup.level.charAt(0).toUpperCase() + setup.level.slice(1) +
          ' \u00b7 ' + (setup.rate === 'prime' ? 'Prime' : 'Season') + ' ratings' + (setup.hard ? ' hidden' : '') +
          ' \u00b7 ' + (setup.from === FIRST && setup.to === LAST ? 'all eras' : seasonLabel(setup.from) + '\u2013' + seasonLabel(setup.to));
      }

      function rate(p) { return setup.rate === 'prime' ? p[3] : p[2]; }
      function posLabel(p) { return POS_LABEL[p[1]] || p[1]; }

      function beginDraft() {
        pool = inEra(setup);
        if (!pool.length) return;
        order = Daily.shuffle(pool.map(function (s, i) { return i; }), ctx.rand);
        respins = LEVELS[setup.level];
        if (!versus) saveSetup(setup);
        ctx.moved();
        panel.removeChild(setupEl);
        reel.hidden = false;
        actions.hidden = false;
        g.Sfx.play('whistle');
        ctx.setMeta('0/11');
      }

      function filled() { return xi.filter(Boolean).length; }

      function rating() {
        var picks = xi.filter(Boolean);
        if (!picks.length) return 0;
        return picks.reduce(function (s, p) { return s + p.eff; }, 0) / picks.length;
      }

      /* The best open slot for a position: least rating lost, first wins. */
      function bestSlot(pos) {
        var best = -1, cost = 99;
        SLOTS.forEach(function (s, i) {
          if (xi[i]) return;
          var c = FIT[s.k][pos];
          if (c !== undefined && c < cost) { cost = c; best = i; }
        });
        return best < 0 ? null : { i: best, cost: cost };
      }

      async function spin(isRespin) {
        if (busy || over) return;
        busy = true;
        spinBtn.hidden = true;
        respinBtn.hidden = true;
        UI.clear(squad);
        current = pool[order[spinIndex++ % order.length]];
        /* Kept the moment it lands, so closing the app is no free re-spin. */
        ctx.moved();
        reel.classList.add('is-spinning');
        var steps = UI.reduced ? 1 : 14;
        for (var i = 0; i < steps; i++) {
          var s = pool[Math.floor(Math.random() * pool.length)];
          showReel(s);
          g.Sfx.play('spin');
          await UI.after(40 + i * 9);
        }
        showReel(current);
        reel.classList.remove('is-spinning');
        UI.pulse(reel, 'is-landed');
        g.Sfx.play('whistle');
        g.Sfx.haptic('medium');
        renderSquad();
        respinBtn.textContent = 'Re-spin (' + respins + ')';
        respinBtn.hidden = respins <= 0;
        busy = false;
        if (isRespin) UI.toast('Re-spun');
      }

      function showReel(s) {
        reel.style.setProperty('--club', s.c);
        reel.style.setProperty('--trim', s.c2);
        reelClub.textContent = s.club;
        reelSeason.textContent = s.season;
      }

      function renderSquad() {
        UI.clear(squad);
        /* Hard mode lists by name, since sorting by rating would give the ratings away. */
        var players = current.p.slice().sort(function (a, b) {
          return ORDER.indexOf(a[1]) - ORDER.indexOf(b[1]) || (setup.hard ? a[0].localeCompare(b[0]) : rate(b) - rate(a));
        });
        var any = false;
        players.forEach(function (p) {
          var fit = bestSlot(p[1]);
          var row = UI.el('li', 'squad__row' + (fit ? '' : ' is-off'), squad);
          UI.el('span', 'pos pos--' + p[1], row, posLabel(p));
          UI.el('span', 'squad__name', row, p[0]);
          if (fit) {
            any = true;
            UI.el('span', 'squad__fit', row, fit.cost && !setup.hard ? SLOTS[fit.i].k + ' \u2212' + fit.cost : SLOTS[fit.i].k);
          }
          if (!setup.hard) UI.el('b', 'squad__rating', row, String(rate(p)));
          if (!fit) return;
          row.tabIndex = 0;
          row.setAttribute('role', 'button');
          var take = function () { pick(p); };
          row.addEventListener('click', take);
          row.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); take(); }
          });
        });
        if (!any) {
          UI.el('li', 'squad__none', squad, 'Nobody here fits an open slot \u2014 spin again.');
          spinBtn.textContent = 'Spin again';
          spinBtn.hidden = false;
        }
      }

      function pick(p) {
        if (busy || over) return;
        var fit = bestSlot(p[1]);
        if (!fit) return;
        ctx.moved();
        place(fit.i, { name: p[0], pos: p[1], base: rate(p), eff: rate(p) - fit.cost, club: current.club, season: current.season, c: current.c, c2: current.c2 });
        current = null;
        UI.pulse(spots[fit.i], 'is-pop');
        g.Sfx.play('good');
        g.Sfx.haptic('light');
        if (!setup.hard) UI.countUp(ratingNum, Number(ratingNum.textContent) || 0, rating(), 400, function (v) { return v.toFixed(1); });
        UI.clear(squad);
        respinBtn.hidden = true;
        ctx.setMeta(filled() + '/11');
        if (filled() === SLOTS.length) { ready(); return; }
        spinBtn.textContent = 'Spin';
        spinBtn.hidden = false;
      }

      function place(i, p) {
        xi[i] = p;
        var spot = spots[i];
        spot.classList.add('is-filled');
        spot.style.setProperty('--club', p.c);
        spot.style.setProperty('--trim', p.c2);
        spot.querySelector('.spot__name').textContent = surname(p.name);
        if (!setup.hard) spot.querySelector('.spot__rating').textContent = String(p.eff);
      }

      function ready() {
        reelClub.textContent = 'Your XI is ready';
        reelSeason.textContent = setup.hard ? setup.formation + ' \u00b7 rating hidden' : 'Rating ' + rating().toFixed(1);
        reel.style.removeProperty('--club');
        spinBtn.hidden = true;
        playBtn.hidden = false;
      }

      async function runSeason() {
        if (busy || over) return;
        busy = true;
        playBtn.hidden = true;
        panel.hidden = true;
        season.hidden = false;
        var r = rating();
        if (setup.hard) {
          xi.forEach(function (p, i) { spots[i].querySelector('.spot__rating').textContent = String(p.eff); });
          UI.countUp(ratingNum, 0, r, 600, function (v) { return v.toFixed(1); });
        }
        /* Settled and kept before it plays out, so reopening shows the same season. */
        if (!played) { played = { sim: simulate(r, ctx.rand) }; ctx.moved(); }
        var sim = played.sim;
        var head = UI.el('div', 't38__record', season);
        var rec = UI.el('b', null, head, '0-0-0');
        var pts = UI.el('span', null, head, '0 pts');
        var grid = UI.el('ol', 't38__grid', season);
        g.Sfx.play('whistle');
        var w = 0, d = 0, l = 0;
        for (var i = 0; i < sim.mine.length; i++) {
          var m = sim.mine[i];
          var res = m.f > m.a ? 'w' : m.f === m.a ? 'd' : 'l';
          if (res === 'w') w++; else if (res === 'd') d++; else l++;
          var cell = UI.el('li', 'res res--' + res, grid, m.f + '\u2013' + m.a);
          cell.title = (m.home ? 'vs ' : 'at ') + m.vs;
          rec.textContent = w + '-' + d + '-' + l;
          pts.textContent = (w * 3 + d) + ' pts';
          if (res === 'w') g.Sfx.play('tap');
          if (res === 'l') g.Sfx.play('bad');
          await UI.after(70);
        }
        busy = false;
        end(sim, r);
      }

      function end(sim, r) {
        if (over) return;
        over = true;
        var y = sim.you;
        var perfect = y.w === 38;
        if (perfect || sim.position === 1) { g.Sfx.play('crowd'); UI.celebrate('#2ee67a'); }
        var headline = perfect ? '38-0!' : y.l === 0 ? 'Invincibles' : sim.position === 1 ? 'Champions' : 'Finished ' + ordinal(sim.position);
        var mode = modeText();
        ctx.finish({
          score: y.p,
          vs: versusScore(y.p, sim.position),
          vsDisplay: y.p + ' pts \u00b7 ' + ordinal(sim.position),
          display: y.w + '-' + y.d + '-' + y.l,
          headline: headline,
          sub: y.p + ' pts \u00b7 ' + y.gf + ' scored, ' + y.ga + ' conceded \u00b7 XI rated ' + r.toFixed(1) + ' \u00b7 ' + mode,
          perfect: perfect,
          detail: function (parent) {
            var lineup = UI.el('ol', 't38__xi', parent);
            xi.forEach(function (p, i) {
              var li = UI.el('li', null, lineup);
              UI.el('span', 'pos pos--' + SLOTS[i].k, li, SLOTS[i].k);
              UI.el('span', 't38__xi-name', li, p.name);
              UI.el('small', null, li, p.club + ' ' + p.season);
              UI.el('b', null, li, String(p.eff));
            });
            var table = UI.el('ol', 't38__table', parent);
            sim.table.forEach(function (t, i) {
              if (i > 4 && !t.you) return;
              var li = UI.el('li', t.you ? 'is-you' : null, table);
              UI.el('span', null, li, (i + 1) + '. ' + t.name);
              UI.el('b', null, li, t.p + ' pts');
            });
          },
          share: (perfect ? '\uD83C\uDFC6 38-0! ' : sim.position === 1 ? '\uD83C\uDFC6 ' : '') + y.w + '-' + y.d + '-' + y.l + ' \u00b7 ' + y.p + ' pts \u00b7 ' + headline +
            '\nXI rated ' + r.toFixed(1) + ' \u00b7 ' + mode,
          track: { wins: y.w, points: y.p, position: sim.position, formation: setup.formation, hard: setup.hard, level: setup.level, rate: setup.rate, from: setup.from, to: setup.to }
        });
      }

      return {
        quit: function () {
          if (over) return;
          over = true;
          ctx.finish({ score: 0, vs: 0, display: 'Abandoned', headline: 'Season abandoned', sub: filled() + ' of 11 signed', perfect: false,
            share: 'Season abandoned after ' + filled() + ' signings', track: { abandoned: true } });
        },
        stop: function () { over = true; },
        snapshot: function () {
          if (over || !order.length) return null;
          return { setup: setup, order: order, spinIndex: spinIndex, respins: respins, cur: current ? pool.indexOf(current) : -1,
            xi: xi.map(function (p) { return p || null; }), played: played };
        }
      };
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
