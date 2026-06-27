import Phaser from 'phaser';
import type { NeckLine } from '../entities/Giraffe';
import { clamp, inverseLerp } from '../utils/math';

export type CenterBoostState = {
  isCentered: boolean;
  charge: number;
  boostActive: boolean;
  growthMultiplier: number;
  angle: number;
};

export class CenterBoostSystem {
  private static readonly CENTER_ANGLE = 8;
  private static readonly GUIDE_BASE_X = 360;
  private static readonly GUIDE_BASE_Y = 1040;

  private readonly guideGraphics: Phaser.GameObjects.Graphics;
  private readonly effectGraphics: Phaser.GameObjects.Graphics;
  private readonly headEffectGraphics: Phaser.GameObjects.Graphics;
  private readonly gaugeGraphics: Phaser.GameObjects.Graphics;
  private charge = 0;
  private boostActive = false;
  private growthMultiplier = 1;
  private streakPhase = 0;
  private activationFlash = 0;

  constructor(scene: Phaser.Scene) {
    this.guideGraphics = scene.add.graphics().setDepth(8);
    this.effectGraphics = scene.add.graphics().setDepth(9);
    this.headEffectGraphics = scene.add.graphics().setDepth(24);
    this.gaugeGraphics = scene.add.graphics().setDepth(45);
  }

  update(deltaSeconds: number, neckLine: NeckLine, height: number): CenterBoostState {
    const angle = Phaser.Math.RadToDeg(
      Math.atan2(neckLine.headX - neckLine.baseX, neckLine.baseY - neckLine.headY),
    );
    const isCentered = Math.abs(angle) <= CenterBoostSystem.CENTER_ANGLE;

    if (isCentered) {
      this.charge = clamp(this.charge + deltaSeconds / 2.7, 0, 1);
    } else {
      this.charge = clamp(this.charge - deltaSeconds / 0.7, 0, 1);
      this.boostActive = false;
    }

    if (!this.boostActive && this.charge >= 1) {
      this.boostActive = true;
      this.activationFlash = 1;
    }

    const targetMultiplier = this.boostActive ? 2 : 1;
    const multiplierChange = (this.boostActive ? 1.15 : 1.6) * deltaSeconds;
    this.growthMultiplier += clamp(
      targetMultiplier - this.growthMultiplier,
      -multiplierChange,
      multiplierChange,
    );

    this.activationFlash = Math.max(0, this.activationFlash - deltaSeconds * 1.8);
    this.streakPhase = (this.streakPhase + deltaSeconds * (this.boostActive ? 3.8 : 0.8)) % 1;

    const state: CenterBoostState = {
      isCentered,
      charge: this.charge,
      boostActive: this.boostActive,
      growthMultiplier: this.growthMultiplier,
      angle,
    };

    this.drawAngleGuide(state);
    this.drawGauge(state);
    this.drawBoostEffect(neckLine, state, height);
    return state;
  }

  private drawAngleGuide(state: CenterBoostState): void {
    this.guideGraphics.clear();

    const guideLength = 1050;
    const guideRadians = Phaser.Math.DegToRad(CenterBoostSystem.CENTER_ANGLE);
    const baseX = CenterBoostSystem.GUIDE_BASE_X;
    const baseY = CenterBoostSystem.GUIDE_BASE_Y;
    const leftX = baseX - Math.sin(guideRadians) * guideLength;
    const rightX = baseX + Math.sin(guideRadians) * guideLength;
    const topY = baseY - Math.cos(guideRadians) * guideLength;
    const color = state.isCentered ? 0xfacc15 : 0xf8fafc;
    const alpha = state.isCentered ? 0.12 + state.charge * 0.1 : 0.07;

    this.guideGraphics.fillStyle(color, alpha * 0.22);
    this.guideGraphics.fillTriangle(baseX, baseY, leftX, topY, rightX, topY);

    for (let segment = 0; segment < 11; segment += 2) {
      const start = segment / 11;
      const end = (segment + 1) / 11;
      this.guideGraphics.lineStyle(2, color, alpha);
      this.guideGraphics.lineBetween(
        Phaser.Math.Linear(baseX, leftX, start),
        Phaser.Math.Linear(baseY, topY, start),
        Phaser.Math.Linear(baseX, leftX, end),
        Phaser.Math.Linear(baseY, topY, end),
      );
      this.guideGraphics.lineBetween(
        Phaser.Math.Linear(baseX, rightX, start),
        Phaser.Math.Linear(baseY, topY, start),
        Phaser.Math.Linear(baseX, rightX, end),
        Phaser.Math.Linear(baseY, topY, end),
      );
    }

    this.guideGraphics.lineStyle(2, color, alpha * 0.7);
    this.guideGraphics.beginPath();
    this.guideGraphics.arc(
      baseX,
      baseY,
      96,
      -Math.PI / 2 - guideRadians,
      -Math.PI / 2 + guideRadians,
    );
    this.guideGraphics.strokePath();
  }

  private drawGauge(state: CenterBoostState): void {
    const x = 270;
    const y = 1228;
    const width = 190;
    const height = 18;
    const fillWidth = (width - 8) * state.charge;
    const fillColor = state.boostActive ? 0x22d3ee : state.isCentered ? 0xfacc15 : 0x94a3b8;

    this.gaugeGraphics.clear();
    const iconX = 246;
    const iconY = y + height / 2;
    const iconColor = state.boostActive ? 0x67e8f9 : state.isCentered ? 0xfacc15 : 0xcbd5e1;
    this.gaugeGraphics.lineStyle(3, iconColor, 0.9);
    this.gaugeGraphics.lineBetween(iconX - 11, iconY - 8, iconX - 4, iconY - 8);
    this.gaugeGraphics.lineBetween(iconX - 11, iconY - 8, iconX - 11, iconY - 1);
    this.gaugeGraphics.lineBetween(iconX + 11, iconY - 8, iconX + 4, iconY - 8);
    this.gaugeGraphics.lineBetween(iconX + 11, iconY - 8, iconX + 11, iconY - 1);
    this.gaugeGraphics.lineBetween(iconX - 11, iconY + 8, iconX - 4, iconY + 8);
    this.gaugeGraphics.lineBetween(iconX - 11, iconY + 8, iconX - 11, iconY + 1);
    this.gaugeGraphics.lineBetween(iconX + 11, iconY + 8, iconX + 4, iconY + 8);
    this.gaugeGraphics.lineBetween(iconX + 11, iconY + 8, iconX + 11, iconY + 1);
    this.gaugeGraphics.fillStyle(iconColor, 0.9);
    this.gaugeGraphics.fillCircle(iconX, iconY, state.boostActive ? 4 : 2.5);

    this.gaugeGraphics.fillStyle(0x111827, 0.68);
    this.gaugeGraphics.fillRoundedRect(x, y, width, height, 7);
    this.gaugeGraphics.lineStyle(3, state.boostActive ? 0xa5f3fc : 0xffffff, 0.72);
    this.gaugeGraphics.strokeRoundedRect(x, y, width, height, 7);

    if (fillWidth > 0) {
      this.gaugeGraphics.fillStyle(fillColor, 0.95);
      this.gaugeGraphics.fillRoundedRect(x + 4, y + 4, fillWidth, height - 8, 4);
      this.gaugeGraphics.fillStyle(0xffffff, state.boostActive ? 0.72 : 0.3);
      this.gaugeGraphics.fillRect(x + 5, y + 5, Math.max(0, fillWidth - 2), 3);
    }

  }

  private drawBoostEffect(neckLine: NeckLine, state: CenterBoostState, height: number): void {
    this.effectGraphics.clear();
    this.headEffectGraphics.clear();

    const boostAmount = state.growthMultiplier - 1;
    if (boostAmount <= 0.01) {
      return;
    }

    const atmosphereAmount = boostAmount * (1 - inverseLerp(48000, 70000, height));
    const spaceAmount = boostAmount * inverseLerp(52000, 76000, height);
    this.effectGraphics.fillStyle(0x22d3ee, 0.035 * atmosphereAmount);
    this.effectGraphics.fillRect(0, 0, 720, 1280);
    this.effectGraphics.fillStyle(0x818cf8, 0.035 * spaceAmount);
    this.effectGraphics.fillRect(0, 0, 720, 1280);

    const leanDrift = Math.sin(Phaser.Math.DegToRad(state.angle)) * 0.35;
    for (let i = 0; i < 42; i += 1) {
      const x = (i * 89 + (i % 4) * 31) % 790 - 35;
      const y = ((i * 137 + this.streakPhase * 1500) % 1500) - 110;
      const streakLength = 44 + (i % 7) * 15;
      const color = i % 3 === 0 ? 0x67e8f9 : i % 3 === 1 ? 0xfef08a : 0xffffff;

      this.effectGraphics.lineStyle(
        1.5 + (i % 3),
        color,
        (0.18 + (i % 5) * 0.055) * atmosphereAmount,
      );
      this.effectGraphics.lineBetween(
        x - leanDrift * streakLength,
        y - streakLength,
        x,
        y,
      );

      if (i % 4 === 0) {
        this.effectGraphics.fillStyle(color, 0.8 * atmosphereAmount);
        this.effectGraphics.fillCircle(x, y + 18, 1.5 + (i % 3));
      }
    }

    for (let index = 0; index < 48; index += 1) {
      const x = (index * 83 + (index % 6) * 37) % 790 - 35;
      const y = ((index * 149 + this.streakPhase * 1510) % 1510) - 115;
      const streakLength = 28 + (index % 6) * 12;
      const color = index % 3 === 0 ? 0xc4b5fd : index % 3 === 1 ? 0x67e8f9 : 0xffffff;
      this.effectGraphics.lineStyle(1 + (index % 3), color, (0.18 + (index % 4) * 0.07) * spaceAmount);
      this.effectGraphics.lineBetween(
        x - leanDrift * streakLength,
        y - streakLength,
        x,
        y,
      );
    }

    for (let index = 0; index < 12; index += 1) {
      const x = (index * 167 + 53) % 780 - 30;
      const y = ((index * 229 + this.streakPhase * 1500) % 1500) - 100;
      const radius = 3 + (index % 4) * 1.8;
      const rotation = index * 1.31 + this.streakPhase * Math.PI * 2;
      const points: Phaser.Geom.Point[] = [];
      for (let point = 0; point < 6; point += 1) {
        const angle = rotation + (Math.PI * 2 * point) / 6;
        const pointRadius = radius * (point % 2 === 0 ? 1 : 0.7);
        points.push(new Phaser.Geom.Point(
          x + Math.cos(angle) * pointRadius,
          y + Math.sin(angle) * pointRadius,
        ));
      }
      this.effectGraphics.fillStyle(0xcbd5e1, (0.24 + (index % 3) * 0.08) * spaceAmount);
      this.effectGraphics.fillPoints(points, true);
    }

    const chevronTravel = this.streakPhase * 90;
    for (let row = 0; row < 4; row += 1) {
      const y = 250 + row * 265 + chevronTravel;
      const size = 18 + row * 2;
      for (const x of [58, 662]) {
        this.effectGraphics.lineStyle(
          4,
          row % 2 === 0 ? 0x67e8f9 : 0xfef08a,
          0.3 * atmosphereAmount,
        );
        this.effectGraphics.lineBetween(x - size, y, x, y - size);
        this.effectGraphics.lineBetween(x, y - size, x + size, y);
      }
    }

    if (this.activationFlash > 0) {
      const flashRadius = 54 + (1 - this.activationFlash) * 145;
      this.headEffectGraphics.lineStyle(
        3 + 5 * this.activationFlash,
        0xffffff,
        this.activationFlash * 0.8,
      );
      for (let ray = 0; ray < 14; ray += 1) {
        const angle = (Math.PI * 2 * ray) / 14;
        this.headEffectGraphics.lineBetween(
          neckLine.headX + Math.cos(angle) * flashRadius * 0.32,
          neckLine.headY + Math.sin(angle) * flashRadius * 0.32,
          neckLine.headX + Math.cos(angle) * flashRadius,
          neckLine.headY + Math.sin(angle) * flashRadius,
        );
      }
    }
  }
}
