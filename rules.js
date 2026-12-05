/* Friend or Faux — the rules both the server and the screens need to agree on. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.Rules = make();
})(this, function () {
  'use strict';

  var MIN_SEATS = 3;        // fewer than three at the table and there is nobody to suspect
  var MAX_SEATS = 8;        // players and bots together
  var MAX_PLAYERS = 8;
  var TABLE = 4;            // "bots when needed" fills the table up to this many
  var CLUE_MAX = 20;
  var POINTS = { escape: 2, named: 1, caught: 2 };

  // How many bots sit down, for a bots setting and a number of real players.
  function botCount(setting, humans) {
    var n = setting === 'auto' ? (humans > 0 && humans < MIN_SEATS ? TABLE - humans : 0) : (Number(setting) || 0);
    return Math.max(0, Math.min(n, MAX_SEATS - humans));
  }
  // Bots cannot hear, so a table with bots always types its clues.
  function clueMode(settings, humans) { return botCount(settings.bots, humans) > 0 ? 'typed' : settings.clues; }
  // A caught Chameleon gets one guess at the word; at a table of three, two.
  function guessesFor(seats) { return seats <= 3 ? 2 : 1; }

  // A clue is one word. Returns '' when it is not.
  function tidyClue(s) {
    s = String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim();
    if (!s || /\s/.test(s) || s.length > CLUE_MAX) return '';
    return s;
  }
  // The same word however it was typed: no capitals, no punctuation, no plural s.
  function norm(s) {
    s = String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
    return s.length > 3 && s.charAt(s.length - 1) === 's' ? s.slice(0, -1) : s;
  }
  // Count the votes. Returns how many each seat got and who got the most.
  function tally(votes, seats) {
    var counts = {}, top = [], best = 0, i, id;
    for (i = 0; i < seats.length; i++) counts[seats[i]] = 0;
    for (id in votes) if (counts[votes[id]] != null && counts[id] != null) counts[votes[id]]++;
    for (i = 0; i < seats.length; i++) {
      var c = counts[seats[i]];
      if (c > best) { best = c; top = [seats[i]]; } else if (c === best && c > 0) top.push(seats[i]);
    }
    return { counts: counts, top: top, best: best };
  }

  var CHOICES = {
    bots: ['auto', 0, 1, 2, 3],
    clues: ['typed', 'spoken'],
    rating: ['family', 'dark'],
    target: [3, 5, 8],
    clock: [0, 30, 60, 90]
  };
  var LABELS = {
    bots: function (v) { return v === 'auto' ? 'When needed' : v === 0 ? 'No bots' : v === 1 ? '1 bot' : v + ' bots'; },
    clues: { typed: 'Typed in secret', spoken: 'Said out loud' },
    rating: { family: 'Family-friendly', dark: 'After Dark' },
    target: function (v) { return 'First to ' + v; },
    clock: function (v) { return v ? v + ' seconds' : 'No clock'; }
  };
  var TITLES = { bots: 'Bots', clues: 'Clues', rating: 'Cards', target: 'Play to', clock: 'Clue clock' };
  var DEFAULTS = { bots: 'auto', clues: 'typed', rating: 'family', target: 5, clock: 0 };
  function label(key, v) { var l = LABELS[key]; return typeof l === 'function' ? l(v) : (l[v] || String(v)); }

  return {
    MIN_SEATS: MIN_SEATS, MAX_SEATS: MAX_SEATS, MAX_PLAYERS: MAX_PLAYERS, TABLE: TABLE, CLUE_MAX: CLUE_MAX, POINTS: POINTS,
    botCount: botCount, clueMode: clueMode, guessesFor: guessesFor, tidyClue: tidyClue, norm: norm, tally: tally,
    CHOICES: CHOICES, DEFAULTS: DEFAULTS, TITLES: TITLES, label: label
  };
});
