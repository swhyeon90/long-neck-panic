import Phaser from 'phaser';

type WindStreak = {
  x: number;
  y: number;
  length: number;
  speed: number;
  alpha: number;
};

export class WindEffect {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly streaks: WindStreak[];

  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics();
    this.graphics.setDepth(18);
    this.streaks = Array.from({ length: 22 }, (_, index) => ({
      x: (index * 139) % 820 - 50,
      y: 180 + ((index * 83) % 780),
      length: 72 + ((index * 19) % 72),
      speed: 170 + ((index * 37) % 120),
      alpha: 0.18 + ((index * 11) % 18) / 100,
    }));
  }

  update(deltaSeconds: number, direction: number, intensity: number): void {
    this.graphics.clear();

    if (direction === 0 || intensity <= 0) {
      return;
    }

    const normalizedIntensity = Phaser.Math.Clamp(intensity, 0, 1);
    const lineAlpha = 0.16 + normalizedIntensity * 0.28;
    const lineWidth = 2 + normalizedIntensity * 3;

    this.graphics.lineStyle(lineWidth, 0xe0f2fe, lineAlpha);

    for (const streak of this.streaks) {
      streak.x += direction * streak.speed * (0.65 + normalizedIntensity) * deltaSeconds;

      if (direction > 0 && streak.x > 790) {
        streak.x = -120;
      } else if (direction < 0 && streak.x < -120) {
        streak.x = 790;
      }

      const wave = Math.sin((streak.x + streak.y) * 0.018) * (8 + normalizedIntensity * 12);
      const tailX = streak.x - direction * streak.length;
      const headX = streak.x;
      const tailY = streak.y + wave;
      const headY = streak.y - wave * 0.35;

      this.graphics.lineStyle(lineWidth, 0xe0f2fe, streak.alpha * (0.45 + normalizedIntensity));
      this.graphics.beginPath();
      this.graphics.moveTo(tailX, tailY);
      this.graphics.lineTo(Phaser.Math.Linear(tailX, headX, 0.65), streak.y - wave);
      this.graphics.lineTo(headX, headY);
      this.graphics.strokePath();
    }
  }
}
