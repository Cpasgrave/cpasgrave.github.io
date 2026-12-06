import test from 'node:test';
import assert from 'node:assert/strict';
import { newSong, quickGroups, demo, songLength, sectionLength, validateSong, performance, candidates } from '../../dist/codes/web/grille-de-jazz/model.mjs';

test('la saisie conserve les durées, les basses écrites et les subdivisions',()=>{
  const song=newSong();
  const sec=song.sections[0];
  sec.groups=quickGroups('C/E ×2 | Rém7 G7 | Cmaj7 | %');
  assert.equal(sectionLength(sec),5);
  assert.deepEqual([...performance(song,true)].map(e=>[e.symbol,e.fraction]),[['C/E',1],['C/E',1],['Dm7',.5],['G7',.5],['Cmaj7',1],['Cmaj7',1]]);
  assert.ok(validateSong(song));
  for (const bad of ['C*0','Qm7','Dm7 G7 ×2']) assert.throws(()=>quickGroups(bad));
});
test('les fins de section partagées doivent résoudre sur chaque passage',()=>{
  const song=demo();
  const [a,b]=song.sections;
  a.groups=quickGroups('Cmaj7 | G7');
  b.groups=quickGroups('Fmaj7');
  const end=a.groups[1].chords[0];
  assert.ok(!candidates(song,a,end,3).some(s=>s.title==='Substitution tritonique'));
  b.groups=quickGroups('Cmaj7');
  song.form=[{section:a.id,count:2},{section:b.id,count:1}];
  assert.ok(candidates(song,a,end,3).some(s=>s.symbol==='Db7'));
  b.groups[0].chords[0].sub='Am7';
  assert.ok(!candidates(song,a,end,3).some(s=>s.symbol==='Db7'));
});
test('les deux lectures suivent la même forme et conservent leurs accords',()=>{
  const song=demo();
  assert.ok(validateSong(song));
  assert.equal(songLength(song),32);
  song.sections[0].groups[0].chords[0].sub='Am7';
  assert.equal([...performance(song,true)][0].symbol,'Am7');
  assert.equal([...performance(song,false)][0].symbol,'Cmaj7');
  song.form[0].count=0;
  assert.equal(validateSong(song),false);
});
