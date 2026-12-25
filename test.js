'use strict';
// Plays a whole game with four pretend players. Run: node test.js
const assert = require('assert');
const { newGame, load, act, view } = require('./game');
const lists = require('./questions');

// The real lists are the right shape
assert.ok(lists.QUESTIONS.length >= 20 && lists.QUESTIONS.every(q => typeof q === 'string'));
assert.ok(lists.FIBS.length >= 20 && lists.FIBS.every(f => f.length === 2 && f[0] && f[1]));
assert.ok(lists.FILMS.length >= 40 && lists.FILMS.every(f => f.length === 2 && f[0] && f[1]));
assert.ok(lists.QUIZ.every(q => q[0] && q[1] && (q.length === 2 || typeof q[2] === 'number')));

const src = { questions: ['Q1', 'Q2'], fibs: [['Group of pugs?', 'A grumble']], quiz: [['Capital of France?', 'The Paris']], films: [['🦁👑', 'The Lion King']] };
let g = newGame(src);
const guessGame = newGame({ ...src, quiz: [['How many?', 'About 40,000', 40000]] });
const names = ['Mike', 'Ann', 'Bob', 'Cat'];
const host = value => act(g, 'Mike', 'next', value);
const total = () => names.reduce((t, n) => t + g.scores[n], 0);

// Joining and logos
act(g, 'Mike', 'join', '💩'); act(g, 'Ann', 'join', '🐶');
host();
assert.equal(g.phase, 'lobby', 'will not start with two players');
act(g, 'Bob', 'join'); act(g, ' Cat ', 'join', '🐀'); act(g, 'Cat', 'join', '🍷');
assert.deepEqual(g.players, names, 'names trimmed, no doubles');
assert.equal(view(g, 'Ann').logos.Cat, '🍷', 'joining again changes the logo');
act(g, 'Ann', 'next');
assert.equal(g.phase, 'lobby', 'only the host can move on');

// Who said what, picked from the start menu
host(1);
assert.equal(g.phase, 'r1_answer');
for (const n of names) act(g, n, 'answer', 'answer by ' + n);
act(g, 'Ann', 'answer', 'changed');
assert.equal(g.answers.Ann, 'answer by Ann', 'first answer stands');
host();
for (let i = 0; i < 4; i++) {
  assert.equal(g.phase, 'r1_guess');
  const writer = g.order[i];
  const others = names.filter(n => n !== writer);
  for (const n of names) {
    const v = view(g, n);
    assert.equal(v.card.author, undefined, 'the writer is secret while guessing');
    assert.equal(v.votes, undefined, 'votes are secret while guessing');
    assert.equal(v.card.mine, n === writer);
  }
  const before = { ...g.scores };
  act(g, writer, 'vote', others[0]);              // the writer cannot vote
  act(g, others[0], 'vote', others[0]);           // nobody can vote for themself
  act(g, others[0], 'vote', writer);              // right
  act(g, others[1], 'vote', writer);              // right
  act(g, others[2], 'vote', others[0]);           // wrong
  assert.equal(Object.keys(g.votes).length, 3);
  host();
  assert.equal(g.phase, 'r1_reveal');
  assert.equal(view(g, 'Ann').card.author, writer);
  assert.equal(g.scores[others[0]], before[others[0]] + 1);
  assert.equal(g.scores[others[2]], before[others[2]]);
  assert.equal(g.scores[writer], before[writer] + 1, 'one point for the one fooled');
  host();
}
assert.equal(g.phase, 'scores');
assert.equal(total(), 12, '3 votes a card, 4 cards');

// A saved game comes back the same (the host's phone refreshing)
g = load(JSON.parse(JSON.stringify(g)));
assert.equal(total(), 12);

// Fib: make up an answer, then find the true one among the fibs
host(2);
assert.equal(g.phase, 'r2_answer');
act(g, 'Mike', 'answer', 'A Snort.'); act(g, 'Ann', 'answer', 'a snort');
act(g, 'Bob', 'answer', 'grumble');               // Bob knows the real answer
act(g, 'Cat', 'answer', 'a pile');
host();
assert.equal(g.phase, 'r2_vote');
let opts = view(g, 'Ann').options;
assert.deepEqual(opts.map(o => o.text).sort(), ['a grumble', 'a pile', 'a snort'], 'doubles and the truth show once, all lower case');
assert.ok(opts.every(o => o.truth === undefined && o.by === undefined), 'nothing says which is true or who wrote what');
assert.equal(opts.find(o => o.text === 'a snort').mine, true);
assert.equal(opts.find(o => o.text === 'a grumble').mine, false);
const at = text => g.options.findIndex(o => o.text === text);
let before = { ...g.scores };
act(g, 'Mike', 'vote', at('a snort'));            // cannot pick your own fib
assert.equal(view(g, 'Mike').myVote, null);
act(g, 'Mike', 'vote', String(at('a grumble')));  // right (phones send the number as text)
act(g, 'Ann', 'vote', at('a pile'));              // fooled by Cat
act(g, 'Bob', 'vote', at('a grumble'));           // he typed the truth, so he may pick it
act(g, 'Cat', 'vote', at('a snort'));             // fooled by Mike and Ann
act(g, 'Cat', 'vote', 99);                        // no such answer: the earlier vote stands
assert.equal(view(g, 'Mike').myVote, at('a grumble'));
host();
assert.equal(g.phase, 'r2_reveal');
assert.equal(g.scores.Mike, before.Mike + 2, 'found the truth and fooled one');
assert.equal(g.scores.Ann, before.Ann + 1);
assert.equal(g.scores.Bob, before.Bob + 1);
assert.equal(g.scores.Cat, before.Cat + 1);
opts = view(g, 'Cat').options;
assert.equal(opts.find(o => o.truth).text, 'a grumble');
assert.deepEqual(opts.find(o => o.text === 'a snort').by, ['Mike', 'Ann']);
assert.deepEqual(opts.find(o => o.text === 'a snort').picked, ['Cat']);
host();
assert.equal(g.phase, 'scores');

// Pub quiz: typed answers, marked by the game, host can overrule
host(3);
assert.equal(view(g, 'Ann').answer, undefined, 'the answer is secret while people type');
act(g, 'Mike', 'answer', 'paris!'); act(g, 'Ann', 'answer', 'Parris'); act(g, 'Bob', 'answer', 'London');
host();
assert.equal(g.phase, 'r3_mark');
assert.deepEqual({ ...g.marks }, { Mike: true, Ann: false, Bob: false }, 'case, "the" and punctuation ignored');
act(g, 'Ann', 'mark', 'Ann');
assert.equal(g.marks.Ann, false, 'only the host marks');
act(g, 'Mike', 'mark', 'Ann');                    // the host lets the spelling go
assert.equal(view(g, 'Bob').answers.find(a => a.name === 'Ann').ok, true);
before = { ...g.scores };
host();
assert.equal(g.scores.Mike, before.Mike + 1);
assert.equal(g.scores.Ann, before.Ann + 1);
assert.equal(g.scores.Bob, before.Bob);
assert.equal(g.scores.Cat, before.Cat);

// Guess the film plays like the quiz
host(4);
assert.equal(g.phase, 'r3_answer');
assert.equal(view(g, 'Ann').round, 4);
assert.equal(view(g, 'Ann').prompt, '🦁👑');
act(g, 'Ann', 'answer', 'lion king'); act(g, 'Bob', 'answer', 'Madagascar');
host();
assert.deepEqual({ ...g.marks }, { Ann: true, Bob: false });
assert.equal(view(g, 'Bob').answer, 'The Lion King');
host();
assert.equal(g.phase, 'scores');

// A guess question: the closest number gets the point, ties share it, words score nothing
for (const n of names) act(guessGame, n, 'join');
act(guessGame, 'Mike', 'next', 3);
assert.equal(view(guessGame, 'Ann').closest, true);
act(guessGame, 'Mike', 'answer', '1,000'); act(guessGame, 'Ann', 'answer', '35,000');
act(guessGame, 'Bob', 'answer', '45000'); act(guessGame, 'Cat', 'answer', 'loads');
act(guessGame, 'Mike', 'next');
assert.deepEqual({ ...guessGame.marks }, { Mike: false, Ann: true, Bob: true, Cat: false });

// Skip, finish, play again
host(1); act(g, 'Mike', 'skip');
assert.equal(g.phase, 'scores');
host(2); act(g, 'Mike', 'skip');
assert.equal(g.phase, 'scores');
host('end');
assert.equal(g.phase, 'end');
host();
assert.equal(g.phase, 'lobby');
assert.equal(g.scores.Mike, 0, 'scores wiped for a new game');

// Odd names and strangers do no harm
act(g, '__proto__', 'join'); act(g, 'Nobody', 'answer', 'x'); act(g, '', 'join');
assert.equal(g.players.length, 5);
assert.equal(view(g, 'Nobody').joined, false);

console.log('All game checks passed.');
