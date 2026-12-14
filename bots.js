'use strict';
/*
 * Friend or Faux — how the bots think.
 * A bot that knows the secret word says one of the clues written for that word in deck.js.
 * A bot that is the Chameleon bluffs with a clue written for several words on the card (the
 * safest cover), or a vague one that fits the whole card. When it is time to vote, a bot checks every clue against the clues
 * written for the card. Bots are good at spotting a clue that belongs to a different word and
 * unsure about clues they have never seen, so a clever clue can fool them.
 *
 * Every bot has a level, set per bot in the lobby: 1 Rookie, 2 Easy, 3 Normal (how bots played
 * before levels), 4 Hard, 5 Expert. Lower levels give away the word, bluff clumsily, vote half at
 * random and guess wildly; higher levels hide better and read the table more sharply.
 */
const Rules = require('./rules');
const norm = Rules.norm;

const pick = (list, rand) => list[Math.floor(rand() * list.length)];
const lvOf = v => { const n = Math.round(Number(v)); return n >= 1 && n <= 5 ? n : 3; };
// Per level: how often an innocent bot names its own word's clue, how often a Chameleon bot hides
// behind shared cover (else a vague clue, else a clue for a random word), how much noise there is
// in its vote, and how often a caught Chameleon bot guesses at random.
const STYLE = [null,
  { own: 0.85, safe: 0.97, cover: 0.3, vague: 0.4, noise: 4, wild: 0.5 },
  { own: 0.75, safe: 0.95, cover: 0.5, vague: 0.65, noise: 2, wild: 0.25 },
  { own: 0.6, safe: 0.9, cover: 0.7, vague: 0.85, noise: 0.5, wild: 0 },
  { own: 0.5, safe: 0.85, cover: 0.85, vague: 0.95, noise: 0.25, wild: 0 },
  { own: 0.4, safe: 0.8, cover: 0.95, vague: 1, noise: 0.1, wild: 0 }];

// The clues written for each word, tidied for matching. Worked out once per card.
// `shared` maps a clue to every word it was written for ("pit" fits Cherry, Peach, Mango…):
// those are the Chameleon's best cover, and the detectives know it.
const banks = new Map();
const stem = c => (c.length > 5 ? c.slice(0, 5) : c);
function bankOf(card) {
  let b = banks.get(card.id);
  if (!b) {
    b = { words: card.clues.map(list => new Set(list.map(norm))), vague: new Set(card.vague.map(norm)), names: card.words.map(norm), shared: new Map(), stems: [] };
    b.words.forEach((set, i) => set.forEach(c => { if (!b.shared.has(c)) b.shared.set(c, []); b.shared.get(c).push(i); }));
    b.stems = b.words.map((set, i) => new Set([...set, b.names[i]].filter(c => c.length >= 4).map(stem)));
    banks.set(card.id, b);
  }
  return b;
}
// The words a clue was written for, or close to (same start, or part of the word itself).
function fits(b, c) {
  if (!c) return [];
  if (b.shared.has(c)) return b.shared.get(c);
  const out = [];
  for (let i = 0; i < b.names.length; i++) {
    const n = b.names[i];
    if (c.length >= 3 && (n.includes(c) || c.includes(n))) out.push(i);
    else if (c.length >= 4 && b.stems[i].has(stem(c))) out.push(i);
  }
  return out;
}

// The clue a bot gives. `taken` is what the other bots have already said, so two bots do not say the same thing.
function clue(card, word, isChameleon, taken, rand, level) {
  rand = rand || Math.random;
  const st = STYLE[lvOf(level)];
  const b = bankOf(card), used = new Set([...(taken || [])].map(norm));
  const fresh = list => { const f = list.filter(c => !used.has(norm(c))); return f.length ? f : list; };
  if (!isChameleon) {
    // A bot in on the word mostly gives a clue only that word has, and now and then one that
    // fits a few words, so a cagey clue is not proof of guilt.
    // A few times in ten it plays it safe with a vague one, just like a cautious person would.
    const mine = card.clues[word], own = mine.filter(c => b.shared.get(norm(c)).length === 1), r = rand();
    if (r < st.own && own.length) return pick(fresh(own), rand);
    if (r < st.safe) return pick(fresh(mine), rand);
    return pick(fresh(card.vague), rand);
  }
  // The Chameleon hides behind a clue that fits as many words as it can: a clue written for
  // several words on the card, or a vague one. It never names one clear word by chance.
  const cover = [...b.shared.entries()].filter(([, ws]) => ws.length >= 2).sort((x, y) => y[1].length - x[1].length);
  const orig = c => card.clues[b.shared.get(c)[0]].find(x => norm(x) === c) || c;
  if (cover.length && rand() < st.cover) {
    const top = cover.filter(([, ws]) => ws.length >= Math.min(3, cover[0][1].length));
    return pick(fresh((top.length ? top : cover).map(([c]) => orig(c))), rand);
  }
  if (rand() < st.vague || !cover.length) return pick(fresh(card.vague), rand);
  return pick(fresh(card.clues[Math.floor(rand() * card.words.length)]), rand);
}

// How badly a clue fits a word: 0 is a clue only that word has, higher is fishier.
function doubt(card, word, text) {
  const b = bankOf(card), c = norm(text);
  if (!c) return 5;                                             // said nothing at all
  const ws = fits(b, c);
  if (ws.includes(word)) return ws.length === 1 ? 0 : Math.min(1.2, 0.35 * ws.length);   // fits, but fits others too: a safe hedge
  if (ws.length) return 3;                                      // points at a different word
  if (b.vague.has(c)) return 1.8;                               // fits everything, proves nothing
  return 1.2;                                                   // never seen it: could be clever, could be a bluff
}

// Which word the clues point at, best guess first. `not` holds words already ruled out.
function infer(card, clues, rand, not, level) {
  rand = rand || Math.random;
  const b = bankOf(card), skip = new Set(not || []), st = STYLE[lvOf(level)];
  // A Rookie or Easy Chameleon sometimes just takes a stab in the dark.
  if (st.wild && rand() < st.wild) {
    const open = card.words.map((w, i) => i).filter(i => !skip.has(i));
    if (open.length) return pick(open, rand);
  }
  const score = new Array(card.words.length).fill(0);
  for (const text of clues) {
    const ws = fits(b, norm(text));
    for (const i of ws) score[i] += 1 / ws.length;               // a clue that fits one word says the most
  }
  let best = null, top = -1;
  for (let i = 0; i < card.words.length; i++) {
    if (skip.has(i)) continue;
    const s = score[i] + rand() * 0.01;
    if (s > top) { top = s; best = i; }
  }
  return best == null ? 0 : best;
}

// Who a bot votes for. `clues` is { seat: text }. A bot never votes for itself.
function vote(card, word, me, isChameleon, seats, clues, rand, level) {
  rand = rand || Math.random;
  const st = STYLE[lvOf(level)];
  const others = seats.filter(id => id !== me);
  if (!others.length) return null;
  // The Chameleon does not know the word, so it works out the likeliest one and accuses whoever fits it worst.
  const against = isChameleon ? infer(card, others.map(id => clues[id] || ''), rand, null, 3) : word;
  let best = null, top = -1;
  for (const id of others) {
    const d = doubt(card, against, clues[id] || '') + rand() * st.noise;
    if (d > top) { top = d; best = id; }
  }
  return best;
}

module.exports = { clue, doubt, infer, vote, bankOf };
