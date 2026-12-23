// icons.js – Liniensymbole für Fähigkeiten und Skills, 24er-Raster
const PATHS = {
  // Stärke
  swarm: 'M12 21V12M12 12L4 4M12 12l8-8M12 12V3M4 9V4h5M15 4h5v5',
  swarm8: 'M12 21v-8M12 13L3 8M12 13l9-5M12 13L7 3M12 13l5-10M3 12V8h4M17 8h4v4M7 7V3M17 7V3',
  nova: 'M12 9a3 3 0 100 6 3 3 0 000-6M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  nova90: 'M12 10a2 2 0 100 4 2 2 0 000-4M12 6a6 6 0 100 12 6 6 0 000-12M12 2a10 10 0 100 20 10 10 0 000-20',
  chain: 'M3 5l6 3-3 4 8 1-3 4 9 3M19 18l2 2-3 1',
  meteor: 'M12 3v11M7 9l5 6 5-6M3 20h18M5 17l-2-2M19 17l2-2',
  pulse: 'M3 12h7M14 7a5 5 0 100 10 5 5 0 000-10M14 10v4M12 12h4M3 8h4M3 16h4',
  plate: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM12 7v10M8 10h8',
  unibeam: 'M5 7a5 5 0 100 10 5 5 0 000-10M10 9h12M10 15h12M11 12h11',
  // Beweglichkeit
  dash: 'M3 7l6 5-6 5M10 7l6 5-6 5M17 7l5 5-5 5',
  dash2: 'M4 3l5 4-5 4M12 3l5 4-5 4M4 13l5 4-5 4M12 13l5 4-5 4',
  slow: 'M6 3h12M6 21h12M7 3c0 5 10 13 10 18M17 3c0 5-10 13-10 18',
  slowfree: 'M12 5a8 8 0 100 16 8 8 0 000-16M12 9v4h4M9 2h6M12 2v3',
  phase: 'M3 5v14h5V5zM16 5v14h5V5zM10 12h4M12 9l3 3-3 3',
  counter: 'M19 12a7 7 0 11-3-6M16 2v4h-4M9 12h6M12 9v6',
  thrust: 'M8 3h8l-1 8H9zM9 14l-2 4M12 14v7M15 14l2 4',
  recover: 'M4 12a8 8 0 1114 5M18 21v-4h-4M12 8v5l3 2',
  timestop: 'M12 3a9 9 0 100 18 9 9 0 000-18M9.5 8.5v7M14.5 8.5v7',
  // Support
  core: 'M13 2L5 13h6l-1 9 9-12h-6z',
  corefix: 'M11 2L4 12h5l-1 8 4-5M17 12v8M13 16h8',
  magnet: 'M5 3v9a7 7 0 0014 0V3h-5v9a2 2 0 01-4 0V3zM5 7h5M14 7h5',
  magnetfuel: 'M12 3a9 9 0 100 18 9 9 0 000-18M13 7l-4 6h3l-1 4 4-6h-3z',
  nanites: 'M12 4l4 2.3v4.4L12 13l-4-2.3V6.3zM7 13l4 2.3v4.4L7 22l-4-2.3v-4.4zM17 13l4 2.3v4.4L17 22l-4-2.3v-4.4z',
  buddy: 'M12 8a4 4 0 100 8 4 4 0 000-8M8 12H3M21 12h-5M3 9v6M21 9v6M12 16v4M9 20h6',
  charge: 'M4 8h14v9H4zM18 11h3v3h-3M12 9l-3 4h4l-2 3',
  hull: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM12 8v8M8 12h8',
  mend: 'M12 20C5 15 3 12 3 8.500a4.500 4.500 0 019-1 4.500 4.500 0 019 1C21 12 19 15 12 20zM6 11h3l2-3 2 5 1-2h4',
  shield: 'M3 18a9 9 0 0118 0zM12 9v9M7.5 10.5L9 18M16.5 10.5L15 18',
};

export const icon = id => {
  const box = Object.assign(document.createElement('span'), { className: 'icon' });
  box.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[id]}"/></svg>`;
  return box;
};
