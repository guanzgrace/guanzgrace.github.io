// Stable matching by deferred acceptance (Gale and Shapley, 1962).
// Letters ask numbers, in order of preference. Each number keeps the best offer so far.

const letterPrefs = { A: ['3', '2', '1'], B: ['3', '1', '2'], C: ['2', '3', '1'] };
const numberPrefs = { 1: ['C', 'A', 'B'], 2: ['A', 'C', 'B'], 3: ['B', 'A', 'C'] };
const STEP_MS = 1500;

// Runs the algorithm and records what happens at each offer.
function findStableMatching() {
  const matches = {}; // number -> letter
  const refusals = []; // [letter, number]
  const waiting = Object.keys(letterPrefs);
  const steps = [];

  while (waiting.length > 0) {
    const letter = waiting.shift();
    const isRefused = (number) => refusals.some(([l, n]) => l === letter && n === number);
    const number = letterPrefs[letter].find((n) => !isRefused(n));
    const current = matches[number];
    const ranking = numberPrefs[number];
    let caption;

    if (!current) {
      matches[number] = letter;
      caption = `${letter} asks ${number}, who is free and says yes for now.`;
    } else if (ranking.indexOf(letter) < ranking.indexOf(current)) {
      matches[number] = letter;
      refusals.push([current, number]);
      waiting.push(current);
      caption = `${letter} asks ${number}, who prefers ${letter} to ${current} and switches.`;
    } else {
      refusals.push([letter, number]);
      waiting.push(letter);
      caption = `${letter} asks ${number}, who prefers ${current} and says no.`;
    }
    steps.push({ asking: [letter, number], matches: { ...matches }, refusals: [...refusals], caption });
  }

  const last = steps.at(-1);
  steps.push({ ...last, asking: null, caption: 'Stable: no two would both rather have each other.' });
  return steps;
}

// Drawing: letters on the left, numbers on the right, each with its ranked list.

const rowY = (index) => 32 + index * 38;
const letterY = (letter) => rowY(Object.keys(letterPrefs).indexOf(letter));
const numberY = (number) => rowY(Object.keys(numberPrefs).indexOf(number));

function drawLine(letter, number, className) {
  const from = letterY(letter);
  const to = numberY(number);
  return `<path class="${className}" d="M102 ${from}C150 ${from} 150 ${to} 198 ${to}"/>`;
}

function drawPerson(name, x, y, isMatched) {
  return `<g class="person ${isMatched ? 'matched' : ''}">
    <circle cx="${x}" cy="${y}" r="12"/><text x="${x}" y="${y}">${name}</text></g>`;
}

function drawChoice(name, x, y, state) {
  const strike = state === 'refused' ? `<path d="M${x - 6} ${y + 5}L${x + 6} ${y - 5}"/>` : '';
  return `<g class="choice ${state}">
    <rect x="${x - 7.5}" y="${y - 10}" width="15" height="20" rx="5"/><text x="${x}" y="${y}">${name}</text>${strike}</g>`;
}

// Draws a ranked list such as 3 > 2 > 1.
function drawRanking(choices, x, y, stateOf) {
  const gap = 24;
  return choices.map((name, i) => {
    const sign = i > 0 ? `<text class="sign" x="${x + (i - 0.5) * gap}" y="${y}">&gt;</text>` : '';
    return sign + drawChoice(name, x + i * gap, y, stateOf(name));
  }).join('');
}

function drawStep(svg, { asking, matches, refusals }) {
  const stateOf = (letter, number) => {
    if (matches[number] === letter) return 'chosen';
    return refusals.some(([l, n]) => l === letter && n === number) ? 'refused' : '';
  };
  const parts = ['<text class="label" x="34" y="8">Preferences</text><text class="label" x="266" y="8">Preferences</text>'];

  for (const [number, letter] of Object.entries(matches)) parts.push(drawLine(letter, number, 'match'));
  if (asking && matches[asking[1]] !== asking[0]) parts.push(drawLine(...asking, 'refusal'));

  for (const [letter, choices] of Object.entries(letterPrefs)) {
    const y = letterY(letter);
    parts.push(drawRanking(choices, 10, y, (number) => stateOf(letter, number)));
    parts.push(drawPerson(letter, 90, y, Object.values(matches).includes(letter)));
  }
  for (const [number, choices] of Object.entries(numberPrefs)) {
    const y = numberY(number);
    parts.push(drawPerson(number, 210, y, number in matches));
    parts.push(drawRanking(choices, 242, y, (letter) => stateOf(letter, number)));
  }
  svg.innerHTML = parts.join('');
}

// Plays every step inside `popup`, then rests on the finished matching. Returns a function that stops it.
function playMatching(popup) {
  const svg = popup.querySelector('svg');
  const caption = popup.querySelector('p');
  const steps = findStableMatching();
  let timer;

  function show(index) {
    drawStep(svg, steps[index]);
    caption.textContent = steps[index].caption;
    if (index + 1 < steps.length) timer = setTimeout(show, STEP_MS, index + 1);
  }

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  show(reduceMotion ? steps.length - 1 : 0);
  return () => clearTimeout(timer);
}

// Pop-up: opens when someone points at, focuses or taps the "Matching" label.

const label = document.getElementById('matching-label');
const popup = document.getElementById('matching-popup');
let stopPlaying;

// Sits to the left of the page's box if there is room, otherwise above or below the label.
function placePopup() {
  const labelBox = label.getBoundingClientRect();
  const pageBox = document.querySelector('main').getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = popup;
  const beside = pageBox.left - width - 12;
  const above = labelBox.top - height - 10;
  let left;
  let top;

  if (beside >= 8) {
    left = beside;
    top = Math.max(8, labelBox.top + labelBox.height / 2 - height / 2);
  } else {
    const centered = labelBox.left + labelBox.width / 2 - width / 2;
    const furthestRight = document.documentElement.clientWidth - width - 8;
    left = Math.max(8, Math.min(furthestRight, centered));
    top = above > 4 ? above : labelBox.bottom + 10;
  }
  popup.style.left = `${left + scrollX}px`;
  popup.style.top = `${top + scrollY}px`;
}

function openPopup() {
  if (!popup.hidden) return;
  popup.hidden = false;
  placePopup();
  stopPlaying = playMatching(popup);
}

function closePopup() {
  if (popup.hidden) return;
  popup.hidden = true;
  stopPlaying();
}

for (const event of ['pointerenter', 'focus', 'click']) label.addEventListener(event, openPopup);
label.addEventListener('blur', closePopup);
label.addEventListener('pointerleave', (event) => {
  if (event.pointerType === 'mouse') closePopup();
});
document.addEventListener('pointerdown', (event) => {
  if (event.target !== label) closePopup();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closePopup();
});
