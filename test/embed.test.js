// Runs the real overlay script against stand-in page objects and scripted server states.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../public/embed.js'), 'utf8');

// Loads the overlay with a query string. Each poll returns the next state in the list
// (the last one repeats). Returns what the "Long rest" box did.
async function overlay(query, states) {
  const timers = [];
  const plays = [];
  const tickerPlays = [];
  let cancels = 0;
  let polls = 0;
  const node = (extra = {}) => ({ kids: [], hidden: true, clientWidth: 360, offsetWidth: 500,
    append(...k) { this.kids.push(...k); }, replaceChildren(...k) { this.kids = k; }, ...extra });
  const els = {
    party: node(), message: node(), ticker: node(),
    tickerText: node({ animate(frames, options) {
      tickerPlays.push({ text: els.tickerText.textContent, iterations: options.iterations, ms: Math.round(options.duration) });
      return { cancel() {}, finished: new Promise(() => {}) };
    } }),
    rest: node({ animate(frames, options) {
      plays.push({ visibleWhenStarted: !els.rest.hidden, ms: options.duration });
      return { cancel() { cancels++; }, finished: new Promise(() => {}) };
    } }),
  };
  vm.runInNewContext(source, {
    CSS: { supports: () => false }, URLSearchParams, AbortSignal, setTimeout: (fn) => timers.push(fn), setInterval() {},
    location: { search: '?' + query, hash: '', reload() {} }, window: { addEventListener() {} },
    document: { getElementById: (id) => els[id], createElement: () => node(), body: { classList: { toggle() {} } }, documentElement: { style: { setProperty() {} } } },
    fetch: async () => ({ ok: true, status: 200, text: async () => '',
      json: async () => ({ version: 1, characters: [], ticker: null, ...states[Math.min(polls++, states.length - 1)] }) }),
  });
  for (let i = 0; i < states.length + 1; i++) {
    await new Promise((resolve) => setImmediate(resolve));
    timers.splice(0).forEach((fn) => fn());
  }
  await new Promise((resolve) => setImmediate(resolve));
  return { plays, tickerPlays, cancels, hidden: els.rest.hidden, text: fs.readFileSync(path.join(__dirname, '../public/embed.html'), 'utf8') };
}

const before = { rest: { id: 4 } };
const after = { rest: { id: 9 } };

test('the overlay says "Long rest: inspiration reset" once per long rest', async () => {
  assert.match((await overlay('', [])).text, /<div id="rest" hidden>.*Long rest: inspiration reset<\/div>/);
  assert.equal((await overlay('', [before])).plays.length, 0); // opening it doesn't replay an old one
  assert.equal((await overlay('', [{}, {}])).plays.length, 0); // older saved state with no "rest" at all
  const r = await overlay('', [before, after]);
  assert.deepEqual(r.plays, [{ visibleWhenStarted: true, ms: 6000 }]);
  assert.equal((await overlay('', [after, after, after])).plays.length, 0); // the same one isn't repeated
  assert.equal((await overlay('', [before, after, { rest: { id: 12 } }])).plays.length, 2); // a second rest plays again
  assert.equal((await overlay('', [{}, after])).plays.length, 1); // the first rest ever
});

test('single-character overlays skip it unless asked, and rest=off turns it off', async () => {
  assert.equal((await overlay('character=Gruggle', [before, after])).plays.length, 0);
  assert.equal((await overlay('character=Gruggle&rest=on', [before, after])).plays.length, 1);
  assert.equal((await overlay('rest=off', [before, after])).plays.length, 0);
});

test('a ticker message scrolls across twice, once per new message', async () => {
  const hello = { ticker: { id: 5, text: 'Roll for initiative!' } };
  const r = await overlay('', [{ ticker: { id: 4, text: 'old' } }, hello]);
  // 500px of text crossing a 360px box at 110px/s, two passes
  assert.deepEqual(r.tickerPlays, [{ text: 'Roll for initiative!', iterations: 2, ms: Math.round((860 / 110) * 1000) }]);
  assert.equal((await overlay('', [hello])).tickerPlays.length, 0); // opening the overlay doesn't replay it
  assert.equal((await overlay('', [hello, hello, hello])).tickerPlays.length, 0); // nor does polling again
});
