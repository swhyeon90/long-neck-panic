import Phaser from 'phaser';
import type { BalanceState } from '../systems/BalancePhysics';
import { clamp, lerp } from '../utils/math';
import { STRAIGHT_NECK_PREVIEW } from '../data/debugConfig';
import { OBSTACLE_CONFIG } from '../data/obstacleConfig';

export type NeckLine = {
  baseX: number;
  baseY: number;
  midX: number;
  midY: number;
  headX: number;
  headY: number;
};

export type GiraffeExpression = 'neutral' | 'surprised' | 'hurt';

type LocalNeckImpact = {
  position: number;
  offset: number;
  velocity: number;
  age: number;
};

export class Giraffe {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private flexOffset = 0;
  private flexVelocity = 0;
  private previousAngularVelocity = 0;
  private flexPhysicsInitialized = false;
  private readonly localImpacts: LocalNeckImpact[] = [];
  private neckLine: NeckLine = {
    baseX: 360,
    baseY: 1040,
    midX: 360,
    midY: 830,
    headX: 360,
    headY: 620,
  };

  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics();
    this.graphics.setDepth(20);
  }

  update(
    state: BalanceState,
    expression: GiraffeExpression = 'neutral',
    surpriseLevel = expression === 'surprised' ? 1 : 0,
    lookAtCenter = false,
    deltaSeconds = 1 / 60,
  ): NeckLine {
    this.graphics.clear();

    const angleRadians = STRAIGHT_NECK_PREVIEW ? 0 : Phaser.Math.DegToRad(state.angle);
    const visibleLength = clamp(260 + state.neckLength * 4.2, 260, 900);
    const baseX = 360;
    const baseY = clamp(1040 + Math.max(0, visibleLength - 600), 1040, 1510);
    const headX = baseX + Math.sin(angleRadians) * visibleLength;
    const headY = baseY - Math.cos(angleRadians) * visibleLength;
    const neckBaseX = baseX - Math.sin(angleRadians) * 46;
    const neckBaseY = baseY + Math.cos(angleRadians) * 46;
    const flexOffset = this.updateFlexPhysics(state, visibleLength, deltaSeconds);
    this.updateLocalImpactPhysics(deltaSeconds);
    const normalX = Math.cos(angleRadians);
    const normalY = Math.sin(angleRadians);
    const controlX = Phaser.Math.Linear(neckBaseX, headX, 0.5) + normalX * flexOffset;
    const controlY = Phaser.Math.Linear(neckBaseY, headY, 0.5) + normalY * flexOffset;
    const midPoint = this.getNeckPoint(0.5, neckBaseX, neckBaseY, controlX, controlY, headX, headY);
    const nearHeadPoint = this.getNeckPoint(0.92, neckBaseX, neckBaseY, controlX, controlY, headX, headY);
    const midX = midPoint.x;
    const midY = midPoint.y;
    const headAngle = Math.atan2(headX - nearHeadPoint.x, -(headY - nearHeadPoint.y));
    const danger = state.dangerLevel;

    this.neckLine = { baseX, baseY, midX, midY, headX, headY };

    this.drawBody(baseX, baseY, state.neckLength);
    this.drawNeck(
      neckBaseX,
      neckBaseY,
      controlX,
      controlY,
      headX,
      headY,
      visibleLength,
      state.neckLength,
      danger,
    );
    this.drawHead(
      headX,
      headY,
      headAngle,
      danger,
      state.isFailed,
      expression,
      surpriseLevel,
      lookAtCenter,
      state.height >= OBSTACLE_CONFIG.meteorMinHeight,
    );

    return this.neckLine;
  }

  addImpact(x: number, y: number, direction: number, strength: number): void {
    const firstProgress = this.getSegmentProgress(
      x,
      y,
      this.neckLine.baseX,
      this.neckLine.baseY,
      this.neckLine.midX,
      this.neckLine.midY,
    );
    const secondProgress = this.getSegmentProgress(
      x,
      y,
      this.neckLine.midX,
      this.neckLine.midY,
      this.neckLine.headX,
      this.neckLine.headY,
    );
    const firstX = Phaser.Math.Linear(this.neckLine.baseX, this.neckLine.midX, firstProgress);
    const firstY = Phaser.Math.Linear(this.neckLine.baseY, this.neckLine.midY, firstProgress);
    const secondX = Phaser.Math.Linear(this.neckLine.midX, this.neckLine.headX, secondProgress);
    const secondY = Phaser.Math.Linear(this.neckLine.midY, this.neckLine.headY, secondProgress);
    const firstDistance = Math.hypot(x - firstX, y - firstY);
    const secondDistance = Math.hypot(x - secondX, y - secondY);
    const position = firstDistance <= secondDistance
      ? firstProgress * 0.5
      : 0.5 + secondProgress * 0.5;
    const impactSpeed = clamp(150 + Math.abs(strength) * 620, 180, 560);

    this.localImpacts.push({
      position: clamp(position, 0.08, 0.94),
      offset: 0,
      velocity: Math.sign(direction || 1) * impactSpeed,
      age: 0,
    });

    if (this.localImpacts.length > 7) {
      this.localImpacts.shift();
    }
  }

  private updateFlexPhysics(
    state: BalanceState,
    visibleLength: number,
    deltaSeconds: number,
  ): number {
    if (STRAIGHT_NECK_PREVIEW) {
      this.flexOffset = 0;
      this.flexVelocity = 0;
      this.previousAngularVelocity = 0;
      return 0;
    }

    const step = clamp(deltaSeconds, 1 / 240, 1 / 30);
    const angularVelocity = state.angularVelocity * 60;

    if (!this.flexPhysicsInitialized) {
      this.previousAngularVelocity = angularVelocity;
      this.flexPhysicsInitialized = true;
    }

    const angularAcceleration = clamp(
      (angularVelocity - this.previousAngularVelocity) / step,
      -1200,
      1200,
    );
    this.previousAngularVelocity = angularVelocity;

    const lengthAmount = clamp((visibleLength - 260) / (900 - 260), 0, 1);
    const springStiffness = lerp(10, 4.5, lengthAmount);
    const damping = 2 * Math.sqrt(springStiffness) * 0.45;
    const accelerationResponse = lerp(1.6, 2.6, lengthAmount);
    const velocityResponse = lerp(1.2, 2.5, lengthAmount);
    const inertialForce =
      -angularAcceleration * accelerationResponse - angularVelocity * velocityResponse;
    const flexAcceleration =
      inertialForce - springStiffness * this.flexOffset - damping * this.flexVelocity;

    this.flexVelocity += flexAcceleration * step;
    this.flexOffset += this.flexVelocity * step;

    const maxFlex = lerp(52, visibleLength * 0.22, lengthAmount);
    if (Math.abs(this.flexOffset) > maxFlex) {
      this.flexOffset = clamp(this.flexOffset, -maxFlex, maxFlex);
      this.flexVelocity *= 0.35;
    }

    if (Math.abs(this.flexOffset) < 0.01 && Math.abs(this.flexVelocity) < 0.01) {
      this.flexOffset = 0;
      this.flexVelocity = 0;
    }

    return this.flexOffset;
  }

  private updateLocalImpactPhysics(deltaSeconds: number): void {
    const step = clamp(deltaSeconds, 1 / 240, 1 / 30);
    const stiffness = 28;
    const damping = 5.4;

    for (let index = this.localImpacts.length - 1; index >= 0; index -= 1) {
      const impact = this.localImpacts[index];
      const acceleration = -stiffness * impact.offset - damping * impact.velocity;
      impact.velocity += acceleration * step;
      impact.offset += impact.velocity * step;
      impact.offset = clamp(impact.offset, -105, 105);
      impact.age += step;

      if (impact.age > 1.65 || (impact.age > 0.45 && Math.abs(impact.offset) < 0.35 && Math.abs(impact.velocity) < 2)) {
        this.localImpacts.splice(index, 1);
      }
    }
  }

  private getSegmentProgress(
    px: number,
    py: number,
    ax: number,
    ay: number,
    bx: number,
    by: number,
  ): number {
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSquared = dx * dx + dy * dy;
    if (lengthSquared <= 0.001) {
      return 0;
    }
    return clamp(((px - ax) * dx + (py - ay) * dy) / lengthSquared, 0, 1);
  }

  getNeckLine(): NeckLine {
    return { ...this.neckLine };
  }

  destroy(): void {
    this.graphics.destroy();
  }

  private drawBody(baseX: number, baseY: number, neckLength: number): void {
    const bodyAlpha = clamp(1 - neckLength / 260, 0, 1);
    const bodyX = baseX - 72;
    const rearBodyShift = 12;
    const shiftedBodyX = bodyX - rearBodyShift;

    if (bodyAlpha <= 0) {
      return;
    }

    // The two darker back legs sit on the left in profile.
    this.graphics.fillStyle(0xb97b28, bodyAlpha);
    this.graphics.fillRoundedRect(shiftedBodyX - 84, baseY + 84, 20, 82, 10);
    this.graphics.fillRoundedRect(shiftedBodyX - 52, baseY + 84, 20, 82, 10);
    this.graphics.fillStyle(0x1f2937, bodyAlpha);
    this.graphics.fillRoundedRect(shiftedBodyX - 87, baseY + 158, 27, 25, 5);
    this.graphics.fillRoundedRect(shiftedBodyX - 55, baseY + 158, 27, 25, 5);

    this.graphics.save();
    this.graphics.translateCanvas(baseX, baseY);
    this.graphics.rotateCanvas(Phaser.Math.DegToRad(-10));
    this.graphics.translateCanvas(-baseX, -baseY);
    this.graphics.fillStyle(0xd59d35, bodyAlpha);
    this.graphics.fillEllipse(shiftedBodyX, baseY + 54, 210, 132);
    this.graphics.fillStyle(0xa16623, bodyAlpha);
    this.graphics.fillEllipse(shiftedBodyX - 58, baseY + 35, 24, 18);
    this.graphics.fillEllipse(shiftedBodyX + 18, baseY + 22, 28, 20);
    this.graphics.fillEllipse(shiftedBodyX - 9, baseY + 62, 22, 16);
    this.graphics.restore();

    // The two lighter front legs sit on the right in profile.
    const frontLegLength = 82 * 1.1;
    const frontLegBottom = baseY + 174;
    this.graphics.fillStyle(0xd59d35, bodyAlpha);
    this.graphics.fillRoundedRect(bodyX + 34, frontLegBottom - frontLegLength, 22, frontLegLength, 11);
    this.graphics.fillRoundedRect(bodyX + 66, frontLegBottom - frontLegLength, 22, frontLegLength, 11);
    this.graphics.fillStyle(0x1f2937, bodyAlpha);
    this.graphics.fillRoundedRect(bodyX + 31, baseY + 166, 28, 25, 5);
    this.graphics.fillRoundedRect(bodyX + 63, baseY + 166, 28, 25, 5);
  }

  private drawNeck(
    baseX: number,
    baseY: number,
    controlX: number,
    controlY: number,
    headX: number,
    headY: number,
    visibleLength: number,
    neckLength: number,
    danger: number,
  ): void {
    const neckWidth = clamp(58 - visibleLength * 0.018, 34, 52);

    this.graphics.lineStyle(neckWidth, 0xd8a23a, 1);
    this.strokeQuadraticCurve(baseX, baseY, controlX, controlY, headX, headY);
    this.graphics.fillStyle(0xd8a23a, 1);
    this.graphics.fillCircle(baseX, baseY, neckWidth / 2);

    const spotSpacing = 88;
    const growthDistance = neckLength * 4.2;
    const spotPhase = growthDistance % spotSpacing;
    const spotCycle = Math.floor(growthDistance / spotSpacing);
    const curveLength = Math.max(1, Math.hypot(headX - baseX, headY - baseY));

    for (
      let spotIndex = 0, distanceFromHead = 34 + spotPhase;
      distanceFromHead < curveLength - neckWidth * 0.45;
      spotIndex += 1, distanceFromHead += spotSpacing
    ) {
      const t = 1 - distanceFromHead / curveLength;
      const point = this.getNeckPoint(t, baseX, baseY, controlX, controlY, headX, headY);
      const nextPoint = this.getNeckPoint(
        Math.min(1, t + 0.012),
        baseX,
        baseY,
        controlX,
        controlY,
        headX,
        headY,
      );
      const x = point.x;
      const y = point.y;
      const tangentX = nextPoint.x - point.x;
      const tangentY = nextPoint.y - point.y;
      const tangentLength = Math.max(1, Math.hypot(tangentX, tangentY));
      const stableSpotIndex = spotIndex - spotCycle;
      const offset = Math.abs(stableSpotIndex % 2) === 0 ? -neckWidth * 0.22 : neckWidth * 0.22;
      this.graphics.fillStyle(danger > 0.72 ? 0x7f1d1d : 0x9a5b20, 0.8);
      this.graphics.fillEllipse(
        x + (-tangentY / tangentLength) * offset,
        y + (tangentX / tangentLength) * offset,
        neckWidth * 0.42,
        neckWidth * 0.28,
      );
    }
  }

  private strokeQuadraticCurve(
    startX: number,
    startY: number,
    controlX: number,
    controlY: number,
    endX: number,
    endY: number,
  ): void {
    const segments = 24;
    this.graphics.beginPath();
    this.graphics.moveTo(startX, startY);

    for (let index = 1; index <= segments; index += 1) {
      const t = index / segments;
      const point = this.getNeckPoint(t, startX, startY, controlX, controlY, endX, endY);
      this.graphics.lineTo(point.x, point.y);
    }

    this.graphics.strokePath();
  }

  private getNeckPoint(
    t: number,
    startX: number,
    startY: number,
    controlX: number,
    controlY: number,
    endX: number,
    endY: number,
  ): { x: number; y: number } {
    const inverseT = 1 - t;
    let x = inverseT * inverseT * startX + 2 * inverseT * t * controlX + t * t * endX;
    let y = inverseT * inverseT * startY + 2 * inverseT * t * controlY + t * t * endY;
    const axisX = endX - startX;
    const axisY = endY - startY;
    const axisLength = Math.max(1, Math.hypot(axisX, axisY));
    const normalX = -axisY / axisLength;
    const normalY = axisX / axisLength;

    for (const impact of this.localImpacts) {
      const distance = (t - impact.position) / 0.135;
      const localFalloff = Math.exp(-(distance * distance));
      const anchoredEnds = Math.sin(Math.PI * t);
      const deformation = impact.offset * localFalloff * anchoredEnds;
      x += normalX * deformation;
      y += normalY * deformation;
    }

    return { x, y };
  }

  private drawHead(
    headX: number,
    headY: number,
    angleRadians: number,
    danger: number,
    failed: boolean,
    expression: GiraffeExpression,
    surpriseLevel: number,
    lookAtCenter: boolean,
    wearSpaceHelmet: boolean,
  ): void {
    const isHurt = failed || expression === 'hurt';
    const isSurprised = expression === 'surprised';
    const surpriseAmount = isSurprised ? clamp(surpriseLevel, 0, 1) : 0;
    const faceColor = isHurt ? 0xc98b2b : 0xe0ab44;
    const headRotation = angleRadians * 0.65;

    this.graphics.save();
    this.graphics.translateCanvas(headX, headY);
    this.graphics.rotateCanvas(headRotation);

    // Ossicones and ears sit behind the long face.
    this.graphics.fillStyle(0x7c4518, 1);
    this.graphics.fillRoundedRect(-31, -94, 10, 38, 4);
    this.graphics.fillRoundedRect(21, -94, 10, 38, 4);
    this.graphics.fillCircle(-26, -96, 9);
    this.graphics.fillCircle(26, -96, 9);
    this.graphics.fillStyle(0xd8a23a, 1);
    this.graphics.fillEllipse(-50, -52, 44, 24);
    this.graphics.fillEllipse(50, -52, 44, 24);
    this.graphics.fillStyle(0x9a5b20, 1);
    this.graphics.fillEllipse(-50, -52, 25, 10);
    this.graphics.fillEllipse(50, -52, 25, 10);

    this.graphics.fillStyle(faceColor, 1);
    this.graphics.fillEllipse(0, -10, 94, 118);
    this.graphics.fillStyle(0x9a5b20, 0.78);
    this.graphics.fillEllipse(-29, -42, 20, 14);
    this.graphics.fillEllipse(27, -30, 17, 22);
    this.graphics.fillEllipse(-34, 4, 16, 20);

    this.graphics.fillStyle(0xe8bd68, 1);
    this.graphics.fillEllipse(0, 30, 78, 52);
    this.graphics.fillStyle(0x7c4518, 1);
    this.graphics.fillEllipse(-20, 30, 11, 8);
    this.graphics.fillEllipse(20, 30, 11, 8);

    if (isHurt) {
      this.graphics.lineStyle(5, 0x5c3515, 1);
      this.graphics.lineBetween(-31, -24, -17, -10);
      this.graphics.lineBetween(-31, -10, -17, -24);
      this.graphics.lineBetween(17, -24, 31, -10);
      this.graphics.lineBetween(17, -10, 31, -24);
    } else {
      const surpriseEyeGrowth = surpriseAmount * 10;
      const targetX = lookAtCenter ? 360 - headX : 0;
      const targetY = lookAtCenter ? 640 - headY : 0;
      const targetLength = Math.max(1, Math.hypot(targetX, targetY));
      const worldLookX = targetX / targetLength;
      const worldLookY = targetY / targetLength;
      const lookX = (worldLookX * Math.cos(headRotation) + worldLookY * Math.sin(headRotation)) * 5;
      const lookY = (-worldLookX * Math.sin(headRotation) + worldLookY * Math.cos(headRotation)) * 4;
      const pupilRadius = 6 - surpriseAmount * 1.5;
      this.graphics.fillStyle(0xffffff, 1);
      this.graphics.fillEllipse(-20, -16, 18 + danger * 7 + surpriseEyeGrowth, 22 + danger * 9 + surpriseEyeGrowth);
      this.graphics.fillEllipse(20, -16, 18 + danger * 7 + surpriseEyeGrowth, 22 + danger * 9 + surpriseEyeGrowth);
      this.graphics.fillStyle(0x111827, 1);
      this.graphics.fillCircle(-20 + lookX, -16 + lookY, pupilRadius);
      this.graphics.fillCircle(20 + lookX, -16 + lookY, pupilRadius);
    }

    if (danger > 0.55 && !isHurt) {
      this.graphics.fillStyle(0x8dd9ff, 0.9);
      this.graphics.fillEllipse(-42, 4, 10, 18);
    }

    this.graphics.lineStyle(5, 0x5c3515, 1);
    if (isHurt) {
      this.graphics.beginPath();
      this.graphics.arc(0, 50, 15, Math.PI * 1.1, Math.PI * 1.9);
      this.graphics.strokePath();
    } else if (expression === 'neutral') {
      this.graphics.beginPath();
      this.graphics.arc(0, 43, 17, 0.1, Math.PI - 0.1);
      this.graphics.strokePath();
    } else {
      const dangerSurprise = clamp((danger - 0.55) / 0.45, 0, 1);
      const mouthSurprise = Math.max(surpriseAmount, dangerSurprise);
      this.graphics.strokeCircle(0, 48, 5 + mouthSurprise * 10);
    }

    if (wearSpaceHelmet) {
      this.drawSpaceHelmet();
    }

    this.graphics.restore();
  }

  private drawSpaceHelmet(): void {
    this.graphics.fillStyle(0xbae6fd, 0.13);
    this.graphics.fillEllipse(0, -18, 172, 194);
    this.graphics.lineStyle(8, 0xe0f2fe, 0.92);
    this.graphics.strokeEllipse(0, -18, 172, 194);
    this.graphics.lineStyle(4, 0x7dd3fc, 0.72);
    this.graphics.beginPath();
    this.graphics.arc(-8, -21, 72, Math.PI * 1.08, Math.PI * 1.48);
    this.graphics.strokePath();
    this.graphics.fillStyle(0x475569, 1);
    this.graphics.fillRoundedRect(-58, 65, 116, 25, 8);
    this.graphics.fillStyle(0x94a3b8, 1);
    this.graphics.fillRoundedRect(-40, 69, 80, 9, 4);
    this.graphics.fillStyle(0x22d3ee, 1);
    this.graphics.fillCircle(43, 77, 4);
  }
}
