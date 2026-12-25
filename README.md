# Christmas game

A phone game for after Christmas dinner. It is one web page; nothing to install.

**Play it:** https://mikejwelec.github.io/christmas-game/

## Playing

1. The host opens the page, types a name, picks a logo and taps **Start a new game as host**.
2. The host's phone shows a 4-letter code and a link. Everyone else opens the link (or the page, then types the code).
3. The host picks each round from the gold buttons.

The host's phone holds the game, so keep it awake and on the page. Every phone needs the internet. If a phone drops
off, refresh the page and it goes back in with the same name and score.

## The rounds

- **Who said what?** Everyone answers a question. The answers show one at a time with no name and you tap who you
  think wrote it. A point for each right guess; the writer gets a point for each person fooled.
- **Imposter.** Everyone answers at the same time, but one person is the imposter and only gets a vague clue
  ("Something you eat" for "Name a pizza topping"). Then the real question and all the answers show, and you tap who
  you think it was. A point for spotting them; the imposter gets a point for each person fooled.
- **Pub quiz.** Everyone types an answer. The game marks exact matches right, and the host taps any answer to change
  its mark (for spellings). A point for each right answer.

## Changing the questions

Edit `questions.js`. All three rounds are in there.

## How it works

`game.js` is the rules. It runs on the host's phone. The other phones connect straight to it using
[PeerJS](https://peerjs.com) (a free service that introduces the phones to each other) and are only sent what they
are allowed to see.

`node test.js` plays a whole game with four pretend players.
