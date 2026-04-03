export type {
  Wall,
  Portal,
  TrailPoint,
  Particle,
  ParticlePhase,
  SpaceConfig,
  FlowConfig,
  FlowControls,
} from './types';

export { DEFAULT_FLOW_CONFIG, mergeFlowConfig } from './config';
export { randRange, randInt, deepMerge } from './utils';
export type { MoveResult } from './space';
export {
  buildSpaceConfig,
  inBounds,
  inWall,
  tryMove,
  nearPortal,
  portalSpawnPoint,
} from './space';
export { spawnParticle, updateParticle } from './particle';
export type { TickCallback } from './engine';
export { Engine } from './engine';
