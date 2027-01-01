# Changelog

## 1.8.0 (January 1, 2027)

- The launcher's "Manage running games" panel can now watch this game: with the admin PIN it opens the TV's
  view of a room, without sound and without any controls. A watcher doesn't count as a TV or a player.

## 1.7.0 (January 1, 2027)

- Game Night's launcher can now end a game that was left running. With the admin PIN, its "Manage running
  games" panel lists the rooms open here and ends any of them. Every TV and phone in an ended room shows
  "This game was ended" and forgets it, so the room can't come back by itself. Saved games are kept.
- The same panel shows who is connected right now, by name.

## 1.6.0 (December 26, 2026)

**A walkthrough for first-time hosts**
- The TV now walks people through the start, one step at a time: whoever is in charge scans in first, then everyone else joins,
  and it says who has to tap start. It leaves by itself when the game starts.
- On the phone in charge, a card says what to do next, with a start button when the game is ready.
- "Skip the walkthrough" (TV) and "Hide" (phone) are remembered. A small button brings it back.
- Opening the TV page on a phone now offers to set that phone up as the TV, full screen, from Game Night.
- It is the same file, guide.js, in every game. It only reads the lobby and presses its buttons.

## 1.5.0 (December 17, 2026)

- **Player profiles.** A phone with a Game Night profile now shows a "Play as" switch on the join screen: Guest (the default) or the player's own profile. Phones without a profile get a small "Track your stats" link to the hub.
- When a game ends, the results of everyone who played as their profile are saved to their stats on the Game Night hub (win or loss, score, and a few numbers from this game). Guests and bots are never saved, and nothing is sent when nobody played as a profile.
- Saving needs `RESULTS_KEY` on Render (the `game-night-profiles` env group). Without it the game plays exactly as before.
- Shared code: `profiles.js` (the server side) and the "Game Night profiles" block at the end of `common.js`. Master copies live in the Game-Night repo under `profiles/`.

## 1.4.0 (December 17, 2026)

**Back to Game Night**
- Every phone and TV page now has a way back to the Game Night page (friendgamenight.onrender.com) to switch games. It is the same in every game on Game Night.
- Phone: a small house button in the top bar, next to the **?** and **menu** buttons while you're in a game, and in the top-left corner on the join screen.
- TV: a "Game Night" tab at the top. It fades away after a few seconds so it stays off the screen, and comes back when you move the mouse.
- If the page is in a room it asks first ("Switch games?"), since leaving takes this phone out of the game, or takes the big screen away. On the join screen it goes straight back.

## 1.3.0 (December 14, 2026)

**Bot difficulty, bot by bot**
- Each bot that will sit in now shows in the lobby as "Bot 1", "Bot 2", "Bot 3" with its own difficulty slider: Rookie, Easy, Normal, Hard or Expert. The sliders are on the TV and on the host's phone (and the admin's). Everyone else sees each bot's level. Normal plays exactly like the bots did in 1.2.0. Bot 1 is the first bot to sit down, and so on; the bots get their real names when the game starts.
- Rookie: as an innocent it mostly gives the obvious clue for the word; as the Chameleon it often gives a clue for the wrong word, which gives it away; it votes half at random; and when caught it often guesses wildly. Easy is a milder version.
- Hard and Expert: in on the word they give cagier clues that are harder to tell from a bluff; as the Chameleon they nearly always hide behind a clue that fits several words; and they vote with almost no randomness, so an odd clue out gets caught every time.
- Levels are kept if the server restarts mid-game.

## 1.2.0 (December 11, 2026, evening)

**Harder bots** (Camden: "they're a little too easy")
- **A bot Chameleon bluffs much better.** Before, it often gave a clue written for some other word on the card, which gave it away at once. Now it hides behind a clue that fits several words at once (like "pit" on the Fruit card, which fits Cherry, Peach, Mango and Avocado), or a vague one. It never blurts out a clue for one clearly wrong word.
- **Bots in on the word are harder to read.** They still mostly give a sharp clue, but now and then one that fits a few words, or a cautious vague one, like a real person would. So a cagey clue is no longer proof that a bot is the Chameleon.
- **Sharper detectives.** Bots now notice when a clue fits a few words instead of just one, see past plurals and word endings ("monkeys", "orchards"), and treat a clue they've never seen as less suspicious than a vague, fits-anything one. They also vote with less randomness, so they stick to the evidence.
- **Better guesses when caught.** A caught bot Chameleon gives more weight to clues that point at a single word, and also matches clues by their endings and by the words themselves.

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
