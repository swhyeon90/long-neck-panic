export const INITIAL_CONFIG = {
  growthSpeed: 10,
  altitudeMetersPerNeckMeter: 8,
  baseInputTorque: 0.112,
  baseGravityTorque: 0.0021,
  baseDamping: 0.985,
  safeAngle: 10,
  warningAngle: 22,
  failAngle: 35,
  birdImpactForce: 0.27,
  windStrength: 0.02,
  difficultyIncreasePerMeter: 0.0005,
} as const;

export type DifficultyConfig = typeof INITIAL_CONFIG;
