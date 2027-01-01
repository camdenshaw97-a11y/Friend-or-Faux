# Friend or Faux

A bluffing party game. Sixteen words go up on a card. Everyone is told which one is the **secret
word**, except one player: the **Chameleon**, who has to fake it. Everyone gives a one-word clue,
then the table votes on who was bluffing.

It needs three at the table. With only one or two real players, **bots** sit in to make four. They
give clues, vote, score and can be the Chameleon, so a two-player game still has a real question in
it: is it my friend, or one of the bots?

## Two ways to set it up
- **TV + phones.** Open `/tv` on a TV or laptop. It shows a QR code and a four-letter code. Phones
  scan the code, or open `/` and type it in. The card, the clues and the sound are on the TV.
- **Phones only.** On a phone, open `/`, tap **Start a new game**, then **Phones only**. That phone
  shows the code and a QR code for everyone else. Every phone has the whole card, so no TV is
  needed. A TV can still show a phones-only game later: open `/tv` and choose **Show a phone's game**.

## How a round goes
1. A card of sixteen words is dealt. Each phone shows either the secret word lit up, or "You are
   the Chameleon".
2. Everyone gives **one word** as a clue.
   - **Typed in secret** (the default): everyone types on their phone, and all the clues turn over
     together once the last one is in. An optional clue clock (30, 60 or 90 seconds) turns them
     over when time is up.
   - **Said out loud**: the screens show whose turn it is, starting with the dealer. Say your word,
     then tap **I've said my word**. Only offered when there are no bots, because bots can't hear.
3. Talk it over, then everyone votes on their phone. Votes stay hidden until all are in. If the vote
   is tied, the dealer decides: the vote they already cast counts if it was for one of the tied
   players, otherwise they pick.
4. If the table accused the wrong player, the Chameleon **escapes**: 2 points to the Chameleon.
5. If the Chameleon is caught, they get one guess at the secret word (two guesses at a table of
   three). Right: 1 point to the Chameleon. Wrong: 2 points to everyone else.
6. After the reveal anyone can tap **Next round**. The deal passes around the table.

First to 5 wins (or 3, or 8). If players are level at the top when someone reaches the target, the
game plays on until one of them is ahead.

## Bots
The **Bots** setting is "When needed" by default: one player gets three bots, two players get two,
three or more get none. It can also be set to exactly 0, 1, 2 or 3, up to eight seats in all.
A bot that knows the word says one of the clues written for that word in `deck.js`. A Chameleon bot
bluffs with a vague clue or a clue for a word it picked at random. When voting, bots trust a clue
written for the word, doubt a clue that belongs to a different word on the card, and are unsure
about clues they have never seen. A caught Chameleon bot works out the likeliest word from the
other clues. See `bots.js`.

Each bot seat has its own difficulty slider in the lobby (on the TV, and on the host's phone):
Rookie, Easy, Normal, Hard or Expert. Normal is how the bots played before levels existed.

## Host and admin
The first person in is the host. The host (or the TV that started the room) picks the settings,
starts the game, can move a stuck round on (turn the clues over, count the votes, skip a guess),
deal a round again and end the game. The TV keys: space or Enter = the main button, M = sound.

The phone menu (≡) has an **Admin controls** button, unlocked with a PIN. Set the PIN on the server
as the `ADMIN_PIN` environment variable (on Render: the service's Environment tab). It is never
stored in the code. With no `ADMIN_PIN` set, admin controls stay locked. An unlocked phone can do
everything the host can, plus: kick or block players, rename them, make someone host and adjust
scores. Admin controls never show who the Chameleon is.

## Run it
```
npm install
npm start        # http://localhost:3000/tv
npm test         # plays whole games against the server
```
On Render: Node web service, build `npm install`, start `node server.js` (see `render.yaml`).

## Files
- `server.js` — rooms, the deal, the votes, scoring. A phone is only sent what its own player may know.
- `deck.js` — every topic card: a title line and sixteen `Word: clue, clue, clue, clue` lines.
- `bots.js` — how the bots pick clues, vote and guess.
- `rules.js` — bot counts, clue rules, vote counting and setting choices, shared by server and pages.
- `common.js` — shared by both pages: the connection, the card, the mascot, sounds, pop-ups.
- `index.html` — the phone page. `tv.html` — the TV page. `style.css` — the look.
- `test/play.js` — the tests.

A game survives a server restart: the TV that started the room and every phone hold a sealed copy
of the room and hand it back when the server returns.

The topic cards and clues were written for this game. Friend or Faux is a fan-made game for playing
with friends and is not affiliated with any published board game.

## Ending a game from the launcher

The Game Night launcher has a "Manage running games" panel. With the admin PIN (the same `ADMIN_PIN`
environment variable) it lists the rooms open on this server and can end them. `ended-rooms.js` is the
server's half (`POST /admin/rooms`, `POST /admin/end`, and the `/ended` page) and `ended.js` is the half
in the pages. Both files are the same in every game: change them everywhere or nowhere.
`node test/ended.js` checks it.
