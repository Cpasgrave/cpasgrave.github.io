import test from 'node:test';
import assert from 'node:assert/strict';
import { KEYS, parseChord, suggest } from '../../dist/codes/web/grille-de-jazz/harmony.mjs';

const symbols = (before, after, key, level) => suggest(before, after, key, level).map(s => s.symbol);

test('noms français, chiffres jazz et basses explicites', () => {
  const c = parseChord('Ré♭Δ9/Fa');
  assert.equal(c.symbol, 'Dbmaj9/F');
  assert.deepEqual(c.notes, ['D♭', 'F', 'A♭', 'C', 'E♭']);
  assert.equal(c.bass, 5);
  assert.equal(c.intervals.at(-1), 14);
  assert.equal(parseChord('Siø7').symbol, 'Bm7b5');
  assert.equal(parseChord('Ré−7').symbol, 'Dm7');
  assert.equal(parseChord('C6/9/E').symbol, 'C6/9/E');
  assert.equal(parseChord('Sol7(b9,#11)').symbol, 'G7b9#11');
  assert.equal(parseChord('Fadd9').symbol, 'Fadd9');
  assert.equal(parseChord('Faaug').symbol, 'Faug');
  assert.deepEqual(parseChord('Cdim7').notes, ['C', 'E♭', 'G♭', 'B♭♭']);
  for (const invalid of ['', null, {}, 'H7', 'Gmaj19', 'D/Garbage', 'F7(#9', 'C/']) {
    assert.equal(parseChord(invalid), null);
  }
});

test('les armures extrêmes et leurs relatifs sont distincts', () => {
  assert.equal(new Set(KEYS.map(k => k.id)).size, 30);
  const signature = id => KEYS.find(k => k.id === id).signature;
  assert.equal(signature('Cb'), '7 bémols');
  assert.equal(signature('Abm'), signature('Cb'));
  assert.equal(signature('A#m'), '7 dièses');
  assert.equal(signature('Am'), 'Aucune altération');
});

test('les fonctions sont déduites de la tonalité et de la qualité', () => {
  assert.ok(symbols('Cmaj7', 'Dm7', 'C', 1).includes('Am7'));
  assert.deepEqual(symbols('Dm7', 'G7', 'C', 1), ['Fmaj7']);
  assert.deepEqual(symbols('C7', 'F', 'C', 1), []);
  assert.ok(symbols('Bm7b5', 'E7', 'Am', 1).includes('Dm7'));
  assert.ok(symbols('Cm', 'Fm', 'Cm', 1).includes('Ebmaj7'));
  assert.deepEqual(symbols('Cmaj7', null, 'H', 3), []);
  assert.deepEqual(symbols('n’importe quoi', 'C', 'C', 3), []);
});

test('dominante secondaire et emprunt au mineur se distinguent par la résolution', () => {
  assert.ok(symbols('Am', 'Dm7', 'C', 2).includes('A7'));
  assert.ok(!symbols('Am', 'F', 'C', 2).includes('A7'));
  assert.ok(symbols('Dm7', 'G7', 'C', 2).includes('Dm7b5'));
  assert.ok(symbols('F', 'C', 'C', 2).includes('Fm'));
  assert.ok(!symbols('Dm7', 'G7', 'C', 1).includes('D7'));
  assert.ok(!symbols('C', 'F', 'C', 2).includes('C7'));
});

test('le triton exige une dominante et une résolution, aussi en mineur', () => {
  assert.ok(symbols('G7', 'Cmaj7', 'C', 3).includes('Db7'));
  assert.ok(symbols('G', 'C', 'C', 3).includes('Db7'));
  assert.ok(symbols('E7b9', 'Am6', 'Am', 3).includes('Bb7'));
  assert.ok(symbols('Ab7', 'Dbmaj7', 'Db', 3).includes('D7'));
  for (const after of ['Am', 'E7', null]) {
    assert.ok(!symbols('G7', after, 'C', 3).includes('Db7'));
  }
  assert.ok(!symbols('G7', 'C', 'C', 2).includes('Db7'));
  assert.ok(!symbols('Gm7', 'C', 'C', 3).includes('Db7'));
});

test('les basses slash écrites sont respectées', () => {
  assert.ok(symbols('Cmaj7/E', 'Dm7', 'C', 1).includes('Am7/E'));
  assert.deepEqual(symbols('Cmaj7/F#', 'Dm7', 'C', 1), []);
  assert.ok(!symbols('G7/B', 'C', 'C', 3).includes('Db7'));
  assert.ok(!symbols('G7', 'C/E', 'C', 3).includes('Db7'));
});

test('chaque proposition réintègre la grille et possède une explication', () => {
  for (const key of KEYS) {
    const tonic = key.id.replace(/m$/, '');
    const chord = key.id.endsWith('m') ? tonic + 'm' : tonic + 'maj7';
    const found = suggest(chord, null, key.id, 3);
    assert.ok(found.length > 0, key.id);
    for (const entry of found) {
      assert.equal(parseChord(entry.symbol).symbol, entry.symbol);
      assert.ok(entry.reason.trim().length > 15);
    }
  }
});
