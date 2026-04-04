import type { Portal, Wall } from './types';

export interface FieldCell {
  vx: number; // unit vector x
  vy: number; // unit vector y
}

export type FlowField = FieldCell[][];

/**
 * Build a flow field grid with wall-aware BFS.
 *
 * Algorithm:
 *   1. Block grid cells: a cell is blocked when its centre lies within
 *      max(wallClearance, halfCellDiagonal) of any wall segment.
 *      Using wallClearance = particleRadius + wallMargin ensures the BFS
 *      routing agrees with the physical tryMove collision zone.
 *   2. BFS wave-front from exit portal cells (4-connectivity, skipping
 *      blocked) → each reachable cell gets a unit vector toward its BFS
 *      parent (= the direction "toward the nearest exit via shortest
 *      wall-avoiding path").
 *   3. Cells not reached by BFS (isolated regions) fall back to direct
 *      angle-toward-nearest-exit.
 *   4. A smooth noise term is layered on top of each cell's base angle.
 *
 * When `walls` is empty the result is identical to the previous
 * direct-angle implementation (BFS trivially degenerates to radial field).
 *
 * @param cols           Columns (cells across the width)
 * @param rows           Rows (cells down the height)
 * @param spaceWidth     Simulation space width in px
 * @param spaceHeight    Simulation space height in px
 * @param exitPortals    All portals that act as exits
 * @param walls          Internal wall segments in space coordinates
 * @param noiseStrength  Angular perturbation in radians (default 0.62)
 * @param wallClearance  px radius around walls treated as impassable in the
 *                       grid (should equal particleRadius + wallMargin).
 *                       Defaults to 0 (cells the wall line passes through only).
 */
export function buildFlowField(
  cols: number,
  rows: number,
  spaceWidth: number,
  spaceHeight: number,
  exitPortals: Portal[],
  walls: Wall[],
  noiseStrength = 0.62,
  wallClearance = 0,
): FlowField {
  const cellW = spaceWidth / cols;
  const cellH = spaceHeight / rows;

  // ── 1. Build blocked grid ──────────────────────────────────────────────────
  // A cell is blocked when its centre is within
  //   max(wallClearance, halfCellDiagonal)
  // of any wall segment.  The halfCellDiagonal floor ensures cells the wall
  // passes through are always marked even when wallClearance is small.
  const blocked = buildBlockedGrid(walls, cols, rows, cellW, cellH, wallClearance);

  // ── 2. BFS wave-front from exit portals ─────────────────────────────────
  const directions: Array<Array<{ vx: number; vy: number } | null>> =
    Array.from({ length: rows }, () => new Array(cols).fill(null));

  const visited: boolean[][] = Array.from({ length: rows }, () =>
    new Array<boolean>(cols).fill(false),
  );

  const queue: [number, number][] = [];

  for (const portal of exitPortals) {
    const pc = clampCol(Math.floor(portal.x / cellW), cols);
    const pr = clampRow(Math.floor(portal.y / cellH), rows);
    if (!visited[pr][pc]) {
      visited[pr][pc] = true;
      directions[pr][pc] = { vx: 0, vy: 0 };
      queue.push([pc, pr]);
    }
  }

  // 4-connectivity offsets
  const D4: [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  let head = 0;
  while (head < queue.length) {
    const [col, row] = queue[head++]!;

    for (const [dc, dr] of D4) {
      const nc = col + dc;
      const nr = row + dr;

      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      if (visited[nr][nc] || blocked[nr][nc]) continue;

      visited[nr][nc] = true;
      // Direction: from (nc, nr) toward parent (col, row)
      directions[nr][nc] = { vx: -dc, vy: -dr };
      queue.push([nc, nr]);
    }
  }

  // ── 3. Assemble the final field ─────────────────────────────────────────
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => {
      // Slightly higher spatial frequency so neighbouring cells diverge more.
      const noise = smoothNoise2d(col * 0.48, row * 0.48) * noiseStrength;

      const bfs = directions[row][col];
      if (bfs !== null) {
        const base = Math.atan2(bfs.vy, bfs.vx);
        const angle = base + noise;
        return { vx: Math.cos(angle), vy: Math.sin(angle) };
      }

      // Fallback: direct angle toward nearest exit
      const cx = col * cellW + cellW / 2;
      const cy = row * cellH + cellH / 2;
      const base = angleToNearestExit(cx, cy, exitPortals);
      const angle = base + noise;
      return { vx: Math.cos(angle), vy: Math.sin(angle) };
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
 * Build the blocked-cell grid.
 *
 * A cell is blocked when its centre is closer than
 *   threshold = max(wallClearance, halfCellDiagonal)
 * to any wall segment.  The halfCellDiagonal floor guarantees that cells
 * the wall physically passes through are always marked, even if
 * wallClearance is 0.
 */
function buildBlockedGrid(
  walls: Wall[],
  cols: number,
  rows: number,
  cellW: number,
  cellH: number,
  wallClearance: number,
): boolean[][] {
  const blocked = Array.from({ length: rows }, () =>
    new Array<boolean>(cols).fill(false),
  );
  if (walls.length === 0) return blocked;

  const halfDiag = Math.sqrt(cellW * cellW + cellH * cellH) / 2;
  const threshold = Math.max(wallClearance, halfDiag);
  const threshSq = threshold * threshold;

  for (let r = 0; r < rows; r++) {
    const cy = r * cellH + cellH / 2;
    for (let c = 0; c < cols; c++) {
      const cx = c * cellW + cellW / 2;
      for (const wall of walls) {
        if (distToSegSq(cx, cy, wall.x1, wall.y1, wall.x2, wall.y2) <= threshSq) {
          blocked[r][c] = true;
          break;
        }
      }
    }
  }

  return blocked;
}

/** Squared distance from point (px, py) to the closest point on segment. */
function distToSegSq(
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

function clampCol(c: number, cols: number): number {
  return Math.max(0, Math.min(cols - 1, c));
}

function clampRow(r: number, rows: number): number {
  return Math.max(0, Math.min(rows - 1, r));
}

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
