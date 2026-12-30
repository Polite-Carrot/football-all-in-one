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
      case 'np': return NAT_BY_CODE[s.b][0] + ' ' + POS_WORD[s.c][1] + ' who played for ' + teamName(s.a);
      case 'pos': return POS_WORD[s.b][0] + ' who played for ' + teamName(s.a);
      case 'dec': return 'Born in the ' + s.b + 's and played for ' + teamName(s.a);
      case 'nd': return NAT_BY_CODE[s.b][0] + ' players born in the ' + s.c + 's who played for ' + teamName(s.a);
      case 'pd': return POS_WORD[s.b][0] + ' born in the ' + s.c + 's who played for ' + teamName(s.a);
      case 'bp': return POS_WORD[s.c][0] + ' who played for both ' + teamName(s.a) + ' and ' + teamName(s.b);
      case 'bd': return 'Born in the ' + s.c + 's and played for both ' + teamName(s.a) + ' and ' + teamName(s.b);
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
    var list = [];
    var have = {};
    function add(s) { if (!have[s.id] && interesting(s)) { have[s.id] = 1; list.push(s); } }
    SETS.sets.forEach(function (s) { if (s.t === 'both') have['both-' + s.b + '-' + s.a] = 1; add(s); });
    var all = DB.teams.map(function (t) { return team(t.k); }).filter(function (t) { return !EXCLUDE[t.k]; });
    var clubs = all.filter(function (t) { return !t.nt; });
    /* Every pair of teams with enough shared players: club and club, or club and national side. */
    for (var i = 0; i < all.length; i++) {
      for (var j = i + 1; j < all.length; j++) {
        var A = all[i], B = all[j];
        if (A.nt && B.nt) continue;
        if (A.nt) { var swap = A; A = B; B = swap; }
        var small = A._list.length < B._list.length ? A : B, other = small === A ? B : A;
        var n = 0;
        var split = {};
        for (var k = 0; k < small._list.length; k++) {
          var p = small._list[k];
          if (!other._set.has(p)) continue;
          n++;
          var pp = position(p), dd = decade(p);
          if (POS_WORD[pp]) split['p' + pp] = (split['p' + pp] || 0) + 1;
          if (dd) split['d' + dd] = (split['d' + dd] || 0) + 1;
        }
        if (n < MIN_SET) continue;
        if (B.nt) add({ id: 'nt-' + B.k + '-' + A.k, t: 'nt', a: A.k, b: B.k, n: n });
        else add({ id: 'both-' + A.k + '-' + B.k, t: 'both', a: A.k, b: B.k, n: n });
        Object.keys(split).forEach(function (key) {
          if (split[key] < MIN_SET || split[key] === n) return;
          var v = key.slice(1);
          add({ id: (key[0] === 'p' ? 'bp-' : 'bd-') + v + '-' + A.k + '-' + B.k, t: key[0] === 'p' ? 'bp' : 'bd', a: A.k, b: B.k, c: key[0] === 'p' ? v : Number(v), n: split[key] });
        });
      }
    }
    /* Squad slices: nationality, position, nationality and position, decade of birth. */
    clubs.forEach(function (club) {
      var count = {};
      club._list.forEach(function (p) {
        var pos = position(p), dec = decade(p);
        natCodes(p).forEach(function (code) {
          count['nat:' + code] = (count['nat:' + code] || 0) + 1;
          if (POS_WORD[pos]) count['np:' + code + ':' + pos] = (count['np:' + code + ':' + pos] || 0) + 1;
          if (dec) count['nd:' + code + ':' + dec] = (count['nd:' + code + ':' + dec] || 0) + 1;
        });
        if (POS_WORD[pos]) count['pos:' + pos] = (count['pos:' + pos] || 0) + 1;
        if (POS_WORD[pos] && dec) count['pd:' + pos + ':' + dec] = (count['pd:' + pos + ':' + dec] || 0) + 1;
        if (dec) count['dec:' + dec] = (count['dec:' + dec] || 0) + 1;
      });
      Object.keys(count).forEach(function (key) {
        var n = count[key], part = key.split(':');
        if (n < MIN_SET) return;
        if (part[0] === 'nat') { if (!have['nt-' + part[1] + '-' + club.k]) add({ id: 'nat-' + part[1] + '-' + club.k, t: 'nat', a: club.k, b: part[1], n: n }); }
        else if (part[0] === 'np') add({ id: 'np-' + part[1] + '-' + part[2] + '-' + club.k, t: 'np', a: club.k, b: part[1], c: part[2], n: n });
        else if (part[0] === 'nd') add({ id: 'nd-' + part[1] + '-' + part[2] + '-' + club.k, t: 'nd', a: club.k, b: part[1], c: Number(part[2]), n: n });
        else if (part[0] === 'pd') add({ id: 'pd-' + part[1] + '-' + part[2] + '-' + club.k, t: 'pd', a: club.k, b: part[1], c: Number(part[2]), n: n });
        else if (part[0] === 'pos') add(part[1] === 'G' ? { id: 'gk-' + club.k, t: 'gk', a: club.k, n: n } : { id: 'pos-' + part[1] + '-' + club.k, t: 'pos', a: club.k, b: part[1], n: n });
        else add({ id: 'dec-' + part[1] + '-' + club.k, t: 'dec', a: club.k, b: Number(part[1]), n: n });
      });
    });
    allSets = { from: SETS.sets, list: list };
    return list;
  }

  /* Questions about clubs few people follow are left out; a lesser club still
     comes up alongside a big one ("played for both Liverpool and Bolton"). */
  var EXCLUDE = { swindon: 1 };
  var TIER_A = { arsenal: 1, chelsea: 1, liverpool: 1, manutd: 1, mancity: 1, spurs: 1, newcastle: 1, everton: 1, westham: 1, astonvilla: 1,
    celtic: 1, rangers: 1, realmadrid: 1, barcelona: 1, atletico: 1, bayern: 1, dortmund: 1, juventus: 1, milan: 1, inter: 1, psg: 1, ajax: 1 };
  var TIER_C = { barnsley: 1, blackpool: 1, bradford: 1, oldham: 1, wimbledon: 1, huddersfield: 1, luton: 1, reading: 1, coventry: 1, cardiff: 1,
    hull: 1, charlton: 1, ipswich: 1, sheffwed: 1, derby: 1, swansea: 1, wigan: 1, bolton: 1, portsmouth: 1, qpr: 1, norwich: 1, watford: 1,
    burnley: 1, stoke: 1, birmingham: 1, sheffutd: 1, blackburn: 1, middlesbrough: 1, sunderland: 1,
    alhilal: 1, alnassr: 1, intermiami: 1, lagalaxy: 1 };
  var MIN_SET = 6;

  /* 0 never asked, 1 only beside a big club, 2 fine, 3 a big club. National sides count as 2. */
  function tier(k) {
    if (EXCLUDE[k]) return 0;
    var t = team(k);
    if (!t) return 0;
    if (t.nt) return 2;
    return TIER_A[k] ? 3 : TIER_C[k] ? 1 : 2;
  }

  function interesting(s) {
    var keys = s.t === 'both' || s.t === 'nt' || s.t === 'bp' || s.t === 'bd' ? [s.a, s.b] : [s.a];
    var tiers = keys.map(tier);
    if (tiers.indexOf(0) >= 0) return false;
    return tiers.indexOf(3) >= 0 || tiers.every(function (x) { return x >= 2; });
  }

  var POS_WORD = { G: ['Goalkeepers', 'goalkeepers'], D: ['Defenders', 'defenders'], M: ['Midfielders', 'midfielders'], F: ['Forwards', 'forwards'] };

  function decade(p) { var b = birth(p); return b >= 1950 ? Math.floor(b / 10) * 10 : 0; }

  /* ───────── ranked boards (Tenable, Tension) and 501 boards, worked out from the squads ─────────
     Every team with league numbers, sliced by position, decade of birth,
     nationality, and the other teams a player also played for. */

  var playerTeamsIdx = null;
  /* Team keys each player played for, in directory order. */
  function playerTeams(p) {
    if (!playerTeamsIdx) {
      playerTeamsIdx = [];
      DB.teams.forEach(function (t) {
        team(t.k)._list.forEach(function (q) { (playerTeamsIdx[q] = playerTeamsIdx[q] || []).push(t.k); });
      });
    }
    return playerTeamsIdx[p] || [];
  }

  var natCache = null;
  function natOf(p) {
    if (!natCache) natCache = [];
    if (!natCache[p]) natCache[p] = natCodes(p);
    return natCache[p];
  }

  var POS_ONE = { G: 'goalkeeper', D: 'defender', M: 'midfielder', F: 'forward' };
  var POS_LABEL = { G: 'Goalkeeper', D: 'Defender', M: 'Midfielder', F: 'Forward' };

  /* Filter key -> does player p qualify? */
  function inFilter(key, p) {
    if (!key) return true;
    var k = key.split(':');
    switch (k[0]) {
      case 'pos': return position(p) === k[1];
      case 'dec': return decade(p) === Number(k[1]);
      case 'nat': return natOf(p).indexOf(k[1]) >= 0;
      case 'np': return position(p) === k[2] && natOf(p).indexOf(k[1]) >= 0;
      case 'pd': return position(p) === k[1] && decade(p) === Number(k[2]);
      case 'also': var t = team(k[1]); return !!(t && t._set.has(p));
      case 'ap': var ta = team(k[1]); return position(p) === k[2] && !!(ta && ta._set.has(p));
      case 'ad': var td = team(k[1]); return decade(p) === Number(k[2]) && !!(td && td._set.has(p));
      default: return false;
    }
  }

  function alsoWho(k, plural) {
    var t = team(k);
    if (t && t.nt) return (NATION_WORD[k] || t.n) + ' international' + (plural ? 's' : '');
    return (plural ? 'players' : 'player') + ' who also played for ' + teamName(k);
  }

  /* "by a French defender", "by a player born in the 1980s", "by a player who also played for Chelsea". */
  function byWho(key) {
    if (!key) return '';
    var k = key.split(':');
    switch (k[0]) {
      case 'pos': return ' by a ' + POS_ONE[k[1]];
      case 'dec': return ' by a player born in the ' + k[1] + 's';
      case 'nat': return ' by a' + (/^[AEIOU]/.test(NAT_BY_CODE[k[1]][0]) ? 'n ' : ' ') + NAT_BY_CODE[k[1]][0] + ' player';
      case 'np': return ' by a' + (/^[AEIOU]/.test(NAT_BY_CODE[k[1]][0]) ? 'n ' : ' ') + NAT_BY_CODE[k[1]][0] + ' ' + POS_ONE[k[2]];
      case 'pd': return ' by a ' + POS_ONE[k[1]] + ' born in the ' + k[2] + 's';
      case 'also': return ' by a' + (/^[AEIOU]/.test(alsoWho(k[1])) ? 'n ' : ' ') + alsoWho(k[1]);
      case 'ap': return ' by a ' + POS_ONE[k[2]] + ' who also played for ' + teamName(k[1]);
      case 'ad': return team(k[1]) && team(k[1]).nt
        ? ' by a' + (/^[AEIOU]/.test(alsoWho(k[1])) ? 'n ' : ' ') + alsoWho(k[1]) + ' born in the ' + k[2] + 's'
        : ' by a player born in the ' + k[2] + 's who also played for ' + teamName(k[1]);
      default: return '';
    }
  }

  function filterKeys(p, T) {
    var out = [''], pos = position(p), dec = decade(p);
    if (POS_ONE[pos]) out.push('pos:' + pos);
    if (dec) out.push('dec:' + dec);
    if (POS_ONE[pos] && dec) out.push('pd:' + pos + ':' + dec);
    if (!T.nt) natOf(p).forEach(function (c) { out.push('nat:' + c); if (POS_ONE[pos]) out.push('np:' + c + ':' + pos); });
    playerTeams(p).forEach(function (k) {
      if (k === T.k || EXCLUDE[k]) return;
      out.push('also:' + k);
      if (POS_ONE[pos] && !team(k).nt) out.push('ap:' + k + ':' + pos);
      if (dec) out.push('ad:' + k + ':' + dec);
    });
    return out;
  }

  var ranked = null;
  function buildRanked() {
    if (ranked && ranked.db === DB) return ranked;
    var lists = [], boards = [];
    DB.teams.forEach(function (t) {
      var T = team(t.k);
      if (!T._former.size || EXCLUDE[T.k]) return;
      ['apps', 'goals'].forEach(function (metric) {
        var buckets = {};
        T._former.forEach(function (v, p) {
          var val = metric === 'apps' ? v.apps : v.goals;
          if (!(val > 0)) return;
          filterKeys(p, T).forEach(function (key) { (buckets[key] = buckets[key] || []).push([p, val]); });
        });
        Object.keys(buckets).forEach(function (key) {
          var alsoKey = /^(also|ap|ad):/.test(key) ? key.split(':')[1] : '';
          if (alsoKey && !interesting({ t: 'both', a: T.k, b: alsoKey })) return;
          if (!key && !interesting({ t: 'club', a: T.k })) return;
          var rows = buckets[key];
          if (rows.length >= 10) {
            rows.sort(function (x, y) { return y[1] - x[1] || x[0] - y[0]; });
            if (rows.length === 10 || rows[9][1] > rows[10][1]) lists.push(rankedBoard(T, metric, key, rows.slice(0, 10)));
          }
          var usable = 0;
          for (var i = 0; i < rows.length; i++) if (rows[i][1] <= 180) usable++;
          if (usable >= 25) boards.push({ id: 'g-' + metric + '-' + T.k + (key ? '-' + key.replace(/:/g, '-') : ''), t: T.nt ? (metric === 'apps' ? 'caps' : 'intgoals') : metric, a: T.k, f: key, n: usable });
        });
      });
    });
    ranked = { db: DB, lists: lists, boards: boards };
    return ranked;
  }

  function rankedBoard(T, metric, key, rows) {
    var who = NATION_WORD[T.k] || T.n;
    var unit = T.nt ? (metric === 'apps' ? 'caps' : 'goals') : metric === 'apps' ? 'apps' : 'goals';
    var q = T.nt
      ? 'Most ' + who + (metric === 'apps' ? ' caps' : ' goals') + byWho(key)
      : 'Most league ' + (metric === 'apps' ? 'appearances' : 'goals') + ' for ' + who + byWho(key);
    return {
      id: 'g-' + metric + '-' + T.k + (key ? '-' + key.replace(/:/g, '-') : ''),
      q: q,
      type: 'player',
      kill: 'the player on {s}',
      note: T.nt ? 'From our records.' : 'League games only, all spells added up. From our records.',
      a: rows.map(function (r) { return [r[1] + ' ' + (r[1] === 1 ? unit.replace(/s$/, '') : unit), name(r[0])]; }),
      ids: rows.map(function (r) { return r[0]; }),
      weight: weightOf(T.k) * (/^(also|ap|ad):/.test(key) ? weightOf(key.split(':')[1]) : 2) * filterWeight(key)
    };
  }

  /* How often a question comes round in the daily order: big clubs more. */
  function weightOf(k) { var t = tier(k); return t === 3 ? 4 : t === 2 ? 2 : t === 1 ? 1 : 0; }

  /* Headline questions come round more than deep combinations. */
  var SET_KIND = { club: 5, both: 5, nt: 4, nat: 4, gk: 3, pos: 2, dec: 2, bp: 1, bd: 1, np: 1, nd: 1, pd: 0.6 };
  var FILTER_KIND = { '': 8, nat: 4, pos: 3, also: 3, dec: 2, np: 1, pd: 1, ap: 1, ad: 0.6 };

  function setWeight(s) {
    var keys = s.b && typeof s.b === 'string' && team(s.b) ? [s.a, s.b] : [s.a];
    return keys.reduce(function (w, k) { return w * weightOf(k); }, SET_KIND[s.t] || 1);
  }

  function filterWeight(key) { return FILTER_KIND[key ? key.split(':')[0] : ''] || 1; }

  function boardWeight(b) {
    var also = b.f && /^(also|ap|ad):/.test(b.f) ? weightOf(b.f.split(':')[1]) : 2;
    return weightOf(b.a) * also * filterWeight(b.f);
  }

  /* "Neto · b. 1989 · Brazil · Valencia, Barcelona": a name shared by two
     players needs his clubs to tell them apart. */
  function clubHint(p, limit) {
    return playerTeams(p).filter(function (k) { return !team(k).nt; })
      .map(function (k) { return team(k); })
      .sort(function (a, b) { return tier(b.k) - tier(a.k); })
      .slice(0, limit || 2).map(function (t) { return t.n; }).join(', ');
  }

  /* A player's nationality codes: recorded nation, or capped by that national side. */
  var NAT_OF_NAME = null;
  function natCodes(p) {
    if (!NAT_OF_NAME) {
      NAT_OF_NAME = {};
      NATS.forEach(function (n) { n[2].forEach(function (name) { NAT_OF_NAME[name] = n[1]; }); });
    }
    var out = [];
    var own = NAT_OF_NAME[nation(p)];
    if (own) out.push(own);
    NATS.forEach(function (n) {
      if (n[3] && n[1] !== own) { var t = team(n[3]); if (t && t._set.has(p)) out.push(n[1]); }
    });
    return out;
  }

  function setMembers(s) {
    var A = team(s.a);
    if (!A) return [];
    if (s.t === 'club') return A._list.slice();
    if (s.t === 'gk') return A._list.filter(function (p) { return position(p) === 'G'; });
    if (s.t === 'nat') return A._list.filter(function (p) { return natCodes(p).indexOf(s.b) >= 0; });
    if (s.t === 'np') return A._list.filter(function (p) { return position(p) === s.c && natCodes(p).indexOf(s.b) >= 0; });
    if (s.t === 'pos') return A._list.filter(function (p) { return position(p) === s.b; });
    if (s.t === 'dec') return A._list.filter(function (p) { return decade(p) === s.b; });
    if (s.t === 'nd') return A._list.filter(function (p) { return decade(p) === s.c && natCodes(p).indexOf(s.b) >= 0; });
    if (s.t === 'pd') return A._list.filter(function (p) { return position(p) === s.b && decade(p) === s.c; });
    var B = team(s.b);
    if (!B) return [];
    var both = A._list.filter(function (p) { return B._set.has(p); });
    if (s.t === 'bp') return both.filter(function (p) { return position(p) === s.c; });
    if (s.t === 'bd') return both.filter(function (p) { return decade(p) === s.c; });
    return both;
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
    var base = b.t === 'caps' ? (NATION_WORD[b.a] || name) + ' caps'
      : b.t === 'intgoals' ? (NATION_WORD[b.a] || name) + ' goals'
      : b.t === 'goals' ? 'League goals for ' + name : 'League appearances for ' + name;
    return base + (b.f ? ',' + onlyWho(b.f) : '');
  }

  /* " defenders only", " players born in the 1980s only". */
  function onlyWho(key) {
    var k = key.split(':');
    switch (k[0]) {
      case 'pos': return ' ' + POS_WORD[k[1]][1] + ' only';
      case 'dec': return ' players born in the ' + k[1] + 's only';
      case 'nat': return ' ' + NAT_BY_CODE[k[1]][0] + ' players only';
      case 'np': return ' ' + NAT_BY_CODE[k[1]][0] + ' ' + POS_WORD[k[2]][1] + ' only';
      case 'pd': return ' ' + POS_WORD[k[1]][1] + ' born in the ' + k[2] + 's only';
      case 'also': return ' ' + alsoWho(k[1], true) + ' only';
      case 'ap': return ' ' + POS_WORD[k[2]][1] + ' who also played for ' + teamName(k[1]) + ' only';
      case 'ad': return team(k[1]) && team(k[1]).nt
        ? ' ' + alsoWho(k[1], true) + ' born in the ' + k[2] + 's only'
        : ' players born in the ' + k[2] + 's who also played for ' + teamName(k[1]) + ' only';
      default: return '';
    }
  }

  function boardValue(b, p) {
    var t = team(b.a);
    if (!t) return { kind: 'none' };
    if (!t._set.has(p) || (b.f && !inFilter(b.f, p))) return { kind: 'never' };
    var f = t._former.get(p);
    if (!f) return { kind: 'unknown' };
    var v = b.t === 'goals' || b.t === 'intgoals' ? f.goals : f.apps;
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
      var named = {};
      players().forEach(function (n) { var k = norm(n); named[k] = (named[k] || 0) + 1; });
      players().forEach(function (n, i) {
        var y = birth(i), c = nation(i), key = norm(n);
        /* A shared name (two Netos) shows a club too, or the two rows look the same. */
        var sub = [POS_LABEL[position(i)], c, y ? 'b. ' + y : '', named[key] > 1 ? clubHint(i, 1) : ''].filter(Boolean).join(' \u00b7 ');
        list.push({ id: i, label: n, sub: sub, key: key, fame: fame(i) });
      });
    } else {
      var raw = kind === 'club' ? DB.clubs : kind === 'manager' ? DB.managers : DB.nations;
      raw = raw ? raw.split('|') : [];
      /* Wikidata does not class every big club as a football club (Chelsea), and
         relabels people now and then, so every hand-written board answer is
         kept searchable whatever the latest data calls it. */
      var keyOf = kind === 'club' ? clubKey : norm;
      var listed = {};
      raw.forEach(function (s) { listed[keyOf(s.slice(0, s.lastIndexOf('~')))] = 1; });
      var extra = kind === 'club' ? MUST_CLUBS.slice() : [];
      (g.FA_LISTS || []).forEach(function (l) {
        if (l.type === kind) l.a.forEach(function (p) { extra.push([p[1], 30]); });
      });
      extra.forEach(function (c) {
        var k = keyOf(c[0]);
        if (!k || listed[k]) return;
        listed[k] = 1;
        raw.push(c[0] + '~' + c[1]);
      });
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
    ranked = null;
    playerTeamsIdx = null;
    natCache = null;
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
    boards: function () { var r = buildRanked(); return r.boards.length ? r.boards : SETS.boards; },
    /* Hand-written Top-10 boards, then the ones worked out from the squads. */
    lists: function () { return (g.FA_LISTS || []).concat(buildRanked().lists); },
    setWeight: setWeight,
    boardWeight: boardWeight,
    weightOf: weightOf,
    clubHint: clubHint,
    playerTeams: playerTeams,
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
