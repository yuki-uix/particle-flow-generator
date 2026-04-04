import type { Portal } from './types';

export interface FieldCell {
  vx: number; // unit vector x
  vy: number; // unit vector y
}

export type FlowField = FieldCell[][];

/**
 * Build a flow field grid.
 *
 * Each cell's direction = angle toward nearest exit portal + smooth noise.
 * Portal coordinates (`portal.x`, `portal.y`) are the portal's reference
 * point in space coordinates — used directly as the target.
 *
 * @param cols          Columns (cells across the width)
 * @param rows          Rows (cells down the height)
 * @param spaceWidth    Simulation space width in px
 * @param spaceHeight   Simulation space height in px
 * @param exitPortals   All portals that act as exits
 * @param noiseStrength Angular perturbation in radians (default 0.45)
 */
export function buildFlowField(
  cols: number,
  rows: number,
  spaceWidth: number,
  spaceHeight: number,
  exitPortals: Portal[],
  noiseStrength = 0.45,
): FlowField {
  const cellW = spaceWidth / cols;
  const cellH = spaceHeight / rows;

  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => {
      const cx = col * cellW + cellW / 2;
      const cy = row * cellH + cellH / 2;

      const base = angleToNearestExit(cx, cy, exitPortals);
      const noise = smoothNoise2d(col * 0.35, row * 0.35) * noiseStrength;
      const angle = base + noise;

      return {
        vx: Math.cos(angle),
        vy: Math.sin(angle),
      };
    }),
  );
}

/**
 * Sample the flow field at a given (x, y) in space coordinates.
 * Clamps to the nearest valid cell when the point is out of bounds.
 */
export function sampleFlowField(
  field: FlowField,
  x: number,
  y: number,
  spaceWidth: number,
  spaceHeight: number,
): FieldCell {
  const rows = field.length;
  const cols = field[0]?.length ?? 1;

  const col = Math.max(0, Math.min(cols - 1, Math.floor((x / spaceWidth) * cols)));
  const row = Math.max(0, Math.min(rows - 1, Math.floor((y / spaceHeight) * rows)));

  return field[row]?.[col] ?? { vx: 1, vy: 0 };
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

/**
 * Compute the angle from (x, y) toward the nearest exit portal.
 * Portal.x / Portal.y is the portal's reference point (boundary center).
 * Falls back to angle 0 when no exits exist.
 */
function angleToNearestExit(x: number, y: number, exits: Portal[]): number {
  if (exits.length === 0) return 0;

  let minDist = Infinity;
  let angle = 0;

  for (const portal of exits) {
    const dist = Math.hypot(portal.x - x, portal.y - y);
    if (dist < minDist) {
      minDist = dist;
      angle = Math.atan2(portal.y - y, portal.x - x);
    }
  }

  return angle;
}

/**
 * Lightweight smooth noise approximated by summed sines.
 * Returns a value in [-1, 1]; spatially smooth for nearby integer inputs.
 */
function smoothNoise2d(x: number, y: number): number {
  return (
    Math.sin(x * 1.7 + y * 2.3) * 0.5 +
    Math.sin(x * 3.1 - y * 1.5) * 0.3 +
    Math.sin(x * 0.9 + y * 4.1) * 0.2
  );
}
