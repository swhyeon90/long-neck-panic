import Phaser from 'phaser';
import { LocalStorageSaveManager } from '../systems/SaveManager';
import { formatAltitude } from '../utils/math';

export class MainMenuScene extends Phaser.Scene {
  private saveManager = new LocalStorageSaveManager();

  constructor() {
    super('MainMenuScene');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#76c7ec');
    this.drawBackground();

    this.add
      .text(360, 280, 'LONG\nNECK\nPANIC', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '96px',
        fontStyle: '900',
        align: 'center',
        color: '#fff7ed',
        stroke: '#7c2d12',
        strokeThickness: 12,
      })
      .setOrigin(0.5);
    this.add
      .text(360, 610, formatAltitude(this.saveManager.getBestHeight()), {
        fontFamily: 'Arial, sans-serif',
        fontSize: '54px',
        fontStyle: '800',
        color: '#1f2937',
      })
      .setOrigin(0.5);
    this.add
      .text(360, 745, 'SPACE / TAP', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '34px',
        fontStyle: '800',
        color: '#ffffff',
        stroke: '#111827',
        strokeThickness: 7,
      })
      .setOrigin(0.5);

    this.input.keyboard?.once('keydown-SPACE', this.startGame, this);
    this.input.keyboard?.once('keydown-ENTER', this.startGame, this);
    this.input.once('pointerdown', this.startGame, this);
  }

  private startGame(): void {
    this.scene.start('GameScene');
  }

  private drawBackground(): void {
    const graphics = this.add.graphics();
    graphics.fillStyle(0xffcb78, 1);
    graphics.fillRect(0, 1060, 720, 220);
    graphics.fillStyle(0x578b3b, 1);
    graphics.fillRect(0, 1120, 720, 160);
    graphics.fillStyle(0xd8a23a, 1);
    graphics.fillEllipse(360, 1030, 210, 130);
    graphics.fillRect(348, 650, 34, 410);
    graphics.fillEllipse(365, 650, 86, 68);
    graphics.fillStyle(0x7c4518, 1);
    graphics.fillEllipse(354, 735, 18, 14);
    graphics.fillEllipse(370, 855, 20, 16);
    graphics.fillEllipse(350, 965, 18, 14);
    graphics.fillStyle(0xffffff, 1);
    graphics.fillCircle(350, 640, 8);
    graphics.fillCircle(379, 640, 8);
    graphics.fillStyle(0x111827, 1);
    graphics.fillCircle(352, 640, 4);
    graphics.fillCircle(381, 640, 4);
  }
}
