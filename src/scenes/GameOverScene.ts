import Phaser from 'phaser';
import { RecordDisplay } from '../ui/RecordDisplay';

export type GameOverData = {
  height: number;
  bestHeight: number;
};

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super('GameOverScene');
  }

  create(data: GameOverData): void {
    const height = Math.floor(data.height ?? 0);
    const bestHeight = Math.floor(data.bestHeight ?? height);

    this.cameras.main.setBackgroundColor('#07111f');
    this.add.rectangle(360, 640, 720, 1280, 0x020617, 0.58);
    this.add
      .text(360, 330, 'GAME OVER', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '68px',
        fontStyle: '900',
        color: '#f8fafc',
        stroke: '#7f1d1d',
        strokeThickness: 9,
      })
      .setOrigin(0.5);

    const records = new RecordDisplay(this, 360, 505, {
      centered: true,
      heightFontSize: '82px',
      bestFontSize: '34px',
      bestOffsetY: 96,
    });
    records.update(height, bestHeight);

    const retryButton = this.add
      .rectangle(360, 760, 250, 76, 0x1e293b, 0.92)
      .setStrokeStyle(2, 0xffffff, 0.32);
    this.add
      .text(retryButton.x, retryButton.y, 'RETRY', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '30px',
        fontStyle: '800',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.add
      .text(360, 835, 'SPACE / TAP', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '20px',
        fontStyle: '700',
        color: '#94a3b8',
      })
      .setOrigin(0.5);

    this.input.keyboard?.once('keydown-SPACE', this.restart, this);
    this.input.keyboard?.once('keydown-ENTER', this.restart, this);
    this.input.once('pointerdown', this.restart, this);
  }

  private restart(): void {
    this.scene.start('GameScene');
  }
}
