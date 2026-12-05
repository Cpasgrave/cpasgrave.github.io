/* Planche 2. Coordonnées en unités SVG sur 800 × 800.
   Chaque nœud et chaque liaison peuvent être corrigés séparément.
   from → to ; both ajoute la flèche retour ; bend règle la courbure. */
window.planches.push({
  id: "dominantes-do",
  title: "Les dominantes en do",
  short: "Dominantes en do",
  source: "00:18,5",
  ref: "Page imprimée 67",
  intro: "Six dominantes conduisent à des accords de la tonalité de do. Deux cercles portent le nom G7. L’un mène à C, l’autre reçoit D7.",
  guide: "Partez de A7, résolvez sur Dm, puis suivez la liaison entre Dm et F.",
  examples: [{ title: "De A7 à F", path: ["A7","Dm","F"] }],
  note: "Relevé de la planche « Dominantes secundarios ». Les six flèches de résolution vont du cercle extérieur vers l’accord intérieur. La liaison colorée entre B° et G7 est conservée.",
  nodes: [
    {"id":"C","label":"C","family":"major","x":400,"y":225,"r":34},
    {"id":"Dm","label":"Dm","family":"minor","x":536.8,"y":290.9,"r":34},
    {"id":"Em","label":"Em","family":"minor","x":570.6,"y":438.9,"r":34},
    {"id":"F","label":"F","family":"major","x":475.9,"y":557.7,"r":34},
    {"id":"G7-i","label":"G7","family":"dominant","x":324.1,"y":557.7,"r":34},
    {"id":"Am","label":"Am","family":"minor","x":229.4,"y":438.9,"r":34},
    {"id":"Bdim","label":"B°","family":"dim","x":263.2,"y":290.9,"r":34},
    {"id":"G7-e","label":"G7","family":"dominant","x":400,"y":73,"r":32},
    {"id":"A7","label":"A7","family":"dominant","x":655.7,"y":196.1,"r":32},
    {"id":"B7","label":"B7","family":"dominant","x":718.8,"y":472.8,"r":32},
    {"id":"C7","label":"C7","family":"dominant","x":541.9,"y":694.6,"r":32},
    {"id":"D7","label":"D7","family":"dominant","x":258.1,"y":694.6,"r":32},
    {"id":"E7","label":"E7","family":"dominant","x":81.2,"y":472.8,"r":32},
  ],
  edges: [
    {"from":"G7-e","to":"C"},
    {"from":"A7","to":"Dm"},
    {"from":"B7","to":"Em"},
    {"from":"C7","to":"F"},
    {"from":"D7","to":"G7-i"},
    {"from":"E7","to":"Am"},
    {"from":"Am","to":"C","both":true},
    {"from":"Am","to":"Em","both":true},
    {"from":"Bdim","to":"G7-i","both":true,"tone":"rose"},
    {"from":"Dm","to":"F","both":true},
  ],
});

