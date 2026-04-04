import type { FlowConfig, Particle, Portal, SpaceConfig } from "./types";
import { randInt, randRange } from "./utils";
import { inWall, nearPortal, portalSpawnPoint, tryMove } from "./space";
import { sampleFlowField, type FlowField } from "./flowField";

// ─── Constants ────────────────────────────────────────────────────────────────

/**
 * How far inward (px, in space coordinates) from the portal boundary
 * the particle must travel before transitioning from `enter` → `wander`.
 */
const ENTER_DEPTH = 20;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Signed inward distance from a portal boundary to (x, y).
 * Positive = inside the space, negative = outside.
 *
 * For a left-wall portal (nx=-1): inwardDist = x
 * For a right-wall portal (nx= 1): inwardDist = spaceWidth - x
 */
function inwardDist(x: number, y: number, portal: Portal): number {
  return (x - portal.x) * -portal.nx + (y - portal.y) * -portal.ny;
}

/**
 * Pick an exit portal for the transition from `wander` → `exit`.
 * Considers `entryAllowsExit` — if true, entry portals other than the
 * particle's own entry are also candidates.
 * Returns `null` when no candidate exists.
 */
function pickExitPortal(
  cfg: FlowConfig,
  space: SpaceConfig,
  entryPortal: Portal,
): Portal | null {
  const candidates = cfg.entryAllowsExit
    ? [...space.exits, ...space.entries.filter((e) => e !== entryPortal)]
    : space.exits;

  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

// ─── Flow-biased direction ────────────────────────────────────────────────────

/**
 * Pick a new velocity direction blended between a random angle and the
 * direction toward the nearest exit portal.
 *
 * `bias` ∈ [0, 1]: 0 = fully random, 1 = straight toward exit.
 * Returns {vx, vy} at the given `speed`.
 */
function biasedDirection(
  px: number,
  py: number,
  speed: number,
  bias: number,
  space: SpaceConfig,
  entryPortal: Portal,
  cfg: FlowConfig,
): { vx: number; vy: number } {
  const candidates = cfg.entryAllowsExit
    ? [...space.exits, ...space.entries.filter((e) => e !== entryPortal)]
    : space.exits;

  let tx = 0;
  let ty = 0;

  if (candidates.length > 0) {
    let best = candidates[0];
    let bestDist = Infinity;
    for (const c of candidates) {
      const dx = c.x - px;
      const dy = c.y - py;
      if (dx * dx + dy * dy < bestDist) {
        bestDist = dx * dx + dy * dy;
        best = c;
      }
    }
    const dx = best.x - px;
    const dy = best.y - py;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > 0.5) {
      tx = dx / dist;
      ty = dy / dist;
    }
  }

  const angle = randRange(0, Math.PI * 2);
  const rx = Math.cos(angle);
  const ry = Math.sin(angle);

  const mx = bias * tx + (1 - bias) * rx;
  const my = bias * ty + (1 - bias) * ry;
  const len = Math.sqrt(mx * mx + my * my);

  if (len < 0.001) {
    return { vx: rx * speed, vy: ry * speed };
  }
  return { vx: (mx / len) * speed, vy: (my / len) * speed };
}

// ─── Spawn ────────────────────────────────────────────────────────────────────

/**
 * Create a fresh particle at the given entry portal.
 * Initial velocity points inward along the portal's inward normal.
 * Wander duration and turn interval are randomised from config ranges.
 */
export function spawnParticle(
  portal: Portal,
  cfg: FlowConfig,
  space: SpaceConfig,
): Particle {
  const wallR = cfg.particleRadius + cfg.wallMargin;
  let spawnPos = portalSpawnPoint(portal, cfg.particleRadius);
  for (
    let attempt = 0;
    attempt < 10 && inWall(spawnPos.x, spawnPos.y, wallR, space.walls);
    attempt++
  ) {
    spawnPos = portalSpawnPoint(portal, cfg.particleRadius);
  }
  const { x, y } = spawnPos;
  const speed = randRange(cfg.speedMin, cfg.speedMax);

  return {
    x,
    y,
    // Inward direction = opposite of outward normal
    vx: -portal.nx * speed,
    vy: -portal.ny * speed,
    phase: "enter",
    wanderFrames: 0,
    // wanderMin/Max in seconds → frames at 60 fps
    wanderTarget: Math.round(randRange(cfg.wanderMin, cfg.wanderMax) * 60),
    turnFrames: randInt(cfg.turnIntervalMin, cfg.turnIntervalMax),
    entryPortal: portal,
    exitPortal: null,
    trail: [],
    resetTimer: 0,
    stuckFrames: 0,
    anchorX: x,
    anchorY: y,
  };
}

// ─── Per-phase update functions ───────────────────────────────────────────────

function updateEnter(
  p: Particle,
  cfg: FlowConfig,
  space: SpaceConfig,
): Particle {
  const moved = tryMove(
    p.x,
    p.y,
    p.vx,
    p.vy,
    space,
    cfg.particleRadius,
    cfg.wallMargin,
  );

  if (inwardDist(moved.x, moved.y, p.entryPortal) >= ENTER_DEPTH) {
    const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    const dir = biasedDirection(moved.x, moved.y, speed, cfg.flowBias, space, p.entryPortal, cfg);
    return {
      ...p,
      x: moved.x,
      y: moved.y,
      vx: dir.vx,
      vy: dir.vy,
      phase: "wander",
    };
  }

  return { ...p, x: moved.x, y: moved.y, vx: moved.vx, vy: moved.vy };
}

function updateWander(
  p: Particle,
  cfg: FlowConfig,
  space: SpaceConfig,
  flowField: FlowField,
): Particle {
  // Derive current speed from existing velocity so acceleration is preserved.
  const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || cfg.speedMin;

  // Sample the pre-built flow field for the base direction at this cell.
  const cell = sampleFlowField(flowField, p.x, p.y, cfg.spaceWidth, cfg.spaceHeight);

  // particleNoiseStrength is a fraction of speed: each frame we add a random
  // offset vector with magnitude up to that fraction, sampled uniformly in a
  // disk (stronger angular spread than independent per-axis noise).
  const noiseFrac = cfg.particleNoiseStrength ?? 0.14;
  const rMax = noiseFrac * speed;
  const r = rMax * Math.sqrt(Math.random());
  const theta = Math.random() * Math.PI * 2;
  const jx = Math.cos(theta) * r;
  const jy = Math.sin(theta) * r;
  const vx = cell.vx * speed + jx;
  const vy = cell.vy * speed + jy;

  // turnFrames is no longer used to steer in wander (flow field is sampled every
  // frame), but we preserve the field in particle state for exit phase use.
  const turnFrames = p.turnFrames;

  // Natural exit: if wander time exceeded, check whether the particle's
  // current movement would cross any exit portal — let it leave naturally
  // instead of forcing a directed exit phase.
  const wanderFrames = p.wanderFrames + 1;
  if (wanderFrames >= p.wanderTarget) {
    const candidates = cfg.entryAllowsExit
      ? [...space.exits, ...space.entries.filter((e) => e !== p.entryPortal)]
      : space.exits;

    const crossed = checkExitCrossing(
      p.x, p.y, vx, vy, candidates, cfg.particleRadius,
    );
    if (crossed) {
      return {
        ...p,
        x: p.x + vx,
        y: p.y + vy,
        vx,
        vy,
        phase: 'done',
        resetTimer: cfg.resetDelay,
      };
    }
  }

  const moved = tryMove(
    p.x,
    p.y,
    vx,
    vy,
    space,
    cfg.particleRadius,
    cfg.wallMargin,
  );

  // After wanderTarget, transition to gentle exit-seeking phase
  if (wanderFrames >= p.wanderTarget) {
    const exitPortal = pickExitPortal(cfg, space, p.entryPortal);

    if (!exitPortal) {
      return {
        ...p,
        x: moved.x,
        y: moved.y,
        vx: moved.vx,
        vy: moved.vy,
        turnFrames,
        wanderFrames: 0,
        wanderTarget: Math.round(randRange(cfg.wanderMin, cfg.wanderMax) * 60),
      };
    }

    return {
      ...p,
      x: moved.x,
      y: moved.y,
      vx: moved.vx,
      vy: moved.vy,
      turnFrames,
      wanderFrames,
      phase: "exit",
      exitPortal,
    };
  }

  return {
    ...p,
    x: moved.x,
    y: moved.y,
    vx: moved.vx,
    vy: moved.vy,
    wanderFrames,
    turnFrames,
  };
}

/**
 * Check whether position (x, y) with velocity (vx, vy) would cross any
 * candidate exit portal this frame.  Returns the portal if so, else null.
 */
function checkExitCrossing(
  x: number,
  y: number,
  vx: number,
  vy: number,
  portals: Portal[],
  particleRadius: number,
): Portal | null {
  const intX = x + vx;
  const intY = y + vy;
  for (const portal of portals) {
    if (
      inwardDist(intX, intY, portal) <= particleRadius &&
      nearPortal(intX, intY, portal)
    ) {
      return portal;
    }
  }
  return null;
}

function updateExit(
  p: Particle,
  cfg: FlowConfig,
  space: SpaceConfig,
): Particle {
  const { exitPortal } = p;
  if (!exitPortal) {
    return { ...p, phase: "done", resetTimer: cfg.resetDelay };
  }

  let { vx, vy } = p;
  let turnFrames = p.turnFrames - 1;
  const speed = Math.sqrt(vx * vx + vy * vy) || cfg.speedMin;

  // Stronger bias toward exit than wander phase — ensures convergence
  if (turnFrames <= 0) {
    const exitBias = Math.min(cfg.flowBias + 0.25, 0.85);
    const dx = exitPortal.x - p.x;
    const dy = exitPortal.y - p.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist > 0.5) {
      const tx = dx / dist;
      const ty = dy / dist;
      const angle = randRange(0, Math.PI * 2);
      const mx = exitBias * tx + (1 - exitBias) * Math.cos(angle);
      const my = exitBias * ty + (1 - exitBias) * Math.sin(angle);
      const len = Math.sqrt(mx * mx + my * my);
      vx = len > 0 ? (mx / len) * speed : tx * speed;
      vy = len > 0 ? (my / len) * speed : ty * speed;
    } else {
      vx = exitPortal.nx * speed;
      vy = exitPortal.ny * speed;
    }
    turnFrames = randInt(cfg.turnIntervalMin, cfg.turnIntervalMax);
  }

  // Check exit BEFORE tryMove — particle crosses the portal boundary
  const crossedPortal = checkExitCrossing(
    p.x, p.y, vx, vy, [exitPortal], cfg.particleRadius,
  );
  if (crossedPortal) {
    return {
      ...p,
      x: p.x + vx,
      y: p.y + vy,
      vx,
      vy,
      phase: "done",
      resetTimer: cfg.resetDelay,
    };
  }

  const moved = tryMove(p.x, p.y, vx, vy, space, cfg.particleRadius, cfg.wallMargin);
  return { ...p, x: moved.x, y: moved.y, vx: moved.vx, vy: moved.vy, turnFrames };
}

function updateDone(
  p: Particle,
  cfg: FlowConfig,
  space: SpaceConfig,
): Particle {
  if (p.resetTimer > 0) {
    return { ...p, resetTimer: p.resetTimer - 1 };
  }
  // Respawn at the same entry portal
  return spawnParticle(p.entryPortal, cfg, space);
}

// ─── Main entry point ─────────────────────────────────────────────────────────

/**
 * Advance a particle by one frame.
 *
 * State machine:
 *   enter → wander → exit → done → (respawn) → enter …
 *
 * The current position is prepended to `trail` before any movement,
 * then the trail is capped at `cfg.trailLength`.
 * When `showTrail` is false the trail is kept empty to save memory.
 */
/**
 * If a particle stays within STUCK_RADIUS of its anchor for STUCK_LIMIT
 * consecutive frames, it is force-respawned.  This catches both truly
 * frozen particles AND those oscillating in a tiny zone near walls.
 */
const STUCK_RADIUS = 12;
const STUCK_LIMIT = 120;

export function updateParticle(
  p: Particle,
  cfg: FlowConfig,
  space: SpaceConfig,
  flowField: FlowField,
): Particle {
  // Distance-based trail sampling: only record a new point when the particle
  // has moved far enough from the last recorded position.  This keeps dots
  // evenly spaced and allows the trail to cover the entire journey.
  let trail: { x: number; y: number }[];
  if (cfg.showTrail) {
    const last = p.trail.length > 0 ? p.trail[p.trail.length - 1] : null;
    const dx = last ? p.x - last.x : Infinity;
    const dy = last ? p.y - last.y : Infinity;
    const minDist = cfg.particleRadius * 3;
    if (dx * dx + dy * dy >= minDist * minDist) {
      trail = [...p.trail, { x: p.x, y: p.y }];
      if (trail.length > cfg.trailLength) {
        trail = trail.slice(trail.length - cfg.trailLength);
      }
    } else {
      trail = p.trail;
    }
  } else {
    trail = [];
  }

  const withTrail: Particle = { ...p, trail };

  let next: Particle;
  switch (p.phase) {
    case "enter":
      next = updateEnter(withTrail, cfg, space);
      break;
    case "wander":
      next = updateWander(withTrail, cfg, space, flowField);
      break;
    case "exit":
      next = updateExit(withTrail, cfg, space);
      break;
    case "done":
      next = updateDone(withTrail, cfg, space);
      break;
  }

  if (next.phase === "done") {
    return { ...next, stuckFrames: 0 };
  }

  const dxA = next.x - p.anchorX;
  const dyA = next.y - p.anchorY;
  const distFromAnchor = Math.sqrt(dxA * dxA + dyA * dyA);

  if (distFromAnchor > STUCK_RADIUS) {
    return { ...next, stuckFrames: 0, anchorX: next.x, anchorY: next.y };
  }

  const stuckFrames = p.stuckFrames + 1;
  if (stuckFrames >= STUCK_LIMIT) {
    return spawnParticle(p.entryPortal, cfg, space);
  }
  return { ...next, stuckFrames };
}
