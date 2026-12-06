const paths = {
  library:'<path d="M3 4v15m5-15v15m4-15v15m3-14 4 14"/>',
  settings:'<path d="M3 6h7m4 0h7M3 17h12m4 0h2"/><circle cx="12" cy="6" r="2"/><circle cx="17" cy="17" r="2"/>',
  edit:'<path d="m4 16-1 5 5-1L20 8l-4-4zM14 6l4 4"/>', plus:'<path d="M12 5v14M5 12h14"/>',
  structure:'<rect x="2" y="6" width="5" height="12" rx="1"/><rect x="10" y="6" width="5" height="12" rx="1"/><path d="M18 6h3v12h-3"/>',
  type:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M5 9h1m3 0h1m3 0h1m3 0h1M6 13h1m3 0h1m3 0h3"/>',
  book:'<path d="M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14"/>',
  play:'<path d="m7 4 13 8-13 8z" fill="currentColor" stroke="none"/>',
  stop:'<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" stroke="none"/>',
  piano:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M7 5v8m5-8v8m5-8v8" stroke-width="2.8"/><path d="M7 13v6m5-6v6m5-6v6" stroke-width="1"/>',
  guitar:'<path d="m12 13 7-9 2 2-7 9m-4-5c-3-1-5 0-5 3-4 0-5 5-2 8 3 2 7 0 7-3 3 0 4-2 3-4"/><circle cx="8" cy="15" r="1.5"/>',
  speaker:'<path d="M3 9h4l5-4v14l-5-4H3zm12-1q4 4 0 8m3-11q7 7 0 14"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',prev:'<path d="m14 5-7 7 7 7"/>',next:'<path d="m10 5 7 7-7 7"/>',
  save:'<path d="M2 12a5 5 0 0 1 5-5 6 6 0 0 1 11 1 5 5 0 0 1 0 10H7a5 5 0 0 1-5-6z"/><path d="m8 13 2 2 5-5"/>',
  tune:'<path d="M9 17V5l11-2v12"/><ellipse cx="6" cy="17" rx="3" ry="2"/><ellipse cx="17" cy="15" rx="3" ry="2"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',grid:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M3 12h18"/>',
  check:'<path d="m4 12 5 5L20 6"/>', undo:'<path d="m8 4-5 5 5 5M3 9h10a7 7 0 0 1 0 14"/>',
  up:'<path d="m5 15 7-7 7 7"/>',down:'<path d="m5 9 7 7 7-7"/>',trash:'<path d="M3 6h18M8 6V3h8v3M5 7l1 14h12l1-14m-9 3v7m4-7v7"/>'
};
export const icon = name => '<svg class="glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || '') + '</svg>';
