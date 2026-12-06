// Les degrés écrits servent aussi à distinguer la quinte diminuée de la quarte augmentée.
const letters = 'CDEFGAB';
const naturalPitches = [0, 2, 4, 5, 7, 9, 11];
const solfege = ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
const mod12 = n => ((n % 12) + 12) % 12;
const printNote = name => name.replaceAll('b', '♭').replaceAll('#', '♯');
const frenchNote = name => solfege[letters.indexOf(name[0])] + printNote(name.slice(1));

function readNote(text) {
  // Fadd9 et Faug emploient F ; « Fa » seul est son équivalent en solfège.
  const match = /^(f(?=add|aug)|do|ré|re|mi|fa|sol|la|si|[a-g])/i.exec(text);
  if (!match) return null;
  const token = match[0].toLowerCase().replace('é', 'e');
  const names = ['do', 're', 'mi', 'fa', 'sol', 'la', 'si'];
  const index = token.length === 1 ? letters.indexOf(token.toUpperCase()) : names.indexOf(token);
  const suffix = text.slice(match[0].length);
  const accidental = /^(bb|##|b|#)?/.exec(suffix)[0];
  const adjustment = accidental.startsWith('b') ? -accidental.length : accidental.length;
  return {
    name: letters[index] + accidental,
    pitch: mod12(naturalPitches[index] + adjustment),
    rest: suffix.slice(accidental.length),
  };
}

function spell(rootName, rootPitch, degree, interval) {
  const index = (letters.indexOf(rootName[0]) + degree - 1) % 7;
  let alteration = mod12(rootPitch + interval - naturalPitches[index]);
  if (alteration > 6) alteration -= 12;
  return letters[index] + (alteration < 0 ? 'b' : '#').repeat(Math.abs(alteration));
}

const formulas = {
  '': '1 3 5', m: '1 b3 5', dim: '1 b3 b5', aug: '1 3 #5', '5': '1 5',
  sus2: '1 2 5', sus4: '1 4 5', add9: '1 3 5 9', madd9: '1 b3 5 9',
  '6': '1 3 5 6', m6: '1 b3 5 6', '6/9': '1 3 5 6 9', 'm6/9': '1 b3 5 6 9',
  maj7: '1 3 5 7', '7': '1 3 5 b7', m7: '1 b3 5 b7', mMaj7: '1 b3 5 7',
  m7b5: '1 b3 b5 b7', dim7: '1 b3 b5 bb7', '7sus4': '1 4 5 b7',
  '7b5': '1 3 b5 b7', '7#5': '1 3 #5 b7', 'maj7#5': '1 3 #5 7',
  '9': '1 3 5 b7 9', m9: '1 b3 5 b7 9', maj9: '1 3 5 7 9',
  '9sus4': '1 4 5 b7 9', '7b9': '1 3 5 b7 b9', '7#9': '1 3 5 b7 #9',
  '11': '1 3 5 b7 9 11', m11: '1 b3 5 b7 9 11', maj11: '1 3 5 7 9 11',
  '7#11': '1 3 5 b7 #11', '9#11': '1 3 5 b7 9 #11', 'maj7#11': '1 3 5 7 #11',
  '13': '1 3 5 b7 9 13', maj13: '1 3 5 7 9 13', m13: '1 b3 5 b7 9 11 13',
  '13sus4': '1 4 5 b7 9 13', '7b13': '1 3 5 b7 b13',
  '7b9b13': '1 3 5 b7 b9 b13', '7b9#11': '1 3 5 b7 b9 #11',
};

function normalizeQuality(suffix) {
  if (!/^[^(),]*(?:\([^()]+\))?$/.test(suffix)) return null;
  let quality = suffix.replace(/[(),]/g, '').replace(/^(?:mineur|min(?:or)?|-)/i, 'm')
    .replace(/^m(?:M(?:aj)?|maj)(7|9)$/, 'mMaj$1')
    .replace(/^(?:M(?=\d|$)|majeur|major|Maj)/, 'maj')
    .replace(/^[Δ△^](\d*)/, (_, number) => 'maj' + (number || '7'))
    .replace(/^(?:ø|Ø|∅)7?$/, 'm7b5').replace(/^(?:°|o)/, 'dim')
    .replace(/^\+$/, 'aug').replace(/^(?:aug7|\+7|7\+)$/, '7#5')
    .replace(/^(m?)69$/, (_, prefix) => prefix + '6/9').replace(/sus$/, 'sus4');
  if (quality === 'maj') quality = '';
  return Object.hasOwn(formulas, quality) ? quality : null;
}

export function parseChord(text) {
  if (typeof text !== 'string' || text.length > 64) return null;
  const clean = text.trim().normalize('NFKC').replaceAll('♭', 'b').replaceAll('♯', '#')
    .replaceAll('𝄫', 'bb').replaceAll('𝄪', '##').replace(/[−–]/g, '-').replace(/\s+/g, '');
  const root = readNote(clean);
  if (!root) return null;
  let suffix = root.rest;
  let bass = null;
  const slash = suffix.lastIndexOf('/');
  if (slash >= 0) {
    const note = readNote(suffix.slice(slash + 1));
    if (note && !note.rest) {
      bass = note;
      suffix = suffix.slice(0, slash);
    }
  }
  const quality = normalizeQuality(suffix);
  if (quality === null) return null;
  const degrees = [], intervals = [], notes = [];
  for (const token of formulas[quality].split(' ')) {
    const [, accidental, degreeText] = /^([b#]*)(\d+)$/.exec(token);
    const degree = Number(degreeText);
    const adjustment = accidental.startsWith('b') ? -accidental.length : accidental.length;
    const interval = naturalPitches[(degree - 1) % 7] + 12 * Math.floor((degree - 1) / 7) + adjustment;
    degrees.push(degree);
    intervals.push(interval);
    notes.push(printNote(spell(root.name, root.pitch, degree, interval)));
  }
  return {
    symbol: root.name + quality + (bass ? '/' + bass.name : ''), quality, degrees, intervals, notes,
    root: root.pitch, rootName: printNote(root.name), bass: bass?.pitch ?? null,
    bassName: bass ? printNote(bass.name) : null,
  };
}

const majorByFifths = ['Cb','Gb','Db','Ab','Eb','Bb','F','C','G','D','A','E','B','F#','C#'];
const minorByFifths = ['Ab','Eb','Bb','F','C','G','D','A','E','B','F#','C#','G#','D#','A#'];
const fifthOrder = [7, 8, 6, 9, 5, 10, 4, 11, 3, 12, 2, 13, 1, 14, 0];

export const KEYS = [false, true].flatMap(minor => fifthOrder.map(index => {
  const name = (minor ? minorByFifths : majorByFifths)[index];
  const count = index - 7;
  const quantity = Math.abs(count);
  const sign = count > 0 ? 'dièse' : 'bémol';
  return {
    id: name + (minor ? 'm' : ''), label: frenchNote(name) + (minor ? ' mineur' : ' majeur'),
    signature: count === 0 ? 'Aucune altération' : quantity + ' ' + sign + (quantity > 1 ? 's' : ''),
  };
}));

// Familles en majeur : Felts, Reharmonization Techniques, ch. 1 (Berklee).
// En mineur : Pease, Jazz Composition, « Tonal Harmony (Minor Key Orientation) ».
// Chaque degré possède sa véritable qualité ; C7, par exemple, n'est pas assimilé à Cmaj7.
const families = {
  major: [
    {title: 'Famille de tonique', members: [[1, 'maj7'], [6, 'm7'], [3, 'm7']]},
    {title: 'Famille sous-dominante', members: [[2, 'm7'], [4, 'maj7']]},
    {title: 'Famille de dominante', members: [[5, '7'], [7, 'm7b5']]},
  ],
  minor: [
    {title: 'Famille de tonique', members: [[1, 'm7'], [3, 'maj7']]},
    {title: 'Famille sous-dominante', members: [[2, 'm7b5'], [4, 'm7'], [6, 'maj7']]},
  ],
};

const qualityGroups = {
  maj7: ['', 'maj7', 'maj9', '6', '6/9', 'add9'],
  m7: ['m', 'm7', 'm9', 'm11', 'madd9'],
  '7': ['', '7', '9', '13'],
  m7b5: ['dim', 'm7b5'],
};

const scaleMajor = [0, 2, 4, 5, 7, 9, 11];
const scaleMinor = [0, 2, 3, 5, 7, 8, 10];
export function palette(keyId, sevenths = false) {
  const minor = keyId.endsWith('m');
  const tonic = readNote(minor ? keyId.slice(0, -1) : keyId);
  const scale = minor ? scaleMinor : scaleMajor;
  const triads = minor ? ['m','dim','','m','m','',''] : ['','m','m','','','m','dim'];
  const tetrads = minor ? ['m7','m7b5','maj7','m7','m7','maj7','7'] : ['maj7','m7','m7','maj7','7','m7','m7b5'];
  const result = scale.map((interval, i) => spell(tonic.name, tonic.pitch, i + 1, interval) + (sevenths ? tetrads : triads)[i]);
  if (minor) result.push(spell(tonic.name, tonic.pitch, 5, 7) + (sevenths ? '7' : ''));
  return result;
}
const naturalNames = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const asciiNote = name => name.replaceAll('♭', 'b').replaceAll('♯', '#');
const pitches = chord => chord.intervals.map(interval => mod12(chord.root + interval));

function commonToneText(source, target) {
  const targetPitches = pitches(target);
  const common = source.notes.filter((note, i) => targetPitches.includes(mod12(source.root + source.intervals[i])));
  const list = common.map(note => frenchNote(asciiNote(note)).toLocaleLowerCase('fr'));
  if (list.length < 2) return '';
  return 'Les deux accords partagent ' + list.slice(0, -1).join(', ') + ' et ' + list.at(-1) + '.';
}

export function suggest(chordSymbol, nextChordSymbol, keyId, maxLevel = 3) {
  const chord = parseChord(chordSymbol);
  const next = parseChord(nextChordSymbol);
  const key = KEYS.find(item => item.id === keyId);
  if (!chord || !key) return [];
  const minor = key.id.endsWith('m');
  const tonic = readNote(minor ? key.id.slice(0, -1) : key.id);
  const scale = minor ? scaleMinor : scaleMajor;
  const degree = scale.indexOf(mod12(chord.root - tonic.pitch)) + 1;
  const degreeName = position => spell(tonic.name, tonic.pitch, position, scale[position - 1]);
  const result = [];

  function add(candidate, level, title, explanation) {
    if (level > maxLevel) return;
    let target = parseChord(candidate);
    if (!target) return;
    if (chord.bass !== null) {
      if (!pitches(target).includes(chord.bass)) return;
      target = parseChord(candidate + '/' + asciiNote(chord.bassName));
    }
    if (result.some(item => item.symbol === target.symbol)) return;
    result.push({symbol: target.symbol, level, title, reason: explanation(target)});
  }

  const scalePitches = scale.map(interval => mod12(tonic.pitch + interval));
  const diatonic = pitches(chord).every(pitch => scalePitches.includes(pitch));
  for (const family of families[minor ? 'minor' : 'major']) {
    const member = family.members.find(([position]) => position === degree);
    if (!diatonic || !member || !qualityGroups[member[1]].includes(chord.quality)) continue;
    for (const [position, quality] of family.members) {
      if (position === degree) continue;
      const candidate = degreeName(position) + quality;
      const common = commonToneText(chord, parseChord(candidate));
      if (!common) continue;
      const suffix = family.title === 'Famille de tonique' && degree === 1 && chord.bass === null
        ? ' La basse quitte la tonique, ce qui adoucit une fin de phrase.' : '';
      add(candidate, 1, family.title, () => common + suffix);
    }
  }

  // Open Music Theory, « Substitutions » : emprunt au mineur, dominante appliquée,
  // puis échange des deux notes-guides d'une dominante devant son accord de résolution.
  if (!minor && diatonic && degree === 2 && qualityGroups.m7.includes(chord.quality)) {
    add(degreeName(2) + 'm7b5', 2, 'Emprunt au mineur', target =>
      'Le ii demi-diminué du mode mineur parallèle abaisse la quinte de ' +
      chord.notes[2] + ' à ' + target.notes[2] + '.');
  }
  if (!minor && diatonic && degree === 4 && qualityGroups.maj7.includes(chord.quality)) {
    add(degreeName(4) + 'm', 2, 'Emprunt au mineur', target =>
      'Le IV devient iv. Sa tierce descend de ' + chord.notes[1] + ' à ' + target.notes[1] + '.');
  }
  if (!next || mod12(chord.root - next.root) !== 7) return result;
  // Une cible diminuée ou augmentée ne se comporte pas comme une tonique temporaire.
  if (!next.intervals.includes(7) || !next.intervals.some(interval => [3, 4].includes(interval))) return result;
  const rootName = asciiNote(chord.rootName);
  const hasGuideTones = chord.intervals.includes(4) && chord.intervals.includes(10);
  const minorSource = qualityGroups.m7.includes(chord.quality);
  const majorSeventh = chord.intervals.includes(4) && chord.intervals.includes(11);
  if (minorSource || majorSeventh) {
    // Une simple septième ajoutée à une triade majeure n'est pas une substitution.
    const title = next.root === tonic.pitch ? 'Dominante de tonique' : 'Dominante secondaire';
    add(rootName + '7', 2, title, target =>
      'La tierce ' + target.notes[1] + ' est la sensible de ' + next.rootName +
      '. Elle peut monter d’un demi-ton vers la fondamentale de ' + next.symbol + '.');
  }
  // La triade majeure sur V s'entend aussi comme une dominante implicite.
  if ((hasGuideTones || chord.quality === '') && (next.bass === null || next.bass === next.root) &&
      (chord.bass === null || chord.bass === chord.root)) {
    let replacement = spell(asciiNote(next.rootName), next.root, 2, 1);
    if (replacement.length > 2) replacement = naturalNames[mod12(next.root + 1)];
    add(replacement + '7', 3, 'Substitution tritonique', target => {
      const source = parseChord(rootName + '7');
      const prefix = hasGuideTones ? '' : 'En entendant ' + chord.symbol + ' comme ' + source.symbol + ', ';
      const subject = prefix ? 'la tierce' : 'La tierce';
      return prefix + subject + ' ' + source.notes[1] + ' et la septième ' + source.notes[3] +
        ' échangent leurs rôles. La basse descend de ' + target.rootName + ' à ' + next.rootName + '.';
    });
  }
  return result;
}
