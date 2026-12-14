'use strict';
/* Friend or Faux — plays whole games against the real server with pretend phones. Run with: npm test */
process.env.SPEED_UP = '40';
process.env.ADMIN_PIN = '424242';   // a stand-in PIN for the tests; the real one only lives on Render
const WebSocket = require('ws');
const { server, rooms, packRoom } = require('../server');
const Deck = require('../deck');
const Rules = require('../rules');
const Bots = require('../bots');

let pass = 0, fail = 0;
function ok(cond, label) { if (cond) { pass++; } else { fail++; console.log('  FAIL  ' + label); } }
const sleep = n => new Promise(r => setTimeout(r, n));
const all = [];

function client(port) {
  const ws = new WebSocket('ws://localhost:' + port + '/ws');
  const c = { ws, state: null, msgs: [], seat: null, host: null, blob: null };
  ws.on('message', raw => {
    const m = JSON.parse(raw); c.msgs.push(m);
    if (m.t === 'state') c.state = m;
    if (m.t === 'seated') c.seat = m;
    if (m.t === 'hosting') c.host = m;
    if (m.t === 'backup') c.blob = m.blob;
  });
  c.send = m => ws.send(JSON.stringify(m));
  c.open = new Promise(r => ws.on('open', r));
  c.last = t => [...c.msgs].reverse().find(m => m.t === t);
  c.count = t => c.msgs.filter(m => m.t === t).length;
  all.push(c);
  return c;
}
async function until(fn, label, max = 5000) {
  const t0 = Date.now();
  while (Date.now() - t0 < max) { if (fn()) return true; await sleep(8); }
  ok(false, 'timed out waiting for: ' + label); return false;
}
const phase = (c, p) => c.state && c.state.phase === p;
const seq = n => { let i = 0; const list = Array.isArray(n) ? n : [n]; return () => list[i++ % list.length]; };

(async () => {
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;
  async function phone(code, name) { const c = client(port); await c.open; c.send({ t: 'join', code, name }); await until(() => c.seat && c.state, name + ' joins'); return c; }

  /* ---- the rules ---- */
  ok(Rules.botCount('auto', 1) === 3 && Rules.botCount('auto', 2) === 2 && Rules.botCount('auto', 3) === 0 && Rules.botCount('auto', 0) === 0, 'bots when needed: fill the table to four for one or two players');
  ok(Rules.botCount(3, 2) === 3 && Rules.botCount(0, 2) === 0 && Rules.botCount(3, 7) === 1 && Rules.botCount(2, 8) === 0, 'a set number of bots, never past eight seats');
  ok(Rules.clueMode({ bots: 'auto', clues: 'spoken' }, 2) === 'typed' && Rules.clueMode({ bots: 'auto', clues: 'spoken' }, 3) === 'spoken' && Rules.clueMode({ bots: 1, clues: 'spoken' }, 5) === 'typed', 'a table with bots always types its clues');
  ok(Rules.guessesFor(3) === 2 && Rules.guessesFor(4) === 1 && Rules.guessesFor(8) === 1, 'two guesses at a table of three, otherwise one');
  ok(Rules.tidyClue('  Crunchy ') === 'Crunchy' && Rules.tidyClue('two words') === '' && Rules.tidyClue('') === '' && Rules.tidyClue('x'.repeat(21)) === '' && Rules.tidyClue('ice-cold') === 'ice-cold', 'a clue is one word of twenty letters at most');
  ok(Rules.norm('Stripes!') === 'stripe' && Rules.norm('PIÑA') === 'pina' && Rules.norm("s'mores") === 'smore' && Rules.norm('bus') === 'bus', 'clues are compared without capitals, punctuation or a plural s');
  let t = Rules.tally({ a: 'b', b: 'a', c: 'a', zz: 'a', d: 'nobody' }, ['a', 'b', 'c', 'd']);
  ok(t.counts.a === 2 && t.counts.b === 1 && t.top.join() === 'a', 'votes are counted, and strangers’ votes are not');
  t = Rules.tally({ a: 'b', b: 'a' }, ['a', 'b', 'c']);
  ok(t.top.sort().join() === 'a,b' && Rules.tally({}, ['a', 'b']).top.length === 0, 'a tie is a tie, and no votes means nobody');

  /* ---- the cards ---- */
  ok(Deck.family.length >= 30, 'family deck has 30+ cards (' + Deck.family.length + ')');
  ok(Deck.afterDark.length >= 6, 'after dark deck has 6+ cards (' + Deck.afterDark.length + ')');
  ok(Deck.ALL.every(c => c.words.length === 16 && c.clues.length === 16 && c.clues.every(l => l.length >= 3)), 'every card has sixteen words with three or more clues each');
  ok(new Set(Deck.ALL.map(c => c.id)).size === Deck.ALL.length && Deck.family.every(c => c.rating === 'family') && Deck.afterDark.every(c => c.rating === 'dark'), 'card ids are unique and ratings are right');
  ok(Deck.ALL.every(c => c.words.every(w => w.length <= Deck.MAX_WORD)), 'every word fits on a tile');
  ok(Deck.ALL.every(c => c.clues.every((l, i) => l.every(x => Rules.norm(x) !== Rules.norm(c.words[i]) && Rules.tidyClue(x) === x))), 'no clue is the word itself, and every clue is a legal one-word clue');
  ok(Deck.ALL.every(c => c.clues.every(l => new Set(l.map(Rules.norm)).size === l.length)), 'no word lists the same clue twice');

  /* ---- the bots ---- */
  const fruit = Deck.family.find(c => c.title === 'Fruit'), banana = fruit.words.indexOf('Banana'), apple = fruit.words.indexOf('Apple');
  ok(fruit.clues[banana].includes(Bots.clue(fruit, banana, false, [], Math.random)), 'a bot that knows the word gives a clue written for it');
  ok(Bots.clue(fruit, banana, false, ['peel', 'monkey', 'yellow'], Math.random) === 'split', 'bots avoid a clue another bot already gave');
  const fitsMany = c => fruit.clues.filter(l => l.map(Rules.norm).includes(Rules.norm(c))).length;
  ok(fitsMany(Bots.clue(fruit, banana, true, [], seq([0.1, 0.5]))) >= 3, 'a Chameleon bot hides behind a clue written for several words (pit, tropical, fuzzy…)');
  ok(fruit.vague.includes(Bots.clue(fruit, banana, true, [], seq([0.8, 0.5, 0.5]))), 'or bluffs with a vague clue');
  ok(fitsMany(Bots.clue(fruit, banana, false, [], seq([0.1, 0.5]))) === 1, 'a bot in on the word usually gives a clue only that word has');
  ok(Bots.doubt(fruit, banana, 'monkey') === 0 && Bots.doubt(fruit, banana, 'orchard') === 3 && Bots.doubt(fruit, banana, '') === 5, 'bots trust a fitting clue and doubt a clue for another word');
  ok(Bots.doubt(fruit, banana, 'Peel') > 0 && Bots.doubt(fruit, banana, 'Peel') < Bots.doubt(fruit, banana, 'juicy'), 'a clue that fits a few words is a little suspicious, a vague one more so');
  ok(Bots.doubt(fruit, banana, 'monkeys') === 0 && Bots.doubt(fruit, banana, 'orchards') === 3, 'bots see past plurals and endings');
  ok(Bots.doubt(fruit, banana, 'slippery') < Bots.doubt(fruit, banana, 'juicy'), 'a clue the bots have never seen is less fishy than a vague one');
  ok(Bots.infer(fruit, ['peel', 'monkey', 'slippery'], () => 0) === banana, 'a caught Chameleon bot weighs a clue that fits one word above one that fits two');
  ok(Bots.doubt(fruit, banana, 'smoothie') > 0 && Bots.doubt(fruit, banana, 'smoothie') < 3, 'a clue the bots have never seen is only a little suspicious');
  ok(fruit.words[Bots.infer(fruit, ['monkey', 'yellow', 'curved'], Math.random)] === 'Banana', 'a Chameleon bot works out the word from the clues');
  ok(fruit.words[Bots.infer(fruit, ['monkey', 'yellow'], Math.random, [banana])] !== 'Banana', 'and does not guess the same word twice');
  ok(Bots.vote(fruit, banana, 'b1', false, ['a', 'b', 'b1'], { a: 'peel', b: 'orchard', b1: 'yellow' }, () => 0) === 'b', 'a bot votes for the clue that fits worst');
  let self = 0; for (let i = 0; i < 200; i++) if (Bots.vote(fruit, banana, 'b1', i % 2 === 0, ['a', 'b', 'b1'], { a: 'peel', b: 'monkey', b1: 'tasty' }) === 'b1') self++;
  ok(self === 0, 'a bot never votes for itself');
  ok(Bots.vote(fruit, banana, 'b1', true, ['a', 'b', 'c', 'b1'], { a: 'monkey', b: 'yellow', c: 'orchard', b1: 'tasty' }, () => 0) === 'c', 'a Chameleon bot accuses whoever fits the likeliest word worst');

  // Levels: an Expert Chameleon hides behind shared cover far more than a Rookie, and a Rookie votes half at random.
  const hides = lv => { let n = 0; for (let i = 0; i < 400; i++) if (fitsMany(Bots.clue(fruit, banana, true, [], Math.random, lv)) >= 2 || fruit.vague.includes(Bots.clue(fruit, banana, true, [], () => 0.99, lv))) n++; return n; };
  ok(hides(5) > hides(1), 'an Expert Chameleon bot bluffs better than a Rookie');
  const sharp = lv => { let n = 0; for (let i = 0; i < 400; i++) if (Bots.vote(fruit, banana, 'b1', false, ['a', 'b', 'c', 'b1'], { a: 'peel', b: 'orchard', c: 'monkey', b1: 'yellow' }, Math.random, lv) === 'b') n++; return n; };
  ok(sharp(5) === 400 && sharp(1) < 360, 'an Expert bot always spots the odd clue out; a Rookie often misses it');

  /* ---- http ---- */
  const get = p => new Promise(r => require('http').get('http://localhost:' + port + p, res => { let d = ''; res.on('data', x => d += x); res.on('end', () => r({ code: res.statusCode, body: d })); }));
  ok((await get('/health')).body === 'ok', '/health');
  ok(/^[0-9a-f]{12}$/.test((await get('/version')).body), '/version');
  ok((await get('/uptime')).body.startsWith('started'), '/uptime');
  ok((await get('/qr.svg?u=hello')).body.includes('<svg'), '/qr.svg');
  ok((await get('/')).body.includes('data-build='), 'phone page is served');
  ok((await get('/tv')).body.includes('Friend or Faux'), 'tv page is served');
  ok((await get('/?code=ABCD')).code === 200, 'phone page takes a code');
  ok((await get('/deck.js')).code === 404 && (await get('/bots.js')).code === 404 && (await get('/server.js')).code === 404, 'the cards, the bots and the server code are not downloadable');
  for (const f of ['common.js', 'rules.js', 'style.css', 'icon.svg', 'shrikhand.woff2', 'figtree-400.woff2', 'figtree-800.woff2']) ok((await get('/' + f)).code === 200, f + ' is served');
  ok(!/ADMIN_PIN\s*(\|\||\?\?)/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'server.js'), 'utf8')), 'the server code has no built-in admin PIN to fall back on');

  /* ================================================= TV + three phones, clues said out loud, no bots */
  const tv = client(port); await tv.open; tv.send({ t: 'tv' });
  await until(() => tv.host && tv.state, 'tv gets a room');
  const code = tv.host.code;
  ok(/^[A-Z]{4}$/.test(code), 'room code is four letters');
  ok(tv.state.hostKind === 'tv' && tv.state.tvOn && tv.state.tvAdmin && tv.state.startError, 'an empty room cannot start');
  let ph = [];
  ph.push(await phone(code, 'Ana'));
  await until(() => tv.state.plan.bots === 3 && tv.state.startError === '', 'one player: three bots would fill the table');
  ph.push(await phone(code, 'Ben'));
  await until(() => tv.state.plan.bots === 2, 'two players: two bots');
  ph.push(await phone(code, 'Cam'));
  await until(() => tv.state.plan.bots === 0 && tv.state.plan.clues === 'typed', 'three players: no bots needed');
  const bad = client(port); await bad.open; bad.send({ t: 'join', code: 'QQQQ', name: 'Zed' });
  await until(() => bad.last('nope'), 'wrong code is refused'); ok(bad.last('nope').why === 'noroom', 'wrong code says no room');
  bad.send({ t: 'join', code, name: 'ana' }); await until(() => bad.count('nope') === 2, 'taken name refused');
  ok(bad.last('nope').why === 'taken', 'a name in use is refused');
  bad.send({ t: 'join', code, name: '   ' }); await until(() => bad.count('nope') === 3, 'empty name refused');

  const room = rooms.get(code);
  ok(ph[0].state.you.captain && !ph[1].state.you.captain, 'first in is the host');
  ph[1].send({ t: 'set', key: 'target', value: 3 }); await sleep(40);
  ok(room.settings.target === 5, 'only the host changes settings');
  ph[0].send({ t: 'set', key: 'target', value: 99 }); await sleep(40);
  ok(room.settings.target === 5, 'a made-up setting is refused');
  tv.send({ t: 'botLevel', i: 1, level: 5 }); await until(() => tv.state.settings.botLevels.join() === '3,5,3', 'the tv sets one bot to Expert');
  tv.send({ t: 'botLevel', i: 1, level: 9 }); await until(() => tv.state.settings.botLevels.join() === '3,3,3', 'a level out of range goes back to Normal');
  tv.send({ t: 'set', key: 'clues', value: 'spoken' }); await until(() => tv.state.plan.clues === 'spoken', 'the tv changes a setting');
  ph[0].send({ t: 'set', key: 'bots', value: 0 }); await until(() => room.settings.bots === 0, 'the host changes a setting');
  ph[0].send({ t: 'set', key: 'bots', value: 'auto' }); await until(() => room.settings.bots === 'auto', 'and back');

  // a second TV that only shows the game
  const watcher = client(port); await watcher.open; watcher.send({ t: 'tv', watch: code });
  await until(() => watcher.state, 'a second screen shows the game by its code');
  ok(watcher.state.tv && !watcher.state.tvAdmin, 'the second screen has no controls');
  watcher.send({ t: 'start' }); await sleep(50); ok(!room.game, 'a screen that only shows the game cannot start it');
  const lost = client(port); await lost.open; lost.send({ t: 'tv', watch: 'QQQQ' });
  await until(() => lost.last('nope'), 'showing a game that does not exist is refused');
  ok(rooms.size === 1, 'looking for a missing game does not create a room');
  ph[1].send({ t: 'start' }); await sleep(40); ok(!room.game, 'only the host starts the game');

  ph[0].send({ t: 'start' });
  await until(() => phase(tv, 'clue') && ph.every(c => phase(c, 'clue')), 'the game starts');
  let g = room.game, r = g.round;
  const by = id => ph.find(c => c.seat && c.seat.id === id);
  const others = id => r.seats.filter(s => s !== id);
  ok(g.clues === 'spoken' && g.bots.length === 0 && r.seats.length === 3 && g.n === 1, 'three players, no bots, clues out loud');
  ok(r.guessesLeft === 2 && tv.state.round.guessesAllowed === 2, 'a table of three gives the Chameleon two guesses');
  ok(tv.state.round.card.words.length === 16 && tv.state.round.card.title, 'everyone sees the card');
  ok(r.order[0] === r.dealer && tv.state.round.dealer === r.dealer, 'the dealer goes first');
  const roles = () => ph.filter(c => room.players.has(c.seat.id)).map(c => c.state.you.role).sort().join();
  ok(roles() === 'cham,in,in', 'one Chameleon, everyone else in on it');
  ok(by(r.chameleon).state.word === undefined && others(r.chameleon).every(id => by(id).state.word === r.word), 'only the players who are in on it are sent the word');
  ok(tv.state.word === undefined && tv.state.round.chameleon === null && watcher.state.round.chameleon === null, 'the tv is told neither the word nor the Chameleon');

  // saying clues in turn
  const sayAll = async () => { while (room.game.phase === 'clue') { const turn = room.game.round.turn; by(room.game.round.order[turn]).send({ t: 'said' }); await until(() => room.game.phase !== 'clue' || room.game.round.turn !== turn, 'a clue is said'); } await until(() => phase(tv, 'vote'), 'the vote opens'); };
  by(r.order[1]).send({ t: 'said' }); await sleep(40); ok(r.turn === 0, 'only the player whose turn it is can say they have spoken');
  by(r.order[0]).send({ t: 'clue', text: 'typed' }); await sleep(40); ok(Object.keys(r.clues).length === 0, 'typed clues are not taken in an out-loud game');
  by(r.order[0]).send({ t: 'said' }); await until(() => tv.state.round.turn === 1, 'the turn passes');
  ok(tv.state.round.cluesIn.join() === r.order[0], 'the screens show who has spoken');
  await sayAll();
  ok(tv.state.round.clues === null, 'an out-loud game has no clues on screen');

  // voting
  const cham1 = r.chameleon, inn = others(cham1);
  by(inn[0]).send({ t: 'vote', id: inn[0] }); by(inn[0]).send({ t: 'vote', id: 'nobody' }); await sleep(40);
  ok(!r.votes[inn[0]], 'no voting for yourself, or for someone who is not at the table');
  by(inn[0]).send({ t: 'vote', id: inn[1] }); await until(() => by(inn[0]).state.myVote === inn[1], 'a vote is echoed to the voter');
  ok(tv.state.round.votesIn.join() === inn[0] && tv.state.round.votes === null && by(inn[1]).state.myVote === undefined, 'the others see that a vote is in, not who it was for');
  by(inn[0]).send({ t: 'vote', id: cham1 }); await until(() => r.votes[inn[0]] === cham1, 'a vote can be changed');
  by(cham1).send({ t: 'vote', id: inn[0] });
  by(inn[1]).send({ t: 'vote', id: cham1 });
  await until(() => phase(tv, 'guess'), 'two votes of three catch the Chameleon');
  ok(tv.state.round.caught && tv.state.round.chameleon === cham1 && tv.state.round.accused === cham1 && tv.state.round.votes[inn[1]] === cham1, 'caught: now every screen knows who it was, and how everyone voted');
  ok(tv.state.word === undefined && tv.state.round.result === null, 'but the word is still hidden');

  // the Chameleon's guess
  const wrongs = [0, 1, 2].filter(i => i !== r.word);
  by(inn[0]).send({ t: 'guess', i: r.word }); tv.send({ t: 'guess', i: r.word }); await sleep(40);
  ok(r.guesses.length === 0, 'only the Chameleon guesses');
  by(cham1).send({ t: 'guess', i: 99 }); await sleep(30); ok(r.guesses.length === 0, 'a guess has to be a word on the card');
  by(cham1).send({ t: 'guess', i: wrongs[0] });
  await until(() => tv.state.round.guesses.length === 1, 'a wrong first guess');
  ok(phase(tv, 'guess') && tv.state.round.guessesLeft === 1, 'at a table of three there is a second guess');
  by(cham1).send({ t: 'guess', i: wrongs[0] }); await sleep(40); ok(r.guesses.length === 1, 'the same word cannot be guessed twice');
  by(cham1).send({ t: 'guess', i: wrongs[1] });
  await until(() => phase(tv, 'reveal') && ph.every(c => phase(c, 'reveal')), 'out of guesses');
  let res = tv.state.round.result;
  ok(res.caught && !res.named && res.word === r.word && res.guesses.join() === wrongs.slice(0, 2).join(), 'caught and could not name the word');
  ok(res.pts[inn[0]] === 2 && res.pts[inn[1]] === 2 && !res.pts[cham1] && g.scores[inn[0]] === 2 && g.scores[cham1] === 0, 'everyone else scores 2');
  ok(tv.state.seats.find(s => s.id === inn[0]).score === 2, 'scores are on the screens');
  ok(res.next === 'turn', 'on to the next round');
  by(inn[0]).send({ t: 'next' }); await sleep(20); ok(g.n === 1, 'the reveal plays out before anyone can move on');
  async function next(c) {
    const n = room.game.n, title = room.game.round.card;
    await sleep(170);
    (c || tv).send({ t: 'next' });
    await until(() => !room.game || room.game.phase === 'over' || room.game.n !== n || room.game.round.card !== title, 'on to the next round');
    await sleep(30);
    if (room.game && room.game.phase !== 'over') { g = room.game; r = g.round; }
  }
  const dealer1 = r.dealer, card1 = r.card;
  for (const id in g.scores) g.scores[id] = 0;                      // keep anyone from winning before the checks below are done
  await next(by(inn[0]));
  ok(g.n === 2 && g.phase === 'clue' && r.card !== card1, 'any player can move on: round two, a new card');
  ok(r.dealer !== dealer1, 'the deal passes around the table');

  /* -- round 2: the table accuses the wrong player -- */
  await sayAll();
  let cham = r.chameleon, fallGuy = others(cham)[0], last = others(cham)[1];
  by(cham).send({ t: 'vote', id: fallGuy }); by(last).send({ t: 'vote', id: fallGuy }); by(fallGuy).send({ t: 'vote', id: last });
  await until(() => phase(tv, 'reveal'), 'the wrong player is accused');
  res = tv.state.round.result;
  ok(!res.caught && res.accused === fallGuy && res.chameleon === cham && res.pts[cham] === 2 && Object.keys(res.pts).length === 1, 'the Chameleon escapes and scores 2');
  ok(g.scores[cham] === 2, 'the score is added');
  ok(tv.state.round.canNextAt - Date.now() > 60, 'the longer reveal holds the next button back');
  for (const id in g.scores) g.scores[id] = 0;
  await next();

  /* -- round 3: caught, but names the word -- */
  await sayAll();
  cham = r.chameleon;
  for (const id of others(cham)) by(id).send({ t: 'vote', id: cham });
  by(cham).send({ t: 'vote', id: others(cham)[0] });
  await until(() => phase(tv, 'guess'), 'caught again');
  const before = Object.assign({}, g.scores);
  by(cham).send({ t: 'guess', i: r.word });
  await until(() => phase(tv, 'reveal'), 'the Chameleon names the word');
  res = tv.state.round.result;
  ok(res.caught && res.named && res.pts[cham] === 1 && Object.keys(res.pts).length === 1 && g.scores[cham] === before[cham] + 1, 'caught but right: 1 point, and nothing for the others');
  for (const id in g.scores) g.scores[id] = 0;                      // keep the game going for the checks below
  g.tiebreak = false;
  await next();

  /* -- round 4: a three-way tie, settled by the vote the dealer already cast -- */
  await sayAll();
  const [s0, s1, s2] = r.seats;
  by(s0).send({ t: 'vote', id: s1 }); by(s1).send({ t: 'vote', id: s2 }); by(s2).send({ t: 'vote', id: s0 });
  await until(() => room.game.phase === 'guess' || room.game.phase === 'reveal', 'a tie the dealer had already voted in');
  ok(r.accused === r.votes[r.dealer] && r.tieBy === room.players.get(r.dealer).name, 'the dealer’s own vote breaks the tie');
  if (g.phase === 'guess') { by(r.chameleon).send({ t: 'guess', i: r.word }); await until(() => phase(tv, 'reveal'), 'guess'); }
  for (const id in g.scores) g.scores[id] = 0;
  await next();

  /* -- round 5: a tie the dealer has to settle -- */
  await sayAll();
  let dealer = r.dealer, pair = others(dealer);
  by(pair[0]).send({ t: 'vote', id: pair[1] }); by(pair[1]).send({ t: 'vote', id: pair[0] });
  await until(() => r.votes[pair[0]] && r.votes[pair[1]], 'two votes in');
  const nonHost = ph.find(c => c.seat.id !== room.captainId && room.players.has(c.seat.id));
  nonHost.send({ t: 'force' }); await sleep(40); ok(g.phase === 'vote', 'only the host can call the vote early');
  tv.send({ t: 'force' });
  await until(() => phase(tv, 'tie'), 'the host counts the votes: one each');
  ok(tv.state.round.tied.slice().sort().join() === pair.slice().sort().join() && tv.state.round.accused === null && tv.state.round.chameleon === null, 'a tie: nobody is accused yet, and nothing is given away');
  const meddler = pair.find(id => id !== room.captainId);
  if (meddler) { by(meddler).send({ t: 'tie', id: pair[0] }); await sleep(40); ok(g.phase === 'tie', 'only the dealer settles a tie'); }
  by(dealer).send({ t: 'tie', id: dealer }); await sleep(40); ok(g.phase === 'tie', 'the dealer cannot pick a seat that was not tied');
  by(dealer).send({ t: 'tie', id: pair[1] });
  await until(() => g.phase === 'guess' || g.phase === 'reveal', 'the dealer decides');
  ok(r.accused === pair[1] && r.tieBy === room.players.get(dealer).name, 'the dealer’s pick is accused');
  if (g.phase === 'guess') { tv.send({ t: 'force' }); await until(() => phase(tv, 'reveal'), 'the host skips the guess'); ok(!tv.state.round.result.named && tv.state.round.result.caught, 'no guess counts as a wrong one'); }
  for (const id in g.scores) g.scores[id] = 0;
  ok(tv.state.history.length === 5 && tv.state.history[0].word && tv.state.history[0].cham && tv.state.history[0].spoken, 'the screens keep the story of the game');
  await next();

  /* -- a late joiner, a player walking out, and the host's tools -- */
  const late = await phone(code, 'Dee'); ph.push(late);
  ok(late.state.you.role === 'watch' && late.state.word === undefined && late.state.waiting.some(w => w.id === late.seat.id), 'a late joiner watches the round they missed');
  ok(r.seats.length === 3 && !r.seats.includes(late.seat.id), 'and is not dealt into it');
  late.send({ t: 'said' }); late.send({ t: 'vote', id: r.seats[0] }); await sleep(40);
  ok(r.turn === 0 && !r.votes[late.seat.id], 'so they cannot speak or vote in it');
  const n5 = g.n, card5 = r.card;
  nonHost.send({ t: 'redeal' }); await sleep(40); ok(g.round.card === card5, 'only the host deals a round again');
  tv.send({ t: 'redeal' }); await until(() => room.game.round.card !== card5, 'the host deals the round again');
  g = room.game; r = g.round;
  ok(g.n === n5 && r.seats.length === 4 && r.seats.includes(late.seat.id) && r.guessesLeft === 1, 'same round number, the late joiner is in, and four seats means one guess');
  await until(() => late.state.you.role !== 'watch', 'the late joiner has a part now');
  tv.send({ t: 'force' }); await until(() => r.turn === 1, 'the host skips a player who is not speaking up');
  const cardBefore = r.card, leaver = by(r.order[2]);
  leaver.send({ t: 'leave' });
  await until(() => !room.players.has(leaver.seat.id) && room.game.round.card !== cardBefore, 'a player leaves mid-round');
  g = room.game; r = g.round;
  ok(g.n === n5 && r.seats.length === 3 && g.phase === 'clue' && r.turn === 0, 'the round is dealt again without them');
  ok(leaver.last('left'), 'the phone is told it left');
  const back = await phone(code, leaver.seat.name); ph[ph.indexOf(leaver)] = back;
  ok(back.state.you.role === 'watch', 'coming back mid-round means waiting for the next deal');

  /* -- admin PIN -- */
  const A = ph.find(c => room.players.has(c.seat.id) && c.seat.id !== room.captainId);
  const someone = r.seats[0];
  A.send({ t: 'a_score', id: someone, delta: 3 }); await sleep(40);
  ok(g.scores[someone] === 0, 'admin actions need the PIN');
  A.send({ t: 'adminPin', pin: '0000' }); await until(() => A.last('adminNo'), 'wrong PIN refused');
  ok(!room.players.get(A.seat.id).admin, 'a wrong PIN unlocks nothing');
  A.send({ t: 'adminPin', pin: '424242' }); await until(() => A.last('adminOk'), 'right PIN accepted');
  ok(A.state.you.admin && A.state.adminReady, 'the admin phone is told');
  ok(ph.filter(c => c !== A && room.players.has(c.seat.id)).every(c => !c.state.you.admin), 'nobody else is');
  ok(A.state.round.chameleon === null && (A.state.you.role !== 'cham' || A.state.word === undefined), 'admin controls do not show who the Chameleon is');
  A.send({ t: 'a_score', id: someone, delta: 3 }); await until(() => g.scores[someone] === 3, 'admin adjusts a score');
  A.send({ t: 'a_score', id: someone, delta: -5 }); await until(() => g.scores[someone] === 0, 'a score never goes below zero');
  A.send({ t: 'a_rename', id: someone, name: 'Renamed' }); await until(() => tv.state.seats.find(s => s.id === someone).name === 'Renamed', 'admin renames a player');
  const cardA = r.card;
  A.send({ t: 'a_redeal' }); await until(() => room.game.round.card !== cardA, 'admin deals the round again');
  g = room.game; r = g.round;
  A.send({ t: 'a_force' }); await until(() => r.turn === 1, 'admin moves a stuck round on');
  const victim = by(r.seats.find(id => id !== A.seat.id && id !== room.captainId) || r.seats.find(id => id !== A.seat.id));
  const cardK = r.card;
  A.send({ t: 'a_kick', id: victim.seat.id, block: true });
  await until(() => !room.players.has(victim.seat.id) && room.game.round.card !== cardK, 'admin kicks a player mid-round');
  g = room.game; r = g.round;
  const again = client(port); await again.open; again.send({ t: 'join', code, name: victim.state.you.name === 'Renamed' ? 'Renamed' : victim.seat.name });
  await until(() => again.last('nope'), 'a blocked name stays out'); ok(again.last('nope').why === 'blocked', 'blocked');
  A.send({ t: 'a_unblock', all: true }); await until(() => room.blocked.length === 0, 'unblock');
  const v2 = await phone(code, 'Eve'); ph[ph.indexOf(victim)] = v2;
  A.send({ t: 'adminOff' }); await until(() => !A.state.you.admin, 'admin locks again');
  tv.send({ t: 'redeal' }); await until(() => room.game.round.seats.length === 4, 'everyone is dealt in');
  g = room.game; r = g.round;

  /* -- restart: the TV hands the room back -- */
  ph = ph.filter(c => room.players.has(c.seat.id));
  await sleep(260);
  ok(tv.blob && ph.every(c => c.blob), 'the tv and every phone hold a backup');
  const snap = { n: g.n, card: r.card, cham: r.chameleon, word: r.word, players: room.players.size };
  const blobNow = packRoom(room);
  rooms.delete(code);
  for (const c of [tv, watcher, ...ph]) c.ws.terminate();
  await sleep(60);
  const liar = client(port); await liar.open; liar.send({ t: 'tv', code, token: 'not-the-token', blob: blobNow });
  await until(() => liar.host, 'a stranger with the blob');
  ok(liar.host.code !== code && !rooms.has(code), 'a copied backup without the token restores nothing');
  const tvBad = client(port); await tvBad.open; tvBad.send({ t: 'tv', code, token: tv.host.token, blob: blobNow.slice(0, -6) + 'AAAAAA' });
  await until(() => tvBad.host, 'a damaged blob'); ok(tvBad.host.code !== code, 'a damaged backup is refused');
  const tv3 = client(port); await tv3.open; tv3.send({ t: 'tv', code, token: tv.host.token, blob: blobNow });
  await until(() => tv3.host && tv3.state, 'the tv restores the room');
  ok(tv3.host.code === code && rooms.has(code), 'same code after the restart');
  const R = rooms.get(code);
  ok(R.game.n === snap.n && R.game.round.card === snap.card && R.game.round.chameleon === snap.cham && R.game.round.word === snap.word && R.players.size === snap.players, 'the round is where it was: same card, same word, same Chameleon');
  const ph2 = [];
  for (const s of ph.map(c => c.seat)) { const c = client(port); await c.open; c.send({ t: 'rejoin', code, id: s.id, token: s.token }); await until(() => c.seat && c.state, s.name + ' rejoins'); ph2.push(c); }
  ok(ph2.every(c => c.state.phase === 'clue') && ph2.filter(c => c.state.you.role === 'cham').length === 1, 'every phone is back in, with its part');

  /* -- play it out: level at the top means playing on, then a winner -- */
  {
    const by2 = id => ph2.find(c => c.seat.id === id);
    // One whole out-loud round. how: 'caught' (and whether the word is named) or 'escape'.
    async function round(how, named) {
      const G = R.game, n = G.n, rr = G.round;
      while (G.phase === 'clue' && G.round === rr) { const turn = rr.turn; by2(rr.order[turn]).send({ t: 'said' }); await until(() => G.phase !== 'clue' || rr.turn !== turn, 'said'); }
      const c = rr.chameleon, rest = rr.seats.filter(s => s !== c);
      if (how === 'caught') { for (const id of rest) by2(id).send({ t: 'vote', id: c }); by2(c).send({ t: 'vote', id: rest[0] }); }
      else { for (const id of rr.seats) by2(id).send({ t: 'vote', id: id === rest[0] ? rest[1] : rest[0] }); }
      await until(() => G.phase === 'guess' || G.phase === 'reveal', 'votes counted');
      if (G.phase === 'guess') { by2(c).send({ t: 'guess', i: named ? rr.word : (rr.word + 1) % 16 }); await until(() => G.phase === 'reveal', 'guessed'); }
      await until(() => phase(tv3, 'reveal') && tv3.state.game.n === n, 'reveal on the tv');
      const result = tv3.state.round.result;
      await sleep(170); tv3.send({ t: 'next' });
      await until(() => R.game.phase === 'over' || R.game.n !== n, 'next');
      await sleep(30);
      return { result, cham: c, rest };
    }
    const G = R.game;
    for (const id in G.scores) G.scores[id] = 0;
    for (const id of G.round.seats) G.scores[id] = 3;
    let out = await round('caught', false);                              // everyone but the Chameleon goes to 5: three level at the top
    ok(out.result.next === 'turn' && out.result.tiebreak && R.game.phase !== 'over' && tv3.state.game.tiebreak, 'level at the top at the finish: the game plays on');
    ok(out.rest.every(id => R.game.scores[id] === 5) && R.game.scores[out.cham] === 3, 'three players on 5');
    out = await round('caught', true);                                   // the Chameleon names the word: +1 for them alone
    if (R.game.phase !== 'over') { out = await round('escape'); }        // whoever it was now stands alone, or one more round settles it
    let guard = 0; while (R.game.phase !== 'over' && guard++ < 8) out = await round('escape');
    ok(R.game.phase === 'over', 'someone ends up alone at the top');
    await until(() => phase(tv3, 'over') && tv3.state.winners, 'the winner is on the screens');
    const topScore = Math.max(...Object.values(R.game.scores));
    ok(tv3.state.winners.length === 1 && R.game.scores[tv3.state.winners[0]] === topScore && topScore >= 5, 'the highest score wins');
    ok(Array.isArray(tv3.state.awards) && tv3.state.awards.length >= 1 && tv3.state.awards.every(a => a.title && a.who && a.detail), 'awards are handed out');
    ok(tv3.state.history.length >= 7 && tv3.state.history.every(h => h.word && h.topic && h.cham), 'the whole game is on the scoresheet');
    ph2.find(c => c.seat.id !== R.captainId).send({ t: 'again' }); await sleep(40); ok(R.game, 'only the host starts over');
    tv3.send({ t: 'again' }); await until(() => !R.game && phase(tv3, 'lobby'), 'play again goes back to the lobby');
    ok(R.players.size === snap.players, 'play again keeps the table');

    /* -- After Dark cards, and ending a game -- */
    tv3.send({ t: 'set', key: 'rating', value: 'dark' }); await until(() => R.settings.rating === 'dark', 'after dark');
    tv3.send({ t: 'start' }); await until(() => R.game && R.game.phase === 'clue', 'second game starts');
    const kinds = [Deck.BY_ID.get(R.game.round.card).rating, Deck.BY_ID.get(R.pile[0]).rating].sort().join();
    ok(kinds === 'dark,family', 'After Dark deals spicy and regular cards in turn');
    tv3.send({ t: 'end' }); await until(() => !R.game, 'the host ends the game');
    tv3.send({ t: 'set', key: 'rating', value: 'family' });
  }

  /* ================================================= phones only: two players and two bots, typed clues */
  const h = client(port); await h.open; h.send({ t: 'host', name: '' });
  await until(() => h.last('nope'), 'hosting needs a name');
  h.send({ t: 'host', name: 'Hal' });
  await until(() => h.seat && h.state, 'a phone starts a room with no TV');
  const code2 = h.seat.code, R2 = rooms.get(code2);
  ok(code2 !== code && R2.hostKind === 'phone' && h.state.hostKind === 'phone' && !h.state.tvOn && h.state.you.captain, 'a phones-only room, and the phone that started it is the host');
  ok(h.state.plan.bots === 3 && h.state.startError === '', 'one player can start: three bots fill the table');
  const i = await phone(code2, 'Ida');
  await until(() => h.state.plan.bots === 2 && h.state.startError === '', 'two players: two bots');
  h.send({ t: 'set', key: 'clues', value: 'spoken' }); await until(() => R2.settings.clues === 'spoken', 'the host asks for out-loud clues');
  ok(h.state.plan.clues === 'typed', 'with bots at the table the clues stay typed');
  h.send({ t: 'set', key: 'bots', value: 0 }); await until(() => h.state.startError !== '', 'two players and no bots cannot start');
  h.send({ t: 'start' }); await until(() => h.last('nope') && h.last('nope').why === 'start', 'starting is refused');
  h.send({ t: 'set', key: 'bots', value: 'auto' }); await until(() => h.state.startError === '', 'bots back on');
  h.send({ t: 'start' });
  await until(() => phase(h, 'clue') && phase(i, 'clue'), 'the two-player game starts');
  let G2 = R2.game, r2 = G2.round;
  const two = [h, i], who = id => two.find(c => c.seat.id === id);
  ok(G2.bots.length === 2 && r2.seats.length === 4 && G2.clues === 'typed', 'two bots sit down and the clues are typed');
  ok(h.state.seats.filter(s => s.bot).length === 2 && h.state.seats.filter(s => s.bot).every(s => s.name && s.on), 'the bots are at the table with names');
  ok(r2.guessesLeft === 1, 'four seats: one guess');

  // typed clues
  const nopes = h.count('nope');
  h.send({ t: 'clue', text: 'two words' }); await until(() => h.count('nope') === nopes + 1, 'two words refused');
  ok(/one word/i.test(h.last('nope').msg) && r2.clues[h.seat.id] == null, 'a clue has to be one word');
  h.send({ t: 'clue', text: 'x'.repeat(30) }); await until(() => h.count('nope') === nopes + 2, 'a clue that is too long is refused');
  h.send({ t: 'said' }); await sleep(30); ok(r2.turn === 0, 'no out-loud turns in a typed game');
  h.send({ t: 'clue', text: 'Firstgo' }); await until(() => h.state.myClue === 'Firstgo', 'the clue is echoed to the player who typed it');
  ok(i.state.round.clues === null && i.state.myClue === undefined && i.state.round.cluesIn.includes(h.seat.id), 'nobody else sees it, only that it is in');
  h.send({ t: 'clue', text: 'Secondgo' }); await until(() => r2.clues[h.seat.id] === 'Secondgo', 'a clue can be changed before the others are in');
  await until(() => G2.bots.every(b => r2.clues[b.id]), 'the bots give their clues by themselves');
  ok(G2.phase === 'clue' && i.state.round.clues === null, 'the clues stay face down until the last one is in');
  const card2 = Deck.BY_ID.get(r2.card);
  for (const b of G2.bots) {
    const c = r2.clues[b.id], mine = card2.clues[r2.word].includes(c);
    ok(Rules.tidyClue(c) === c && (b.id === r2.chameleon || mine), b.name + ' gave a legal clue' + (b.id === r2.chameleon ? ' (bluffing)' : ' for the secret word'));
  }
  i.send({ t: 'clue', text: 'lastone' });
  await until(() => phase(h, 'vote') && phase(i, 'vote'), 'the last clue turns them all over');
  ok(Object.keys(h.state.round.clues).length === 4 && h.state.round.clues[i.seat.id] === 'lastone', 'now everyone sees every clue');
  await until(() => G2.bots.every(b => r2.votes[b.id]), 'the bots vote by themselves');
  ok(G2.bots.every(b => r2.votes[b.id] !== b.id && r2.seats.includes(r2.votes[b.id])), 'each bot votes for someone else at the table');
  ok(G2.phase === 'vote' && h.state.round.votes === null, 'the votes stay hidden until the players have voted too');

  // Drive a typed round with bots to its reveal, whatever happens on the way.
  async function driveBots(Rm, humans, pick) {
    const Gm = Rm.game, rr = Gm.round, find = id => humans.find(c => c.seat.id === id);
    for (let step = 0; step < 400 && Gm.phase !== 'reveal' && Rm.game === Gm && Gm.round === rr; step++) {
      for (const c of humans) {
        const id = c.seat.id;
        if (!rr.seats.includes(id)) continue;
        if (Gm.phase === 'clue' && rr.clues[id] == null) c.send({ t: 'clue', text: 'clue' + step });
        if (Gm.phase === 'vote' && !rr.votes[id]) c.send({ t: 'vote', id: pick ? pick(id, rr) : rr.seats.find(s => s !== id) });
        if (Gm.phase === 'tie' && rr.dealer === id) c.send({ t: 'tie', id: rr.tied.find(s => s !== id) });
        if (Gm.phase === 'guess' && rr.chameleon === id && !rr.guesses.length) c.send({ t: 'guess', i: (rr.word + 3) % 16 });
      }
      await sleep(15);
    }
    return rr;
  }
  async function nextBots(Rm, c) {
    const n = Rm.game.n; await sleep(170); c.send({ t: 'next' });
    await until(() => Rm.game.phase === 'over' || Rm.game.n !== n, 'next round with bots'); await sleep(20);
  }
  await driveBots(R2, two);
  await until(() => phase(h, 'reveal') && phase(i, 'reveal'), 'the first round with bots reaches its reveal');
  ok(h.state.round.result && h.state.round.votes && Object.keys(h.state.round.votes).length === 4, 'four votes were counted, the bots’ included');
  ok(h.state.history[0].clues.length === 4 && !h.state.history[0].spoken && h.state.history[0].clues.some(c => c.cham), 'typed clues go on the scoresheet');
  await nextBots(R2, i);

  /* -- a bot is the Chameleon, gets caught, and guesses by itself -- */
  G2 = R2.game; r2 = G2.round;
  r2.chameleon = G2.bots[0].id;                                           // rig the deal before any clue is in
  h.send({ t: 'clue', text: 'alpha' }); i.send({ t: 'clue', text: 'beta' });
  await until(() => G2.phase === 'vote', 'clues in');
  h.send({ t: 'vote', id: G2.bots[0].id }); i.send({ t: 'vote', id: G2.bots[0].id });
  await until(() => r2.votes[h.seat.id] && r2.votes[i.seat.id], 'both players vote for the bot');
  if (G2.phase === 'vote') h.send({ t: 'force' });
  await until(() => G2.phase === 'guess' || G2.phase === 'reveal', 'the bot is caught');
  ok(r2.caught && r2.accused === G2.bots[0].id, 'a bot can be the Chameleon and be caught');
  await until(() => phase(h, 'reveal'), 'the bot takes its guess without being asked');
  ok(h.state.round.result.guesses.length === 1 && h.state.round.result.chameleon === G2.bots[0].id, 'the bot guessed a word');
  const botPts = h.state.round.result.pts;
  ok(h.state.round.result.named ? botPts[G2.bots[0].id] === 1 : (botPts[h.seat.id] === 2 && botPts[G2.bots[1].id] === 2), 'bots score like anyone else');
  await nextBots(R2, h);

  /* -- restart with no TV: a phone hands the room back, and the bots carry on -- */
  G2 = R2.game; r2 = G2.round;
  await sleep(260);
  ok(h.blob && i.blob, 'both phones hold a backup');
  const snap2 = { n: G2.n, card: r2.card, cham: r2.chameleon, scores: JSON.stringify(G2.scores), bots: G2.bots.map(b => b.name).join() };
  const blob2 = i.blob;
  rooms.delete(code2); for (const t of R2.botTimers) clearTimeout(t); h.ws.terminate(); i.ws.terminate(); await sleep(60);
  const stranger = client(port); await stranger.open;
  stranger.send({ t: 'restore', code: code2, id: 'nobody', token: 'nothing', blob: blob2 });
  await until(() => stranger.last('restored'), 'a stranger tries to restore');
  ok(!stranger.last('restored').ok && !rooms.has(code2), 'only someone with a seat can hand a room back');
  const i2 = client(port); await i2.open;
  i2.send({ t: 'rejoin', code: code2, id: i.seat.id, token: i.seat.token });
  await until(() => i2.last('nope') && i2.last('nope').why === 'noroom', 'the room is gone after a restart');
  i2.send({ t: 'restore', code: code2, id: i.seat.id, token: i.seat.token, blob: blob2 });
  await until(() => i2.last('restored'), 'a phone hands the room back');
  ok(i2.last('restored').ok && rooms.has(code2), 'the room is back');
  i2.send({ t: 'rejoin', code: code2, id: i.seat.id, token: i.seat.token }); await until(() => i2.seat && i2.state, 'that phone is seated');
  const h2 = client(port); await h2.open; h2.send({ t: 'rejoin', code: code2, id: h.seat.id, token: h.seat.token }); await until(() => h2.seat && h2.state, 'the other phone is seated');
  const R3 = rooms.get(code2);
  ok(R3.hostKind === 'phone' && R3.game.n === snap2.n && R3.game.round.card === snap2.card && R3.game.round.chameleon === snap2.cham && JSON.stringify(R3.game.scores) === snap2.scores && R3.game.bots.map(b => b.name).join() === snap2.bots, 'the game is where it was, bots and all');
  await until(() => R3.game.bots.every(b => R3.game.round.clues[b.id]), 'the bots pick up where they left off');
  ok(R3.captainId === h.seat.id, 'the host is still the host');
  // a TV can put the phones' game on the big screen
  const big = client(port); await big.open; big.send({ t: 'tv', watch: code2 });
  await until(() => big.state && h2.state.tvOn, 'a TV shows the phones’ game');
  ok(!big.blob && !big.state.tvAdmin && big.state.word === undefined, 'that TV only shows it');

  /* -- play the two-player game to the end -- */
  {
    const pair2 = [h2, i2];
    let rounds = 0;
    while (R3.game.phase !== 'over' && rounds++ < 40) {
      // vote for whoever really is the Chameleon when it is not you, so that scores keep moving
      await driveBots(R3, pair2, (id, rr) => rr.chameleon !== id ? rr.chameleon : rr.seats.find(s => s !== id));
      await until(() => R3.game.phase === 'reveal', 'a round ends');
      await nextBots(R3, h2);
    }
    ok(R3.game.phase === 'over', 'a two-player game with bots plays to the end (' + rounds + ' more rounds)');
    await until(() => phase(big, 'over') && big.state.winners, 'the result is on the big screen');
    const sc = R3.game.scores, top = Math.max(...Object.values(sc));
    ok(big.state.winners.length === 1 && sc[big.state.winners[0]] === top && top >= R3.game.target, 'one winner, on at least the target');
    ok(big.state.seats.length === 4 && big.state.seats.every(s => s.score === sc[s.id]), 'the final scores include the bots');
    i2.send({ t: 'again' }); await sleep(40); ok(R3.game, 'only the host goes back to the lobby');
    h2.send({ t: 'again' }); await until(() => !R3.game, 'back to the lobby');
  }

  /* -- one player and three bots, with the clue clock -- */
  i2.send({ t: 'leave' }); await until(() => R3.players.size === 1 && h2.state.plan.bots === 3, 'one player left: three bots');
  h2.send({ t: 'set', key: 'clock', value: 30 }); await until(() => R3.settings.clock === 30, 'a 30-second clue clock');
  h2.send({ t: 'start' }); await until(() => phase(h2, 'clue'), 'a solo game starts');
  ok(R3.game.bots.length === 3 && R3.game.round.seats.length === 4 && h2.state.round.clueEndsAt > Date.now(), 'three bots and a running clock');
  ok(!R3.game.bots.some(b => b.name.toLowerCase() === 'hal'), 'bots do not take a player’s name');
  const copy = client(port); await copy.open; copy.send({ t: 'join', code: code2, name: R3.game.bots[0].name });
  await until(() => copy.last('nope'), 'joining under a bot’s name'); ok(copy.last('nope').why === 'taken', 'a bot’s name cannot be taken mid-game');
  await until(() => phase(h2, 'vote'), 'the clock runs out and the clues turn over', 3000);
  ok(R3.game.round.clues[h2.seat.id] == null && Object.keys(h2.state.round.clues).length === 3, 'the player who typed nothing has no clue');
  await until(() => R3.game.bots.every(b => R3.game.round.votes[b.id]), 'the bots vote');
  const silent = R3.game.bots.filter(b => R3.game.round.votes[b.id] === h2.seat.id).length;
  ok(silent >= 2, 'bots are suspicious of a player who gave no clue (' + silent + ' of 3 voted for them)');
  h2.send({ t: 'force' });
  await until(() => R3.game.phase === 'guess' || R3.game.phase === 'reveal', 'the host counts the votes');
  if (R3.game.phase === 'guess' && R3.game.round.chameleon === h2.seat.id) h2.send({ t: 'guess', i: R3.game.round.word });
  await until(() => phase(h2, 'reveal'), 'the solo round ends');
  h2.send({ t: 'leave' });
  await until(() => R3.players.size === 0 && !R3.game, 'when the last player leaves, the bots stop playing');
  ok(R3.botTimers.length === 0, 'and nothing is left ticking');

  /* ================================================= nobody was sent anything they should not know */
  let leaks = 0, checked = 0;
  const live = ['clue', 'vote', 'tie', 'guess'];
  for (const c of all) {
    for (const m of c.msgs) {
      if (m.t !== 'state') continue;
      checked++;
      if (m.tv && ('word' in m || 'myClue' in m || 'myVote' in m)) leaks++;
      if ('word' in m && !(m.you && m.you.role === 'in' && live.includes(m.phase))) leaks++;
      if (!m.round) continue;
      const rd = m.round;
      if (rd.chameleon != null && !['guess', 'reveal', 'over'].includes(m.phase)) leaks++;
      if (rd.clues != null && m.phase === 'clue') leaks++;
      if (rd.votes != null && (m.phase === 'clue' || m.phase === 'vote')) leaks++;
      if (rd.result != null && m.phase !== 'reveal' && m.phase !== 'over') leaks++;
      if (rd.accused != null && ['clue', 'vote', 'tie'].includes(m.phase)) leaks++;
      if ('word' in rd || 'seats' in rd) leaks++;
      if (m.game && ('names' in m.game || 'stats' in m.game || 'round' in m.game)) leaks++;
    }
  }
  ok(checked > 400 && leaks === 0, 'no screen was sent the word, the Chameleon, a clue or a vote early (' + checked + ' snapshots checked, ' + leaks + ' leaks)');

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  server.close(); for (const c of all) try { c.ws.terminate(); } catch (e) { /* closed */ }
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
