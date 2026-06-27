import Phaser from 'phaser';
import { INITIAL_CONFIG } from '../data/difficultyConfig';
import type { GameInputState } from './InputManager';
import type { DifficultyValues } from './DifficultyManager';
import { clamp, inverseLerp } from '../utils/math';
import { START_ALTITUDE_PREVIEW, STRAIGHT_NECK_PREVIEW } from '../data/debugConfig';

export type BalanceState = {
  height: number;
  altitudeMeters: number;
  neckLength: number;
  angle: number;
  angularVelocity: number;
  windForce: number;
  dangerLevel: number;
  isFailed: boolean;
};

export class BalancePhysics {
  private state: BalanceState = {
    height: 0,
    altitudeMeters: 0,
    neckLength: 0,
    angle: 0,
    angularVelocity: 0,
    windForce: 0,
    dangerLevel: 0,
    isFailed: false,
  };

  reset(): void {
    const startingNeckLength = START_ALTITUDE_PREVIEW / INITIAL_CONFIG.altitudeMetersPerNeckMeter;
    this.state = {
      height: START_ALTITUDE_PREVIEW,
      altitudeMeters: START_ALTITUDE_PREVIEW,
      neckLength: startingNeckLength,
      angle: Phaser.Math.Between(-2, 2),
      angularVelocity: 0,
      windForce: 0,
      dangerLevel: 0,
      isFailed: false,
    };
  }

  update(
    input: GameInputState,
    deltaSeconds: number,
    difficulty: DifficultyValues,
    growthMultiplier = 1,
  ): BalanceState {
    if (this.state.isFailed) {
      return this.getState();
    }

    const frameStep = clamp(deltaSeconds * 60, 0, 2);
    const inputDirection = Number(input.rightPressed) - Number(input.leftPressed);
    const inputAgainstLean =
      inputDirection !== 0 && Math.sign(inputDirection) !== Math.sign(this.state.angle);
    const inputAgainstVelocity =
      inputDirection !== 0 && Math.sign(inputDirection) !== Math.sign(this.state.angularVelocity);
    const recoveryAssist = inputAgainstLean
      ? inverseLerp(4, difficulty.failAngle, Math.abs(this.state.angle)) * difficulty.inputTorque * 0.85
      : 0;
    const turnAssist = inputAgainstVelocity ? difficulty.inputTorque * 0.28 : 0;
    const gravityTorque = this.state.angle * difficulty.gravityTorque;
    const inputTorque = inputDirection * (difficulty.inputTorque + recoveryAssist + turnAssist);
    const windTorque = this.state.windForce;

    this.state.angularVelocity +=
      (gravityTorque + inputTorque + windTorque) * frameStep;
    this.state.angularVelocity *= Math.pow(difficulty.damping, frameStep);
    this.state.angularVelocity = clamp(this.state.angularVelocity, -4.6, 4.6);
    this.state.angle += this.state.angularVelocity * frameStep;
    this.state.angle = clamp(this.state.angle, -48, 48);

    if (STRAIGHT_NECK_PREVIEW) {
      this.state.angle = 0;
      this.state.angularVelocity = 0;
      this.state.windForce = 0;
    }

    this.state.neckLength += difficulty.growthSpeed * growthMultiplier * deltaSeconds;
    this.state.altitudeMeters = this.state.neckLength * INITIAL_CONFIG.altitudeMetersPerNeckMeter;
    this.state.height = this.state.altitudeMeters;
    this.state.dangerLevel = inverseLerp(
      INITIAL_CONFIG.safeAngle,
      difficulty.failAngle,
      Math.abs(this.state.angle),
    );
    this.state.isFailed = Math.abs(this.state.angle) >= difficulty.failAngle;

    return this.getState();
  }

  addVelocityImpulse(force: number): void {
    this.state.angularVelocity += force;
  }

  setWindForce(force: number): void {
    this.state.windForce = force;
  }

  getState(): BalanceState {
    return { ...this.state };
  }
}
