const test = require('node:test');
const assert = require('node:assert/strict');

for (const name of ['goridor', 'topogo']) {
  const rules = require('../dist/jeux/' + name + '/rules.js');
  const ai = require('../dist/jeux/' + name + '/monte-carlo.js');
  for (const size of [9, 13, 19]) {
    test(name + ' ' + size + ' - pose avant les pierres', () => {
      let game = rules.createGame(size, true);
      const count = name === 'goridor' ? rules.STOCK[size] : Object.values(rules.STOCK[size]).reduce((a,b) => a+b);
      const stone = { type: 'stone', row: 0, col: 0, point: 0 };
      for (let i = 0; i < count * 2; i++) {
        assert.equal(game.turn, i % 2 + 1);
        assert.equal(rules.play(game, stone).error, 'wallsFirst');
        assert.equal(rules.pass(game), game);
        const move = ai.search(game, { iterations: 3, random: () => .42 });
        assert.equal(move.type, 'wall');
        game = rules.play(game, move).game;
      }
      assert.equal(game.turn, rules.BLACK);
      assert.equal(rules.placingWalls(game), false);
      assert.equal(rules.pass(game).passes, 1);
      const first = ai.search(game, { iterations: 3 });
      assert.equal(first.type, 'stone');
      assert.ok(rules.play(game, first).game);
      const classic = rules.createGame(size);
      assert.ok(rules.play(classic, stone).game);
      assert.equal(rules.pass(classic).passes, 1);
    });
  }
}
