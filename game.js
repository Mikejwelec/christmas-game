'use strict';
// The rules of the game. No web stuff in here, so test.js can play a whole game in Node.
// In the browser this runs on the host's phone only; other phones are sent view() and nothing else.

const map = () => Object.create(null); // names are typed by players, so no inherited keys
const clean = name => String(name || '').trim().slice(0, 16);
const plain = text => String(text).toLowerCase().replace(/^the /, '').replace(/[^a-z0-9]/g, '');

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// src = { questions: [text], pairs: [[real, odd]], quiz: [[question, answer, number]], films: [[emojis, film]] }
// A quiz question with a number is a guess: the closest answer gets the point.
function newGame(src) {
  return {
    src, pool: { questions: [], pairs: [], quiz: [], films: [] },
    phase: 'lobby', round: 1, players: [], scores: map(), logos: map(),
    prompt: '', oddPrompt: '', answer: '', target: null, odd: null,
    answers: map(), votes: map(), last: map(), marks: map(), order: [], idx: 0,
  };
}

// A game saved as JSON comes back with ordinary objects; put the safe ones back.
function load(g) {
  for (const k of ['logos', 'scores', 'answers', 'votes', 'last', 'marks']) g[k] = Object.assign(map(), g[k]);
  return g;
}

function draw(g, kind) {
  if (!g.pool[kind].length) g.pool[kind] = shuffle(g.src[kind]);
  return g.pool[kind].pop();
}

function ask(g, round) {
  g.round = round; g.odd = null;
  g.answers = map(); g.votes = map(); g.last = map(); g.marks = map();
  if (round === 2) {
    [g.prompt, g.oddPrompt] = draw(g, 'pairs');
    g.odd = g.players[Math.floor(Math.random() * g.players.length)]; // random each time, so it can't be worked out
  } else if (round >= 3) [g.prompt, g.answer, g.target = null] = draw(g, round === 4 ? 'films' : 'quiz');
  else g.prompt = draw(g, 'questions');
  g.phase = `r${Math.min(round, 3)}_answer`; // guess the film (4) plays exactly like the quiz (3)
}

const point = (g, name) => { g.scores[name]++; g.last[name] = (g.last[name] || 0) + 1; };

// Everyone who named the culprit gets a point; the culprit gets a point for each wrong guess.
function score(g, culprit) {
  g.last = map();
  for (const voter in g.votes) if (voter !== culprit) point(g, g.votes[voter] === culprit ? voter : culprit);
}

function showAnswers(g, phase) {
  g.order = shuffle(Object.keys(g.answers)); // shuffled so the order typed gives nothing away
  g.idx = 0; g.votes = map(); g.phase = phase;
}

function next(g, value) {
  const n = Object.keys(g.answers).length;
  const round = [2, 3, 4].includes(+value) ? +value : 1;
  switch (g.phase) {
    case 'lobby': if (g.players.length >= 3) ask(g, round); break; // the host picks the first game from the start menu
    case 'scores': if (value === 'end') g.phase = 'end'; else ask(g, round); break;

    case 'r1_answer': if (n >= 2) showAnswers(g, 'r1_guess'); break;
    case 'r1_guess': score(g, g.order[g.idx]); g.phase = 'r1_reveal'; break;
    case 'r1_reveal':
      if (++g.idx < g.order.length) { g.votes = map(); g.last = map(); g.phase = 'r1_guess'; }
      else g.phase = 'scores';
      break;

    case 'r2_answer':
      if (n < 3) break;
      if (g.odd in g.answers) showAnswers(g, 'r2_vote');
      else g.phase = 'scores'; // the odd one never answered: the question is void, and nobody learns who it was
      break;
    case 'r2_vote': score(g, g.odd); g.phase = 'r2_reveal'; break;
    case 'r2_reveal': g.phase = 'scores'; break;

    case 'r3_answer':
      if (!n) break;
      // the host can change any of these marks
      if (g.target === null) for (const p in g.answers) g.marks[p] = plain(g.answers[p]) === plain(g.answer);
      else {
        const miss = p => { const t = g.answers[p].replace(/[^0-9.]/g, ''); return t ? Math.abs(Number(t) - g.target) : NaN; };
        const best = Math.min(...Object.keys(g.answers).map(miss).filter(d => !isNaN(d)));
        for (const p in g.answers) g.marks[p] = miss(p) === best;
      }
      g.phase = 'r3_mark';
      break;
    case 'r3_mark':
      for (const p in g.marks) if (g.marks[p]) point(g, p);
      g.phase = 'scores';
      break;

    case 'end': for (const p of g.players) g.scores[p] = 0; g.last = map(); g.phase = 'lobby'; break;
  }
}

function act(g, rawName, action, value) {
  const name = clean(rawName);
  if (!name) return;
  if (action === 'join') {
    if (!g.players.includes(name)) { g.players.push(name); g.scores[name] = 0; }
    if (value) g.logos[name] = String(value).slice(0, 8); // joining again changes your logo
    return;
  }
  if (!g.players.includes(name)) return;
  const host = name === g.players[0];

  if (action === 'answer') {
    const text = String(value || '').trim().slice(0, 80);
    if (/answer/.test(g.phase) && text && !(name in g.answers)) g.answers[name] = text;
  } else if (action === 'vote') {
    const writer = g.phase === 'r1_guess' && g.order[g.idx];
    const open = writer ? name !== writer : g.phase === 'r2_vote'; // in round 2 the odd one taps too, so they don't stand out
    if (open && value !== name && g.players.includes(value)) g.votes[name] = value;
  } else if (action === 'next' && host) {
    next(g, value);
  } else if (action === 'mark' && host && g.phase === 'r3_mark' && value in g.marks) {
    g.marks[value] = !g.marks[value];
  } else if (action === 'skip' && host && /answer/.test(g.phase)) {
    g.phase = 'scores';
  }
}

// What one player's phone is allowed to know. Secrets (who wrote it, who is the odd one, the quiz
// answer) are left out here, never just hidden on the page.
function view(g, rawName) {
  const me = clean(rawName);
  const reveal = /reveal/.test(g.phase);
  const named = names => names.map(n => ({ name: n, text: g.answers[n], ok: g.marks[n] }));
  const v = {
    phase: g.phase, round: g.round, me, joined: g.players.includes(me), host: g.players[0] || null,
    players: g.players, logos: g.logos, scores: g.scores, last: g.last,
    answered: Object.keys(g.answers), myAnswer: g.answers[me] || null,
    voted: Object.keys(g.votes).length, myVote: g.votes[me] || null,
  };
  if (reveal) v.votes = g.votes;

  if (/^r1/.test(g.phase)) {
    v.prompt = g.prompt;
    if (g.phase !== 'r1_answer') {
      const writer = g.order[g.idx];
      v.card = { text: g.answers[writer], mine: writer === me, n: g.idx + 1, of: g.order.length };
      if (reveal) v.card.author = writer;
    }
  }
  if (/^r2/.test(g.phase)) {
    v.amOdd = me === g.odd && g.phase !== 'r2_reveal' || undefined; // only the imposter's own phone is told
    v.prompt = g.phase === 'r2_answer' && me === g.odd ? g.oddPrompt : g.prompt;
    if (g.phase !== 'r2_answer') v.answers = named(g.order);
    if (reveal) { v.odd = g.odd; v.oddPrompt = g.oddPrompt; }
  }
  if (/^r3/.test(g.phase)) {
    v.prompt = g.prompt; v.closest = g.target !== null;
    if (g.phase === 'r3_mark') { v.answer = g.answer; v.answers = named(Object.keys(g.answers)); }
  }
  return v;
}

if (typeof module !== 'undefined') module.exports = { newGame, load, act, view };
