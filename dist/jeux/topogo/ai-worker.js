'use strict';
importScripts('rules.js?v=pose1', 'ai-level.js?v=profondeur2', 'ai-reading.js?v=pose1', 'monte-carlo.js?v=pose1');

self.onmessage = ({ data: { game, level } }) => {
  self.postMessage(TopogoAI.search(game, TopogoLevels.settings(level)));
};
