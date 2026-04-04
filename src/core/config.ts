import type { FlowConfig, Portal } from "./types";
import { deepMerge } from "./utils";

// ─── Default portals ──────────────────────────────────────────────────────────

/**
 * Entry on the left wall (x = 0).
 * Outward normal = (-1, 0)  →  spawn velocity = (speed, 0) [rightward].
 */
const DEFAULT_ENTRIES: Portal[] = [
  { x: 0, y: 100, width: 30, nx: -1, ny: 0, label: "Entry" },
];

/**
 * Exit on the right wall (x = spaceWidth = 300).
 * Outward normal = (1, 0)  →  particle leaves moving rightward.
 */
const DEFAULT_EXITS: Portal[] = [
  { x: 300, y: 100, width: 30, nx: 1, ny: 0, label: "Exit" },
];

// ─── Default config ───────────────────────────────────────────────────────────

/**
 * Canonical defaults for all FlowConfig fields.
 *
 * Override any subset with `mergeFlowConfig(partial)`.
 */
export const DEFAULT_FLOW_CONFIG: Readonly<FlowConfig> = {
  // Space
  spaceWidth: 300,
  spaceHeight: 200,
  offsetX: 40,
  offsetY: 40,
  walls: [],
  entries: DEFAULT_ENTRIES,
  exits: DEFAULT_EXITS,

  // Particles
  numParticles: 12,
  speedMin: 1.5,
  speedMax: 2.5,
  particleRadius: 4,

  // Wander phase (durations in seconds; engine converts to frames at 60 fps)
  wanderMin: 6,
  wanderMax: 18,
  turnIntervalMin: 20,
  turnIntervalMax: 60,

  // Trail
  trailLength: 500,
  showTrail: true,
  trailOpacity: 0.6,

  // Spawn / lifecycle
  spawnInterval: 10,
  resetDelay: 60,

  // Rendering
  backgroundColor: "#ffffff",
  strokeColor: "#1a1a2e",
  particleColor: "#6366f1",
  showLabels: true,

  // Export
  fps: 15,
  loopDuration: 4,

  // Behaviour
  entryAllowsExit: false,
  wallMargin: 10,
  flowBias: 0.4,

  // Flow field
  fieldResolution: 20,
  fieldNoiseStrength: 0.62,
  particleNoiseStrength: 0.14,
  showFlowField: false,
};

// ─── Merge helper ─────────────────────────────────────────────────────────────

/**
 * Return a complete FlowConfig by merging `partial` on top of
 * `DEFAULT_FLOW_CONFIG`.
 *
 * Arrays (`walls`, `entries`, `exits`) are replaced entirely when supplied —
 * passing `{ exits: [] }` yields a config with no exit portals.
 */
export function mergeFlowConfig(partial: Partial<FlowConfig>): FlowConfig {
  return deepMerge(DEFAULT_FLOW_CONFIG as FlowConfig, partial);
}
