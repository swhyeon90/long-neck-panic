import Phaser from 'phaser';

type RecordDisplayOptions = {
  centered?: boolean;
  heightFontSize?: string;
  bestFontSize?: string;
  bestOffsetY?: number;
};

export class RecordDisplay {
  private readonly heightText: Phaser.GameObjects.Text;
  private readonly bestText: Phaser.GameObjects.Text;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    options: RecordDisplayOptions = {},
  ) {
    this.heightText = scene.add
      .text(x, y, '0m', {
        fontFamily: 'Arial, sans-serif',
        fontSize: options.heightFontSize ?? '44px',
        fontStyle: '700',
        color: '#ffffff',
        stroke: '#111827',
        strokeThickness: 6,
      })
      .setDepth(50);
    this.bestText = scene.add
      .text(x, y + (options.bestOffsetY ?? 56), 'best 0m', {
        fontFamily: 'Arial, sans-serif',
        fontSize: options.bestFontSize ?? '24px',
        fontStyle: '700',
        color: '#fef08a',
        stroke: '#111827',
        strokeThickness: 4,
      })
      .setDepth(50);

    if (options.centered) {
      this.heightText.setOrigin(0.5);
      this.bestText.setOrigin(0.5);
    }
  }

  update(height: number, bestHeight: number): void {
    this.heightText.setText(`${Math.floor(height).toLocaleString('en-US')}m`);
    this.bestText.setText(`best ${Math.floor(bestHeight).toLocaleString('en-US')}m`);
  }

  setVisible(visible: boolean): void {
    this.heightText.setVisible(visible);
    this.bestText.setVisible(visible);
  }
}
