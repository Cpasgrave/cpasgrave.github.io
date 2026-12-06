import { KEYS, parseChord, suggest } from './harmony.mjs';

export const meters = ['2/4', '3/4', '4/4', '5/4', '7/4', '6/8', '9/8', '12/8'];
export const uid = () => globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36);
export const cell = symbol => ({ id: uid(), symbol, sub: null });
export const group = (symbols, bars = 1) => ({ id: uid(), bars, chords: symbols.map(cell) });
export const sectionLength = section => section.groups.reduce((n, g) => n + g.bars, 0);
export const songLength = song => song.form.reduce((n, slot) => n + slot.count * sectionLength(song.sections.find(s => s.id === slot.section)), 0);

export function newSong(title = 'Mon morceau') {
  const section = { id: uid(), name: 'A', groups: [] };
  return { id: uid(), title, key: 'C', meter: '4/4', bpm: 112, sections: [section], form: [{section: section.id, count: 1}] };
}

export function demo() {
  const song = newSong('Étude en do');
  const [a] = song.sections;
  a.groups = ['Cmaj7', 'Am7', 'Dm7', 'G7', 'Cmaj7', 'Am7', 'Dm7', 'G7'].map(s => group([s]));
  const b = { id: uid(), name: 'B', groups: ['Fmaj7', 'Fm7', 'Em7', 'A7', 'Dm7', 'G7', 'Cmaj7', 'G7'].map(s => group([s])) };
  song.sections.push(b);
  song.form = [{ section: a.id, count: 2 }, { section: b.id, count: 1 }, { section: a.id, count: 1 }];
  return song;
}

export function barsOf(section) {
  const bars = [];
  for (const g of section.groups) {
    for (let repeat = 0; repeat < g.bars; repeat++) bars.push({ group: g, number: bars.length + 1, repeat });
  }
  return bars;
}

export function* performance(song, useSubs) {
  for (const slot of song.form) {
    const section = song.sections.find(s => s.id === slot.section);
    for (let pass = 0; pass < slot.count; pass++) {
      for (const bar of barsOf(section)) {
        for (const chord of bar.group.chords) yield {
          section: section.id, number: bar.number, id: chord.id,
          symbol: (useSubs && chord.sub) || chord.symbol, fraction: 1 / bar.group.chords.length
        };
      }
    }
  }
}

// A section may lead to B on its first appearance and finish the song on its last.
// Only keep contextual replacements that work on every written pass.
export function candidates(song, section, selected, level) {
  const events = section.groups.flatMap(g => g.chords);
  const index = events.findIndex(c => c.id === selected.id);
  const active = c => c?.sub || c?.symbol || null;
  let targets = [active(events[index + 1])];
  if (index === events.length - 1) {
    const sequence = song.form.flatMap(slot => Array(slot.count).fill(song.sections.find(s => s.id === slot.section))).filter(s => s.groups.length);
    targets = sequence.flatMap((s, i) => s.id === section.id ? [active(sequence[i + 1]?.groups[0]?.chords[0])] : []);
    if (!targets.length) targets = [null];
  }
  const lists = [...new Set(targets)].map(next => suggest(selected.symbol, next, song.key, level));
  return lists[0].filter(c => lists.every(list => list.some(other => other.symbol === c.symbol && other.title === c.title)));
}

export function quickGroups(text) {
  const measures = text.trim().replace(/^\s*\|+|\|+\s*$/g, '').split(/\s*\|\s*|\s*\n\s*/).filter(x=>x.trim());
  if (!measures.length) throw Error('Écris au moins un accord.');
  const groups = [];
  for (const [i, raw] of measures.entries()) {
    let value = raw.trim();
    let bars = 1;
    const duration = /\s*[*×x]\s*(\d+)$/i.exec(value);
    if (duration) {
      bars = Number(duration[1]);
      value = value.slice(0, duration.index).trim();
    }
    if (value === '%' && groups.length) {
      const previous = groups.at(-1);
      if (previous.chords.length === 1 && previous.bars + bars <= 64 && bars > 0) { previous.bars += bars; continue; }
      value = previous.chords.map(c=>c.symbol).join(' ');
    }
    const symbols = value.split(/\s+/).map(s => {
      const chord = parseChord(s);
      if (!chord) throw Error('Accord « ' + s + ' » inconnu dans le groupe ' + (i + 1) + '.');
      return chord.symbol;
    });
    if (symbols.length > 4) throw Error('Saisis au plus quatre accords par mesure.');
    if (bars < 1 || bars > 64 || (bars > 1 && symbols.length > 1)) throw Error('Une durée de 2 à 64 mesures s’applique à un accord seul.');
    groups.push(group(symbols, bars));
  }
  return groups;
}

export function validateSong(song) {
  const validText = (t, max) => typeof t === 'string' && t.trim().length > 0 && t.length <= max;
  const int = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  const ids = new Set();
  function id(value) {
    if (!validText(value, 80) || !/^[\w-]+$/.test(value) || ids.has(value)) return false;
    ids.add(value);
    return true;
  }
  if (!song || !id(song.id) || !validText(song.title, 100) || !KEYS.some(k => k.id === song.key) || !meters.includes(song.meter) || !int(song.bpm, 30, 300)) return false;
  if (!Array.isArray(song.sections) || !song.sections.length || !Array.isArray(song.form) || !song.form.length) return false;
  for (const section of song.sections) {
    if (!section || !id(section.id) || !validText(section.name, 24) || !Array.isArray(section.groups)) return false;
    for (const g of section.groups) {
      if (!g || !id(g.id) || !Array.isArray(g.chords) || !int(g.chords.length, 1, 4) || !int(g.bars, 1, g.chords.length > 1 ? 1 : 64)) return false;
      if (!g.chords.every(c => c && id(c.id) && parseChord(c.symbol) && (c.sub === null || parseChord(c.sub)))) return false;
    }
  }
  return song.form.every(slot => slot && int(slot.count, 1, 32) && song.sections.some(s => s.id === slot.section));
}
