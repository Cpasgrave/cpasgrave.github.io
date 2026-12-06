// MIDI 60 = do central. Cordes de guitare de la plus grave à la plus aiguë.
const TUNING = [40, 45, 50, 55, 59, 64];
const WHITE = [0, 2, 4, 5, 7, 9, 11];
const NOTE_NAMES = ['Do', 'Ré♭', 'Ré', 'Mi♭', 'Mi', 'Fa', 'Sol♭', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];
const LETTERS = {C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si'};
const cache = new Map();
const pc = n => ((n % 12) + 12) % 12;

function esc(value) {
  return String(value).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
}

function nameOf(chord, midi) {
  const pitch = pc(midi);
  const index = chord.intervals.findIndex(interval => pc(chord.root + interval) === pitch);
  const spelling = index >= 0 ? chord.notes?.[index] : pitch === chord.bass ? chord.bassName : null;
  return spelling ? spelling.replace(/^[A-G]/, c => LETTERS[c]).replace(/#/g, '♯').replace(/b/g, '♭') : NOTE_NAMES[pitch];
}

function inversion(chord, bass) {
  const index = chord.intervals.findIndex(interval => pc(chord.root + interval) === bass);
  if (index === 0) return 'État fondamental';
  if (index < 0 || index > 3) return 'Basse ' + nameOf(chord, bass);
  return (index === 1 ? '1er' : index + 'e') + ' renversement';
}

const bassRegister = pitch => 48 + pc(pitch);

function above(pitches, minimum) {
  return pitches.map(pitch => {
    const note = minimum + pc(pitch - minimum);
    minimum = note + 1;
    return note;
  });
}

function splitHands(chord, bass, upper, rotation) {
  const left = [bass];
  const right = [...upper];
  // La tierce et la septième rentrent dans la main gauche si la main
  // droite doit accueillir les tensions. Chaque main reste dans l’octave.
  const supports = [3, 7, 5].map(degree => chord.degrees?.indexOf(degree) ?? -1)
    .filter(i => i >= 0).map(i => pc(chord.root + chord.intervals[i]));
  const seventh = chord.degrees?.indexOf(7) ?? -1;
  if (seventh >= 0 && chord.intervals.some(i => i >= 12)) {
    const guide = pc(chord.root + chord.intervals[seventh]);
    if (guide !== pc(bass) && right.includes(guide)) {
      left.push(bass + pc(guide - bass));
      right.splice(right.indexOf(guide), 1);
    }
  }
  for (const pitch of [...new Set([...supports, ...upper])]) {
    if (right.length <= 4) break;
    if (pitch === pc(bass) || !right.includes(pitch)) continue;
    left.push(bass + pc(pitch - bass));
    right.splice(right.indexOf(pitch), 1);
  }
  left.sort((a, b) => a - b);
  if (!right.length) return left;
  const minimum = Math.max(55, left.at(-1) + 2);
  const start = minimum + pc(right[rotation % right.length] - minimum);
  return left.concat(right.map(p => start + pc(p - start)).sort((a, b) => a - b));
}

function makePianoVoicings(chord) {
  const tones = [...new Set(chord.intervals.map(i => pc(chord.root + i)))];
  const describe = notes => notes.map(n => nameOf(chord, n)).join(' · ');
  if (chord.bass != null) {
    const bass = bassRegister(chord.bass) - (chord.bass > 5 ? 12 : 0);
    return tones.slice(0, 3).map((_, i) => {
      const notes = splitHands(chord, bass, tones, i);
      const bassLabel = chord.bassName?.replace(/^[A-G]/, c => LETTERS[c]) ?? nameOf(chord, bass);
      return {notes, label: 'Basse ' + bassLabel + ' · position ' + (i + 1), description: describe(notes)};
    });
  }
  // Les accords étendus gardent leurs tensions dans le registre supérieur.
  return tones.slice(0, 4).map((bass, i) => {
    const low = bassRegister(bass);
    const upper = tones.slice(i + 1).concat(tones.slice(0, i));
    const notes = chord.intervals.some(interval => interval >= 12)
      ? splitHands(chord, low, upper, 0) : [low, ...above(upper, low + 1)];
    return {notes, label: inversion(chord, bass), description: describe(notes)};
  });
}

// Doigtés ouverts usuels, quand ils correspondent exactement à l’accord.
const standardShapes = {
  '0': 'x32010', '2': 'xx0232', '4': '022100', '5': '133211', '7': '320003', '9': 'x02220',
  '2m': 'xx0231', '4m': '022000', '9m': 'x02210', '11m': 'x24432',
  '07': 'x32310', '27': 'xx0212', '47': '020100', '77': '320001', '97': 'x02020',
  '2m7': 'xx0211', '4m7': '020000', '9m7': 'x02010',
  '0maj7': 'x32000', '2maj7': 'xx0222', '4maj7': '021100', '5maj7': 'xx3210',
  '7maj7': '320002', '9maj7': 'x02120',
};

// Un barré peut traverser des cordes frettées plus haut. Une corde à vide
// ou étouffée coupe le barré. On limite la main à quatre doigts et un barré.
function fingering(frets, lowest) {
  let segment = [], barre = [];
  for (let string = 0; string <= 6; string++) {
    if (string === 6 || frets[string] < lowest) {
      if (segment.length > barre.length) barre = segment;
      segment = [];
    } else if (frets[string] === lowest) {
      segment.push(string);
    }
  }
  const held = frets.map((fret, index) => ({fret, index})).filter(x => x.fret > 0).sort((a, b) => a.fret - b.fret);
  const hasBarre = barre.length >= 2;
  const count = held.length - (hasBarre ? barre.length - 1 : 0);
  if (count > 4) return null;
  const fingers = [0, 0, 0, 0, 0, 0];
  let finger = hasBarre ? 2 : 1;
  for (const {index} of held) fingers[index] = hasBarre && barre.includes(index) ? 1 : finger++;
  return {fingers, count, barre: hasBarre ? [barre[0], barre.at(-1), lowest] : null};
}

function guitarCandidates(chord, allowRootOmission = false) {
  const pitches = chord.intervals.map(i => pc(chord.root + i));
  const seventhIndex = chord.degrees?.indexOf(7) ?? -1;
  const tensions = pitches.filter((_, i) => chord.intervals[i] >= 12);
  const chordMask = pitches.reduce((mask, p) => mask | (1 << p), 0);
  const optional = new Set();
  if (allowRootOmission) optional.add(chord.root);
  for (const interval of chord.intervals) {
    const lowerExtension = (interval === 14 || interval === 17) && chord.intervals.some(i => i > interval);
    if ((interval === 7 && pitches.length >= 4) || lowerExtension) optional.add(pc(chord.root + interval));
  }
  const required = pitches.filter(p => !optional.has(p)).reduce((mask, p) => mask | (1 << p), 0);
  const allowed = chordMask | (chord.bass == null ? 0 : 1 << chord.bass);
  const candidates = new Map();
  const standard = standardShapes[chord.root + chord.quality];
  const frets = Array(6).fill(-1);
  const notes = [];
  for (let start = 1; start <= 13; start++) {
    const options = TUNING.map(open => {
      const result = [];
      for (let fret = start === 1 ? 0 : start; fret < start + 4; fret++) {
        const note = open + fret;
        if (allowed & (1 << pc(note))) result.push({fret, note});
      }
      return result;
    });
    const available = Array(7).fill(0);
    for (let s = 5; s >= 0; s--) {
      available[s] = options[s].reduce((mask, x) => mask | (1 << pc(x.note)), available[s + 1]);
    }
    function search(s, mask) {
      if (((mask | available[s]) & required) !== required) return;
      if (s < 6) {
        frets[s] = -1;
        search(s + 1, mask);
        for (const {fret, note} of options[s]) {
          if (notes.length && (note <= notes.at(-1) || !(chordMask & (1 << pc(note))))) continue;
          if (!notes.length && chord.bass != null && pc(note) !== chord.bass) continue;
          frets[s] = fret;
          notes.push(note);
          search(s + 1, mask | (1 << pc(note)));
          notes.pop();
        }
        return;
      }
      if (notes.length < Math.min(3, pitches.length) || (mask & required) !== required) return;
      const pressed = frets.filter(f => f > 0);
      const low = pressed.length ? Math.min(...pressed) : 1;
      const high = pressed.length ? Math.max(...pressed) : 1;
      // Une forme entièrement au-dessus du sillet a déjà été essayée dans
      // la fenêtre correspondant à sa première case.
      if (start > 1 && low !== start) return;
      const hand = fingering(frets, low);
      if (!hand) return;
      const shape = frets.join(',');
      if (candidates.has(shape)) return;
      const omitted = pitches.filter(p => !(mask & (1 << p)));
      const first = frets.findIndex(f => f >= 0);
      const last = frets.findLastIndex(f => f >= 0);
      const gaps = last - first + 1 - notes.length;
      const familiar = standard && frets.map(f => f === -1 ? 'x' : f).join('') === standard;
      const guide = seventhIndex >= 0 ? notes.find(n => pc(n) === pitches[seventhIndex]) : undefined;
      const lowTensions = guide === undefined ? 0 : tensions.filter(p =>
        (mask & (1 << p)) && !notes.some(n => pc(n) === p && n > guide)).length;
      const score = (familiar ? -35 : 0) + omitted.length * 22 + gaps * 10 + (high - low) * 1.8 + hand.count * 1.7
        + low * .9 + lowTensions * 12 + (hand.barre ? 2 : 0) + Math.abs(notes.length - Math.max(4, pitches.length)) * 1.6;
      const startFret = high <= 4 ? 1 : low;
      candidates.set(shape, {frets: [...frets], notes: [...notes], fingers: hand.fingers, barre: hand.barre, startFret, score, omitted});
    }
    search(0, 0);
  }
  return [...candidates.values()].sort((a, b) => a.score - b.score);
}

function makeGuitarVoicings(chord) {
  let sorted = guitarCandidates(chord);
  // Un accord très altéré sur basse imposée peut occuper plus de cordes
  // que la main ne peut en couvrir. Conserver alors la basse et les tensions
  // écrites et signaler explicitement la fondamentale absente du doigté.
  if (!sorted.length && chord.bass != null && chord.bass !== chord.root) {
    sorted = guitarCandidates(chord, true);
  }
  const chosen = [];
  function choose(candidate) {
    if (candidate && !chosen.includes(candidate)) chosen.push(candidate);
  }
  const bass = chord.bass ?? chord.root;
  const regular = sorted.filter(v => pc(v.notes[0]) === bass);
  choose(regular[0]);
  if (regular.length) choose(regular.find(v => Math.abs(v.startFret - regular[0].startFret) >= 3 && v.omitted.length <= regular[0].omitted.length));
  if (chord.bass == null) {
    for (const interval of chord.intervals.slice(1, 4)) choose(sorted.find(v => pc(v.notes[0]) === pc(chord.root + interval)));
  }
  for (const variant of regular) {
    if (chosen.length >= 4) break;
    choose(variant);
  }
  const counts = new Map();
  return chosen.map(v => {
    const prefix = inversion(chord, pc(v.notes[0])) + ' · case ' + v.startFret;
    const count = (counts.get(prefix) ?? 0) + 1;
    counts.set(prefix, count);
    const label = count === 1 ? prefix : prefix + ' · forme ' + count;
    const shape = v.frets.map(fret => fret < 0 ? '×' : fret).join(' ');
    const omitted = v.omitted.length ? ' · Notes omises : ' + v.omitted.map(p =>
      nameOf(chord, p) + (p === chord.root ? ' (fondamentale)' : '')).join(', ') : '';
    return {...v, label, description: shape + ' (grave → aigu)' + omitted};
  });
}

export function getVoicings(chord, instrument) {
  if (!chord || !Array.isArray(chord.intervals) || !chord.intervals.length) return [];
  const key = [instrument, chord.symbol, chord.root, chord.bass, chord.intervals].join('|');
  if (cache.has(key)) return cache.get(key);
  const result = instrument === 'guitar' ? makeGuitarVoicings(chord) : instrument === 'piano' ? makePianoVoicings(chord) : [];
  if (cache.size >= 180) cache.delete(cache.keys().next().value);
  cache.set(key, result);
  return result;
}

function pianoDiagram(chord, voicing) {
  const active = new Set(voicing.notes);
  let low = Math.min(...voicing.notes) - 2;
  let high = Math.max(...voicing.notes) + 2;
  while (!WHITE.includes(pc(low))) low--;
  while (!WHITE.includes(pc(high))) high++;
  // Conserver environ deux octaves de contexte pour les accords courts.
  while (high - low < 21) {
    do { low--; } while (!WHITE.includes(pc(low)));
    if (high - low < 21) do { high++; } while (!WHITE.includes(pc(high)));
  }
  const whites = [], blacks = [];
  const w = 28, h = 98;
  let offset = 0;
  for (let note = low; note <= high; note++) {
    const on = active.has(note), label = esc(nameOf(chord, note));
    if (WHITE.includes(pc(note))) {
      whites.push('<rect x="' + (offset + .5) + '" y="1" width="27" height="' + h + '" rx="3" fill="' + (on ? '#c6ec83' : '#fffefa') + '" stroke="#788379" stroke-width="1"/>'
        + (note === 60 ? '<text x="' + (offset + w / 2) + '" y="' + (on ? 74 : 88) + '" fill="#536557" font-size="9">C4</text>' : '')
        + (on ? '<text x="' + (offset + w / 2) + '" y="88" fill="#192d21" font-size="12">' + label + '</text>' : ''));
      offset += w;
    } else {
      blacks.push('<rect x="' + (offset - 8) + '" y="0" width="16" height="62" rx="2" fill="' + (on ? '#306847' : '#25332b') + '"/>'
        + (on ? '<circle cx="' + offset + '" cy="51" r="3" fill="#d9f6b2"/>' : ''));
    }
  }
  const alt = esc('Piano, ' + chord.symbol + ', ' + voicing.label + '. Du grave à l’aigu : ' + voicing.description);
  return '<svg xmlns="http://www.w3.org/2000/svg" class="piano-diagram" role="img" aria-label="' + alt + '" viewBox="-1 -1 ' + (offset + 2) + ' 102" style="display:block;width:100%;height:auto;max-height:150px" font-family="system-ui,sans-serif" text-anchor="middle" font-weight="650"><title>' + alt + '</title>' + whites.join('') + blacks.join('') + '</svg>';
}

function guitarDiagram(chord, v) {
  const left = 36, top = 29, step = 25, row = 24;
  const x = s => left + s * step;
  const y = fret => top + (fret - v.startFret + .5) * row;
  const parts = [];
  for (let s = 0; s < 6; s++) {
    parts.push('<line x1="' + x(s) + '" x2="' + x(s) + '" y1="' + top + '" y2="' + (top + row * 4) + '" stroke="#536658" stroke-width="' + (1.7 - s * .13) + '"/>');
    parts.push('<text x="' + x(s) + '" y="145" font-size="12" fill="#354a3c">' + ['Mi','La','Ré','Sol','Si','Mi'][s] + '</text>');
    if (v.frets[s] < 0) parts.push('<path d="M' + (x(s) - 3.4) + ' 11l6.8 6.8m0-6.8l-6.8 6.8" stroke="#616c61" stroke-width="1.7" stroke-linecap="round"/>');
    if (v.frets[s] === 0) parts.push('<circle cx="' + x(s) + '" cy="14" r="4.3" fill="none" stroke="#236448" stroke-width="1.8"/>');
  }
  for (let fret = 0; fret <= 4; fret++) {
    parts.push('<line x1="' + x(0) + '" x2="' + x(5) + '" y1="' + (top + fret * row) + '" y2="' + (top + fret * row) + '" stroke="#536658" stroke-width="' + (fret === 0 && v.startFret === 1 ? 4 : 1) + '"/>');
  }
  parts.push('<text x="16" y="' + (y(v.startFret) + 4) + '" font-size="12" fill="#354a3c">' + v.startFret + '</text>');
  if (v.barre) {
    const [a, b, f] = v.barre;
    parts.push('<line x1="' + x(a) + '" x2="' + x(b) + '" y1="' + y(f) + '" y2="' + y(f) + '" stroke="#236448" stroke-width="13" stroke-linecap="round"/>');
  }
  v.frets.forEach((fret, s) => {
    if (fret <= 0) return;
    parts.push('<circle cx="' + x(s) + '" cy="' + y(fret) + '" r="8" fill="#236448"/><text x="' + x(s) + '" y="' + (y(fret) + 3.8) + '" font-size="11" font-weight="700" fill="#fff">' + v.fingers[s] + '</text>');
  });
  const alt = esc('Guitare, ' + chord.symbol + ', ' + v.label + '. Cases de Mi grave à Mi aigu : ' + v.description + '. × indique une corde muette, 0 une corde à vide.');
  return '<svg xmlns="http://www.w3.org/2000/svg" class="guitar-diagram" role="img" aria-label="' + alt + '" viewBox="0 0 195 150" style="display:block;width:100%;height:auto;max-height:170px" font-family="system-ui,sans-serif" text-anchor="middle"><title>' + alt + '</title>' + parts.join('') + '</svg>';
}

export function renderDiagram(chord, instrument, voicing) {
  if (!chord || !voicing) return '';
  return instrument === 'guitar' ? guitarDiagram(chord, voicing) : pianoDiagram(chord, voicing);
}

let context;
let activeSound;
let playbackId = 0;

export function stopVoicing() {
  playbackId++;
  if (!activeSound || !context) return;
  const {master, voices} = activeSound;
  const t = context.currentTime;
  master.gain.cancelScheduledValues(t);
  master.gain.setTargetAtTime(.0001, t, .012);
  for (const voice of voices) voice.stop(t + .06);
  activeSound = null;
}

export async function playVoicing(voicing, instrument = 'piano') {
  if (!voicing?.notes?.length) return false;
  const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Audio) return false;
  stopVoicing();
  const id = playbackId;
  context ??= new Audio();
  if (context.state !== 'running') await context.resume();
  if (id !== playbackId) return false;
  const guitar = instrument === 'guitar';
  const master = context.createGain();
  master.gain.value = .38 / Math.sqrt(voicing.notes.length);
  master.connect(context.destination);
  const partials = guitar ? [0, 1, .52, .23, .15, .16, .08] : [0, 1, .36, .21, .1, .06, .04];
  const wave = context.createPeriodicWave(new Float32Array(partials.length), new Float32Array(partials));
  const voices = new Set();
  activeSound = {master, voices};
  voicing.notes.forEach((note, i) => {
    const osc = context.createOscillator(), envelope = context.createGain();
    const t = context.currentTime + .01 + i * (guitar ? .021 : .003);
    const end = t + (guitar ? 1.5 : 1.85);
    osc.setPeriodicWave(wave);
    osc.frequency.value = 440 * 2 ** ((note - 69) / 12);
    envelope.gain.setValueAtTime(.0001, t);
    envelope.gain.exponentialRampToValueAtTime(.8, t + .008);
    envelope.gain.exponentialRampToValueAtTime(.32, t + .14);
    envelope.gain.exponentialRampToValueAtTime(.0001, end);
    osc.connect(envelope);
    envelope.connect(master);
    voices.add(osc);
    osc.onended = () => {
      osc.disconnect();
      envelope.disconnect();
      voices.delete(osc);
      if (!voices.size) {
        master.disconnect();
        if (activeSound?.master === master) activeSound = null;
      }
    };
    osc.start(t);
    osc.stop(end + .02);
  });
  return true;
}
