// View-only overlay for OBS. It only ever reads the shared state.
const params = new URLSearchParams(location.search);
// ?refresh=seconds, from 1 to 60. Anything missing or invalid means 3.
const seconds = Number(params.get('refresh') ?? 3);
const POLL_MS = (seconds >= 1 && seconds <= 60 ? seconds : 3) * 1000;
const onlyInspired = params.get('show') === 'inspired';
document.body.classList.toggle('row', params.get('layout') === 'row');
// ?names=off leaves just the picture and the inspiration mark.
document.body.classList.toggle('no-names', params.get('names') === 'off');

// ?background= colours the page and ?card= the box behind each name.
// Hex works without "#", which would otherwise cut the address short.
// Invalid colours are ignored.
function colour(name) {
  let value = (params.get(name) || '').trim();
  if (/^([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)) value = `#${value}`;
  return CSS.supports('color', value) ? value : null;
}
for (const name of ['background', 'card']) {
  const value = colour(name);
  if (value) document.documentElement.style.setProperty(`--${name}`, value);
}

// A ticker message sent from the app scrolls across once, below the characters.
// It's off for single-character overlays unless ?ticker=on, and off with ?ticker=off.
const tickerOption = params.get('ticker');
const tickerEnabled = tickerOption === 'on' || (tickerOption !== 'off' && !params.get('character'));
const TICKER_PX_PER_SECOND = 110;
const TICKER_PASSES = 2; // the message scrolls across this many times

// A long rest shows "Long rest: inspiration reset" for a few seconds, below the characters.
// Like the ticker, it's off for single-character overlays unless ?rest=on, and off with ?rest=off.
const restOption = params.get('rest');
const restEnabled = restOption === 'on' || (restOption !== 'off' && !params.get('character'));
const REST_MS = 6000;

// After "#" so the passcode is not part of the page address sent to the server.
const passcode = new URLSearchParams(location.hash.slice(1)).get('passcode') || '';

// ?character=name shows just one character.
const wanted = (params.get('character') || '').trim().toLowerCase();

// The full name wins. Otherwise part of a name works if only one character has it.
function pick(characters) {
  if (!wanted) return characters;
  const exact = characters.filter((c) => c.name.toLowerCase() === wanted);
  if (exact.length) return exact.slice(0, 1);
  const partial = characters.filter((c) => c.name.toLowerCase().includes(wanted));
  return partial.length === 1 ? partial : [];
}

const party = document.getElementById('party');
const message = document.getElementById('message');
let shown = null;
let lastTicker = null; // id of the newest message seen. null until the first load.
let tickerAnimation = null;

function stopTicker() {
  tickerAnimation?.cancel();
  tickerAnimation = null;
  document.getElementById('ticker').hidden = true;
}

// The first load only records what is already there, so opening the overlay
// doesn't replay an old message. After that, each new id plays once.
function playTicker(ticker) {
  const id = ticker?.id ?? 0;
  const isNew = lastTicker !== null && id !== lastTicker;
  lastTicker = id;
  if (!tickerEnabled || !isNew) return;
  stopTicker();
  if (!ticker) return; // cleared
  const box = document.getElementById('ticker');
  const text = document.getElementById('tickerText');
  text.textContent = ticker.text;
  box.hidden = false;
  const from = box.clientWidth;
  const to = -text.offsetWidth;
  tickerAnimation = text.animate(
    [{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }],
    { duration: ((from - to) / TICKER_PX_PER_SECOND) * 1000, easing: 'linear', iterations: TICKER_PASSES });
  tickerAnimation.finished.then(stopTicker, () => {}); // a cancelled message rejects
}

// Same rule as the ticker: opening the overlay only records the current id, and each
// new one plays once. Older saved states have no "rest" at all, which counts as 0.
let lastRest = null;
let restAnimation = null;

function stopRest() {
  restAnimation?.cancel();
  restAnimation = null;
  document.getElementById('rest').hidden = true;
}

function playRest(rest) {
  const id = rest?.id ?? 0;
  const isNew = lastRest !== null && id !== lastRest;
  lastRest = id;
  if (!restEnabled || !isNew) return;
  stopRest();
  const box = document.getElementById('rest');
  box.hidden = false;
  restAnimation = box.animate(
    [{ opacity: 0 }, { opacity: 1, offset: 0.05 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }],
    { duration: REST_MS });
  restAnimation.finished.then(stopRest, () => {}); // a cancelled one rejects
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function avatar(c) {
  const initial = () => el('span', { className: 'avatar', textContent: [...c.name][0].toUpperCase() });
  if (!c.imageUrl) return initial();
  const img = el('img', { className: 'avatar', alt: '', referrerPolicy: 'no-referrer' });
  img.onerror = () => img.replaceWith(initial());
  img.src = c.imageUrl;
  return img;
}

function render(characters) {
  const picked = pick(characters);
  const missing = Boolean(wanted) && picked.length === 0;
  message.textContent = missing ? `No single character matches "${params.get('character')}".` : '';
  message.hidden = !missing;
  party.replaceChildren(...picked
    .filter((c) => c.inspired || !onlyInspired)
    .map((c) => el('li', { className: c.inspired ? 'inspired' : '' },
      avatar(c),
      el('span', { className: 'name', textContent: c.name }),
      el('span', { className: 'note', textContent: c.inspired ? '♪' : '', ariaLabel: c.inspired ? 'Inspired' : '' }))));
}

async function refresh() {
  try {
    const res = await fetch('/api/state', {
      headers: { 'X-Passcode': encodeURIComponent(passcode) },
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 401) {
      party.replaceChildren();
      shown = null;
      message.textContent = 'Add #passcode=YOUR_PASSCODE to the end of the overlay URL.';
      message.hidden = false;
      return;
    }
    if (!res.ok) throw new Error(`Error ${res.status}`);
    const state = await res.json();
    playTicker(state.ticker);
    playRest(state.rest);
    if (state.version !== shown) {
      shown = state.version;
      render(state.characters);
    }
  } catch {
    // Keep the last list on stream. Only show a problem if nothing has loaded yet.
    if (shown === null) {
      message.textContent = 'Connecting to the tracker…';
      message.hidden = false;
    }
  } finally {
    setTimeout(refresh, POLL_MS);
  }
}

// After an update is deployed, an overlay left open in OBS would keep running its old
// code. So once a minute, compare its files with what they were at load and reload
// if they differ. A failed check changes nothing, and a message in progress finishes first.
const UPDATE_CHECK_MS = 60000;
const OVERLAY_FILES = ['/embed', '/embed.js', '/embed.css'];
let loadedFiles = null;

async function overlayFiles() {
  const parts = await Promise.all(OVERLAY_FILES.map(async (file) => {
    const res = await fetch(file, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`Error ${res.status}`);
    return res.text();
  }));
  return parts.join('\0');
}

async function checkForUpdate() {
  try {
    const current = await overlayFiles();
    if (loadedFiles === null) loadedFiles = current;
    else if (current !== loadedFiles && !tickerAnimation && !restAnimation) location.reload();
  } catch {}
}

window.addEventListener('hashchange', () => location.reload());
checkForUpdate();
setInterval(checkForUpdate, UPDATE_CHECK_MS);
refresh();
