// Sunpetal Grand Prix — track definitions and spline geometry.
// Each circuit is a closed loop of control points; we sample a Catmull-Rom
// spline through them to get the centreline every other system works from.

export const TRACKS = [
  {
    name: 'Sunpetal Circuit',
    tagline: 'Gentle bends through the flower meadows',
    laps: 3,
    width: 150,
    sky: '#8fd0f2',
    grass: '#69b455',
    grassDark: '#5aa348',
    road: '#5b5f6b',
    points: [
      [0, -620], [420, -560], [700, -330], [640, -40], [820, 190], [700, 470],
      [330, 560], [60, 430], [-240, 560], [-560, 470], [-720, 180], [-560, -90],
      [-700, -380], [-420, -580],
    ],
  },
  {
    name: 'Harbour Hairpins',
    tagline: 'Tight turns around the lighthouse docks',
    laps: 3,
    width: 138,
    sky: '#7fc4e8',
    grass: '#7fae5e',
    grassDark: '#6f9c4f',
    road: '#565a66',
    points: [
      [0, -700], [380, -640], [560, -420], [300, -260], [520, -60], [760, 120],
      [560, 380], [180, 300], [60, 560], [-300, 640], [-620, 420], [-480, 120],
      [-760, -140], [-620, -470], [-300, -620],
    ],
  },
  {
    name: 'Ember Canyon GP',
    tagline: 'Fast sweepers under the red cliffs',
    laps: 3,
    width: 158,
    sky: '#f2c184',
    grass: '#c98d54',
    grassDark: '#b57c44',
    road: '#6b5a52',
    points: [
      [0, -760], [520, -700], [860, -420], [760, -60], [980, 260], [720, 620],
      [260, 700], [-60, 480], [-420, 680], [-820, 520], [-920, 120], [-680, -180],
      [-860, -520], [-460, -760],
    ],
  },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build the sampled centreline: points every ~14 world units, each with a
// tangent angle, a left normal, and its arc-length distance from the start.
export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const steps = 26;
    for (let s = 0; s < steps; s++) raw.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  const samples = [];
  let dist = 0;
  for (let i = 0; i < raw.length; i++) {
    const [x, y] = raw[i];
    const [nx, ny] = raw[(i + 1) % raw.length];
    const [px, py] = raw[(i - 1 + raw.length) % raw.length];
    if (i > 0) dist += Math.hypot(x - raw[i - 1][0], y - raw[i - 1][1]);
    const ang = Math.atan2(ny - py, nx - px);
    samples.push({ x, y, ang, nx: -Math.sin(ang), ny: Math.cos(ang), dist });
  }
  const total = dist + Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][1] - raw[raw.length - 1][1]);
  return { def, samples, total, width: def.width };
}

// Nearest centreline sample to (x, y), searching a window around a hint index
// so karts track progress smoothly without jumping across the infield.
export function nearestSample(track, x, y, hint = -1) {
  const s = track.samples;
  const n = s.length;
  let best = 0, bestD = Infinity;
  if (hint >= 0) {
    for (let k = -70; k <= 90; k++) {
      const i = ((hint + k) % n + n) % n;
      const d = (s[i].x - x) ** 2 + (s[i].y - y) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
  } else {
    for (let i = 0; i < n; i += 2) {
      const d = (s[i].x - x) ** 2 + (s[i].y - y) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  return { index: best, dist: Math.sqrt(bestD), sample: s[best] };
}

// A point offset sideways from the centreline at a given sample index.
export function offsetPoint(track, index, lateral) {
  const s = track.samples[((index % track.samples.length) + track.samples.length) % track.samples.length];
  return { x: s.x + s.nx * lateral, y: s.y + s.ny * lateral, ang: s.ang };
}

// Deterministic pseudo-random from a seed, for decorations that must look the
// same every frame without storing them all.
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Scatter trees, flowers and rocks anywhere that is not on the road.
export function scatterDecor(track, seedNum, count) {
  const rnd = seeded(seedNum);
  const decor = [];
  let guard = 0;
  while (decor.length < count && guard++ < count * 30) {
    const x = (rnd() - 0.5) * 2600;
    const y = (rnd() - 0.5) * 2000;
    const near = nearestSample(track, x, y);
    if (near.dist < track.width * 0.72 + 26) continue;
    const kind = rnd();
    decor.push({
      x, y,
      kind: kind < 0.42 ? 'tree' : kind < 0.72 ? 'flower' : kind < 0.88 ? 'bush' : 'rock',
      s: 0.75 + rnd() * 0.7,
      hue: rnd(),
      rot: rnd() * Math.PI * 2,
    });
  }
  return decor;
}
