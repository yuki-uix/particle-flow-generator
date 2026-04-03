import type { FlowConfig, Portal, SpaceConfig, Wall } from './types';
import { randRange } from './utils';

// ─── Build ────────────────────────────────────────────────────────────────────

/**
 * Derive a SpaceConfig from the full FlowConfig.
 * All coordinates inside SpaceConfig are in **space coordinates**
 * (origin at top-left of the rectangle, before applying offsetX/offsetY).
 */
export function buildSpaceConfig(cfg: FlowConfig): SpaceConfig {
  return {
    width: cfg.spaceWidth,
    height: cfg.spaceHeight,
    offsetX: cfg.offsetX,
    offsetY: cfg.offsetY,
    walls: cfg.walls,
    entries: cfg.entries,
    exits: cfg.exits,
  };
}

// ─── Bounds ───────────────────────────────────────────────────────────────────

/**
 * Return true when (x, y) is strictly inside the space rectangle,
 * shrunk by `radius` on every side so a circle never overlaps the boundary.
 */
export function inBounds(
  x: number,
  y: number,
  space: SpaceConfig,
  radius = 0,
): boolean {
  return (
    x >= radius &&
    x <= space.width - radius &&
    y >= radius &&
    y <= space.height - radius
  );
}

// ─── Wall geometry ────────────────────────────────────────────────────────────

/** Squared distance from point (px, py) to the closest point on segment (x1,y1)→(x2,y2). */
function distToSegmentSq(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return (px - x1) ** 2 + (py - y1) ** 2;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return (px - (x1 + t * dx)) ** 2 + (py - (y1 + t * dy)) ** 2;
}

/**
 * Return true when a circle at (x, y) with the given radius overlaps
 * any wall segment.
 */
export function inWall(
  x: number,
  y: number,
  radius: number,
  walls: Wall[],
): boolean {
  const rSq = radius * radius;
  for (const w of walls) {
    if (distToSegmentSq(x, y, w.x1, w.y1, w.x2, w.y2) < rSq) return true;
  }
  return false;
}

// ─── Movement ─────────────────────────────────────────────────────────────────

export interface MoveResult {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/**
 * Attempt to advance a particle by (vx, vy), respecting walls and bounds.
 *
 * `wallMargin` extends the collision zone around internal walls so particles
 * bounce before visually touching the wall (e.g. 20 px clearance).
 *
 * Priority:
 *   1. Full move (vx, vy)
 *   2. x-only slide (vx, 0) — vy reflects
 *   3. y-only slide (0, vy) — vx reflects
 *   4. Scan 16 uniformly-spaced angles for escape
 *   5. Stay put, randomise velocity (stuck detection will respawn)
 */
export function tryMove(
  x: number,
  y: number,
  vx: number,
  vy: number,
  space: SpaceConfig,
  radius: number,
  wallMargin = 0,
): MoveResult {
  const { walls } = space;
  const wallR = radius + wallMargin;

  const isNearPortal = (nx: number, ny: number): boolean => {
    for (const p of space.entries) {
      if (nearPortal(nx, ny, p)) return true;
    }
    for (const p of space.exits) {
      if (nearPortal(nx, ny, p)) return true;
    }
    return false;
  };

  const free = (nx: number, ny: number): boolean => {
    if (!inBounds(nx, ny, space, radius)) return false;
    if (inWall(nx, ny, wallR, walls)) return false;
    // Apply wallMargin to outer boundary too, but exempt portal openings
    if (wallMargin > 0 && !inBounds(nx, ny, space, wallR) && !isNearPortal(nx, ny)) {
      return false;
    }
    return true;
  };

  // 1. Full move
  if (free(x + vx, y + vy)) {
    return { x: x + vx, y: y + vy, vx, vy };
  }

  // 2. x-only slide — vy reflects
  if (free(x + vx, y)) {
    return { x: x + vx, y, vx, vy: -vy };
  }

  // 3. y-only slide — vx reflects
  if (free(x, y + vy)) {
    return { x, y: y + vy, vx: -vx, vy };
  }

  // 4. Scan 16 directions for an escape route
  const speed = Math.sqrt(vx * vx + vy * vy);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const nvx = Math.cos(a) * speed;
    const nvy = Math.sin(a) * speed;
    if (free(x + nvx, y + nvy)) return { x: x + nvx, y: y + nvy, vx: nvx, vy: nvy };
  }

  // 5. Stay put, randomise velocity — stuck detection will respawn if needed
  const angle = randRange(0, Math.PI * 2);
  return { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
}

// ─── Portal helpers ───────────────────────────────────────────────────────────

/**
 * Return true when (px, py) is within the lateral opening of a portal.
 *
 * The opening axis is **perpendicular** to the portal's outward normal
 * (i.e. along the wall face).  Works for portals on any of the four walls.
 *
 * Used by particle.ts to:
 *   - Spawn particles within an entry's opening.
 *   - Detect when an exiting particle has cleared the exit portal.
 */
export function nearPortal(px: number, py: number, portal: Portal): boolean {
  // Tangent vector along the wall face (perpendicular to outward normal)
  const tx = -portal.ny;
  const ty = portal.nx;
  const along = (px - portal.x) * tx + (py - portal.y) * ty;
  return Math.abs(along) <= portal.width / 2;
}

/**
 * Compute the spawn position for a particle entering through `portal`.
 *
 * The particle is placed just inside the space boundary (1 px inward from
 * the portal centre along the inward normal) with a random lateral offset
 * within the portal opening.
 */
export function portalSpawnPoint(
  portal: Portal,
  radius: number,
): { x: number; y: number } {
  // Inward direction = -outward normal
  const inX = -portal.nx;
  const inY = -portal.ny;

  // Lateral offset along the wall face (within portal half-width)
  const tx = -portal.ny;
  const ty = portal.nx;
  const lateralOffset = randRange(-portal.width / 2, portal.width / 2);

  return {
    x: portal.x + inX * (radius + 1) + tx * lateralOffset,
    y: portal.y + inY * (radius + 1) + ty * lateralOffset,
  };
}
