import Phaser from 'phaser';
import type { GameInputState } from '../systems/InputManager';

export class TouchControls {
  private readonly graphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics();
    this.graphics.setDepth(45);
  }

  update(input: GameInputState): void {
    this.graphics.clear();

    if (input.leftPressed) {
      this.drawZone(0, '<');
    }

    if (input.rightPressed) {
      this.drawZone(360, '>');
    }
  }

  private drawZone(x: number, label: string): void {
    this.graphics.fillStyle(0xffffff, 0.08);
    this.graphics.fillRect(x, 0, 360, 1280);
    this.graphics.lineStyle(5, 0xffffff, 0.24);

    if (label === '<') {
      this.graphics.beginPath();
      this.graphics.moveTo(122, 1120);
      this.graphics.lineTo(82, 1160);
      this.graphics.lineTo(122, 1200);
      this.graphics.strokePath();
    } else {
      this.graphics.beginPath();
      this.graphics.moveTo(598, 1120);
      this.graphics.lineTo(638, 1160);
      this.graphics.lineTo(598, 1200);
      this.graphics.strokePath();
    }
  }
}
