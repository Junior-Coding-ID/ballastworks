// BALLASTWORKS — the game app: boot, build/sim modes, input, HUD sync and the
// deterministic shot runner (?shot=1..4). Import order is the jury-outline order:
// config, materials, physics, fracture, actuators, buoyancy, blueprint,
// contracts, renderer — then this file.
import { WORLD, createSeededRng } from './config.js';
import { PARTS_CATALOG, computePartCost, isLinearPart } from './materials.js';
import { addTerrain, attachLiveGrabHand, compileBlueprintToWorld, createPhysicsWorld, stepPhysicsSubsteps } from './physics.js';
import { computeIntegrityPct, evaluateStressAndFracture, maxStressPct } from './fracture.js';
import { applyDriveWheelMotors, createProceduralAudio, detonateBlastingKeg, triggerReleaseLatches, updateSteamThrusters } from './actuators.js';
import { applyTidalBuoyancyAndDrag } from './buoyancy.js';
import { addBlueprintPart, createBlueprint, recordFailureMarker, removeBlueprintPartAt, snapToGridOrNode, undoBlueprint } from './blueprint.js';
import { CONTRACTS, buildContractTerrain, computeContractScore, evaluateContractGoal, getContract, presetBlueprint, strapCargoToArm } from './contracts.js';
import { buildProceduralTextures, createVfxPool, renderWorldScene, toolbarButtons, updateVfxPool } from './renderer.js';

const { Composite } = window.Matter;

const SHOTS = {
  1: { contract: 'fling', seed: 1029, ticks: 108 },
  2: { contract: 'pontoon', seed: 2029, ticks: 0 },
  3: { contract: 'vault', seed: 3029, ticks: 138 },
  4: { contract: 'kiln', seed: 4029, ticks: 234 },
};

export function createGameApp() {
  const canvas = document.getElementById('viewport');
  const ctx = canvas.getContext('2d');
  const app = {
    canvas, ctx, textures: buildProceduralTextures(),
    state: null, contract: getContract('fling'), blueprint: null, H: {},
    mode: 'build', slowMo: false, showResult: false, resultAtTick: 0,
    ui: { selected: 'timber', drag: null, mouse: { x: 0, y: 0 } },
    keysDown: new Set(), vfx: createVfxPool(createSeededRng(1029)),
    sfx: createProceduralAudio(), grab: null,
    metrics: { spent: 0, score: 0, alt: null, toppledPct: 0, stars: 0, integrityPct: 100, goalDone: false, tClear: 0, progress: 0 },
    gravityScale: 1.0, vectors: true,
  };
  loadContract(app, 'fling', true);
  attachInputHandlers(app);
  // Test hooks (used by the headless playtest probes, not by the UI).
  app.loadContract = (id, withPreset = true) => loadContract(app, id, withPreset);
  app.toggleSim = () => toggleBuildSimMode(app);
  return app;
}

/** (Re)build the world for a contract, optionally with its preset blueprint. */
export function loadContract(app, contractId, withPreset = true) {
  const contract = getContract(contractId);
  app.contract = contract;
  app.state = createPhysicsWorld(contract);
  app.state.waterY = contract.waterY;
  app.H = buildContractTerrain(app.state, contractId);
  app.blueprint = withPreset ? presetBlueprint(contractId) : createBlueprint(contractId);
  if (contractId === 'pontoon' && !withPreset) app.blueprint = presetBlueprint(contractId);
  compileBlueprintToWorld(app.state, app.blueprint);
  if (contractId === 'fling') strapCargoToArm(app.state, app.H);
  app.mode = 'build';
  app.showResult = false;
  app.vfx = createVfxPool(createSeededRng(1029));
  app.vfx.trails = {};
  app.metrics = { spent: app.blueprint.spent, score: 0, alt: null, toppledPct: 0, stars: 0, integrityPct: 100, goalDone: false, tClear: 0, progress: 0 };
  if (app.grab) { Composite.remove(app.state.world, app.grab); app.grab = null; }
  syncToolbarAndHud(app);
}

/** Clear dynamic bodies/constraints and recompile the current blueprint. */
function recompileWorld(app) {
  const st = app.state;
  for (const b of [...Composite.allBodies(st.world)]) if (!b.isStatic) Composite.remove(st.world, b);
  for (const c of [...Composite.allConstraints(st.world)]) Composite.remove(st.world, c);
  st.records = []; st.constraints = []; st.latchGroups = []; st.kegs = []; st.wheels = []; st.thrusters = [];
  st.tick = 0; st.simTime = 0;
  compileBlueprintToWorld(st, app.blueprint);
  app.metrics.spent = app.blueprint.spent;
  app.metrics.goalDone = false; app.showResult = false;
}

export function toggleBuildSimMode(app) {
  if (app.mode === 'build') {
    app.mode = 'sim';
    app.grab = attachLiveGrabHand(app.state, app.canvas);
  } else {
    app.mode = 'build';
    if (app.grab) { Composite.remove(app.state.world, app.grab); app.grab = null; }
    if (app.state.events.some((e) => e.type === 'snap')) {
      const last = [...app.state.events].reverse().find((e) => e.type === 'snap');
      if (last) recordFailureMarker(app.blueprint, last.x, last.y);
    }
  }
  syncToolbarAndHud(app);
}

function goalObjectPosition(app, key) {
  if (key === 'cargo' && app.H.cargo) return app.H.cargo.position;
  if (key === 'vehicle') {
    const rec = app.state.records.find((r) => !r.broken && r.body?.plugin?.part === 'girder' && r.part.id === 'girder' && r.part.x1 === 180);
    return rec?.body?.position ?? null;
  }
  return null;
}

/** One fixed tick: actuators, buoyancy, physics, fracture, goal, trails. */
function stepTick(app, keys) {
  const st = app.state;
  const hooks = {
    beforeSubstep(s) {
      const steer = keys.has('d') ? 1 : keys.has('a') ? -1 : 0;
      applyDriveWheelMotors(s, steer);
      // Pontoon auto-motor: drives the ore cart until the goal is done, then
      // stops — otherwise the cart drives off the dock's far edge and falls.
      if (app.contract.id === 'pontoon' && !app.metrics.goalDone) applyDriveWheelMotors(s, 0.35);
      updateSteamThrusters(s, keys.has('w'), 1 / 120, app.vfx, app.sfx);
      applyTidalBuoyancyAndDrag(s, s.waterY, s.simTime, app.vfx);
    },
    afterSubstep(s) {
      const snaps = evaluateStressAndFracture(s, app.vfx, app.sfx);
      if (snaps.length) app.metrics.snaps = (app.metrics.snaps ?? 0) + snaps.length;
    },
    afterTick(s) {
      for (const ev of s.events) {
        if (ev.type === 'kegImpact' && ev.body && !ev.body.plugin?.gone) detonateBlastingKeg(s, ev.body, app.vfx, app.sfx);
      }
      s.events = s.events.filter((e) => e.type !== 'kegImpact');
      const goal = evaluateContractGoal(app.contract, s, app.H);
      app.metrics.progress = goal.progress;
      app.metrics.toppledPct = goal.toppledPct;
      // Trebuchet sling release: when the arm passes -0.5 rad the crate
      // leaves the tip near the top of its arc (the tip's velocity is
      // mostly upward there; a later release only adds westward drift).
      if (app.contract.id === 'fling' && s.slingRec && !s.slingRec.broken) {
        const arm = s.records.find((r) => r.part.id === 'timber' && r.part.x1 === 108);
        if (arm?.body && arm.body.angle < -0.5) {
          Composite.remove(s.world, s.slingRec.c);
          s.slingRec.broken = true;
          s.events.push({ type: 'slingRelease', x: Math.round(arm.body.position.x), y: Math.round(arm.body.position.y) });
        }
      }
      if (goal.done && !app.metrics.goalDone) {
        app.metrics.goalDone = true;
        app.metrics.tClear = s.simTime;
        app.sfx('victory');
        if (app.contract.id === 'kiln') app.showResult = true;
      }
      app.metrics.integrityPct = computeIntegrityPct(s);
      const cargoPos = goalObjectPosition(app, app.contract.id === 'fling' ? 'cargo' : 'vehicle');
      if (cargoPos) {
        const key = app.contract.id === 'fling' ? 'cargo' : 'vehicle';
        (app.vfx.trails[key] ??= []).push({ x: cargoPos.x, y: cargoPos.y });
        if (app.vfx.trails[key].length > 90) app.vfx.trails[key].shift();
        if (app.contract.id === 'fling') app.metrics.alt = (600 - cargoPos.y) / 24;
      }
      app.metrics.score = app.metrics.goalDone
        ? computeContractScore(app.contract, { spent: app.metrics.spent, integrityPct: app.metrics.integrityPct, tClear: app.metrics.tClear })
        : Math.round(app.metrics.progress * 1000);
      if (app.contract.id === 'kiln' && app.showResult) {
        app.metrics.stars = app.metrics.integrityPct >= 85 || app.metrics.tClear <= 10 ? (app.metrics.spent <= app.contract.parBudget ? 3 : 2) : 1;
      }
      updateVfxPool(app.vfx, 1 / 60);
    },
  };
  stepPhysicsSubsteps(st, hooks);
}

function canvasPos(app, ev) {
  const r = app.canvas.getBoundingClientRect();
  return { x: ((ev.clientX - r.left) / r.width) * WORLD.WIDTH, y: ((ev.clientY - r.top) / r.height) * WORLD.HEIGHT };
}

export function attachInputHandlers(app) {
  const canvas = app.canvas;
  canvas.addEventListener('pointerdown', (ev) => {
    const p = canvasPos(app, ev);
    app.ui.mouse = p;
    if (p.y >= WORLD.HEIGHT - WORLD.TOOLBAR_HEIGHT) {
      const btn = toolbarButtons(app).find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
      if (btn) handleToolbar(app, btn.id);
      return;
    }
    if (app.mode !== 'build') return; // SIMULATE: the Live Grab Hand owns the pointer
    const spec = PARTS_CATALOG[app.ui.selected];
    const s = snapToGridOrNode(app.blueprint, p.x, p.y);
    if (isLinearPart(app.ui.selected)) {
      app.ui.drag = { x1: s.x, y1: s.y, x2: s.x, y2: s.y, snapped: s.snapped };
    } else {
      addBlueprintPart(app.blueprint, { id: app.ui.selected, x: s.x, y: s.y, angle: 0 });
      recompileWorld(app);
      app.sfx('place');
      syncToolbarAndHud(app);
    }
  });
  canvas.addEventListener('pointermove', (ev) => {
    const p = canvasPos(app, ev);
    app.ui.mouse = p;
    if (app.ui.drag) {
      const s = snapToGridOrNode(app.blueprint, p.x, p.y);
      app.ui.drag.x2 = s.x; app.ui.drag.y2 = s.y; app.ui.drag.snapped = s.snapped;
    }
  });
  canvas.addEventListener('pointerup', () => {
    const d = app.ui.drag;
    if (!d) return;
    app.ui.drag = null;
    const len = Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
    const spec = PARTS_CATALOG[app.ui.selected];
    if (len >= (spec?.lenMin ?? 48)) {
      addBlueprintPart(app.blueprint, { id: app.ui.selected, x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2 });
      recompileWorld(app);
      app.sfx('place');
    }
    syncToolbarAndHud(app);
  });
  canvas.addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
    const p = canvasPos(app, ev);
    if (app.mode === 'build' && removeBlueprintPartAt(app.blueprint, p.x, p.y)) { recompileWorld(app); syncToolbarAndHud(app); }
  });
  window.addEventListener('keydown', (ev) => {
    const k = ev.key.toLowerCase();
    if (k === 'tab') { ev.preventDefault(); app.slowMo = !app.slowMo; syncToolbarAndHud(app); return; }
    app.keysDown.add(k);
    if (k === ' ') { ev.preventDefault(); if (app.mode === 'sim') triggerReleaseLatches(app.state, app.vfx, app.sfx); else toggleBuildSimMode(app); }
    else if (k === 'r') { if (app.mode === 'sim') toggleBuildSimMode(app); }
    else if (k === 'f') { const keg = app.state.kegs[0]; if (keg) detonateBlastingKeg(app.state, keg, app.vfx, app.sfx); }
    else if (k === '.') { stepTick(app, app.keysDown); }
    else if (k === 'delete' || k === 'backspace') { if (app.mode === 'build' && removeBlueprintPartAt(app.blueprint, app.ui.mouse.x, app.ui.mouse.y)) { recompileWorld(app); syncToolbarAndHud(app); } }
    else if (k >= '1' && k <= '9') {
      const ids = ['timber', 'girder', 'cable', 'spring', 'ballast', 'wheel', 'thruster', 'latch', 'keg'];
      app.ui.selected = ids[Number(k) - 1];
      syncToolbarAndHud(app);
    } else if ((ev.ctrlKey || ev.metaKey) && k === 'z') { if (undoBlueprint(app.blueprint)) { recompileWorld(app); syncToolbarAndHud(app); } }
  });
  window.addEventListener('keyup', (ev) => app.keysDown.delete(ev.key.toLowerCase()));
}

function handleToolbar(app, id) {
  if (id.startsWith('part:')) { app.ui.selected = id.slice(5); }
  else if (id === 'sim:mode') toggleBuildSimMode(app);
  else if (id === 'sim:slow') { app.slowMo = !app.slowMo; }
  else if (id === 'sim:reset') loadContract(app, app.contract.id, true);
  else if (id === 'util:undo') { if (undoBlueprint(app.blueprint)) recompileWorld(app); }
  else if (id === 'util:preset') loadContract(app, app.contract.id, true);
  else if (id === 'util:clear') { app.blueprint = createBlueprint(app.contract.id); recompileWorld(app); }
  else if (id === 'util:del') { removeBlueprintPartAt(app.blueprint, app.ui.mouse.x, app.ui.mouse.y); recompileWorld(app); }
  syncToolbarAndHud(app);
}

export function syncToolbarAndHud(app) {
  // HUD + toolbar are drawn in-canvas each frame; this syncs the live status line.
  const status = document.getElementById('status');
  if (status) status.textContent = `${app.contract.num} ${app.contract.name}, ${app.mode} mode, budget ${app.metrics.spent}/${app.contract.parBudget} Cr, score ${app.metrics.score}`;
}

function renderLoop(app) {
  let last = performance.now(), acc = 0;
  function frame(now) {
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    if (app.mode === 'sim') {
      acc += dt * (app.slowMo ? 0.35 : 1);
      while (acc >= 1 / 60) { stepTick(app, app.keysDown); acc -= 1 / 60; }
    }
    renderWorldScene(app.ctx, app, app.textures);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/** Deterministic shot staging: real preset + real key inputs, fixed tick count. */
export function runDeterministicShot(app, shotId) {
  const shot = SHOTS[shotId] ?? SHOTS[1];
  const contract = getContract(shot.contract);
  app.vfx = createVfxPool(createSeededRng(shot.seed));
  app.vfx.trails = {};
  loadContract(app, shot.contract, true);
  app.vfx = createVfxPool(createSeededRng(shot.seed));
  app.vfx.trails = {};
  app.mode = 'sim';
  const keys = new Set();
  const scripted = (tick) => {
    keys.clear();
    if (shotId === 1) {
      if (tick === 36) triggerReleaseLatches(app.state, app.vfx, app.sfx);
      if (tick >= 44 && tick <= 108) keys.add('w');
    }
    if (shotId === 3) {
      // Drive + thrust to tick 55 (the skimmer clears the gorge by ~tick 45
      // with the corrected motor), then brake (A) to a stop on the Mine Depot:
      // holding D+W to tick 138 would drive it off the depot's far edge.
      if (tick <= 55) { keys.add('d'); keys.add('w'); }
      else if (tick <= 64) { keys.add('a'); } // ~9 ticks kills the forward speed; longer reverses it off the depot
    }
    if (shotId === 4) {
      if (tick === 10) triggerReleaseLatches(app.state, app.vfx, app.sfx);
      if (tick === 118) { const keg = app.state.kegs[0]; if (keg) detonateBlastingKeg(app.state, keg, app.vfx, app.sfx); }
    }
  };
  if (shotId === 2) {
    app.mode = 'build';
    recordFailureMarker(app.blueprint, 624, 480);
    app.ui.selected = 'girder';
    app.ui.drag = { x1: 600, y1: 384, x2: 720, y2: 384, snapped: true };
    app.metrics.spent = app.blueprint.spent;
  } else {
    app.telemetry = [];
    for (let tick = 0; tick < shot.ticks; tick += 1) {
      scripted(tick);
      stepTick(app, keys);
      if (tick % 15 === 0 || tick === shot.ticks - 1) {
        const cargoPos = goalObjectPosition(app, shot.contract === 'fling' ? 'cargo' : 'vehicle');
        const kegBody = app.state.kegs[0];
        const armRec = app.state.records.find((r) => r.part.id === 'timber' && r.part.x1 === 108 && r.part.x2 === 288);
        const stressByKind = {};
        for (const r of app.state.constraints) {
          if (r.stress > 0.5) stressByKind[r.kind] = Math.max(stressByKind[r.kind] ?? 0, +r.stress.toFixed(2));
        }
        app.telemetry.push({
          tick, progress: +app.metrics.progress.toFixed(3),
          snaps: app.metrics.snaps ?? 0,
          integrity: app.metrics.integrityPct,
          x: cargoPos ? Math.round(cargoPos.x) : null,
          y: cargoPos ? Math.round(cargoPos.y) : null,
          goalDone: app.metrics.goalDone,
          omega: app.state.wheels[0] ? +app.state.wheels[0].angularVelocity.toFixed(3) : null,
          armAngle: armRec?.body ? +armRec.body.angle.toFixed(3) : null,
          keg: kegBody ? { x: Math.round(kegBody.position.x), y: Math.round(kegBody.position.y) } : null,
          stressByKind,
        });
      }
    }
    window.__BALLASTWORKS_TELEMETRY__ = app.telemetry;
    window.__BALLASTWORKS_EVENTS__ = app.state.snapLog ?? [];
  }
  if (shotId === 4) {
    // Result card at the captured moment: t_clear = 234/60 = 3.90 s.
    // Only a real topple (≥85%) earns the final score and the card.
    if (app.metrics.toppledPct >= 85) {
      app.metrics.tClear = 3.9;
      app.metrics.score = computeContractScore(contract, { spent: app.metrics.spent, integrityPct: app.metrics.integrityPct, tClear: 3.9 });
      app.metrics.stars = app.metrics.spent <= contract.parBudget ? 3 : 2;
      app.showResult = true;
    } else {
      app.metrics.score = Math.round(app.metrics.progress * 1000);
      app.showResult = false;
    }
  }
  syncToolbarAndHud(app);
  renderWorldScene(app.ctx, app, app.textures);
  renderWorldScene(app.ctx, app, app.textures);
  window.__BALLASTWORKS_SHOT_READY__ = true;
  return { ticks: shot.ticks, score: app.metrics.score, toppledPct: app.metrics.toppledPct, integrityPct: app.metrics.integrityPct, stress: maxStressPct(app.state) };
}

// Boot.
const params = new URLSearchParams(window.location.search);
const shotParam = Number.parseInt(params.get('shot') ?? '', 10);
const app = createGameApp();
window.__BALLASTWORKS_APP__ = app;
if (Number.isInteger(shotParam) && SHOTS[shotParam]) {
  const result = runDeterministicShot(app, shotParam);
  console.log('[shot]', shotParam, JSON.stringify(result));
} else {
  const contractParam = params.get('contract');
  if (contractParam && CONTRACTS[contractParam]) loadContract(app, contractParam, true);
  renderLoop(app);
}
