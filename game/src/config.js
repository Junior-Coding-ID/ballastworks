// BALLASTWORKS — FINAL LOCK v2 constants. One file, every number the game uses.
// World 1280x720, grid 24 px (1 cell = 1.0 m), fixed 60 Hz tick, 2 physics
// substeps per tick, gravity scale 0.0008, water density 0.0024.
export const WORLD = {
  WIDTH: 1280, HEIGHT: 720, GRID_SIZE: 24, PIXELS_PER_METER: 24,
  SNAP_RADIUS_PX: 18, HUD_HEIGHT: 40, TOOLBAR_HEIGHT: 64,
};
export const PHYSICS = {
  FIXED_DT: 1000 / 60, SUBSTEPS: 2, SUBSTEP_MS: 1000 / 120,
  CONSTRAINT_ITERATIONS: 6, POSITION_ITERATIONS: 6,
  GRAVITY_Y: 1.0, GRAVITY_SCALE: 0.0008,
  MAX_LINEAR_SPEED: 18.0, MAX_ANGULAR_SPEED: 0.36,
  RIVET_STIFFNESS: 0.88, RIVET_DAMPING: 0.12,
};
export const WATER = { DENSITY: 0.0024, SPLASH_VY: 3.6 };
// Drag is exponential velocity damping (see buoyancy.js), NOT a quadratic
// force: the quadratic force reversed a body's velocity in one substep.
export const STRESS = {
  N_PER_PX: 28, IMPACT_N_PER_DV: 9, SMOOTH_ALPHA: 0.30,
  GRACE_TICKS: 12, SNAP_HOLD_SUBSTEPS: 2,
  AMBER: 0.65, RED: 0.85,
};
export const SCORING = { BASE: 1000, BUDGET_PER_CR: 2, INTEGRITY_PER_PCT: 5, TIME_PER_SEC: 30 };
export const PALETTE = {
  skyTop: '#f1e2be', skyBottom: '#b8d6e4', sea: '#21687a', seaDeep: '#155263',
  basalt: '#3f4852', basaltDark: '#2c333c', sand: '#c9a86a',
  cedar: '#b07a3e', cedarDark: '#7d5426', iron: '#5d6b7a', ironDark: '#39434f',
  brass: '#c8a13a', copper: '#b0663a', ink: '#1e242b', paper: '#f4ead2',
  amber: '#f59e0b', red: '#ef4444', terracotta: '#a85438', terracottaDark: '#7c3a24',
  green: '#2e7d46', gold: '#d9b23a',
};

/** Seeded RNG (mulberry32): zero Math.random() on the simulation / VFX path. */
export function createSeededRng(seed) {
  let a = (seed >>> 0) || 1;
  return {
    next() {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(min, max) { return min + this.next() * (max - min); },
    int(min, max) { return Math.floor(this.range(min, max + 1)); },
  };
}
