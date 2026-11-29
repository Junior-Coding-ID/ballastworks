// BALLASTWORKS — the four contracts + Open Cove, their presets, goals and score.
// Score = 1000 + max(0, Par-Spent)*2 + round(Integrity*5) + max(0, round((ParTime-t)*30)).
// Verified: Kiln Topple 1000+510+500+243 = 2,253 at Spent 1,045, Integrity 100%, t 3.90.
import { WORLD } from './config.js';
import { addTerrain } from './physics.js';
import { createBlueprint, addBlueprintPart } from './blueprint.js';

const { Bodies, Body, Composite, Constraint } = window.Matter;

export const CONTRACTS = {
  fling:   { id: 'fling',   num: '01', name: 'Ballast Fling', parBudget: 1350, parTime: 12.0, preset: 'trebuchetLauncher', presetCost: 1120, waterY: 600, goal: 'Land the cargo crate on the Floating Beacon Barge and hold it 1.2 s.' },
  pontoon: { id: 'pontoon', num: '02', name: 'Tidal Pontoon', parBudget: 1250, parTime: 15.0, preset: 'pontoonPartial',    presetCost: 865,  waterY: 504, goal: 'Carry the ore cart across the tidal channel to the East Dock (x > 936).' },
  vault:   { id: 'vault',   num: '03', name: 'Cliff Vault',   parBudget: 1550, parTime: 12.0, preset: 'vaultSkimmerCollapse', presetCost: 1245, waterY: 600, goal: 'Jump the gap in the 2-wheel skimmer and stop whole on the Mine Depot (x > 890).' },
  kiln:    { id: 'kiln',    num: '04', name: 'Kiln Topple',   parBudget: 1300, parTime: 12.0, preset: 'pendulumKegCrane',  presetCost: 1045, waterY: 600, goal: 'Topple >= 85% of the brick chimney below the Demolition Line (y > 456).' },
  cove:    { id: 'cove',    num: '05', name: 'Open Cove',     parBudget: Infinity, parTime: 0, preset: null, presetCost: 0, waterY: 560, goal: 'Free play: every preset, Live Grab Hand, gravity and tide controls.' },
};
export const CONTRACT_ORDER = ['fling', 'pontoon', 'vault', 'kiln', 'cove'];
export function getContract(id) { return CONTRACTS[id] ?? CONTRACTS.fling; }

/** Preset blueprints: part lists only (terrain + goal objects are built in code). */
export const PRESET_BLUEPRINTS = {
  trebuchetLauncher: [
    { id: 'girder', x1: 120, y1: 600, x2: 192, y2: 432 },
    { id: 'girder', x1: 264, y1: 600, x2: 192, y2: 432 },
    { id: 'girder', x1: 120, y1: 600, x2: 264, y2: 600 },
    { id: 'girder', x1: 120, y1: 528, x2: 264, y2: 528 },
    { id: 'timber', x1: 108, y1: 456, x2: 192, y2: 432 },
    { id: 'timber', x1: 192, y1: 432, x2: 288, y2: 408 },
    { id: 'timber', x1: 120, y1: 600, x2: 192, y2: 528 },
    { id: 'timber', x1: 264, y1: 600, x2: 192, y2: 528 },
    { id: 'timber', x1: 96, y1: 576, x2: 288, y2: 576 },
    { id: 'timber', x1: 96, y1: 600, x2: 240, y2: 600 },
    { id: 'ballast', x: 108, y: 456 },
    { id: 'cable', x1: 108, y1: 456, x2: 108, y2: 576 },
    { id: 'ballast', x: 108, y: 576 },
    { id: 'spring', x1: 192, y1: 432, x2: 96, y2: 456 },
    { id: 'latch', x: 108, y: 456 },
    { id: 'thruster', x: 288, y: 408, angle: 0.9 },
  ],
  pontoonPartial: [
    // Twin-pontoon raft: two deck hulls with a 26 px water gap (x 612..638)
    // between them, so the raft reads as floating pontoons, never as a road
    // bridge. Cost-neutral vs the old continuous deck (70 + 70 = 4 x 35).
    { id: 'timber', x1: 420, y1: 496, x2: 612, y2: 496 },
    { id: 'timber', x1: 638, y1: 496, x2: 828, y2: 496 },
    { id: 'timber', x1: 444, y1: 520, x2: 588, y2: 520 },
    { id: 'timber', x1: 588, y1: 520, x2: 732, y2: 520 },
    { id: 'timber', x1: 420, y1: 520, x2: 564, y2: 520 },
    { id: 'girder', x1: 444, y1: 472, x2: 612, y2: 472 },
    { id: 'girder', x1: 612, y1: 472, x2: 780, y2: 472 },
    { id: 'girder', x1: 192, y1: 480, x2: 360, y2: 480 },
    { id: 'girder', x1: 120, y1: 480, x2: 120, y2: 360 },
    { id: 'ballast', x: 360, y: 480 },
    { id: 'cable', x1: 360, y1: 480, x2: 420, y2: 496 },
    { id: 'cable', x1: 192, y1: 480, x2: 288, y2: 432 },
    { id: 'timber', x1: 240, y1: 480, x2: 312, y2: 432 },
  ],
  vaultSkimmerCollapse: [
    { id: 'girder', x1: 180, y1: 500, x2: 324, y2: 500 },
    { id: 'wheel', x: 210, y: 536 },
    { id: 'wheel', x: 294, y: 536 },
    { id: 'spring', x1: 180, y1: 500, x2: 210, y2: 536 },
    { id: 'spring', x1: 324, y1: 500, x2: 294, y2: 536 },
    { id: 'thruster', x: 180, y: 500, angle: 0.9 },
    { id: 'thruster', x: 324, y: 500, angle: 0.9 },
    // No ballast on the vehicle: a 2-wheel skimmer (mass ~28.5) with two
    // thrusters has TWR ~1.30; with the 2.5T ballast aboard it was 0.75 and
    // could never stay airborne across the 336 px gorge.
    { id: 'timber', x1: 360, y1: 560, x2: 504, y2: 536 },
    { id: 'timber', x1: 360, y1: 584, x2: 504, y2: 560 },
    { id: 'timber', x1: 384, y1: 552, x2: 480, y2: 540 },
    { id: 'girder', x1: 384, y1: 584, x2: 384, y2: 656 },
    { id: 'girder', x1: 480, y1: 584, x2: 480, y2: 656 },
    { id: 'ballast', x: 480, y: 540 },
    { id: 'ballast', x: 360, y: 560 },
    { id: 'girder', x1: 144, y1: 560, x2: 360, y2: 560 },
    { id: 'timber', x1: 300, y1: 584, x2: 480, y2: 548 },
    { id: 'cable', x1: 288, y1: 560, x2: 408, y2: 544 },
    { id: 'cable', x1: 504, y1: 536, x2: 504, y2: 456 },
    { id: 'timber', x1: 288, y1: 560, x2: 372, y2: 560 },
  ],
  pendulumKegCrane: [
    // Crane shifted +90 px toward the chimney (was x500..740): the keg now
    // hangs at (830,528), ~78 px from the nearest brick, so the blast
    // (radius 165) actually displaces blocks instead of shoving air.
    { id: 'girder', x1: 590, y1: 600, x2: 650, y2: 408 },
    { id: 'girder', x1: 710, y1: 600, x2: 650, y2: 408 },
    { id: 'girder', x1: 590, y1: 408, x2: 758, y2: 408 },
    { id: 'girder', x1: 566, y1: 600, x2: 758, y2: 600 },
    { id: 'girder', x1: 590, y1: 432, x2: 590, y2: 600 },
    { id: 'timber', x1: 650, y1: 408, x2: 830, y2: 384 },
    { id: 'timber', x1: 614, y1: 600, x2: 650, y2: 504 },
    { id: 'timber', x1: 710, y1: 600, x2: 650, y2: 504 },
    { id: 'cable', x1: 830, y1: 384, x2: 830, y2: 456 },
    { id: 'ballast', x: 830, y: 456 },
    { id: 'cable', x1: 830, y1: 456, x2: 830, y2: 528 },
    { id: 'keg', x: 830, y: 528 },
    { id: 'latch', x: 740, y: 396 },
    { id: 'spring', x1: 590, y1: 408, x2: 650, y2: 456 },
  ],
};

export function presetBlueprint(contractId) {
  const c = getContract(contractId);
  const bp = createBlueprint(contractId);
  if (c.preset) for (const p of PRESET_BLUEPRINTS[c.preset]) addBlueprintPart(bp, { ...p });
  return bp;
}

/** Build terrain + goal objects for a contract; returns live handles for scoring. */
export function buildContractTerrain(state, contractId) {
  const H = {};
  if (contractId === 'fling') {
    addTerrain(state, 'cliff', 192, 628, 384, 56); // west cliff, top y=600
    addTerrain(state, 'seastack', 612, 480, 72, 240); // sea-stack x576..648
    addTerrain(state, 'anchor', 108, 480, 20, 20); // latch anchor peg
    addTerrain(state, 'anchor', 120, 600, 20, 20); // A-frame foot peg
    addTerrain(state, 'anchor', 264, 600, 20, 20); // A-frame foot peg
    // Floating Beacon Barge: buoyant timber platform + beacon mast.
    const barge = Bodies.rectangle(1020, 592, 216, 16, { density: 0.0014, friction: 0.6, label: 'barge' });
    barge.plugin = { part: 'barge', bw: 216, bh: 16, buoyant: true };
    Composite.add(state.world, barge);
    const mast = Bodies.rectangle(1020, 552, 10, 72, { density: 0.0014, friction: 0.6, label: 'beacon' });
    mast.plugin = { part: 'beacon', bw: 10, bh: 72, buoyant: true };
    Composite.add(state.world, mast);
    Composite.add(state.world, Constraint.create({ bodyA: barge, bodyB: mast, pointA: { x: 0, y: -8 }, pointB: { x: 0, y: 30 }, length: 0, stiffness: 0.9, label: 'pin' }));
    H.barge = barge;
    // Cargo crate, mass 8.0, resting on the trebuchet arm tip.
    const cargo = Bodies.rectangle(246, 394, 36, 36, { density: 8.0 / 1296, friction: 0.5, label: 'cargo' });
    cargo.plugin = { part: 'cargo', bw: 36, bh: 36, mass: 8.0 };
    Composite.add(state.world, cargo);
    H.cargo = cargo; H.onBargeSince = 0;
  }
  if (contractId === 'pontoon') {
    addTerrain(state, 'cliff', 180, 504, 360, 48); // west cliff top y=480
    addTerrain(state, 'dock', 1108, 504, 344, 48); // east dock x936..1280, top y=480 — no water gap after the channel (x360..936)
    addTerrain(state, 'anchor', 120, 480, 20, 20); // cantilever foot peg
    addTerrain(state, 'anchor', 192, 480, 20, 20); // cantilever foot peg
    // Ore cart, mass 16: girder chassis + 2 brass wheels, slow auto motor.
    const chassis = Bodies.rectangle(180, 440, 120, 14, { density: 0.0042, friction: 0.45, label: 'cart' });
    chassis.plugin = { part: 'cart', bw: 120, bh: 14 };
    const w1 = Bodies.circle(150, 470, 24, { density: 0.0036, friction: 0.92, label: 'wheel' });
    w1.plugin = { part: 'wheel', bw: 48, bh: 48 };
    const w2 = Bodies.circle(210, 470, 24, { density: 0.0036, friction: 0.92, label: 'wheel' });
    w2.plugin = { part: 'wheel', bw: 48, bh: 48 };
    const load = Bodies.rectangle(180, 416, 40, 40, { density: 0.008, friction: 0.5, label: 'ore' });
    load.plugin = { part: 'ore', bw: 40, bh: 40 };
    Composite.add(state.world, [chassis, w1, w2, load]);
    // The cart's wheels are terrain bodies, not blueprint parts — register
    // them as drive wheels so the pontoon auto-motor (0.35) actually moves it.
    state.wheels.push(w1, w2);
    for (const w of [w1, w2]) {
      Composite.add(state.world, Constraint.create({ bodyA: chassis, bodyB: w, pointA: { x: w.position.x - 180, y: 26 }, pointB: { x: 0, y: 0 }, length: 0, stiffness: 0.9, label: 'pin' }));
    }
    Composite.add(state.world, Constraint.create({ bodyA: chassis, bodyB: load, pointA: { x: 0, y: -7 }, pointB: { x: 0, y: 20 }, length: 0, stiffness: 0.9, label: 'pin' }));
    H.cart = chassis; H.cartWheels = [w1, w2];
  }
  if (contractId === 'vault') {
    addTerrain(state, 'cliff', 252, 588, 504, 56); // west ramp top y=560
    addTerrain(state, 'depot', 1060, 588, 440, 56); // east depot top y=560
  }
  if (contractId === 'kiln') {
    addTerrain(state, 'cliff', 640, 628, 1280, 56); // full ground top y=600
    addTerrain(state, 'anchor', 740, 420, 20, 20); // latch anchor peg
    addTerrain(state, 'anchor', 590, 600, 20, 20); // crane foot peg
    addTerrain(state, 'anchor', 710, 600, 20, 20); // crane foot peg
    // Brick chimney: 16 terracotta blocks in 4 tiers + dome + iron pipe.
    const blocks = [];
    const tiers = [4, 4, 4, 4];
    const widths = [264, 228, 192, 156];
    let y = 583;
    for (let t = 0; t < 4; t += 1) {
      const w = widths[t], n = tiers[t], bw = w / n;
      for (let i = 0; i < n; i += 1) {
        const b = Bodies.rectangle(852 + i * bw + bw / 2, y, bw - 3, 32, { density: 0.002, friction: 0.65, label: 'brick' });
        b.plugin = { part: 'brick', bw: bw - 3, bh: 32 };
        Composite.add(state.world, b);
        blocks.push(b);
      }
      y -= 34;
    }
    const dome = Bodies.circle(960, 430, 30, { density: 0.002, friction: 0.6, label: 'dome' });
    dome.plugin = { part: 'brick', bw: 60, bh: 60 };
    Composite.add(state.world, dome);
    blocks.push(dome);
    const pipe = Bodies.rectangle(1020, 460, 14, 120, { density: 0.003, friction: 0.5, label: 'pipe' });
    pipe.plugin = { part: 'brick', bw: 14, bh: 120 };
    Composite.add(state.world, pipe);
    blocks.push(pipe);
    H.chimney = blocks;
    H.chimneyInit = blocks.map((b) => ({ x: b.position.x, y: b.position.y }));
    H.chimneyTotalMass = blocks.reduce((s, b) => s + b.mass, 0);
  }
  if (contractId === 'cove') {
    addTerrain(state, 'cliff', 160, 588, 320, 56);
    addTerrain(state, 'dock', 1120, 588, 320, 56);
    addTerrain(state, 'island', 640, 600, 180, 32);
  }
  // Calibrated air drag on every dynamic body (terrain objects included):
  // Matter.js defaults frictionAir to 0.01, which eats 88.6% of a
  // projectile's horizontal speed at 120 Hz.
  for (const b of Composite.allBodies(state.world)) if (!b.isStatic) b.frictionAir = 0.0015;
  return H;
}

/** Strap the fling cargo to the trebuchet arm until the latch releases
 * (Space). Two pins from the crate's bottom corners to the arm surface.
 * Without them the crate creeps down the 14° arm on Matter's dynamic
 * friction and falls off before the throw. Must run AFTER
 * compileBlueprintToWorld (the arm body does not exist before it) — call
 * from loadContract, not from buildContractTerrain. Both straps leave
 * with the latch group, so the crate is free the instant the arm swings. */
export function strapCargoToArm(state, H) {
  if (!H.cargo) return 0;
  const armRec = state.records.find((r) => r.part.id === 'timber' && r.part.x1 === 108);
  if (!armRec) return 0;
  let n = 0;
  for (const cx of [228, 264]) {
    const strap = Constraint.create({
      bodyA: H.cargo, pointA: { x: cx - 246, y: 18 },
      bodyB: armRec.body, pointB: { x: cx - armRec.body.position.x, y: 412 - armRec.body.position.y },
      length: 0, stiffness: 1, damping: 0.1, label: 'strap',
    });
    Composite.add(state.world, strap);
    state.latchGroups.push(strap);
    n += 1;
  }
  // Sling: a cable from the arm tip to the crate, so the crate rides the tip
  // instead of sliding back to the pivot once the straps release at tick 36.
  // It lets go automatically when the arm passes -0.5 rad (stepTick).
  const sling = Constraint.create({
    bodyA: armRec.body, pointA: { x: 288 - armRec.body.position.x, y: 408 - armRec.body.position.y },
    bodyB: H.cargo, pointB: { x: 0, y: 0 },
    length: 44, stiffness: 0.9, damping: 0.1, label: 'sling',
  });
  sling.plugin = { rest: 44, fMax: 10000, baseStiffness: 0.9 };
  Composite.add(state.world, sling);
  const rec = { c: sling, fMax: 10000, partId: 'sling', rest: 44, stress: 0, hold: 0, kind: 'cable' };
  state.constraints.push(rec);
  state.slingRec = rec;
  return n + 1;
}

/** Goal check per contract. Returns {done, progress, toppledPct}. */
export function evaluateContractGoal(contract, state, H) {
  if (contract.id === 'fling' && H.cargo && H.barge) {
    const on = Math.abs(H.cargo.position.x - H.barge.position.x) < 108 && Math.abs(H.cargo.position.y - H.barge.position.y) < 40;
    H.onBargeSince = on ? (H.onBargeSince ?? 0) + 1 : 0;
    const done = (H.onBargeSince ?? 0) >= 72; // 1.2 s at 60 ticks/s
    return { done, progress: Math.min(1, (H.onBargeSince ?? 0) / 72), toppledPct: 0 };
  }
  if (contract.id === 'pontoon' && H.cart) {
    // The cart must be ON the dock (chassis y ~440), not merely past x936
    // while falling through the water gap — the preset is a partial pontoon
    // and the player must build the missing span before the cart can cross.
    const onDock = H.cart.position.x > 936 && H.cart.position.y < 520;
    return { done: onDock, progress: Math.max(0, Math.min(1, (H.cart.position.x - 180) / 756)), toppledPct: 0 };
  }
  if (contract.id === 'vault') {
    const chassis = state.records.find((r) => !r.broken && r.body?.plugin?.part === 'girder' && r.part.id === 'girder' && r.part.x1 === 180);
    const x = chassis?.body?.position.x ?? 0;
    const intact = Boolean(chassis);
    return { done: x > 890 && intact, progress: Math.max(0, Math.min(1, (x - 180) / 710)), toppledPct: 0 };
  }
  if (contract.id === 'kiln' && H.chimney) {
    // Toppled = mass that has actually MOVED below the line (displaced > 40 px
    // or tipped > 0.25 rad) — blocks merely resting low in the stack do not count.
    let below = 0;
    H.chimney.forEach((b, i) => {
      const init = H.chimneyInit[i];
      const moved = Math.abs(b.position.x - init.x) > 40 || Math.abs(b.position.y - init.y) > 40 || Math.abs(b.angle) > 0.25;
      if (b.position.y > 456 && moved) below += b.mass;
    });
    const pct = Math.round((below / H.chimneyTotalMass) * 100);
    return { done: pct >= 85, progress: pct / 100, toppledPct: pct };
  }
  return { done: false, progress: 0, toppledPct: 0 };
}

export function computeContractScore(contract, metrics) {
  if (!Number.isFinite(contract.parBudget)) return 0;
  return 1000
    + Math.max(0, contract.parBudget - metrics.spent) * 2
    + Math.round(metrics.integrityPct * 5)
    + Math.max(0, Math.round((contract.parTime - metrics.tClear) * 30));
}
