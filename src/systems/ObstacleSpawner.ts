import Phaser from 'phaser';
import { INITIAL_CONFIG } from '../data/difficultyConfig';
import { OBSTACLE_CONFIG } from '../data/obstacleConfig';
import type { NeckLine } from '../entities/Giraffe';
import type { DifficultyValues } from './DifficultyManager';
import { closestPointOnSegment, distanceToSegment } from '../utils/math';
import { FORCE_ROCKET_PREVIEW } from '../data/debugConfig';

type ObstacleKind = 'bird' | 'largeBird' | 'drone' | 'plane' | 'rocket' | 'meteor' | 'miniMeteor' | 'satellite' | 'spaceship' | 'alien';

type FlyingObstacle = {
  container: Phaser.GameObjects.Container;
  kind: ObstacleKind;
  direction: number;
  speed: number;
  radius: number;
  collisionOffsetY: number;
  verticalVelocity: number;
  impact: number;
  hit: boolean;
  remainingHits: number;
  hitCooldown: number;
  retreatTime: number;
  fadeTime: number;
  fadeDuration: number;
  attackState: 'approach' | 'attack' | 'retreat' | null;
  laserCooldown: number;
  shotsRemaining: number;
};

type ObstacleWarning = {
  marker: Phaser.GameObjects.Text;
  kind: ObstacleKind;
  direction: number;
  y: number;
  timeLeft: number;
};

type ExplosionHazard = {
  graphics: Phaser.GameObjects.Graphics;
  x: number;
  y: number;
  radius: number;
  direction: number;
  impact: number;
  duration: number;
  timeLeft: number;
  hitCooldown: number;
  phase: number;
};

export type ObstacleUpdate = {
  velocityImpulse: number;
  neckImpacts: NeckImpactEvent[];
  windForce: number;
  windDirection: number;
  windCueDirection: number;
  windIntensity: number;
};

export type NeckImpactEvent = {
  x: number;
  y: number;
  direction: number;
  strength: number;
};

export class ObstacleSpawner {
  private readonly obstacles: FlyingObstacle[] = [];
  private readonly warnings: ObstacleWarning[] = [];
  private readonly explosions: ExplosionHazard[] = [];
  private readonly neckImpacts: NeckImpactEvent[] = [];
  private obstacleCooldown = FORCE_ROCKET_PREVIEW ? 0.6 : 2.4;
  private windCooldown = 7;
  private windWarningTime = 0;
  private windActiveTime = 0;
  private windDirection = 0;
  private windStrengthMultiplier = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  update(
    deltaSeconds: number,
    height: number,
    neckLine: NeckLine,
    difficulty: DifficultyValues,
  ): ObstacleUpdate {
    this.neckImpacts.length = 0;
    const obstacleImpulses = this.updateBirds(deltaSeconds, height, neckLine, difficulty);
    const explosionImpulse = this.updateExplosions(deltaSeconds, neckLine);
    const windForce = this.updateWind(deltaSeconds, height, difficulty);
    const isWindActive = this.windActiveTime > 0;
    const isWindWarning = this.windWarningTime > 0;
    const indicatedWindForce = isWindActive
      ? Math.abs(windForce)
      : isWindWarning
        ? difficulty.windStrength * this.windStrengthMultiplier
        : 0;
    const windIntensity = Phaser.Math.Clamp(
      indicatedWindForce / (INITIAL_CONFIG.windStrength * 1.75),
      0,
      1,
    );

    return {
      velocityImpulse: obstacleImpulses.velocityImpulse + explosionImpulse,
      neckImpacts: [...this.neckImpacts],
      windForce,
      windDirection: isWindActive ? this.windDirection : 0,
      windCueDirection: isWindActive || isWindWarning ? this.windDirection : 0,
      windIntensity,
    };
  }

  destroy(): void {
    for (const obstacle of this.obstacles) {
      obstacle.container.destroy();
    }

    for (const warning of this.warnings) {
      warning.marker.destroy();
    }

    for (const explosion of this.explosions) {
      explosion.graphics.destroy();
    }

    this.obstacles.length = 0;
    this.warnings.length = 0;
    this.explosions.length = 0;
  }

  private updateBirds(
    deltaSeconds: number,
    height: number,
    neckLine: NeckLine,
    difficulty: DifficultyValues,
  ): { velocityImpulse: number } {
    let velocityImpulse = 0;

    this.obstacleCooldown -= deltaSeconds;
    if (height >= OBSTACLE_CONFIG.birdMinHeight && this.obstacleCooldown <= 0) {
      this.queueObstacleWarning(height, neckLine);
      const cooldown = Phaser.Math.FloatBetween(
        OBSTACLE_CONFIG.birdMinCooldown,
        Math.max(OBSTACLE_CONFIG.birdMinCooldown, OBSTACLE_CONFIG.birdBaseCooldown - height * 0.000025),
      );
      this.obstacleCooldown = cooldown;
    }

    for (let i = this.warnings.length - 1; i >= 0; i -= 1) {
      const warning = this.warnings[i];
      warning.timeLeft -= deltaSeconds;
      warning.marker.setAlpha(0.45 + Math.sin(this.scene.time.now * 0.018) * 0.25);

      if (warning.timeLeft <= 0) {
        this.spawnObstacle(
          warning.kind,
          warning.direction,
          warning.y,
          difficulty,
        );
        warning.marker.destroy();
        this.warnings.splice(i, 1);
      }
    }

    for (let i = this.obstacles.length - 1; i >= 0; i -= 1) {
      const obstacle = this.obstacles[i];
      const movementDirection = obstacle.attackState === 'attack'
        ? 0
        : obstacle.attackState === 'retreat' || obstacle.retreatTime > 0
          ? -obstacle.direction
          : obstacle.direction;
      obstacle.container.x += movementDirection * obstacle.speed * deltaSeconds;
      obstacle.container.y +=
        obstacle.verticalVelocity * deltaSeconds +
        Math.sin(this.scene.time.now * 0.01 + i) *
          this.getBobAmount(obstacle.kind) *
          deltaSeconds *
          8;
      obstacle.hitCooldown = Math.max(0, obstacle.hitCooldown - deltaSeconds);
      obstacle.retreatTime = Math.max(0, obstacle.retreatTime - deltaSeconds);

      if (obstacle.hit) {
        obstacle.fadeTime -= deltaSeconds;
        obstacle.container.setAlpha(Phaser.Math.Clamp(obstacle.fadeTime / obstacle.fadeDuration, 0, 1));

        if (obstacle.fadeTime <= 0) {
          obstacle.container.destroy();
          this.obstacles.splice(i, 1);
        }

        continue;
      }

      velocityImpulse += this.updateLaserAttack(obstacle, deltaSeconds, neckLine);

      if (obstacle.kind === 'alien') {
        if (this.isObstacleOffscreen(obstacle)) {
          obstacle.container.destroy();
          this.obstacles.splice(i, 1);
        }
        continue;
      }

      const distance = Math.min(
        distanceToSegment(
          obstacle.container.x,
          obstacle.container.y + obstacle.collisionOffsetY,
          neckLine.baseX,
          neckLine.baseY,
          neckLine.midX,
          neckLine.midY,
        ),
        distanceToSegment(
          obstacle.container.x,
          obstacle.container.y + obstacle.collisionOffsetY,
          neckLine.midX,
          neckLine.midY,
          neckLine.headX,
          neckLine.headY,
        ),
      );

      if (obstacle.hitCooldown <= 0 && distance < obstacle.radius) {
        obstacle.remainingHits -= 1;
        const impactPoint = this.spawnImpactEffect(obstacle, neckLine);
        this.neckImpacts.push({
          x: impactPoint.x,
          y: impactPoint.y,
          direction: obstacle.direction,
          strength: obstacle.impact,
        });
        if (obstacle.kind === 'rocket') {
          this.spawnRocketExplosion(obstacle, impactPoint.x, impactPoint.y);
        } else if (obstacle.kind === 'meteor') {
          this.spawnMeteorFragments(obstacle);
        }
        velocityImpulse += obstacle.impact * obstacle.direction;

        if (obstacle.remainingHits <= 0) {
          obstacle.hit = true;
          obstacle.fadeDuration = obstacle.kind === 'largeBird' ? 0.46 : 0.32;
          obstacle.fadeTime = obstacle.fadeDuration;
        } else if (obstacle.kind === 'drone') {
          obstacle.retreatTime = 0.42;
          obstacle.hitCooldown = 0.5;
        } else {
          obstacle.hitCooldown = 0.24;
        }

        this.scene.cameras.main.shake(90, 0.0035);
      }

      if (this.isObstacleOffscreen(obstacle)) {
        obstacle.container.destroy();
        this.obstacles.splice(i, 1);
      }
    }

    return { velocityImpulse };
  }

  private updateLaserAttack(
    obstacle: FlyingObstacle,
    deltaSeconds: number,
    neckLine: NeckLine,
  ): number {
    if (obstacle.kind === 'spaceship') {
      obstacle.laserCooldown -= deltaSeconds;
      const isOnScreen = obstacle.container.x > 45 && obstacle.container.x < 675;
      if (isOnScreen && obstacle.laserCooldown <= 0) {
        obstacle.laserCooldown = 0.72;
        this.fireLaser(obstacle, neckLine, 0x22d3ee);
        return obstacle.impact * obstacle.direction * 0.18;
      }
      return 0;
    }

    if (obstacle.kind !== 'alien') {
      return 0;
    }

    const attackX = obstacle.direction > 0 ? 130 : 590;
    if (
      obstacle.attackState === 'approach' &&
      (obstacle.direction > 0
        ? obstacle.container.x >= attackX
        : obstacle.container.x <= attackX)
    ) {
      obstacle.container.x = attackX;
      obstacle.attackState = 'attack';
      obstacle.laserCooldown = 0.38;
    }

    if (obstacle.attackState !== 'attack') {
      return 0;
    }

    obstacle.laserCooldown -= deltaSeconds;
    if (obstacle.laserCooldown > 0) {
      return 0;
    }

    if (obstacle.shotsRemaining <= 0) {
      obstacle.attackState = 'retreat';
      return 0;
    }

    obstacle.shotsRemaining -= 1;
    obstacle.laserCooldown = obstacle.shotsRemaining > 0 ? 0.68 : 0.36;
    this.fireLaser(obstacle, neckLine, 0xa3e635);
    return obstacle.impact * obstacle.direction * 0.6;
  }

  private fireLaser(obstacle: FlyingObstacle, neckLine: NeckLine, color: number): void {
    const targetAmount = Phaser.Math.FloatBetween(0.18, 0.82);
    const targetX = Phaser.Math.Linear(neckLine.midX, neckLine.headX, targetAmount);
    const targetY = Phaser.Math.Linear(neckLine.midY, neckLine.headY, targetAmount);
    const startX = obstacle.container.x + obstacle.direction * 48;
    const startY = obstacle.container.y;
    const beam = this.scene.add.graphics().setDepth(27);
    const laserStrength = obstacle.kind === 'alien' ? obstacle.impact * 0.6 : obstacle.impact * 0.18;

    this.neckImpacts.push({
      x: targetX,
      y: targetY,
      direction: obstacle.direction,
      strength: laserStrength,
    });

    beam.lineStyle(9, color, 0.2);
    beam.lineBetween(startX, startY, targetX, targetY);
    beam.lineStyle(3, 0xffffff, 0.95);
    beam.lineBetween(startX, startY, targetX, targetY);
    beam.fillStyle(color, 0.95);
    beam.fillCircle(targetX, targetY, 8);
    beam.lineStyle(3, color, 0.8);
    beam.strokeCircle(targetX, targetY, 16);

    this.scene.cameras.main.shake(45, 0.0018);
    this.scene.tweens.add({
      targets: beam,
      alpha: 0,
      duration: 190,
      ease: 'Quad.easeOut',
      onComplete: () => beam.destroy(),
    });
  }

  private isObstacleOffscreen(obstacle: FlyingObstacle): boolean {
    const offscreenPadding = obstacle.kind === 'rocket'
      ? 210
      : obstacle.kind === 'plane'
        ? 230
        : 170;
    return obstacle.container.x < -offscreenPadding || obstacle.container.x > 720 + offscreenPadding;
  }

  private spawnImpactEffect(
    obstacle: FlyingObstacle,
    neckLine: NeckLine,
  ): { x: number; y: number } {
    const firstPoint = closestPointOnSegment(
      obstacle.container.x,
      obstacle.container.y + obstacle.collisionOffsetY,
      neckLine.baseX,
      neckLine.baseY,
      neckLine.midX,
      neckLine.midY,
    );
    const secondPoint = closestPointOnSegment(
      obstacle.container.x,
      obstacle.container.y + obstacle.collisionOffsetY,
      neckLine.midX,
      neckLine.midY,
      neckLine.headX,
      neckLine.headY,
    );
    const firstDistance = Math.hypot(
      obstacle.container.x - firstPoint.x,
      obstacle.container.y + obstacle.collisionOffsetY - firstPoint.y,
    );
    const secondDistance = Math.hypot(
      obstacle.container.x - secondPoint.x,
      obstacle.container.y + obstacle.collisionOffsetY - secondPoint.y,
    );
    const closestPoint = firstDistance <= secondDistance ? firstPoint : secondPoint;
    const x = closestPoint.x;
    const y = closestPoint.y;
    this.spawnHitBurst(x, y);

    return { x, y };
  }

  private spawnHitBurst(
    x: number,
    y: number,
    color = 0xef4444,
    outlineColor = 0x7f1d1d,
  ): void {
    const graphics = this.scene.add.graphics();

    graphics.setDepth(65);
    graphics.lineStyle(8, outlineColor, 0.7);
    graphics.strokeCircle(0, 0, 24);
    graphics.lineStyle(5, color, 1);
    graphics.strokeCircle(0, 0, 18);
    graphics.lineStyle(5, color, 1);

    for (let i = 0; i < 6; i += 1) {
      const angle = (Math.PI * 2 * i) / 6;
      graphics.lineBetween(Math.cos(angle) * 8, Math.sin(angle) * 8, Math.cos(angle) * 38, Math.sin(angle) * 38);
    }

    graphics.setPosition(x, y);
    graphics.setScale(0.75);
    this.scene.tweens.add({
      targets: graphics,
      alpha: 0,
      scale: 1.8,
      duration: 360,
      ease: 'Quad.easeOut',
      onComplete: () => graphics.destroy(),
    });
  }

  private spawnRocketExplosion(obstacle: FlyingObstacle, x: number, y: number): void {
    const duration = 2.2;
    const graphics = this.scene.add.graphics().setDepth(28);

    this.explosions.push({
      graphics,
      x,
      y,
      radius: 72,
      direction: obstacle.direction,
      impact: obstacle.impact * 0.65,
      duration,
      timeLeft: duration,
      hitCooldown: 0.48,
      phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
    });
  }

  private updateExplosions(deltaSeconds: number, neckLine: NeckLine): number {
    let velocityImpulse = 0;

    for (let i = this.explosions.length - 1; i >= 0; i -= 1) {
      const explosion = this.explosions[i];
      explosion.timeLeft -= deltaSeconds;
      explosion.hitCooldown = Math.max(0, explosion.hitCooldown - deltaSeconds);

      if (explosion.timeLeft <= 0) {
        explosion.graphics.destroy();
        this.explosions.splice(i, 1);
        continue;
      }

      const lifeProgress = 1 - explosion.timeLeft / explosion.duration;
      const fadeAlpha = Phaser.Math.Clamp(explosion.timeLeft / 0.55, 0, 1);
      const pulse = 1 + Math.sin(this.scene.time.now * 0.018 + explosion.phase) * 0.1;
      const visualRadius = explosion.radius * pulse * (0.82 + lifeProgress * 0.18);

      explosion.graphics.clear();
      explosion.graphics.fillStyle(0x7f1d1d, 0.24 * fadeAlpha);
      explosion.graphics.fillCircle(explosion.x, explosion.y, visualRadius);
      explosion.graphics.fillStyle(0xf97316, 0.48 * fadeAlpha);
      explosion.graphics.fillCircle(explosion.x, explosion.y, visualRadius * 0.68);
      explosion.graphics.fillStyle(0xfef08a, 0.72 * fadeAlpha);
      explosion.graphics.fillCircle(explosion.x, explosion.y, visualRadius * 0.34);
      explosion.graphics.lineStyle(4, 0xfca5a5, 0.58 * fadeAlpha);

      for (let ray = 0; ray < 8; ray += 1) {
        const angle = explosion.phase + (Math.PI * 2 * ray) / 8;
        explosion.graphics.lineBetween(
          explosion.x + Math.cos(angle) * visualRadius * 0.72,
          explosion.y + Math.sin(angle) * visualRadius * 0.72,
          explosion.x + Math.cos(angle) * visualRadius * 1.08,
          explosion.y + Math.sin(angle) * visualRadius * 1.08,
        );
      }

      if (explosion.hitCooldown > 0) {
        continue;
      }

      const firstPoint = closestPointOnSegment(
        explosion.x,
        explosion.y,
        neckLine.baseX,
        neckLine.baseY,
        neckLine.midX,
        neckLine.midY,
      );
      const secondPoint = closestPointOnSegment(
        explosion.x,
        explosion.y,
        neckLine.midX,
        neckLine.midY,
        neckLine.headX,
        neckLine.headY,
      );
      const firstDistance = Math.hypot(explosion.x - firstPoint.x, explosion.y - firstPoint.y);
      const secondDistance = Math.hypot(explosion.x - secondPoint.x, explosion.y - secondPoint.y);
      const closestPoint = firstDistance <= secondDistance ? firstPoint : secondPoint;
      const distance = Math.min(firstDistance, secondDistance);

      if (distance < explosion.radius) {
        velocityImpulse += explosion.impact * explosion.direction;
        explosion.hitCooldown = 0.58;
        this.neckImpacts.push({
          x: closestPoint.x,
          y: closestPoint.y,
          direction: explosion.direction,
          strength: explosion.impact,
        });
        this.spawnHitBurst(closestPoint.x, closestPoint.y, 0xf97316, 0x9a3412);
        this.scene.cameras.main.shake(80, 0.003);
      }
    }

    return velocityImpulse;
  }

  private queueObstacleWarning(height: number, neckLine: NeckLine): void {
    const kind = this.pickObstacleKind(height);
    const direction = Phaser.Math.Between(0, 1) === 0 ? 1 : -1;
    const x = direction > 0 ? 30 : 690;
    const neckTop = Math.min(neckLine.headY, neckLine.midY, neckLine.baseY);
    const neckBottom = Math.max(neckLine.headY, neckLine.midY, neckLine.baseY);
    const minY = Phaser.Math.Clamp(neckTop + 55, 180, 820);
    const maxY = Phaser.Math.Clamp(neckBottom - 95, minY + 70, 940);
    const y = Phaser.Math.Between(Math.round(minY), Math.round(maxY));
    const marker = this.scene.add
      .text(x, y, this.getWarningLabel(kind), {
        fontFamily: 'Arial, sans-serif',
        fontSize: '64px',
        fontStyle: '900',
        color: '#fef08a',
        stroke: '#7c2d12',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(60);

    this.warnings.push({
      marker,
      kind,
      direction,
      y,
      timeLeft: this.getWarningSeconds(kind),
    });
  }

  private spawnObstacle(
    kind: ObstacleKind,
    direction: number,
    y: number,
    difficulty: DifficultyValues,
  ): void {
    const spawnPadding = kind === 'rocket'
      ? 170
      : kind === 'plane'
        ? 190
        : kind === 'spaceship' || kind === 'satellite'
          ? 130
          : kind === 'alien'
            ? 90
            : 70;
    const x = direction > 0 ? -spawnPadding : 720 + spawnPadding;
    const container = this.scene.add.container(x, y);
    const tuning = this.getObstacleTuning(kind, difficulty);
    const visualScale = kind === 'rocket' ? 1.6 : kind === 'plane' ? 2 : 1;

    this.addObstacleArt(container, kind, direction);
    container.setDepth(25);
    container.setScale(direction > 0 ? visualScale : -visualScale, visualScale);

    this.obstacles.push({
      container,
      kind,
      direction,
      speed: Phaser.Math.Between(tuning.minSpeed, tuning.maxSpeed),
      radius: tuning.radius * visualScale,
      collisionOffsetY: 0,
      verticalVelocity: 0,
      impact: tuning.impact,
      hit: false,
      remainingHits: kind === 'drone' ? 3 : kind === 'largeBird' ? 2 : 1,
      hitCooldown: 0,
      retreatTime: 0,
      fadeTime: 0,
      fadeDuration: 0,
      attackState: kind === 'alien' ? 'approach' : null,
      laserCooldown: kind === 'spaceship' ? 0.35 : 0,
      shotsRemaining: kind === 'alien' ? 5 : 0,
    });
  }

  private spawnMeteorFragments(obstacle: FlyingObstacle): void {
    for (let fragment = -1; fragment <= 1; fragment += 1) {
      const container = this.scene.add.container(
        obstacle.container.x - obstacle.direction * 18,
        obstacle.container.y + fragment * 16,
      );
      this.addObstacleArt(container, 'miniMeteor', obstacle.direction);
      container.setDepth(25);
      container.setScale(obstacle.direction > 0 ? 1 : -1, 1);

      this.obstacles.push({
        container,
        kind: 'miniMeteor',
        direction: obstacle.direction,
        speed: obstacle.speed * (0.32 + (fragment + 1) * 0.05),
        radius: 30,
        collisionOffsetY: 0,
        verticalVelocity: fragment * 55,
        impact: obstacle.impact * 0.3,
        hit: false,
        remainingHits: 1,
        hitCooldown: 0.2,
        retreatTime: 0,
        fadeTime: 0,
        fadeDuration: 0,
        attackState: null,
        laserCooldown: 0,
        shotsRemaining: 0,
      });
    }
  }

  private addObstacleArt(
    container: Phaser.GameObjects.Container,
    kind: ObstacleKind,
    direction: number,
  ): void {
    if (kind === 'bird') {
      const bird = this.scene.add.graphics();
      bird.fillStyle(0x374151, 1);
      bird.fillEllipse(-8, -12, 38, 16);
      bird.fillStyle(0x111827, 1);
      bird.fillEllipse(-8, 12, 38, 16);
      bird.fillStyle(0xf59e0b, 1);
      bird.fillTriangle(17, -8, 38, 0, 17, 8);
      bird.fillStyle(0x1f2937, 1);
      bird.fillEllipse(0, 0, 42, 24);
      container.add(bird);
      return;
    }

    if (kind === 'largeBird') {
      const bird = this.scene.add.graphics();
      bird.fillStyle(0x78350f, 1);
      bird.fillEllipse(-20, -18, 82, 26);
      bird.fillStyle(0x92400e, 1);
      bird.fillEllipse(-14, 18, 88, 30);
      bird.fillStyle(0xf59e0b, 1);
      bird.fillTriangle(56, -18, 84, -8, 56, 2);
      bird.fillStyle(0x451a03, 1);
      bird.fillEllipse(0, 0, 76, 38);
      bird.fillStyle(0x78350f, 1);
      bird.fillEllipse(44, -8, 32, 28);
      bird.fillStyle(0xfefce8, 1);
      bird.fillCircle(50, -13, 4);
      container.add(bird);
      return;
    }

    if (kind === 'drone') {
      const drone = this.scene.add.graphics();
      drone.lineStyle(6, 0x475569, 1);
      drone.lineBetween(-34, -5, 34, -5);
      drone.lineBetween(-30, -5, -42, -24);
      drone.lineBetween(30, -5, 42, -24);
      drone.lineStyle(4, 0x94a3b8, 0.95);
      drone.lineBetween(-62, -26, -22, -26);
      drone.lineBetween(22, -26, 62, -26);
      drone.fillStyle(0x1e293b, 1);
      drone.fillCircle(-42, -24, 7);
      drone.fillCircle(42, -24, 7);
      drone.fillStyle(0x64748b, 1);
      drone.fillRoundedRect(-30, -15, 60, 30, 8);
      drone.fillStyle(0x0f172a, 1);
      drone.fillRoundedRect(-18, 13, 28, 18, 5);
      drone.fillStyle(0x38bdf8, 1);
      drone.fillCircle(3, 22, 6);
      drone.fillStyle(0xf59e0b, 1);
      drone.fillCircle(27, 0, 5);
      container.add(drone);
      return;
    }

    if (kind === 'plane') {
      const plane = this.scene.add.graphics();
      plane.fillStyle(0xcbd5e1, 1);
      plane.fillTriangle(-12, -6, 28, -6, 0, -54);
      plane.fillTriangle(-12, 6, 28, 6, 0, 54);
      plane.fillTriangle(-58, -5, -40, -5, -51, -29);
      plane.fillTriangle(-58, 5, -40, 5, -51, 29);
      plane.fillStyle(0xe5e7eb, 1);
      plane.fillRoundedRect(-68, -13, 130, 26, 12);
      plane.fillStyle(0xf8fafc, 1);
      plane.fillTriangle(52, -13, 82, 0, 52, 13);
      plane.fillStyle(0x38bdf8, 1);
      plane.fillEllipse(48, -5, 18, 7);
      plane.fillStyle(0xef4444, 0.9);
      plane.fillRect(-54, 6, 108, 4);
      container.add(plane);
      return;
    }

    if (kind === 'rocket') {
      const rocket = this.scene.add.graphics();
      rocket.fillStyle(0xf97316, 0.85);
      rocket.fillTriangle(-58, -12, -100, 0, -58, 12);
      rocket.fillStyle(0xfef08a, 1);
      rocket.fillTriangle(-58, -7, -84, 0, -58, 7);
      rocket.fillStyle(0xef4444, 1);
      rocket.fillTriangle(-42, -12, -68, -38, -8, -12);
      rocket.fillTriangle(-42, 12, -68, 38, -8, 12);
      rocket.fillStyle(0xe5e7eb, 1);
      rocket.fillRoundedRect(-58, -16, 116, 32, 15);
      rocket.fillStyle(0xf8fafc, 1);
      rocket.fillTriangle(48, -16, 86, 0, 48, 16);
      rocket.fillStyle(0x38bdf8, 1);
      rocket.fillCircle(18, 0, 10);
      rocket.lineStyle(3, 0x1e3a5f, 0.75);
      rocket.strokeCircle(18, 0, 10);
      rocket.fillStyle(0xef4444, 1);
      rocket.fillRect(-47, -16, 17, 32);
      container.add(rocket);
      return;
    }

    if (kind === 'meteor') {
      const meteor = this.scene.add.graphics();
      meteor.fillStyle(0x3f3f46, 1);
      meteor.fillPoints([
        new Phaser.Geom.Point(-27, -15),
        new Phaser.Geom.Point(-10, -29),
        new Phaser.Geom.Point(17, -27),
        new Phaser.Geom.Point(34, -8),
        new Phaser.Geom.Point(29, 18),
        new Phaser.Geom.Point(7, 31),
        new Phaser.Geom.Point(-20, 23),
        new Phaser.Geom.Point(-33, 4),
      ], true);
      meteor.fillStyle(0x52525b, 1);
      meteor.fillTriangle(-10, -29, 17, -27, 4, -5);
      meteor.fillTriangle(29, 18, 7, 31, 4, 8);
      meteor.fillStyle(0x27272a, 0.9);
      meteor.fillCircle(13, -9, 7);
      meteor.fillCircle(-13, 10, 5);
      meteor.fillStyle(0x71717a, 0.65);
      meteor.fillCircle(15, -11, 2.5);
      meteor.fillCircle(-12, 9, 2);
      container.add(meteor);
      return;
    }

    if (kind === 'miniMeteor') {
      const fragment = this.scene.add.graphics();
      fragment.fillStyle(0x3f3f46, 1);
      fragment.fillPoints([
        new Phaser.Geom.Point(-12, -8),
        new Phaser.Geom.Point(1, -15),
        new Phaser.Geom.Point(15, -5),
        new Phaser.Geom.Point(12, 11),
        new Phaser.Geom.Point(-7, 14),
        new Phaser.Geom.Point(-16, 3),
      ], true);
      fragment.fillStyle(0x27272a, 0.8);
      fragment.fillCircle(3, 1, 4);
      container.add(fragment);
      return;
    }

    if (kind === 'satellite') {
      const satellite = this.scene.add.graphics();
      satellite.fillStyle(0x1d4ed8, 1);
      satellite.fillRect(-108, -22, 70, 44);
      satellite.fillRect(38, -22, 70, 44);
      satellite.lineStyle(3, 0x93c5fd, 0.85);
      for (const panelX of [-108, 38]) {
        satellite.strokeRect(panelX, -22, 70, 44);
        satellite.lineBetween(panelX + 23, -22, panelX + 23, 22);
        satellite.lineBetween(panelX + 46, -22, panelX + 46, 22);
        satellite.lineBetween(panelX, 0, panelX + 70, 0);
      }
      satellite.lineStyle(5, 0x64748b, 1);
      satellite.lineBetween(-38, 0, -27, 0);
      satellite.lineBetween(27, 0, 38, 0);
      satellite.fillStyle(0xd4a72c, 1);
      satellite.fillRoundedRect(-28, -25, 56, 50, 7);
      satellite.fillStyle(0xfef3c7, 0.45);
      satellite.fillRect(-18, -17, 15, 34);
      satellite.lineStyle(4, 0xe2e8f0, 1);
      satellite.lineBetween(0, -25, 0, -54);
      satellite.fillStyle(0xcbd5e1, 1);
      satellite.fillTriangle(0, -54, 40, -72, 31, -38);
      satellite.fillStyle(0xef4444, 1);
      satellite.fillCircle(-18, 14, 4);
      satellite.fillStyle(0x22d3ee, 1);
      satellite.fillCircle(18, 14, 4);
      container.add(satellite);
      return;
    }

    if (kind === 'spaceship') {
      const ship = this.scene.add.graphics();
      ship.fillStyle(0x22d3ee, 0.34);
      ship.fillTriangle(-72, -22, -116, 0, -72, 22);
      ship.fillStyle(0x64748b, 1);
      ship.fillTriangle(-74, -32, 72, 0, -74, 32);
      ship.fillStyle(0xe2e8f0, 1);
      ship.fillTriangle(-54, -21, 86, 0, -54, 21);
      ship.fillStyle(0x38bdf8, 1);
      ship.fillEllipse(26, -5, 38, 15);
      ship.fillStyle(0xa5f3fc, 0.9);
      ship.fillCircle(-60, -16, 5);
      ship.fillCircle(-60, 16, 5);
      container.add(ship);
      return;
    }

    const alien = this.scene.add.graphics();
    alien.fillStyle(0x38bdf8, 0.72);
    alien.fillEllipse(0, -18, 72, 54);
    alien.fillStyle(0x84cc16, 1);
    alien.fillEllipse(0, -17, 38, 34);
    alien.fillStyle(0x111827, 1);
    alien.fillEllipse(9, -21, 8, 13);
    alien.fillEllipse(-9, -21, 8, 13);
    alien.fillStyle(0x64748b, 1);
    alien.fillEllipse(0, 8, 132, 44);
    alien.fillStyle(0xcbd5e1, 1);
    alien.fillEllipse(0, 2, 112, 27);
    alien.fillStyle(0xa3e635, 1);
    alien.fillCircle(-34, 6, 5);
    alien.fillCircle(0, 9, 5);
    alien.fillCircle(34, 6, 5);
    container.add(alien);
  }

  private pickObstacleKind(height: number): ObstacleKind {
    if (FORCE_ROCKET_PREVIEW) {
      return 'rocket';
    }

    if (height >= OBSTACLE_CONFIG.alienMinHeight) {
      const roll = Phaser.Math.Between(0, 3);
      return roll === 0 ? 'spaceship' : roll === 1 ? 'alien' : roll === 2 ? 'satellite' : 'meteor';
    }

    if (height >= OBSTACLE_CONFIG.satelliteMinHeight) {
      return Phaser.Math.Between(0, 2) === 0 ? 'satellite' : 'spaceship';
    }

    if (height >= OBSTACLE_CONFIG.spaceshipMinHeight) {
      return Phaser.Math.Between(0, 2) === 0 ? 'spaceship' : 'meteor';
    }

    if (height >= OBSTACLE_CONFIG.meteorMinHeight) {
      return 'meteor';
    }

    if (height >= OBSTACLE_CONFIG.rocketMinHeight) {
      return Phaser.Math.Between(0, 1) === 0 ? 'plane' : 'rocket';
    }

    if (height >= OBSTACLE_CONFIG.planeMinHeight) {
      return Phaser.Math.Between(0, 1) === 0 ? 'drone' : 'plane';
    }

    if (height >= OBSTACLE_CONFIG.droneMinHeight) {
      return Phaser.Math.Between(0, 1) === 0 ? 'largeBird' : 'drone';
    }

    if (height >= OBSTACLE_CONFIG.largeBirdMinHeight) {
      return Phaser.Math.Between(0, 1) === 0 ? 'bird' : 'largeBird';
    }

    return 'bird';
  }

  private getWarningLabel(kind: ObstacleKind): string {
    return kind === 'plane'
      ? '~'
      : kind === 'drone'
        ? '+'
        : kind === 'rocket'
          ? '>'
          : kind === 'satellite'
            ? '='
          : kind === 'spaceship'
            ? '#'
            : kind === 'alien'
              ? '?'
              : '!';
  }

  private getWarningSeconds(kind: ObstacleKind): number {
    return kind === 'plane' || kind === 'satellite' || kind === 'spaceship' || kind === 'alien'
      ? 1.05
      : kind === 'drone'
        ? 0.95
        : OBSTACLE_CONFIG.birdWarningSeconds;
  }

  private getBobAmount(kind: ObstacleKind): number {
    return kind === 'largeBird'
      ? 1.1
      : kind === 'rocket'
        ? 0.15
        : kind === 'satellite'
          ? 0.12
        : kind === 'meteor'
          ? 0.2
          : kind === 'drone'
            ? 0.3
            : 0.6;
  }

  private getObstacleTuning(kind: ObstacleKind, difficulty: DifficultyValues): {
    minSpeed: number;
    maxSpeed: number;
    radius: number;
    impact: number;
  } {
    if (kind === 'largeBird') {
      return { minSpeed: 135, maxSpeed: 185, radius: 58, impact: difficulty.impactForce * 0.63 * 1.2 };
    }

    if (kind === 'drone') {
      return { minSpeed: 175, maxSpeed: 235, radius: 54, impact: difficulty.impactForce * 0.9 };
    }

    if (kind === 'plane') {
      return { minSpeed: 310, maxSpeed: 400, radius: 82, impact: difficulty.impactForce * 2.8125 };
    }

    if (kind === 'rocket') {
      return { minSpeed: 210, maxSpeed: 285, radius: 68, impact: difficulty.impactForce * 1.8 };
    }

    if (kind === 'meteor') {
      return { minSpeed: 260, maxSpeed: 340, radius: 52, impact: difficulty.impactForce * 1.45 };
    }

    if (kind === 'satellite') {
      return { minSpeed: 165, maxSpeed: 225, radius: 64, impact: difficulty.impactForce * 1.25 };
    }

    if (kind === 'spaceship') {
      return { minSpeed: 170, maxSpeed: 230, radius: 64, impact: difficulty.impactForce * 1.25 };
    }

    if (kind === 'alien') {
      return { minSpeed: 190, maxSpeed: 255, radius: 58, impact: difficulty.impactForce * 1.4 };
    }

    return { minSpeed: 245, maxSpeed: 330, radius: 42, impact: INITIAL_CONFIG.birdImpactForce * 1.2 };
  }

  private updateWind(deltaSeconds: number, height: number, difficulty: DifficultyValues): number {
    if (height >= OBSTACLE_CONFIG.windMaxHeight) {
      this.windWarningTime = 0;
      this.windActiveTime = 0;
      this.windDirection = 0;
      this.windStrengthMultiplier = 0;
      return 0;
    }

    if (this.windActiveTime > 0) {
      this.windActiveTime -= deltaSeconds;
      return this.windDirection * difficulty.windStrength * this.windStrengthMultiplier;
    }

    if (this.windWarningTime > 0) {
      this.windWarningTime -= deltaSeconds;
      if (this.windWarningTime <= 0) {
        this.windActiveTime = OBSTACLE_CONFIG.windDurationSeconds;
      }
      return 0;
    }

    this.windCooldown -= deltaSeconds;
    if (height >= OBSTACLE_CONFIG.windMinHeight && this.windCooldown <= 0) {
      this.windDirection = Phaser.Math.Between(0, 1) === 0 ? -1 : 1;
      const altitudeBias = Phaser.Math.Clamp(
        (height - OBSTACLE_CONFIG.windMinHeight) / 50000,
        0,
        1,
      );
      const strengthExponent = Phaser.Math.Linear(2.4, 0.65, altitudeBias);
      const strengthRoll = Math.pow(Phaser.Math.FloatBetween(0, 1), strengthExponent);
      this.windStrengthMultiplier = Phaser.Math.Linear(0.22, 1, strengthRoll);
      this.windWarningTime = OBSTACLE_CONFIG.windWarningSeconds;
      this.windCooldown = Phaser.Math.FloatBetween(
        OBSTACLE_CONFIG.windMinCooldown,
        Math.max(OBSTACLE_CONFIG.windMinCooldown, OBSTACLE_CONFIG.windBaseCooldown - height * 0.000025),
      );
    }

    return 0;
  }
}
