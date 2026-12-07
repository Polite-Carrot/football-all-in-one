/* footy.js — the football data every game reads, and the search box behind it.
 *
 * FA_DB (js/data/db.js) is packed for size: names in one string, numbers in
 * flat arrays, team members delta-encoded. This unpacks it lazily, builds a
 * prefix index for the search box, and answers the questions the games ask:
 * who played for whom, how famous each answer is, and what a 501 board pays.
 *
 * Search never looks at the question being played. Suggestions always come
 * from the whole directory, so typing can never reveal an answer. */
(function (g) {
  'use strict';

  var DB = g.FA_DB || { names: '', birth: '', fame: '', nat: '', pos: '', nats: [], teams: [], clubs: '', managers: '', nations: '' };
  var SETS = g.FA_SETS || { sets: [], boards: [] };

  /* ───────── names ───────── */

  var FOLD = { '\u00f8': 'o', '\u00d8': 'o', '\u00e6': 'ae', '\u00c6': 'ae', '\u0153': 'oe', '\u0152': 'oe', '\u00df': 'ss',
    '\u0142': 'l', '\u0141': 'l', '\u0111': 'd', '\u0110': 'd', '\u00f0': 'd', '\u00d0': 'd', '\u00fe': 'th', '\u00de': 'th', '\u0131': 'i' };

  function norm(s) {
    return String(s || '')
      .replace(/[\u00f8\u00d8\u00e6\u00c6\u0153\u0152\u00df\u0142\u0141\u0111\u0110\u00f0\u00d0\u00fe\u00de\u0131]/g, function (c) { return FOLD[c]; })
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/['\u2019`]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  var CLUB_STOP = { fc: 1, afc: 1, cf: 1, sc: 1, sk: 1, ac: 1, as: 1, ss: 1, ssc: 1, pfc: 1, cd: 1, rc: 1, rcd: 1, us: 1,
    sv: 1, bv: 1, fk: 1, nk: 1, sl: 1, ud: 1, sd: 1, sfc: 1, cp: 1, club: 1, de: 1, futbol: 1 };

  /* The same club is "FC Porto", "Porto" or "F.C. Porto" depending on who
     wrote it; matching ignores the letters around the name. */
  function clubKey(s) {
    return norm(s).split(' ').filter(function (t) { return t.length > 1 && !CLUB_STOP[t]; }).join(' ');
  }

  /* How a club is shown: its everyday name, not the registered one. */
  var CLUB_SHOWN = { 'crvena zvezda': 'Red Star Belgrade', 'fcsb': 'Steaua Bucure\u0219ti (FCSB)' };

  function prettyClub(s) {
    var shown = CLUB_SHOWN[clubKey(s)];
    if (shown) return shown;
    return String(s)
      .replace(/\s+Club de F\u00fatbol$/, '')
      .replace(/^(A\.?F\.?C\.?|F\.?C\.?|F\.?K\.?)\s+(?=\S)/, '')
      .replace(/\s+(A\.?F\.?C\.?|F\.?C\.?|C\.?F\.?)$/, '');
  }

  /* ───────── the player directory ───────── */

  var names = null;
  function players() {
    if (!names) names = DB.names ? DB.names.split('|') : [];
    return names;
  }
  /* Two base-36 characters per player. */
  function packed(str, i) { return parseInt(str.substr(i * 2, 2), 36) || 0; }
  function count() { return players().length; }
  function name(i) { return players()[i]; }
  function fame(i) { return packed(DB.fame, i); }
  function birth(i) { var y = packed(DB.birth, i); return y ? y + 1800 : 0; }
  function nation(i) { var n = packed(DB.nat, i); return n ? DB.nats[n - 1] : ''; }
  function position(i) { return DB.pos.charAt(i); }

  /* ───────── teams ───────── */

  function undelta(s) {
    var prev = 0;
    return s ? s.split(',').map(function (d) { prev += parseInt(d, 36); return prev; }) : [];
  }

  var teamIndex = null;
  function team(key) {
    if (!teamIndex) {
      teamIndex = {};
      DB.teams.forEach(function (t) { teamIndex[t.k] = t; });
    }
    var t = teamIndex[key];
    if (!t) return null;
    if (!t._set) {
      t._list = undelta(t.m);
      t._set = new Set(t._list);
      t._former = new Map();
      var apps = t.a ? t.a.split(',') : [];
      var goals = t.g !== undefined ? String(t.g).split(',') : [];
      undelta(t.f).forEach(function (p, n) {
        t._former.set(p, { apps: parseInt(apps[n], 36), goals: goals[n] === '' || goals[n] === undefined ? -1 : parseInt(goals[n], 36) });
      });
    }
    return t;
  }
  function teamName(key) { var t = team(key); return t ? t.n : key; }
  function teamKeys() { return DB.teams.map(function (t) { return t.k; }); }

  /* ───────── question sets (Pointless, LONGSHOTS) ───────── */

  var NATION_WORD = {
    eng: 'England', sco: 'Scotland', wal: 'Wales', nir: 'Northern Ireland', irl: 'Republic of Ireland',
    bra: 'Brazil', arg: 'Argentina', fra: 'France', ger: 'Germany', esp: 'Spain', ita: 'Italy', ned: 'Netherlands',
    por: 'Portugal', bel: 'Belgium', den: 'Denmark', nor: 'Norway', swe: 'Sweden', cro: 'Croatia', uru: 'Uruguay',
    usa: 'United States', nga: 'Nigeria', civ: 'Ivory Coast', sen: 'Senegal', gha: 'Ghana', cmr: 'Cameroon',
    jam: 'Jamaica', aus: 'Australia', kor: 'South Korea', jpn: 'Japan'
  };

  function setText(s) {
    switch (s.t) {
      case 'both': return RIVAL_TEXT[s.a + ':' + s.b] || RIVAL_TEXT[s.b + ':' + s.a] || 'Played for both ' + teamName(s.a) + ' and ' + teamName(s.b);
      case 'nt': return (NATION_WORD[s.b] || teamName(s.b)) + ' internationals who played for ' + teamName(s.a);
      case 'nat': return NAT_BY_CODE[s.b][0] + ' players who played for ' + teamName(s.a);
      case 'gk': return 'Goalkeepers who played for ' + teamName(s.a);
      case 'club': return 'Played for ' + teamName(s.a);
      default: return '';
    }
  }

  /* Nationality questions. British and Irish players are often recorded only
     as "United Kingdom", so those nations are asked by caps (nt) instead.
     A player counts if recorded as that nation or capped by it. */
  var NATS = [
    ['French', 'fra', ['France'], 'fra'], ['Spanish', 'esp', ['Spain'], 'esp'], ['Italian', 'ita', ['Italy', 'Kingdom of Italy'], 'ita'],
    ['German', 'ger', ['Germany', 'West Germany'], 'ger'], ['Brazilian', 'bra', ['Brazil'], 'bra'], ['Argentine', 'arg', ['Argentina'], 'arg'],
    ['Portuguese', 'por', ['Portugal'], 'por'], ['Dutch', 'ned', ['Netherlands', 'Kingdom of the Netherlands'], 'ned'],
    ['Belgian', 'bel', ['Belgium'], 'bel'], ['Norwegian', 'nor', ['Norway'], 'nor'], ['Danish', 'den', ['Denmark', 'Kingdom of Denmark'], 'den'],
    ['Swedish', 'swe', ['Sweden'], 'swe'], ['Uruguayan', 'uru', ['Uruguay'], 'uru'], ['Croatian', 'cro', ['Croatia'], 'cro'],
    ['Nigerian', 'nga', ['Nigeria'], 'nga'], ['Ghanaian', 'gha', ['Ghana'], 'gha'], ['Cameroonian', 'cmr', ['Cameroon'], 'cmr'],
    ['Senegalese', 'sen', ['Senegal'], 'sen'], ['Ivorian', 'civ', ['Ivory Coast'], 'civ'], ['American', 'usa', ['United States'], 'usa'],
    ['Australian', 'aus', ['Australia'], 'aus'], ['Japanese', 'jpn', ['Japan'], 'jpn'], ['South Korean', 'kor', ['South Korea'], 'kor'],
    ['Colombian', 'col', ['Colombia']], ['Moroccan', 'mar', ['Morocco']], ['Polish', 'pol', ['Poland']], ['Swiss', 'sui', ['Switzerland']],
    ['Greek', 'gre', ['Greece']], ['Austrian', 'aut', ['Austria']], ['Czech', 'cze', ['Czech Republic']], ['Icelandic', 'isl', ['Iceland']],
    ['Turkish', 'tur', ['Turkey']], ['Finnish', 'fin', ['Finland']], ['Serbian', 'srb', ['Serbia']], ['Algerian', 'alg', ['Algeria']],
    ['Mexican', 'mex', ['Mexico']], ['Chilean', 'chi', ['Chile']], ['Paraguayan', 'par', ['Paraguay']], ['Ecuadorian', 'ecu', ['Ecuador']],
    ['Canadian', 'can', ['Canada']], ['Malian', 'mli', ['Mali']], ['South African', 'rsa', ['South Africa']], ['New Zealand', 'nzl', ['New Zealand']]
  ];
  var NAT_BY_CODE = {};
  NATS.forEach(function (n) { NAT_BY_CODE[n[1]] = n; });

  var RIVAL_TEXT = {};
  [['celtic', 'rangers', 'Crossed the Old Firm divide: played for both Celtic and Rangers'],
    ['arsenal', 'spurs', 'Crossed the north London divide: played for both Arsenal and Tottenham'],
    ['liverpool', 'everton', 'Crossed Stanley Park: played for both Liverpool and Everton'],
    ['manutd', 'mancity', 'Red and blue: played for both Manchester United and Manchester City'],
    ['liverpool', 'manutd', 'Played for both Liverpool and Manchester United'],
    ['newcastle', 'sunderland', 'Crossed the Tyne–Wear divide: played for both Newcastle and Sunderland'],
    ['realmadrid', 'barcelona', 'El Clásico on both sides: played for both Real Madrid and Barcelona'],
    ['realmadrid', 'atletico', 'Both sides of Madrid: played for both Real and Atlético'],
    ['milan', 'inter', 'Both sides of the Derby della Madonnina: played for both Milan and Inter'],
    ['roma', 'lazio', 'Both sides of the Rome derby: played for both Roma and Lazio'],
    ['juventus', 'inter', 'Derby d’Italia on both sides: played for both Juventus and Inter'],
    ['ajax', 'feyenoord', 'De Klassieker on both sides: played for both Ajax and Feyenoord'],
    ['benfica', 'porto', 'Played for both Benfica and Porto'], ['benfica', 'sporting', 'Both sides of Lisbon: played for both Benfica and Sporting'],
    ['galatasaray', 'fenerbahce', 'Crossed the Bosphorus: played for both Galatasaray and Fenerbahçe'],
    ['astonvilla', 'birmingham', 'Second City on both sides: played for both Aston Villa and Birmingham'],
    ['westham', 'spurs', 'Played for both West Ham and Tottenham'], ['chelsea', 'spurs', 'Played for both Chelsea and Tottenham'],
    ['sheffutd', 'sheffwed', 'The Steel City on both sides: played for both Sheffield United and Wednesday'],
    ['forest', 'derby', 'Both sides of the East Midlands derby: played for both Forest and Derby'],
    ['southampton', 'portsmouth', 'Played for both Southampton and Portsmouth'], ['palace', 'brighton', 'Played for both Crystal Palace and Brighton'],
    ['leeds', 'manutd', 'Played for both Leeds and Manchester United'], ['wolves', 'westbrom', 'Black Country on both sides: played for both Wolves and West Brom'],
    ['bayern', 'dortmund', 'Der Klassiker on both sides: played for both Bayern and Dortmund'], ['psg', 'marseille', 'Le Classique on both sides: played for both PSG and Marseille']
  ].forEach(function (r) { RIVAL_TEXT[r[0] + ':' + r[1]] = r[2]; });

  /* The built sets plus questions worked out here from the same squads, so a data update brings both. */
  var allSets = null;
  function sets() {
    if (allSets && allSets.from === SETS.sets) return allSets.list;
    var list = SETS.sets.slice();
    var have = {};
    list.forEach(function (s) { have[s.id] = 1; if (s.t === 'both') have['both-' + s.b + '-' + s.a] = 1; });
    var clubs = DB.teams.filter(function (t) { return !t.nt; }).map(function (t) { return team(t.k); });
    Object.keys(RIVAL_TEXT).forEach(function (pair) {
      var k = pair.split(':'), A = team(k[0]), B = team(k[1]);
      if (!A || !B || have['both-' + k[0] + '-' + k[1]]) return;
      var n = A._list.filter(function (p) { return B._set.has(p); }).length;
      if (n >= 10) list.push({ id: 'both-' + k[0] + '-' + k[1], t: 'both', a: k[0], b: k[1], n: n });
    });
    clubs.forEach(function (club) {
      if (!have['gk-' + club.k]) {
        var keepers = club._list.filter(function (p) { return position(p) === 'G'; }).length;
        if (keepers >= 12) list.push({ id: 'gk-' + club.k, t: 'gk', a: club.k, n: keepers });
      }
      NATS.forEach(function (nat) {
        if (nat[3] && have['nt-' + nat[3] + '-' + club.k]) return;
        var n = club._list.filter(function (p) { return isNat(p, nat); }).length;
        if (n >= 10 && n <= 160) list.push({ id: 'nat-' + nat[1] + '-' + club.k, t: 'nat', a: club.k, b: nat[1], n: n });
      });
    });
    allSets = { from: SETS.sets, list: list };
    return list;
  }

  function isNat(p, nat) {
    if (nat[2].indexOf(nation(p)) >= 0) return true;
    var capped = nat[3] && team(nat[3]);
    return !!(capped && capped._set.has(p));
  }

  function setMembers(s) {
    var A = team(s.a);
    if (!A) return [];
    if (s.t === 'club') return A._list.slice();
    if (s.t === 'gk') return A._list.filter(function (p) { return position(p) === 'G'; });
    if (s.t === 'nat') {
      var nat = NAT_BY_CODE[s.b];
      return nat ? A._list.filter(function (p) { return isNat(p, nat); }) : [];
    }
    var B = team(s.b);
    if (!B) return [];
    return A._list.filter(function (p) { return B._set.has(p); });
  }

  /* Where each answer sits in its own question's fame order: 0 for the least
     known, 1 for the best known. Ties share a place, so two equally obscure
     players always score the same. */
  function fameRanks(list) {
    var sorted = list.slice().sort(function (a, b) { return fame(a) - fame(b); });
    var out = new Map();
    var n = sorted.length;
    var i = 0;
    while (i < n) {
      var j = i;
      while (j + 1 < n && fame(sorted[j + 1]) === fame(sorted[i])) j++;
      var r = n > 1 ? ((i + j) / 2) / (n - 1) : 1;
      for (var k = i; k <= j; k++) out.set(sorted[k], r);
      i = j + 1;
    }
    return out;
  }

  /* ───────── 501 boards ───────── */

  function boardText(b) {
    var name = teamName(b.a);
    if (b.t === 'caps') return (NATION_WORD[b.a] || name) + ' caps';
    if (b.t === 'goals') return 'League goals for ' + name;
    return 'League appearances for ' + name;
  }

  function boardValue(b, p) {
    var t = team(b.a);
    if (!t) return { kind: 'none' };
    if (!t._set.has(p)) return { kind: 'never' };
    var f = t._former.get(p);
    if (!f) return { kind: 'unknown' };
    var v = b.t === 'goals' ? f.goals : f.apps;
    if (v === null || v === undefined || v < 0) return { kind: 'unknown' };
    return { kind: 'value', value: v };
  }

  /* ───────── search ───────── */

  var kinds = {};
  var MUST_CLUBS = [['Chelsea F.C.', 100]];

  function entriesFor(kind) {
    if (kinds[kind]) return kinds[kind];
    var list = [];
    if (kind === 'player') {
      players().forEach(function (n, i) {
        var y = birth(i), c = nation(i);
        list.push({ id: i, label: n, sub: (y ? 'b. ' + y : '') + (y && c ? ' \u00b7 ' : '') + c, key: norm(n), fame: fame(i) });
      });
    } else {
      var raw = kind === 'club' ? DB.clubs : kind === 'manager' ? DB.managers : DB.nations;
      raw = raw ? raw.split('|') : [];
      /* Wikidata does not class every big club as a football club (Chelsea), so they are added here. */
      if (kind === 'club') {
        var listed = {};
        raw.forEach(function (s) { listed[clubKey(s.slice(0, s.lastIndexOf('~')))] = 1; });
        MUST_CLUBS.forEach(function (c) { if (!listed[clubKey(c[0])]) raw.push(c[0] + '~' + c[1]); });
      }
      raw.forEach(function (s, i) {
        var cut = s.lastIndexOf('~');
        var label = s.slice(0, cut);
        var shown = kind === 'club' ? prettyClub(label) : label;
        var key = kind === 'club' ? clubKey(label) : norm(label);
        var alias = ALIASES[kind] && ALIASES[kind][key];
        list.push({ id: i, label: shown, raw: label, sub: '', key: key,
          extra: alias ? norm(alias.join(' ')) : '', fame: Number(s.slice(cut + 1)) || 0 });
      });
    }
    var buckets = {};
    list.forEach(function (e, n) {
      var words = (e.key + ' ' + (e.extra || '')).split(' ').filter(Boolean);
      e.words = words;
      var seen = {};
      words.forEach(function (w) {
        var b = w.slice(0, 2);
        if (!b || seen[b]) return;
        seen[b] = 1;
        (buckets[b] = buckets[b] || []).push(n);
      });
    });
    kinds[kind] = { list: list, buckets: buckets };
    return kinds[kind];
  }

  /* Keyed by the normalised name, so a relabelled club still finds its nicknames. */
  var ALIASES = {
    nation: {
      'germany': ['West Germany'], 'netherlands': ['Holland'], 'soviet union': ['USSR'], 'united states': ['USA', 'America'],
      'republic of ireland': ['Ireland', 'Eire'], 'ivory coast': ['Cote dIvoire'], 'czech republic': ['Czechia'],
      'south korea': ['Korea Republic']
    },
    club: {
      'manchester united': ['Man Utd', 'Man United'], 'manchester city': ['Man City'], 'tottenham hotspur': ['Spurs'],
      'wolverhampton wanderers': ['Wolves'], 'middlesbrough': ['Boro'], 'barcelona': ['Barca'],
      'paris saint germain': ['PSG'], 'atletico madrid': ['Atleti'], 'juventus': ['Juve'], 'inter milan': ['Internazionale'],
      'steaua bucuresti': ['Steaua Bucharest', 'FCSB'], 'fcsb': ['Steaua Bucharest', 'Steaua Bucuresti'],
      'crvena zvezda': ['Red Star Belgrade', 'Red Star'],
      'west bromwich albion': ['West Brom', 'Baggies'], 'queens park rangers': ['QPR'], 'sporting': ['Sporting Lisbon'],
      'psv eindhoven': ['PSV'], 'hamburger': ['Hamburg']
    }
  };

  function search(kind, query, limit) {
    var q = kind === 'club' ? clubKey(query) || norm(query) : norm(query);
    if (!q) return [];
    var parts = q.split(' ');
    var idx = entriesFor(kind);
    var first = parts[0];
    var pool = first.length >= 2 ? (idx.buckets[first.slice(0, 2)] || []) : null;
    var hits = [];
    var test = function (e) {
      for (var p = 0; p < parts.length; p++) {
        var ok = false;
        for (var w = 0; w < e.words.length; w++) if (e.words[w].indexOf(parts[p]) === 0) { ok = true; break; }
        if (!ok) return false;
      }
      return true;
    };
    var scan = pool ? pool.map(function (n) { return idx.list[n]; }) : idx.list;
    for (var i = 0; i < scan.length; i++) if (test(scan[i])) hits.push(scan[i]);
    hits.sort(function (a, b) {
      var ea = a.key === q ? 1 : 0, eb = b.key === q ? 1 : 0;
      if (ea !== eb) return eb - ea;
      var la = lastStarts(a, first), lb = lastStarts(b, first);
      if (la !== lb) return lb - la;
      return b.fame - a.fame;
    });
    return hits.slice(0, limit || 6);
  }

  /* A surname typed on its own should find the famous surname first. */
  function lastStarts(e, t) {
    var w = e.words;
    return (w[w.length - 1].indexOf(t) === 0 || w[0].indexOf(t) === 0) ? 1 : 0;
  }

  /* Does a chosen entry answer a Top-10 board slot? */
  function same(kind, entry, answer) {
    if (kind === 'club') return clubKey(entry.raw || entry.label) === clubKey(answer);
    return norm(entry.raw || entry.label) === norm(answer);
  }

  /* Switch to a newer data build (js/datafeed.js), dropping everything unpacked from the old one. */
  function reload(db, sets) {
    DB = db;
    SETS = sets;
    allSets = null;
    names = null;
    teamIndex = null;
    kinds = {};
  }

  g.Footy = {
    norm: norm,
    clubKey: clubKey,
    prettyClub: prettyClub,
    count: count,
    name: name,
    fame: fame,
    birth: birth,
    nation: nation,
    position: position,
    team: team,
    teamName: teamName,
    teamKeys: teamKeys,
    sets: sets,
    boards: function () { return SETS.boards; },
    setText: setText,
    setMembers: setMembers,
    fameRanks: fameRanks,
    boardText: boardText,
    boardValue: boardValue,
    search: search,
    same: same,
    reload: reload,
    get built() { return DB.built || ''; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
