'use strict';
// The rules of the game. No web stuff in here, so test.js can play a whole game in Node.
// In the browser this runs on the host's phone only; other phones are sent view() and nothing else.

const map = () => Object.create(null); // names are typed by players, so no inherited keys
const clean = name => String(name || '').trim().slice(0, 16);
const plain = text => String(text).toLowerCase().replace(/^(the|an?) /, '').replace(/[^a-z0-9]/g, '');

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// The games, by number: 1 who said what, 2 fib, 3 pub quiz, 4 guess the film.
// src = { questions: [text], fibs: [[question, truth]], quiz: [[question, answer, number]], films: [[emojis, film]] }
// A quiz question with a number is a guess: the closest answer gets the point.
function newGame(src) {
  return {
    src, pool: { questions: [], fibs: [], quiz: [], films: [] },
    phase: 'lobby', round: 1, players: [], scores: map(), logos: map(),
    prompt: '', answer: '', target: null, options: [],
    answers: map(), votes: map(), last: map(), marks: map(), order: [], idx: 0,
  };
}

// A game saved as JSON comes back with ordinary objects; put the safe ones back.
function load(g) {
  for (const k of ['logos', 'scores', 'answers', 'votes', 'last', 'marks']) g[k] = Object.assign(map(), g[k]);
  return g;
}

function draw(g, kind) {
  if (!(g.pool[kind] || []).length) g.pool[kind] = shuffle(g.src[kind]);
  return g.pool[kind].pop();
}

function ask(g, round) {
  g.round = round; g.options = [];
  g.answers = map(); g.votes = map(); g.last = map(); g.marks = map();
  if (round === 1) g.prompt = draw(g, 'questions');
  else [g.prompt, g.answer, g.target = null] = draw(g, ['fibs', 'quiz', 'films'][round - 2]);
  g.phase = `r${Math.min(round, 3)}_answer`; // guess the film (4) plays exactly like the quiz (3)
}

const point = (g, name) => { g.scores[name]++; g.last[name] = (g.last[name] || 0) + 1; };

function next(g, value) {
  const n = Object.keys(g.answers).length;
  const round = [2, 3, 4].includes(+value) ? +value : 1;
  switch (g.phase) {
    case 'lobby': if (g.players.length >= 3) ask(g, round); break; // the host picks the first game from the start menu
    case 'scores': if (value === 'end') g.phase = 'end'; else ask(g, round); break;

    case 'r1_answer':
      if (n < 2) break;
      g.order = shuffle(Object.keys(g.answers)); // shuffled so the order typed gives nothing away
      g.idx = 0; g.votes = map(); g.phase = 'r1_guess';
      break;
    case 'r1_guess': { // a point for naming the writer; the writer gets a point for each wrong guess
      const writer = g.order[g.idx];
      g.last = map();
      for (const voter in g.votes) point(g, g.votes[voter] === writer ? voter : writer);
      g.phase = 'r1_reveal';
      break;
    }
    case 'r1_reveal':
      if (++g.idx < g.order.length) { g.votes = map(); g.last = map(); g.phase = 'r1_guess'; }
      else g.phase = 'scores';
      break;

    case 'r2_answer': { // the truth goes in with the fibs; anything typed twice (or the truth itself) shows once
      if (n < 2) break;
      const tidy = t => t.toLowerCase().replace(/[.!]+$/, ''); // all written the same, so neat typing doesn't give the truth away
      const options = [{ text: tidy(g.answer), by: [], truth: true }];
      for (const p in g.answers) {
        const same = options.find(o => plain(o.text) === plain(g.answers[p]));
        if (same) same.by.push(p); else options.push({ text: tidy(g.answers[p]), by: [p], truth: false });
      }
      g.options = shuffle(options); g.votes = map(); g.phase = 'r2_vote';
      break;
    }
    case 'r2_vote': // a point for picking the truth; a fib earns its writer a point for each person it fools
      for (const voter in g.votes) {
        const o = g.options[g.votes[voter]];
        if (o.truth) point(g, voter); else o.by.forEach(p => point(g, p));
      }
      g.phase = 'r2_reveal';
      break;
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
  } else if (action === 'vote' && g.phase === 'r1_guess') { // not your own answer, and not yourself
    if (name !== g.order[g.idx] && value !== name && g.players.includes(value)) g.votes[name] = value;
  } else if (action === 'vote' && g.phase === 'r2_vote') { // not your own fib
    const o = g.options[+value];
    if (o && (o.truth || !o.by.includes(name))) g.votes[name] = +value;
  } else if (action === 'next' && host) {
    next(g, value);
  } else if (action === 'mark' && host && g.phase === 'r3_mark' && value in g.marks) {
    g.marks[value] = !g.marks[value];
  } else if (action === 'skip' && host && /answer/.test(g.phase)) {
    g.phase = 'scores';
  }
}

// What one player's phone is allowed to know. Secrets (who wrote it, which one is true, the quiz
// answer) are left out here, never just hidden on the page.
function view(g, rawName) {
  const me = clean(rawName);
  const reveal = /reveal/.test(g.phase);
  const v = {
    phase: g.phase, round: g.round, me, joined: g.players.includes(me), host: g.players[0] || null,
    players: g.players, logos: g.logos, scores: g.scores, last: g.last, prompt: g.prompt,
    answered: Object.keys(g.answers), myAnswer: g.answers[me] || null,
    voted: Object.keys(g.votes).length, myVote: me in g.votes ? g.votes[me] : null,
  };
  if (reveal) v.votes = g.votes;

  if (/^r1_(guess|reveal)/.test(g.phase)) {
    const writer = g.order[g.idx];
    v.card = { text: g.answers[writer], mine: writer === me, n: g.idx + 1, of: g.order.length };
    if (reveal) v.card.author = writer;
  }
  if (g.phase === 'r2_vote') v.options = g.options.map(o => ({ text: o.text, mine: !o.truth && o.by.includes(me) }));
  if (g.phase === 'r2_reveal') v.options = g.options.map((o, i) => ({ ...o, picked: Object.keys(g.votes).filter(p => g.votes[p] === i) }));
  if (/^r3/.test(g.phase)) {
    v.closest = g.target !== null;
    if (g.phase === 'r3_mark') {
      v.answer = g.answer;
      v.answers = Object.keys(g.answers).map(n => ({ name: n, text: g.answers[n], ok: g.marks[n] }));
    }
  }
  return v;
}

if (typeof module !== 'undefined') module.exports = { newGame, load, act, view };
