// ===== סאונד ומוזיקה — הכל מסונתז ב-WebAudio, בלי קבצים חיצוניים =====
import { settings, onSettingsChange } from './settings.js';

let ctx = null;
let musicGain = null, sfxGain = null;
let musicOn = true;
let paused = false;

// עוצמות הבסיס שנשמעו טוב במקור; ההגדרה של המשתמש היא מכפיל עליהן
const MUSIC_BASE = 0.32, SFX_BASE = 0.72;
const musicVol = () => (musicOn ? MUSIC_BASE * settings.music : 0);
const sfxVol = () => SFX_BASE * settings.sfx;

export function initAudio() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  sfxGain = ctx.createGain(); sfxGain.gain.value = sfxVol(); sfxGain.connect(ctx.destination);
  musicGain = ctx.createGain(); musicGain.gain.value = musicVol(); musicGain.connect(ctx.destination);
  startMusic();
}

onSettingsChange((key) => {
  if (!ctx) return;
  if (key === 'music') musicGain.gain.setTargetAtTime(musicVol(), ctx.currentTime, 0.05);
  if (key === 'sfx') sfxGain.gain.setTargetAtTime(sfxVol(), ctx.currentTime, 0.05);
});

// ---------- עוצמת המוזיקה לפי קומבו ----------
// ככל שהקומבו עולה, הלופ נהיה חזק ועשיר יותר — מרגישים את הרצף באוזניים.
let intensity = 0;
export function setMusicIntensity(k) {
  intensity = Math.max(0, Math.min(1, k));
  if (ctx && musicGain) {
    musicGain.gain.setTargetAtTime(musicVol() * (1 + intensity * 0.55), ctx.currentTime, 0.25);
  }
}

export function toggleMusic() {
  musicOn = !musicOn;
  if (musicGain) musicGain.gain.linearRampToValueAtTime(musicVol(), ctx.currentTime + 0.3);
  return musicOn;
}

// ---------- השהיה: נקראת כשעוברים לחלון אחר או פותחים תפריט השהיה ----------
// חשוב לעצור גם את מתזמן המוזיקה: setTimeout מואט ל-1 שנייה בטאב מוסתר,
// וכל התיבות שהצטברו היו מנוגנות בבת אחת בחזרה (רעש צורם).
export function pauseAudio() {
  if (!ctx || paused) return;
  paused = true;
  stopMusicScheduler();
  if (ctx.state === 'running') ctx.suspend();
}

export function resumeAudio() {
  if (!ctx || !paused) return;
  paused = false;
  if (ctx.state === 'suspended') ctx.resume();
  startMusic();
}

// ---------- אפקטים ----------
function tone(freq, dur, type = 'sine', vol = 1, when = 0, slideTo = null) {
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(sfxGain);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.3, when = 0, filterFreq = 3000) {
  const t = ctx.currentTime + when;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(sfxGain);
  src.start(t);
}

export const sfx = {
  rep()      { if (!ctx) return; tone(440, 0.09, 'triangle', 0.5); tone(880, 0.07, 'sine', 0.3, 0.02); noise(0.06, 0.15); },
  perfect()  { if (!ctx) return; tone(660, 0.1, 'sine', 0.5); tone(990, 0.12, 'sine', 0.4, 0.05); tone(1320, 0.16, 'sine', 0.35, 0.1); },
  miss()     { if (!ctx) return; tone(160, 0.2, 'sawtooth', 0.3, 0, 90); noise(0.12, 0.2, 0, 800); },
  coin(n=1)  { if (!ctx) return; for (let i = 0; i < Math.min(n,3); i++) { tone(1200 + i*200, 0.08, 'square', 0.16, i*0.06); tone(1800 + i*200, 0.1, 'sine', 0.14, i*0.06+0.02); } },
  buy()      { if (!ctx) return; tone(520, 0.1, 'sine', 0.4); tone(780, 0.14, 'sine', 0.35, 0.08); tone(1040, 0.2, 'sine', 0.3, 0.16); },
  denied()   { if (!ctx) return; tone(220, 0.15, 'square', 0.2); tone(185, 0.22, 'square', 0.2, 0.12); },
  levelup()  { if (!ctx) return; [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.4, i * 0.09)); noise(0.3, 0.1, 0.3, 6000); },
  mission()  { if (!ctx) return; [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.25, 'sine', 0.4, i * 0.1)); },
  house()    { if (!ctx) return; [392, 523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.35, 'triangle', 0.4, i * 0.12)); },
  step()     { if (!ctx) return; noise(0.05, 0.045, 0, 500); },
  ui()       { if (!ctx) return; tone(700, 0.05, 'sine', 0.2); },
  // ---------- צלילים ייעודיים למיני-משחקים ----------
  tick()     { if (!ctx) return; tone(920, 0.04, 'square', 0.13); },
  metronome(strong) { if (!ctx) return; tone(strong ? 1500 : 1000, strong ? 0.05 : 0.035, 'square', strong ? 0.2 : 0.11); },
  breath()   { if (!ctx) return; noise(0.28, 0.16, 0, 1400); tone(300, 0.2, 'sine', 0.16, 0, 480); },
  medal(tier){ if (!ctx) return; const sets = [[523,659],[523,659,784],[523,659,784,1046],[523,659,784,1046,1318]];
               (sets[Math.max(0, Math.min(3, tier))] || sets[0]).forEach((f, i) => tone(f, 0.3, 'triangle', 0.34, i * 0.08)); },
};

// ---------- מוזיקת רקע — לופ צ'יל שנבנה מאקורדים ----------
// לופ של 8 תיבות ב-88bpm: פדים + בס + היי-האט עדין
const CHORDS = [
  [130.81, 196.00, 261.63, 329.63], // C - Cmaj
  [110.00, 164.81, 220.00, 261.63], // Am
  [87.31, 174.61, 220.00, 293.66],  // F
  [98.00, 196.00, 246.94, 293.66],  // G
];

let musicTimer = null;
function stopMusicScheduler() {
  if (musicTimer) { clearTimeout(musicTimer); musicTimer = null; }
}

function startMusic() {
  stopMusicScheduler();
  const BEAT = 60 / 88;
  const BAR = BEAT * 4;
  let bar = 0;

  function scheduleBar() {
    if (!ctx || paused) return;
    const chord = CHORDS[bar % 4];
    const t0 = ctx.currentTime + 0.05;

    // פד — כל תו של האקורד בגל משולש רך
    chord.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = i === 0 ? 'sine' : 'triangle';
      o.frequency.value = f * (i === 0 ? 1 : 2);
      const vol = i === 0 ? 0.5 : 0.16;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.4);
      g.gain.linearRampToValueAtTime(vol * 0.7, t0 + BAR - 0.4);
      g.gain.linearRampToValueAtTime(0, t0 + BAR + 0.1);
      o.connect(g); g.connect(musicGain);
      o.start(t0); o.stop(t0 + BAR + 0.2);
    });

    // בס קצר על פעמות 1 ו-3
    [0, 2].forEach(b => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = chord[0];
      const t = t0 + b * BEAT;
      g.gain.setValueAtTime(0.4, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + BEAT * 0.9);
      o.connect(g); g.connect(musicGain);
      o.start(t); o.stop(t + BEAT);
    });

    // שכבת ליווי גבוהה — נכנסת רק בקומבו גבוה
    if (intensity > 0.35) {
      chord.forEach((f, i) => {
        if (i === 0) return;
        const o = ctx.createOscillator(), gg = ctx.createGain();
        o.type = 'triangle'; o.frequency.value = f * 4;
        const t = t0 + i * BEAT * 0.5;
        gg.gain.setValueAtTime(0.055 * intensity, t);
        gg.gain.exponentialRampToValueAtTime(0.001, t + BEAT * 0.8);
        o.connect(gg); gg.connect(musicGain);
        o.start(t); o.stop(t + BEAT);
      });
    }

    // "היי-האט" — רעש קצרצר על כל חצי פעמה
    for (let i = 0; i < 8; i++) {
      const t = t0 + i * BEAT * 0.5;
      const len = Math.floor(ctx.sampleRate * 0.03);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let j = 0; j < len; j++) d[j] = (Math.random() * 2 - 1) * (1 - j / len);
      const src = ctx.createBufferSource(); src.buffer = buf;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 8000;
      const g = ctx.createGain(); g.gain.value = i % 2 === 0 ? 0.10 : 0.05;
      src.connect(f); f.connect(g); g.connect(musicGain);
      src.start(t);
    }

    bar++;
    musicTimer = setTimeout(scheduleBar, BAR * 1000 - 60);
  }
  scheduleBar();
}
