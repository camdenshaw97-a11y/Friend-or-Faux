'use strict';
/*
 * Friend or Faux — how the bots think.
 * A bot that knows the secret word says one of the clues written for that word in deck.js.
 * A bot that is the Chameleon bluffs: a vague clue that fits the whole card, or a clue for a
 * word it picked at random. When it is time to vote, a bot checks every clue against the clues
 * written for the card. Bots are good at spotting a clue that belongs to a different word and
 * unsure about clues they have never seen, so a clever clue can fool them.
 */
const Rules = require('./rules');
const norm = Rules.norm;

const pick = (list, rand) => list[Math.floor(rand() * list.length)];

// The clues written for each word, tidied for matching. Worked out once per card.
const banks = new Map();
function bankOf(card) {
  let b = banks.get(card.id);
  if (!b) {
    b = { words: card.clues.map(list => new Set(list.map(norm))), vague: new Set(card.vague.map(norm)), names: card.words.map(norm) };
    banks.set(card.id, b);
  }
  return b;
}

// The clue a bot gives. `taken` is what the other bots have already said, so two bots do not say the same thing.
function clue(card, word, isChameleon, taken, rand) {
  rand = rand || Math.random;
  const used = new Set([...(taken || [])].map(norm));
  const fresh = list => { const f = list.filter(c => !used.has(norm(c))); return f.length ? f : list; };
  if (!isChameleon) return pick(fresh(card.clues[word]), rand);
  if (rand() < 0.45) return pick(fresh(card.vague), rand);
  return pick(fresh(card.clues[Math.floor(rand() * card.words.length)]), rand);
}

// How badly a clue fits a word: 0 is a clue written for it, higher is fishier.
function doubt(card, word, text) {
  const b = bankOf(card), c = norm(text);
  if (!c) return 5;                                             // said nothing at all
  if (b.words[word].has(c)) return 0;
  const name = b.names[word];
  if (c.length >= 3 && (name.includes(c) || c.includes(name))) return 0.4;   // close to the word itself
  for (let i = 0; i < b.words.length; i++) if (i !== word && b.words[i].has(c)) return 3;   // a clue for a different word
  if (b.vague.has(c)) return 1.7;                               // fits everything, proves nothing
  return 1.5;                                                   // never seen it: could be clever, could be a bluff
}

// Which word the clues point at, best guess first. `not` holds words already ruled out.
function infer(card, clues, rand, not) {
  rand = rand || Math.random;
  const b = bankOf(card), skip = new Set(not || []);
  const scored = [];
  for (let i = 0; i < card.words.length; i++) {
    if (skip.has(i)) continue;
    let s = 0;
    for (const text of clues) {
      const c = norm(text);
      if (!c) continue;
      if (b.words[i].has(c)) s += 1;
      else if (c.length >= 3 && (b.names[i].includes(c) || c.includes(b.names[i]))) s += 1.5;
    }
    scored.push({ i, s: s + rand() * 0.01 });
  }
  scored.sort((a, z) => z.s - a.s);
  return scored.length ? scored[0].i : 0;
}

// Who a bot votes for. `clues` is { seat: text }. A bot never votes for itself.
function vote(card, word, me, isChameleon, seats, clues, rand) {
  rand = rand || Math.random;
  const others = seats.filter(id => id !== me);
  if (!others.length) return null;
  // The Chameleon does not know the word, so it works out the likeliest one and accuses whoever fits it worst.
  const against = isChameleon ? infer(card, others.map(id => clues[id] || ''), rand) : word;
  let best = null, top = -1;
  for (const id of others) {
    const d = doubt(card, against, clues[id] || '') + rand() * 1.3;
    if (d > top) { top = d; best = id; }
  }
  return best;
}

module.exports = { clue, doubt, infer, vote, bankOf };
