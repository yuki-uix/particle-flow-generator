import type { FlowConfig, Particle, Portal, SpaceConfig } from "../core/types";
import type { FlowField } from "../core/flowField";

// ─── drawSpace ───────────────────────────────────────────────────────────────

/**
 * Draw the static space layer: background fill, boundary rectangle,
 * internal wall segments, and portal indicators (normal tick + optional label).
 *
 * All space coordinates are relative to the space origin; this function
 * translates the canvas context by (space.offsetX, space.offsetY) internally
 * so callers do not need to manage that transform.
 *
 * DPR scaling must be applied by the caller (component layer) before
 * calling this function.
 */
export function drawSpace(
  ctx: CanvasRenderingContext2D,
  space: SpaceConfig,
  config: FlowConfig,
): void {
  const { width, height, offsetX, offsetY, walls, entries, exits } = space;
  const { backgroundColor, strokeColor, showLabels } = config;

  ctx.save();

  // ── Background ─────────────────────────────────────────────────────────────
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  ctx.translate(offsetX, offsetY);

  // ── Boundary rectangle ─────────────────────────────────────────────────────
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.stroke();

  // ── Portal openings: overpaint boundary line with background color ──────────
  // This creates a visible "gap" in the boundary at each portal.
  const allPortals: Portal[] = [...entries, ...exits];
  for (const portal of allPortals) {
    // Tangent direction along the wall face (perpendicular to outward normal)
    const tx = -portal.ny;
    const ty = portal.nx;
    const half = portal.width / 2;

    ctx.save();
    ctx.strokeStyle = backgroundColor;
    ctx.lineWidth = 4; // slightly wider than the boundary line to fully cover it
    ctx.beginPath();
    ctx.moveTo(portal.x + tx * half, portal.y + ty * half);
    ctx.lineTo(portal.x - tx * half, portal.y - ty * half);
    ctx.stroke();
    ctx.restore();
  }

  // ── Portal direction indicators and labels ──────────────────────────────────
  const NORMAL_LEN = 14;
  for (const portal of entries) {
    _drawPortalIndicator(ctx, portal, NORMAL_LEN, strokeColor, showLabels);
  }
  for (const portal of exits) {
    _drawPortalIndicator(ctx, portal, NORMAL_LEN, strokeColor, showLabels);
  }

  // ── Internal walls ─────────────────────────────────────────────────────────
  if (walls.length > 0) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2;
    for (const wall of walls) {
      ctx.beginPath();
      ctx.moveTo(wall.x1, wall.y1);
      ctx.lineTo(wall.x2, wall.y2);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/**
 * Draw a dashed inward-normal tick at a portal opening plus an optional label.
 * The tick always points *into* the space (inward direction), indicating flow.
 */
function _drawPortalIndicator(
  ctx: CanvasRenderingContext2D,
  portal: Portal,
  len: number,
  strokeColor: string,
  showLabels: boolean,
): void {
  // Inward direction = opposite of outward normal
  const inX = -portal.nx;
  const inY = -portal.ny;

  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);

  ctx.beginPath();
  ctx.moveTo(portal.x, portal.y);
  ctx.lineTo(portal.x + inX * len, portal.y + inY * len);
  ctx.stroke();

  ctx.setLineDash([]);

  if (showLabels && portal.label) {
    ctx.fillStyle = strokeColor;
    ctx.font = "11px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    // Place label further inward, clear of the boundary line
    const labelX = portal.x + inX * (len + 16);
    const labelY = portal.y + inY * (len + 16);
    ctx.fillText(portal.label, labelX, labelY);
  }

  ctx.restore();
}

// ─── drawParticles ────────────────────────────────────────────────────────────

/**
 * Draw the particle layer: optional tapered trail polylines followed by
 * filled circles for each active particle.
 *
 * Particles in the `done` phase (waiting to respawn) are not drawn.
 *
 * `config.offsetX`/`offsetY` are used to translate space coordinates to
 * canvas coordinates — these must match the values used in `drawSpace`.
 *
 * DPR scaling must be applied by the caller before calling this function.
 */
export function drawParticles(
  ctx: CanvasRenderingContext2D,
  particles: ReadonlyArray<Particle>,
  config: FlowConfig,
): void {
  const {
    offsetX,
    offsetY,
    particleRadius,
    particleColor,
    showTrail,
    trailOpacity,
  } = config;

  ctx.save();
  ctx.translate(offsetX, offsetY);

  for (const particle of particles) {
    if (particle.phase === "done") continue;

    // ── Trail (dotted) ──────────────────────────────────────────────────────
    // Trail array is oldest-first, newest-last, with distance-based sampling
    // already applied in the particle update step.
    if (showTrail && particle.trail.length > 0) {
      const { trail } = particle;
      const dotRadius = particleRadius * 0.8;
      const len = trail.length;

      ctx.fillStyle = particleColor;
      for (let i = 0; i < len; i++) {
        // i=0 is oldest → most faded; i=len-1 is newest → most opaque
        const t = len > 1 ? i / (len - 1) : 1;
        ctx.globalAlpha = trailOpacity * (0.15 + 0.85 * t);
        ctx.beginPath();
        ctx.arc(trail[i].x, trail[i].y, dotRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
    }

    // ── Particle circle ───────────────────────────────────────────────────────
    ctx.fillStyle = particleColor;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particleRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// ─── drawFlowField ───────────────────────────────────────────────────────────

/**
 * Overlay a semi-transparent arrow per grid cell showing the BFS flow direction.
 * Only renders when `cfg.showFlowField` is true.
 *
 * Drawing order: call this AFTER drawSpace and BEFORE drawParticles so arrows
 * appear beneath particles.
 */
export function drawFlowField(
  ctx: CanvasRenderingContext2D,
  field: FlowField,
  space: SpaceConfig,
  cfg: FlowConfig,
): void {
  if (!cfg.showFlowField) return;

  const rows = field.length;
  const cols = field[0]?.length ?? 1;
  const cellW = space.width / cols;
  const cellH = space.height / rows;

  ctx.save();
  ctx.translate(space.offsetX, space.offsetY);
  ctx.strokeStyle = cfg.strokeColor;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.3;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const { vx, vy } = field[r][c]!;
      const cx = c * cellW + cellW / 2;
      const cy = r * cellH + cellH / 2;
      const ex = cx + vx * cellW * 0.4;
      const ey = cy + vy * cellH * 0.4;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Small dot at the arrow tip
      ctx.fillStyle = cfg.strokeColor;
      ctx.beginPath();
      ctx.arc(ex, ey, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}
