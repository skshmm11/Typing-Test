/* ---------- word bank ---------- */
const WORDS = [
  "time","people","year","way","day","thing","man","world","life","hand",
  "part","child","eye","woman","place","work","week","case","point","government",
  "company","number","group","problem","fact","money","story","month","book","water",
  "room","area","idea","system","word","business","side","kind","head","house",
  "service","friend","father","power","hour","game","line","end","member","law",
  "car","city","name","team","minute","light","table","student","country","music",
  "study","issue","body","level","office","door","health","art","war","history",
  "party","result","change","morning","reason","research","girl","guy","moment","air",
  "teacher","force","education","foot","boy","age","policy","process","music","market"
];

function buildTrackText(targetLength = 260){
  let text = "";
  while(text.length < targetLength){
    const w = WORDS[Math.floor(Math.random() * WORDS.length)];
    text += (text.length ? " " : "") + w;
  }
  return text;
}

/* ---------- state ---------- */
const state = {
  duration: 30,
  timeLeft: 30,
  targetText: "",
  typedChars: [],      // array of null | true | false per char index
  currentIndex: 0,
  correctCount: 0,
  incorrectCount: 0,
  started: false,
  finished: false,
  timerId: null,
};

/* ---------- dom refs ---------- */
const trackEl = document.getElementById('textTrack');
const hiddenInput = document.getElementById('hiddenInput');
const trackHint = document.getElementById('trackHint');
const trackWrap = document.querySelector('.track-wrap');
const timeLeftEl = document.getElementById('timeLeft');
const wpmValueEl = document.getElementById('wpmValue');
const accuracyValueEl = document.getElementById('accuracyValue');
const errorValueEl = document.getElementById('errorValue');
const gaugeFill = document.getElementById('gaugeFill');
const gaugeNeedle = document.getElementById('gaugeNeedle');
const restartBtn = document.getElementById('restartBtn');
const tryAgainBtn = document.getElementById('tryAgainBtn');
const resultsOverlay = document.getElementById('resultsOverlay');
const resWpm = document.getElementById('resWpm');
const resAcc = document.getElementById('resAcc');
const resChars = document.getElementById('resChars');
const resErr = document.getElementById('resErr');
const durationPicker = document.getElementById('durationPicker');

const GAUGE_MAX_WPM = 150;      // scale ceiling for the needle/arc
const GAUGE_ARC_LENGTH = 314;   // matches stroke-dasharray in CSS

/* ---------- render target text ---------- */
function renderTrack(){
  trackEl.innerHTML = state.targetText
    .split("")
    .map((ch, i) => `<span class="char" data-i="${i}">${ch === " " ? "&nbsp;" : ch}</span>`)
    .join("");
  updateCurrentHighlight();
}

function updateCurrentHighlight(){
  const spans = trackEl.querySelectorAll('.char');
  spans.forEach(s => s.classList.remove('current'));
  if(state.currentIndex < spans.length){
    spans[state.currentIndex].classList.add('current');
    // keep the active char roughly in view
    spans[state.currentIndex].scrollIntoView({block:'nearest', inline:'nearest'});
  }
}

/* ---------- gauge update ---------- */
function updateGauge(wpm){
  const clamped = Math.max(0, Math.min(wpm, GAUGE_MAX_WPM));
  const ratio = clamped / GAUGE_MAX_WPM;
  const offset = GAUGE_ARC_LENGTH * (1 - ratio);
  gaugeFill.style.strokeDashoffset = offset;

  // needle sweeps from -90deg (left) to +90deg (right)
  const angle = -90 + ratio * 180;
  gaugeNeedle.style.transform = `rotate(${angle}deg)`;

  // colour shifts as speed climbs
  let color = '#FFC53D';
  if(ratio > 0.66) color = '#43C6AC';
  else if(ratio < 0.25) color = '#FF8A5C';
  gaugeFill.style.stroke = color;

  wpmValueEl.textContent = Math.round(clamped);
}

/* ---------- stats calc ---------- */
function computeWpm(){
  const elapsedMinutes = (state.duration - state.timeLeft) / 60;
  if(elapsedMinutes <= 0) return 0;
  return (state.correctCount / 5) / elapsedMinutes;
}

function computeAccuracy(){
  const total = state.correctCount + state.incorrectCount;
  if(total === 0) return 100;
  return Math.round((state.correctCount / total) * 100);
}

function refreshStats(){
  const wpm = computeWpm();
  updateGauge(wpm);
  accuracyValueEl.innerHTML = `${computeAccuracy()}<span>%</span>`;
  errorValueEl.textContent = state.incorrectCount;
  timeLeftEl.textContent = state.timeLeft;
}

/* ---------- timer (setInterval) ---------- */
function startTimer(){
  state.timerId = setInterval(() => {
    state.timeLeft -= 1;
    refreshStats();
    if(state.timeLeft <= 0){
      finishRun();
    }
  }, 1000);
}

function stopTimer(){
  if(state.timerId){
    clearInterval(state.timerId);
    state.timerId = null;
  }
}

/* ---------- run lifecycle ---------- */
function newRun(){
  stopTimer();
  state.timeLeft = state.duration;
  state.targetText = buildTrackText();
  state.typedChars = new Array(state.targetText.length).fill(null);
  state.currentIndex = 0;
  state.correctCount = 0;
  state.incorrectCount = 0;
  state.started = false;
  state.finished = false;

  hiddenInput.value = "";
  resultsOverlay.classList.add('hidden');
  trackHint.classList.remove('hidden');
  trackHint.textContent = "Click here and start typing to begin";

  renderTrack();
  refreshStats();
}

function finishRun(){
  stopTimer();
  state.finished = true;
  const wpm = computeWpm();
  const acc = computeAccuracy();
  const totalTyped = state.correctCount + state.incorrectCount;

  resWpm.textContent = Math.round(wpm);
  resAcc.innerHTML = `${acc}<span>%</span>`;
  resChars.textContent = totalTyped;
  resErr.textContent = state.incorrectCount;

  resultsOverlay.classList.remove('hidden');
}

/* ---------- keyboard event handling ---------- */
hiddenInput.addEventListener('keydown', (e) => {
  if(state.finished) return;

  // ignore modifier / navigation keys we don't handle
  if(e.key === 'Tab') return;

  if(e.key === 'Backspace'){
    e.preventDefault();
    if(state.currentIndex > 0){
      state.currentIndex -= 1;
      const prevResult = state.typedChars[state.currentIndex];
      if(prevResult === true) state.correctCount -= 1;
      if(prevResult === false) state.incorrectCount -= 1;
      state.typedChars[state.currentIndex] = null;

      const span = trackEl.querySelector(`.char[data-i="${state.currentIndex}"]`);
      span.classList.remove('correct', 'incorrect');
      updateCurrentHighlight();
      refreshStats();
    }
    return;
  }

  // only handle single printable characters here
  if(e.key.length !== 1) return;

  e.preventDefault();

  if(!state.started){
    state.started = true;
    startTimer();
    trackHint.classList.add('hidden');
  }

  if(state.currentIndex >= state.targetText.length) return;

  const expected = state.targetText[state.currentIndex];
  const isCorrect = e.key === expected;

  state.typedChars[state.currentIndex] = isCorrect;
  if(isCorrect) state.correctCount += 1;
  else state.incorrectCount += 1;

  const span = trackEl.querySelector(`.char[data-i="${state.currentIndex}"]`);
  span.classList.add(isCorrect ? 'correct' : 'incorrect');

  state.currentIndex += 1;
  updateCurrentHighlight();
  refreshStats();

  // finished text before time ran out
  if(state.currentIndex >= state.targetText.length){
    finishRun();
  }
});

/* click anywhere on the track to focus the hidden input */
trackWrap.addEventListener('click', () => hiddenInput.focus());
window.addEventListener('load', () => hiddenInput.focus());

/* ---------- controls ---------- */
restartBtn.addEventListener('click', () => {
  newRun();
  hiddenInput.focus();
});
tryAgainBtn.addEventListener('click', () => {
  newRun();
  hiddenInput.focus();
});

durationPicker.addEventListener('click', (e) => {
  const btn = e.target.closest('.dur-btn');
  if(!btn) return;
  durationPicker.querySelectorAll('.dur-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  state.duration = parseInt(btn.dataset.secs, 10);
  newRun();
});

/* ---------- init ---------- */
newRun();