import { INITIAL_CONFIG } from '../data/difficultyConfig';
import { clamp } from '../utils/math';

export type DifficultyValues = {
  difficulty: number;
  growthSpeed: number;
  inputTorque: number;
  gravityTorque: number;
  damping: number;
  windStrength: number;
  impactForce: number;
  failAngle: number;
};

export class DifficultyManager {
  getValues(height: number): DifficultyValues {
    const difficulty = 1 + height * INITIAL_CONFIG.difficultyIncreasePerMeter;
    const sluggishness = clamp(height / 2200, 0, 0.22);
    const growthRamp = clamp(height / 100, 0, 1);
    const easedGrowthRamp = growthRamp * growthRamp * (3 - 2 * growthRamp);

    return {
      difficulty,
      growthSpeed: INITIAL_CONFIG.growthSpeed * (1 + easedGrowthRamp * 3),
      inputTorque: INITIAL_CONFIG.baseInputTorque * (1 - sluggishness),
      gravityTorque: INITIAL_CONFIG.baseGravityTorque * difficulty,
      damping: clamp(INITIAL_CONFIG.baseDamping - height * 0.000004, 0.965, 0.986),
      windStrength: INITIAL_CONFIG.windStrength * (1 + clamp(height / 900, 0, 0.75)),
      impactForce: INITIAL_CONFIG.birdImpactForce * (1 + clamp(height / 1400, 0, 0.55)),
      failAngle: clamp(INITIAL_CONFIG.failAngle - height * 0.0035, 25, INITIAL_CONFIG.failAngle),
    };
  }
}
