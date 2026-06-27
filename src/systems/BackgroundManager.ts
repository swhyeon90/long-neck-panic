import Phaser from 'phaser';
import { inverseLerp, lerp, lerpColor } from '../utils/math';
import { OBSTACLE_CONFIG } from '../data/obstacleConfig';

type ParallaxCloud = {
  x: number;
  y: number;
  scale: number;
  parallax: number;
};

type Star = {
  x: number;
  y: number;
  radius: number;
  alpha: number;
};

type SavannaTree = {
  x: number;
  height: number;
  scale: number;
  depth: number;
};

export class BackgroundManager {
  private readonly farLayer: Phaser.GameObjects.Graphics;
  private readonly middleLayer: Phaser.GameObjects.Graphics;
  private readonly nearLayer: Phaser.GameObjects.Graphics;
  private readonly mainTreeLayer: Phaser.GameObjects.Graphics;
  private readonly foregroundLayer: Phaser.GameObjects.Graphics;
  private readonly foregroundCloudLayer: Phaser.GameObjects.Graphics;
  private readonly foregroundSpaceLayer: Phaser.GameObjects.Graphics;
  private readonly farClouds: ParallaxCloud[];
  private readonly middleClouds: ParallaxCloud[];
  private readonly nearClouds: ParallaxCloud[];
  private readonly foregroundClouds: ParallaxCloud[];
  private readonly stars: Star[];

  constructor(scene: Phaser.Scene) {
    this.farLayer = scene.add.graphics().setDepth(0);
    this.middleLayer = scene.add.graphics().setDepth(5);
    this.nearLayer = scene.add.graphics().setDepth(12);
    this.mainTreeLayer = scene.add.graphics().setDepth(20);
    this.foregroundLayer = scene.add.graphics().setDepth(25);
    this.foregroundCloudLayer = scene.add.graphics().setDepth(30);
    this.foregroundSpaceLayer = scene.add.graphics().setDepth(32);

    this.farClouds = [
      { x: 90, y: 250, scale: 0.65, parallax: 0.008 },
      { x: 570, y: 470, scale: 0.8, parallax: 0.01 },
      { x: 310, y: 760, scale: 0.72, parallax: 0.009 },
      { x: 700, y: 1080, scale: 0.62, parallax: 0.011 },
    ];
    this.middleClouds = [
      { x: 120, y: 360, scale: 1.05, parallax: 0.026 },
      { x: 560, y: 650, scale: 1.25, parallax: 0.032 },
      { x: 260, y: 1020, scale: 1.15, parallax: 0.029 },
      { x: 720, y: 1240, scale: 0.95, parallax: 0.035 },
    ];
    this.nearClouds = [
      { x: -20, y: 520, scale: 1.75, parallax: 0.07 },
      { x: 650, y: 890, scale: 2.05, parallax: 0.085 },
      { x: 260, y: 1320, scale: 1.85, parallax: 0.078 },
    ];
    this.foregroundClouds = [
      { x: 80, y: -140, scale: 1.08, parallax: 0.24 },
      { x: 430, y: 170, scale: 1.18, parallax: 0.26 },
      { x: 680, y: 40, scale: 1.34, parallax: 0.29 },
      { x: 110, y: 470, scale: 1.42, parallax: 0.31 },
      { x: 300, y: 320, scale: 1.12, parallax: 0.33 },
      { x: 720, y: 540, scale: 1.26, parallax: 0.34 },
      { x: 390, y: 720, scale: 1.3, parallax: 0.36 },
      { x: 20, y: 790, scale: 1.2, parallax: 0.38 },
      { x: 560, y: 870, scale: 1.1, parallax: 0.4 },
      { x: 690, y: 980, scale: 1.52, parallax: 0.42 },
      { x: 250, y: 1080, scale: 1.38, parallax: 0.44 },
      { x: 470, y: 1210, scale: 1.16, parallax: 0.46 },
    ];
    const starNoise = (index: number, seed: number): number => {
      const value = Math.sin((index + 1) * 12.9898 + seed * 78.233) * 43758.5453;
      return value - Math.floor(value);
    };
    this.stars = Array.from({ length: 110 }, (_, index) => ({
      x: starNoise(index, 1) * 720,
      y: starNoise(index, 2) * 1280,
      radius: 1 + starNoise(index, 3) * 2.2,
      alpha: 0.38 + starNoise(index, 4) * 0.5,
    }));
  }

  update(height: number, groundDescent = 0): void {
    const troposphereProgress = inverseLerp(0, 12000, height);
    const stratosphereProgress = inverseLerp(12000, 50000, height);
    const mesosphereProgress = inverseLerp(50000, 80000, height);
    const spaceProgress = inverseLerp(80000, 110000, height);
    const topColor = lerpColor(
      lerpColor(0x7dcdf4, 0x1b55a5, troposphereProgress),
      0x05091c,
      Math.max(stratosphereProgress, mesosphereProgress),
    );
    const bottomColor = lerpColor(
      lerpColor(0xffcf7a, 0x6fb7f5, troposphereProgress),
      0x102b74,
      stratosphereProgress,
    );
    const finalTop = lerpColor(topColor, 0x02030a, spaceProgress);
    const finalBottom = lerpColor(bottomColor, 0x04102c, spaceProgress);

    this.farLayer.clear();
    this.middleLayer.clear();
    this.nearLayer.clear();
    this.mainTreeLayer.clear();
    this.foregroundLayer.clear();
    this.foregroundCloudLayer.clear();
    this.foregroundSpaceLayer.clear();

    this.drawGradient(finalTop, finalBottom);
    this.drawStars(height, Math.max(inverseLerp(50000, 90000, height), spaceProgress));
    this.drawCelestialBodies(height);
    this.drawSpaceDebris(height);
    this.drawDistantTerrain(height);
    this.drawMiddleTerrain(height);
    this.drawSavannaTrees(height, groundDescent);
    this.drawForegroundGrass(height, groundDescent);
    this.drawTroposphereClouds(height);
    this.drawForegroundClouds(height);
    this.drawStratosphereBands(height);
    this.drawUpperAtmosphereDetails(height);
    this.drawAtmosphereGlow(mesosphereProgress, spaceProgress);
  }

  private drawGradient(topColor: number, bottomColor: number): void {
    const bands = 28;

    for (let i = 0; i < bands; i += 1) {
      const amount = i / (bands - 1);
      this.farLayer.fillStyle(lerpColor(topColor, bottomColor, amount), 1);
      this.farLayer.fillRect(0, (1280 / bands) * i, 720, 1280 / bands + 1);
    }
  }

  private drawDistantTerrain(height: number): void {
    const alpha = 1 - inverseLerp(2500, 14000, height);

    if (alpha <= 0) {
      return;
    }

    const y = 830 + height * 0.009;
    this.farLayer.fillStyle(0x66865e, 0.42 * alpha);
    this.farLayer.fillTriangle(-90, y + 290, 135, y - 80, 340, y + 290);
    this.farLayer.fillTriangle(160, y + 290, 430, y - 130, 760, y + 290);
    this.farLayer.fillStyle(0x486f55, 0.34 * alpha);
    this.farLayer.fillTriangle(-130, y + 330, 270, y + 20, 560, y + 330);
    this.farLayer.fillTriangle(300, y + 330, 660, y - 20, 900, y + 330);
  }

  private drawMiddleTerrain(height: number): void {
    const alpha = 1 - inverseLerp(1200, 9000, height);

    if (alpha <= 0) {
      return;
    }

    const y = 980 + height * 0.024;
    this.middleLayer.fillStyle(0x5f8c39, 0.72 * alpha);
    this.middleLayer.fillEllipse(120, y + 100, 520, 260);
    this.middleLayer.fillEllipse(590, y + 90, 650, 290);
    this.middleLayer.fillStyle(0x416d31, 0.58 * alpha);
    this.middleLayer.fillEllipse(350, y + 170, 900, 250);
  }

  private drawForegroundGrass(height: number, groundDescent: number): void {
    const alpha = 1 - inverseLerp(200, 2800, height);

    if (alpha <= 0) {
      return;
    }

    // Foreground vegetation crosses the camera fastest.
    const groundY = 1224 + groundDescent * 1.35;
    this.foregroundLayer.fillStyle(0x537d32, alpha);
    this.foregroundLayer.fillRect(0, groundY, 720, Math.max(0, 1280 - groundY));
    this.foregroundLayer.fillStyle(0x315727, alpha);

    for (let i = 0; i < 13; i += 1) {
      const x = -28 + i * 63 + (this.grassNoise(i, 1) - 0.5) * 24;
      if (x > 250 && x < 350) {
        continue;
      }
      if (x > 210 && x < 400 && this.grassNoise(i, 21) < 0.68) {
        continue;
      }
      const grassHeight = 42 + this.grassNoise(i, 2) * 44;
      const bunchGroundY = groundY + this.grassNoise(i, 3) * 22;
      const leftTipX = x + 4 + this.grassNoise(i, 4) * 9;
      const middleTipX = x + 15 + this.grassNoise(i, 5) * 10;
      const rightTipX = x + 24 + this.grassNoise(i, 6) * 10;
      this.foregroundLayer.fillTriangle(x, bunchGroundY, leftTipX, bunchGroundY - grassHeight, x + 14, bunchGroundY);
      this.foregroundLayer.fillTriangle(x + 7, bunchGroundY, middleTipX, bunchGroundY - grassHeight * (0.68 + this.grassNoise(i, 7) * 0.2), x + 25, bunchGroundY);
      this.foregroundLayer.fillTriangle(x + 15, bunchGroundY, rightTipX, bunchGroundY - grassHeight * (0.78 + this.grassNoise(i, 8) * 0.2), x + 34, bunchGroundY);
    }

    // A staggered row of larger bunches sits closest to the camera.
    const frontGroundY = groundY + 22;
    this.foregroundLayer.fillStyle(0x24491f, alpha);
    for (let i = 0; i < 9; i += 1) {
      const x = -42 + i * 95 + (this.grassNoise(i, 11) - 0.5) * 30;
      if (x > 210 && x < 400 && this.grassNoise(i, 22) < 0.72) {
        continue;
      }
      const grassHeight = 58 + this.grassNoise(i, 12) * 52;
      const bunchGroundY = frontGroundY + this.grassNoise(i, 13) * 28;
      const leftTipX = x + 5 + this.grassNoise(i, 14) * 12;
      const middleTipX = x + 18 + this.grassNoise(i, 15) * 13;
      const rightTipX = x + 29 + this.grassNoise(i, 16) * 11;
      this.foregroundLayer.fillTriangle(x, bunchGroundY, leftTipX, bunchGroundY - grassHeight, x + 18, bunchGroundY);
      this.foregroundLayer.fillTriangle(x + 8, bunchGroundY, middleTipX, bunchGroundY - grassHeight * (0.66 + this.grassNoise(i, 17) * 0.24), x + 32, bunchGroundY);
      this.foregroundLayer.fillTriangle(x + 19, bunchGroundY, rightTipX, bunchGroundY - grassHeight * (0.8 + this.grassNoise(i, 18) * 0.18), x + 44, bunchGroundY);
    }
  }

  private grassNoise(index: number, seed: number): number {
    const value = Math.sin(index * 127.1 + seed * 311.7) * 43758.5453;
    return value - Math.floor(value);
  }

  private drawSavannaTrees(height: number, groundDescent: number): void {
    const mountainAlpha = 1 - inverseLerp(2000, 6500, height);
    const farAlpha = 1 - inverseLerp(1200, 4200, height);
    const mainAlpha = 1 - inverseLerp(0, 2080, height);

    if (mountainAlpha <= 0 && farAlpha <= 0 && mainAlpha <= 0) {
      return;
    }

    const mountainTrees: SavannaTree[] = [
      { x: 35, height: 370, scale: 0.78, depth: 0.82 },
      { x: 225, height: 420, scale: 0.86, depth: 0.94 },
      { x: 410, height: 350, scale: 0.74, depth: 0.78 },
      { x: 585, height: 405, scale: 0.82, depth: 1 },
      { x: 760, height: 380, scale: 0.78, depth: 0.88 },
    ];
    const farTrees: SavannaTree[] = [
      { x: -24, height: 250, scale: 0.68, depth: 0.42 },
      { x: 145, height: 285, scale: 0.72, depth: 0.55 },
      { x: 315, height: 240, scale: 0.62, depth: 0.48 },
      { x: 470, height: 275, scale: 0.7, depth: 0.64 },
      { x: 705, height: 260, scale: 0.66, depth: 0.58 },
    ];
    const mainTrees: SavannaTree[] = [
      { x: 92, height: 390, scale: 1, depth: 0 },
      { x: 610, height: 440, scale: 1.08, depth: 0 },
      { x: 505, height: 330, scale: 0.84, depth: 0 },
    ];

    // Tallest and slowest row, placed at the mountain depth.
    for (const tree of mountainTrees) {
      this.drawSavannaTree(
        this.farLayer,
        tree,
        this.getTreeGroundY(tree, groundDescent),
        mountainAlpha * lerp(1, 0.38, tree.depth),
        0x665840,
        0x526c50,
        0x6f8567,
      );
    }

    // The smaller rear row moves more slowly and is muted by distance.
    for (const tree of farTrees) {
      this.drawSavannaTree(
        this.farLayer,
        tree,
        this.getTreeGroundY(tree, groundDescent),
        farAlpha * lerp(1, 0.38, tree.depth),
        0x6b5a35,
        0x4f7046,
        0x668656,
      );
    }

    // These trees share the giraffe's depth plane and movement speed.
    for (const tree of mainTrees) {
      this.drawSavannaTree(
        this.mainTreeLayer,
        tree,
        this.getTreeGroundY(tree, groundDescent),
        mainAlpha,
        0x70451f,
        0x315727,
        0x477534,
      );
    }
  }

  private getTreeGroundY(tree: SavannaTree, groundDescent: number): number {
    const perspectiveY = lerp(1224, 1060, tree.depth);
    const descentSpeed = lerp(1, 0.35, tree.depth);
    return perspectiveY + groundDescent * descentSpeed;
  }

  private drawSavannaTree(
    layer: Phaser.GameObjects.Graphics,
    tree: SavannaTree,
    groundY: number,
    alpha: number,
    trunkColor: number,
    canopyColor: number,
    highlightColor: number,
  ): void {
    const perspectiveScale = lerp(1, 0.55, tree.depth);
    const treeHeight = tree.height * lerp(1, 0.72, tree.depth);
    const treeScale = tree.scale * perspectiveScale;
    const trunkTop = groundY - treeHeight;
    const trunkWidth = 24 * treeScale;

    layer.fillStyle(trunkColor, 0.9 * alpha);
    layer.fillRect(tree.x - trunkWidth / 2, trunkTop + 80, trunkWidth, treeHeight - 80);
    layer.fillTriangle(
      tree.x - trunkWidth / 2,
      trunkTop + 170,
      tree.x - 88 * treeScale,
      trunkTop + 88,
      tree.x - 5,
      trunkTop + 142,
    );
    layer.fillTriangle(
      tree.x + trunkWidth / 2,
      trunkTop + 154,
      tree.x + 82 * treeScale,
      trunkTop + 76,
      tree.x + 5,
      trunkTop + 130,
    );

    layer.fillStyle(canopyColor, alpha);
    layer.fillEllipse(tree.x, trunkTop + 64, 210 * treeScale, 92 * treeScale);
    layer.fillEllipse(tree.x - 76 * treeScale, trunkTop + 88, 124 * treeScale, 72 * treeScale);
    layer.fillEllipse(tree.x + 74 * treeScale, trunkTop + 82, 132 * treeScale, 76 * treeScale);
    layer.fillStyle(highlightColor, 0.9 * alpha);
    layer.fillEllipse(tree.x - 20 * treeScale, trunkTop + 46, 142 * treeScale, 62 * treeScale);
  }

  private drawTroposphereClouds(height: number): void {
    const atmosphereAlpha = 1 - inverseLerp(11000, 18000, height);

    if (atmosphereAlpha <= 0) {
      return;
    }

    const farAlpha = (0.22 + inverseLerp(300, 3000, height) * 0.28) * atmosphereAlpha;
    const middleAlpha = (0.08 + inverseLerp(500, 3500, height) * 0.54) * atmosphereAlpha;
    const nearAlpha = inverseLerp(800, 2600, height) *
      (1 - inverseLerp(7500, 13000, height)) * 0.48;

    this.drawCloudLayer(this.farLayer, this.farClouds, height, farAlpha, 0xdbeafe);
    this.drawCloudLayer(this.middleLayer, this.middleClouds, height, middleAlpha, 0xf8fafc);
    this.drawCloudLayer(this.nearLayer, this.nearClouds, height, nearAlpha, 0xffffff);
  }

  private drawForegroundClouds(height: number): void {
    const cloudStartHeight = OBSTACLE_CONFIG.largeBirdMinHeight;
    const appearAlpha = inverseLerp(cloudStartHeight, cloudStartHeight + 500, height);
    const atmosphereAlpha = 1 - inverseLerp(13000, 18000, height);
    const alpha = appearAlpha * atmosphereAlpha;

    if (alpha <= 0) {
      return;
    }

    const travelHeight = height - cloudStartHeight;
    const cloudLoopHeight = 1800;
    const cloudTopPadding = 260;
    this.foregroundCloudLayer.fillStyle(0xffffff, 0.74 * alpha);
    for (const cloud of this.foregroundClouds) {
      const travelY = cloud.y + travelHeight * cloud.parallax + cloudTopPadding;
      const y = ((travelY % cloudLoopHeight) + cloudLoopHeight) % cloudLoopHeight - cloudTopPadding;
      this.drawCloud(this.foregroundCloudLayer, cloud.x, y, cloud.scale);
    }
  }

  private drawCloudLayer(
    graphics: Phaser.GameObjects.Graphics,
    clouds: ParallaxCloud[],
    height: number,
    alpha: number,
    color: number,
  ): void {
    if (alpha <= 0) {
      return;
    }

    graphics.fillStyle(color, alpha);
    for (const cloud of clouds) {
      const y = ((cloud.y + height * cloud.parallax) % 1540) - 160;
      this.drawCloud(graphics, cloud.x, y, cloud.scale);
    }
  }

  private drawCloud(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    scale: number,
  ): void {
    graphics.fillEllipse(x, y, 110 * scale, 48 * scale);
    graphics.fillEllipse(x - 45 * scale, y + 10 * scale, 90 * scale, 40 * scale);
    graphics.fillEllipse(x + 42 * scale, y + 8 * scale, 94 * scale, 42 * scale);
    graphics.fillEllipse(x - 8 * scale, y - 20 * scale, 78 * scale, 56 * scale);
  }

  private drawStars(height: number, spaceProgress: number): void {
    if (spaceProgress <= 0) {
      return;
    }

    for (let i = 0; i < this.stars.length; i += 1) {
      const star = this.stars[i];
      const farY = (star.y + height * 0.0015) % 1280;
      this.farLayer.fillStyle(0xffffff, star.alpha * spaceProgress);
      this.farLayer.fillCircle(star.x, farY, star.radius);

      if (i % 4 === 0) {
        const middleY = (star.y + height * 0.006) % 1380 - 50;
        this.middleLayer.fillStyle(0xdbeafe, star.alpha * spaceProgress * 0.5);
        this.middleLayer.fillCircle(star.x, middleY, star.radius + 0.8);
      }
    }
  }

  private drawCelestialBodies(height: number): void {
    const moonAlpha = inverseLerp(82000, 92000, height) *
      (1 - inverseLerp(145000, 158000, height));
    if (moonAlpha > 0) {
      const moonY = 115 + (height - 82000) * 0.017;
      this.farLayer.fillStyle(0x94a3b8, 0.12 * moonAlpha);
      this.farLayer.fillCircle(126, moonY, 78);
      this.farLayer.fillStyle(0xe2e8f0, 0.92 * moonAlpha);
      this.farLayer.fillCircle(126, moonY, 58);
      this.farLayer.fillStyle(0x94a3b8, 0.34 * moonAlpha);
      this.farLayer.fillCircle(105, moonY - 18, 12);
      this.farLayer.fillCircle(145, moonY + 14, 9);
      this.farLayer.fillCircle(119, moonY + 27, 6);
    }

    this.drawPlanet(height, 112000, 181000, 584, 92, 0xd97706, 0xfbbf24, false);
    this.drawPlanet(height, 148000, 219000, 154, 76, 0x7c3aed, 0xc4b5fd, true);
    this.drawPlanet(height, 188000, 259000, 548, 64, 0x0369a1, 0x67e8f9, false);
  }

  private drawSpaceDebris(height: number): void {
    const alpha = inverseLerp(50000, 76000, height);
    if (alpha <= 0) {
      return;
    }

    const travelHeight = height - 50000;
    for (let index = 0; index < 38; index += 1) {
      const x = (index * 137 + (index % 5) * 43) % 760 - 20;
      const speed = 0.012 + (index % 4) * 0.004;
      const y = ((index * 181 + travelHeight * speed) % 1450) - 90;
      const radius = 0.8 + (index % 3) * 0.65;
      this.farLayer.fillStyle(index % 3 === 0 ? 0xc4b5fd : 0xe0f2fe, (0.16 + (index % 4) * 0.05) * alpha);
      this.farLayer.fillCircle(x, y, radius);
    }

    for (let index = 0; index < 11; index += 1) {
      const x = (index * 193 + 71) % 780 - 30;
      const speed = 0.026 + (index % 3) * 0.006;
      const y = ((index * 257 + travelHeight * speed) % 1510) - 110;
      const radius = 4 + (index % 4) * 1.7;
      const rotation = index * 1.73 + height * 0.000025;
      const points: Phaser.Geom.Point[] = [];
      for (let point = 0; point < 6; point += 1) {
        const angle = rotation + (Math.PI * 2 * point) / 6;
        const pointRadius = radius * (point % 2 === 0 ? 1 : 0.72);
        points.push(new Phaser.Geom.Point(
          x + Math.cos(angle) * pointRadius,
          y + Math.sin(angle) * pointRadius,
        ));
      }
      this.middleLayer.fillStyle(0x94a3b8, (0.2 + (index % 3) * 0.06) * alpha);
      this.middleLayer.fillPoints(points, true);
      this.middleLayer.fillStyle(0xe2e8f0, 0.12 * alpha);
      this.middleLayer.fillCircle(x - radius * 0.22, y - radius * 0.25, radius * 0.22);
    }

    for (let index = 0; index < 18; index += 1) {
      const x = (index * 109 + (index % 4) * 61) % 820 - 50;
      const speed = 0.055 + (index % 4) * 0.011;
      const y = ((index * 223 + travelHeight * speed) % 1580) - 150;
      const radius = 2.8 + (index % 4) * 1.25;
      const color = index % 3 === 0 ? 0xc4b5fd : 0xe0f2fe;
      this.foregroundSpaceLayer.lineStyle(
        1.5 + (index % 2),
        color,
        (0.14 + (index % 3) * 0.05) * alpha,
      );
      this.foregroundSpaceLayer.lineBetween(x, y - 12 - radius * 2, x, y);
      this.foregroundSpaceLayer.fillStyle(color, (0.24 + (index % 3) * 0.06) * alpha);
      this.foregroundSpaceLayer.fillCircle(x, y, radius);
    }

    for (let index = 0; index < 7; index += 1) {
      const x = (index * 241 + 97) % 850 - 65;
      const speed = 0.072 + (index % 3) * 0.015;
      const y = ((index * 347 + travelHeight * speed) % 1690) - 205;
      const radius = 11 + (index % 4) * 3.8;
      const rotation = index * 1.37 + height * 0.000055;
      const points: Phaser.Geom.Point[] = [];
      for (let point = 0; point < 7; point += 1) {
        const angle = rotation + (Math.PI * 2 * point) / 7;
        const pointRadius = radius * (point % 2 === 0 ? 1 : 0.74);
        points.push(new Phaser.Geom.Point(
          x + Math.cos(angle) * pointRadius,
          y + Math.sin(angle) * pointRadius,
        ));
      }
      this.foregroundSpaceLayer.fillStyle(0x475569, 0.54 * alpha);
      this.foregroundSpaceLayer.fillPoints(points, true);
      this.foregroundSpaceLayer.fillStyle(0xcbd5e1, 0.28 * alpha);
      this.foregroundSpaceLayer.fillCircle(
        x - radius * 0.25,
        y - radius * 0.28,
        radius * 0.24,
      );
    }
  }

  private drawPlanet(
    height: number,
    entryHeight: number,
    exitHeight: number,
    x: number,
    radius: number,
    color: number,
    highlight: number,
    hasRings: boolean,
  ): void {
    const alpha = inverseLerp(entryHeight, entryHeight + 9000, height) *
      (1 - inverseLerp(exitHeight - 12000, exitHeight, height));
    if (alpha <= 0) {
      return;
    }

    const y = 105 + (height - entryHeight) * 0.016;
    if (hasRings) {
      this.farLayer.lineStyle(12, highlight, 0.34 * alpha);
      this.strokeEllipticalArc(x, y, radius * 1.48, radius * 0.42, Math.PI, Math.PI * 2, -0.12);
    }
    this.farLayer.fillStyle(color, 0.94 * alpha);
    this.farLayer.fillCircle(x, y, radius);
    this.farLayer.fillStyle(highlight, 0.24 * alpha);
    this.farLayer.fillEllipse(x - radius * 0.24, y - radius * 0.18, radius * 0.78, radius * 0.32);
    this.farLayer.fillStyle(0x020617, 0.2 * alpha);
    this.farLayer.fillEllipse(x + radius * 0.38, y, radius * 0.42, radius * 1.68);
    if (hasRings) {
      this.farLayer.lineStyle(7, highlight, 0.74 * alpha);
      this.strokeEllipticalArc(x, y, radius * 1.48, radius * 0.42, 0, Math.PI, -0.12);
    }
  }

  private strokeEllipticalArc(
    centerX: number,
    centerY: number,
    radiusX: number,
    radiusY: number,
    startAngle: number,
    endAngle: number,
    rotation: number,
  ): void {
    const segments = 32;
    const cosRotation = Math.cos(rotation);
    const sinRotation = Math.sin(rotation);
    this.farLayer.beginPath();

    for (let segment = 0; segment <= segments; segment += 1) {
      const angle = Phaser.Math.Linear(startAngle, endAngle, segment / segments);
      const ellipseX = Math.cos(angle) * radiusX;
      const ellipseY = Math.sin(angle) * radiusY;
      const x = centerX + ellipseX * cosRotation - ellipseY * sinRotation;
      const y = centerY + ellipseX * sinRotation + ellipseY * cosRotation;
      if (segment === 0) {
        this.farLayer.moveTo(x, y);
      } else {
        this.farLayer.lineTo(x, y);
      }
    }

    this.farLayer.strokePath();
  }

  private drawStratosphereBands(height: number): void {
    const alpha = inverseLerp(10000, 18000, height) * (1 - inverseLerp(48000, 65000, height));

    if (alpha <= 0) {
      return;
    }

    for (let i = 0; i < 7; i += 1) {
      const y = ((i * 230 + height * 0.014) % 1510) - 120;
      this.middleLayer.fillStyle(0xbfdbfe, (0.035 + (i % 2) * 0.018) * alpha);
      this.middleLayer.fillEllipse(360, y, 920, 24 + (i % 3) * 10);
    }
  }

  private drawUpperAtmosphereDetails(height: number): void {
    const entryAlpha = inverseLerp(14000, 21000, height);
    const exitAlpha = 1 - inverseLerp(54000, 70000, height);
    const alpha = entryAlpha * exitAlpha;

    if (alpha <= 0) {
      return;
    }

    const travelHeight = height - 14000;
    const sunY = 170 + travelHeight * 0.014;
    this.farLayer.fillStyle(0xfef3c7, 0.08 * alpha);
    this.farLayer.fillCircle(585, sunY, 108);
    this.farLayer.fillStyle(0xfff7d6, 0.16 * alpha);
    this.farLayer.fillCircle(585, sunY, 72);
    this.farLayer.fillStyle(0xfffbeb, 0.82 * alpha);
    this.farLayer.fillCircle(585, sunY, 44);

    for (let i = 0; i < 18; i += 1) {
      const speed = 0.018 + (i % 4) * 0.004;
      const y = ((i * 173 + travelHeight * speed) % 1500) - 110;
      const x = (i * 149 + 37) % 760 - 20;
      const length = 42 + (i % 5) * 13;
      this.middleLayer.lineStyle(2 + (i % 2), 0xdbeafe, (0.12 + (i % 3) * 0.04) * alpha);
      this.middleLayer.lineBetween(x, y, x + length, y + 10 + (i % 3) * 4);

      if (i % 2 === 0) {
        this.middleLayer.fillStyle(0xe0f2fe, 0.32 * alpha);
        this.middleLayer.fillCircle(x + length * 0.45, y - 20, 2 + (i % 3));
      }
    }
  }

  private drawAtmosphereGlow(atmosphereProgress: number, spaceProgress: number): void {
    if (atmosphereProgress <= 0) {
      return;
    }

    this.farLayer.fillStyle(0x5eead4, 0.18 * atmosphereProgress);
    this.farLayer.fillEllipse(360, 1180 + spaceProgress * 120, 960, 170);
    this.farLayer.fillStyle(0x2563eb, 0.24 * spaceProgress);
    this.farLayer.fillEllipse(360, 1280, 980, 250);
  }

}
