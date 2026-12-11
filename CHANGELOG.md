# Changelog

## 1.1.1 (December 11, 2026)

**Join a game list**
- The Game Night page's "Join a game" list no longer offers a room that everyone has left. The `/rooms` list now counts only the phones connected right now, and leaves off a room with no phone and no TV open. Before, a finished or abandoned game stayed on the list, with its old player count, for up to 45 minutes.

## 1.1.0 (December 11, 2026)

**Join from the Game Night page**
- Every room code now starts with this game's own letter, **X** (for example XKMT). The other
  three letters are still random. That first letter is how the Game Night page
  (friendgamenight.onrender.com) knows which game a code belongs to, so a friend can tap
  "Join a game" there, type the code, and land in this room without being sent this game's link.
- New `/rooms` address: lists the rooms open right now (code, how many people are in, and whether
  the game has started; no names) for that "Join a game" button. Only the Game Night page may read
  it from another site. Rooms quiet for 45 minutes are left off the list.
- Nothing else changed: same rules, same screens.

## 1.0.0 (December 5, 2026)
First version.
- Sixteen words on a card, one secret word, one Chameleon who is not told it. One-word clues, a vote, and a guess for a caught Chameleon.
- Bots fill the table for one or two players (up to three bots, eight seats in all). They give clues, vote, score and can be the Chameleon.
- Clues typed in secret and turned over together, with an optional clue clock; or said out loud in turn when there are no bots.
- Ties settled by the dealer. Two guesses for the Chameleon at a table of three.
- First to 3, 5 or 8. Level at the top means playing on until someone is ahead.
- 36 original topic cards (576 words, 2,304 bot clues): 30 family-friendly and 6 After Dark (PG-13).
- Two ways to set up: TV + phones, or phones only. A TV can show a phones-only game by its code.
- Host tools: move a stuck round on, deal a round again, end the game. PIN-protected admin controls on phones.
- Awards and a round-by-round scoresheet with every clue.
- Rejoin by reopening the page or typing the same name. A game survives a server restart, bots included.
