import test from 'node:test';
import assert from 'node:assert/strict';
import {parseChord} from '../../dist/codes/web/grille-de-jazz/harmony.mjs';
import {getVoicings, renderDiagram, playVoicing} from '../../dist/codes/web/grille-de-jazz/instruments.mjs';

const tuning = [40, 45, 50, 55, 59, 64];
const pitchClasses = notes => new Set(notes.map(note => note % 12));
const pitchSet = chord => pitchClasses(chord.intervals.map(i => chord.root + i));

test('les renversements du piano conservent les sons de l’accord', () => {
  for (const symbol of ['C', 'F#m7', 'Ebmaj7', 'G7b9', 'Cm13', 'C6/9', 'Db7/Gb']) {
    const chord = parseChord(symbol);
    const voicings = getVoicings(chord, 'piano');
    assert.ok(voicings.length >= 2, symbol);
    assert.equal(new Set(voicings.map(v => v.notes.join())).size, voicings.length);
    const target = pitchSet(chord);
    if (chord.bass != null) target.add(chord.bass);
    for (const v of voicings) {
      assert.deepEqual(pitchClasses(v.notes), target);
      assert.deepEqual([...v.notes].sort((a, b) => a - b), v.notes);
      assert.ok(v.notes.some((_, i) => {
        const left = v.notes.slice(0, i + 1), right = v.notes.slice(i + 1);
        return left.length <= 5 && right.length <= 5 && left.at(-1) - left[0] <= 12
          && (!right.length || right.at(-1) - right[0] <= 12);
      }), 'Jouable à deux mains : ' + symbol);
      if (chord.bass != null) assert.equal(v.notes[0] % 12, chord.bass);
      assert.match(renderDiagram(chord, 'piano', v), /role="img"/);
    }
  }
  assert.deepEqual(getVoicings(parseChord('Bbmaj7'), 'piano').map(v => v.notes[0] % 12), [10, 2, 5, 9]);
});

test('sur chaque guitare, les hauteurs entendues correspondent aux cases et aux basses demandées', () => {
  for (const root of ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']) {
    for (const suffix of ['', 'm', 'm7', 'maj7', '7', 'dim7', 'm7b5', '7b9', '13', '7#11', 'm13', '/E', 'maj9/F#']) {
      const chord = parseChord(root + suffix);
      const voicings = getVoicings(chord, 'guitar');
      assert.ok(voicings.length >= 2, chord.symbol);
      assert.equal(new Set(voicings.map(v => v.frets.join())).size, voicings.length);
      assert.equal(new Set(voicings.map(v => v.label)).size, voicings.length);
      for (const v of voicings) {
        const actual = v.frets.flatMap((f, i) => f < 0 ? [] : [tuning[i] + f]);
        assert.deepEqual(actual, v.notes);
        assert.deepEqual([...actual].sort((a, b) => a - b), actual);
        if (chord.bass != null) assert.equal(actual[0] % 12, chord.bass);
        const required = pitchSet(chord);
        for (const p of v.omitted) assert.ok(required.delete(p));
        if (chord.bass != null) required.add(chord.bass);
        assert.deepEqual(pitchClasses(actual), required);
        for (let i = 0; i < 6; i++) {
          if (v.frets[i] > 0) {
            assert.ok(v.frets[i] >= v.startFret && v.frets[i] < v.startFret + 4);
            assert.ok(v.fingers[i] >= 1 && v.fingers[i] <= 4);
          } else {
            assert.equal(v.fingers[i], 0);
          }
        }
        if (v.barre) {
          const [a, b, f] = v.barre;
          assert.ok(v.frets.slice(a, b + 1).every(other => other >= f));
        }
        assert.match(renderDiagram(chord, 'guitar', v), /role="img"/);
      }
    }
  }
});

test('accord ouvert standard et lecture sans moteur audio', async () => {
  const c = parseChord('C');
  const [v] = getVoicings(c, 'guitar');
  assert.deepEqual(v.frets, [-1, 3, 2, 0, 1, 0]);
  assert.equal(await playVoicing(v, 'guitar'), false);
  assert.deepEqual(getVoicings(null, 'piano'), []);
});

test('un voicing altéré difficile garde la basse, les deux altérations et indique la fondamentale omise', () => {
  const c = parseChord('C7b9b13/F');
  const [v] = getVoicings(c, 'guitar');
  const sounding = pitchClasses(v.notes);
  assert.equal(v.notes[0] % 12, 5);
  for (const pitch of [4, 10, 1, 8]) assert.ok(sounding.has(pitch));
  assert.ok(v.omitted.includes(c.root));
  assert.match(v.description, /Do \(fondamentale\)/);
});
