import Phaser from 'phaser';
import type { BalanceState } from '../systems/BalancePhysics';
import { RecordDisplay } from './RecordDisplay';

export class Hud {
  private readonly recordDisplay: RecordDisplay;
  private readonly windIndicator: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.recordDisplay = new RecordDisplay(scene, 28, 28);
    this.windIndicator = scene.add.graphics();
    this.windIndicator.setDepth(50);
  }

  update(
    state: BalanceState,
    bestHeight: number,
    windDirection: number,
    windIntensity: number,
  ): void {
    this.recordDisplay.update(state.height, bestHeight);
    this.drawWindIndicator(windDirection, windIntensity);
  }

  setVisible(visible: boolean): void {
    this.recordDisplay.setVisible(visible);
    this.windIndicator.setVisible(visible);
  }

  private drawWindIndicator(direction: number, intensity: number): void {
    const x = 275;
    const y = 45;
    const width = 170;
    const height = 20;
    const centerX = x + width / 2;
    const inset = 4;
    const halfWidth = width / 2 - inset;
    const strength = Phaser.Math.Clamp(intensity, 0, 1);
    const fillWidth = direction === 0 ? 0 : halfWidth * strength;
    const fillColor = Phaser.Display.Color.Interpolate.ColorWithColor(
      new Phaser.Display.Color(56, 189, 248),
      new Phaser.Display.Color(248, 113, 113),
      100,
      strength * 100,
    );

    this.windIndicator.clear();
    this.windIndicator.fillStyle(0x111827, 0.58);
    this.windIndicator.fillRoundedRect(x, y, width, height, 7);
    this.windIndicator.lineStyle(2, 0xffffff, 0.16);
    this.windIndicator.strokeRoundedRect(x, y, width, height, 7);

    if (fillWidth > 0) {
      const fillX = direction < 0 ? centerX - fillWidth : centerX;
      this.windIndicator.fillStyle(
        Phaser.Display.Color.GetColor(fillColor.r, fillColor.g, fillColor.b),
        1,
      );
      this.windIndicator.fillRoundedRect(fillX, y + inset, fillWidth, height - inset * 2, 4);
    }

    this.windIndicator.lineStyle(2, 0xffffff, 0.72);
    this.windIndicator.lineBetween(centerX, y + 3, centerX, y + height - 3);

    const arrowDirection = direction === 0 ? 1 : direction;
    const arrowX = arrowDirection < 0 ? x - 14 : x + width + 14;
    this.windIndicator.lineStyle(3, 0xe0f2fe, 0.52 + strength * 0.42);
    this.windIndicator.lineBetween(
      arrowX - arrowDirection * 10,
      y + height / 2 - 7,
      arrowX,
      y + height / 2,
    );
    this.windIndicator.lineBetween(
      arrowX,
      y + height / 2,
      arrowX - arrowDirection * 10,
      y + height / 2 + 7,
    );
  }
}
