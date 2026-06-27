import Phaser from 'phaser';
import { Giraffe } from '../entities/Giraffe';
import { BackgroundManager } from '../systems/BackgroundManager';
import { BalancePhysics } from '../systems/BalancePhysics';
import { DifficultyManager } from '../systems/DifficultyManager';
import { InputManager } from '../systems/InputManager';
import { ObstacleSpawner } from '../systems/ObstacleSpawner';
import { LocalStorageSaveManager } from '../systems/SaveManager';
import { Hud } from '../ui/Hud';
import { TouchControls } from '../ui/TouchControls';
import { WindEffect } from '../ui/WindEffect';
import { INITIAL_CONFIG } from '../data/difficultyConfig';
import { CenterBoostSystem } from '../systems/CenterBoostSystem';

export class GameScene extends Phaser.Scene {
  private inputManager!: InputManager;
  private physicsModel!: BalancePhysics;
  private difficultyManager!: DifficultyManager;
  private saveManager!: LocalStorageSaveManager;
  private background!: BackgroundManager;
  private giraffe!: Giraffe;
  private hud!: Hud;
  private touchControls!: TouchControls;
  private windEffect!: WindEffect;
  private obstacleSpawner!: ObstacleSpawner;
  private centerBoost!: CenterBoostSystem;
  private bestHeight = 0;
  private gameStarted = false;
  private gameEnded = false;
  private hurtExpressionTime = 0;
  private titleObjects: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('GameScene');
  }

  create(): void {
    this.inputManager = new InputManager(this);
    this.physicsModel = new BalancePhysics();
    this.difficultyManager = new DifficultyManager();
    this.saveManager = new LocalStorageSaveManager();
    this.background = new BackgroundManager(this);
    this.giraffe = new Giraffe(this);
    this.hud = new Hud(this);
    this.touchControls = new TouchControls(this);
    this.windEffect = new WindEffect(this);
    this.obstacleSpawner = new ObstacleSpawner(this);
    this.centerBoost = new CenterBoostSystem(this);
    this.bestHeight = this.saveManager.getBestHeight();
    this.gameStarted = false;
    this.gameEnded = false;
    this.hurtExpressionTime = 0;

    this.physicsModel.reset();
    const initialState = this.physicsModel.getState();
    const initialGroundDescent = Math.max(0, initialState.neckLength * 4.2 - 340);
    this.background.update(initialState.height, initialGroundDescent);
    this.giraffe.update(initialState);
    this.hud.setVisible(false);
    this.createTitleOverlay();
  }

  update(_time: number, delta: number): void {
    if (!this.gameStarted || this.gameEnded) {
      return;
    }

    const deltaSeconds = Math.min(delta / 1000, 0.033);
    const input = this.inputManager.update();
    const currentState = this.physicsModel.getState();
    const difficulty = this.difficultyManager.getValues(currentState.neckLength);
    const neckLine = this.giraffe.getNeckLine();
    const centerBoost = this.centerBoost.update(deltaSeconds, neckLine, currentState.height);
    const obstacles = this.obstacleSpawner.update(deltaSeconds, currentState.height, neckLine, difficulty);
    this.hurtExpressionTime = Math.max(0, this.hurtExpressionTime - deltaSeconds);

    if (obstacles.velocityImpulse !== 0) {
      this.physicsModel.addVelocityImpulse(obstacles.velocityImpulse);
      this.hurtExpressionTime = 0.65;
    }

    for (const impact of obstacles.neckImpacts) {
      this.giraffe.addImpact(impact.x, impact.y, impact.direction, impact.strength);
    }

    this.physicsModel.setWindForce(obstacles.windForce);

    const state = this.physicsModel.update(
      input,
      deltaSeconds,
      difficulty,
      centerBoost.growthMultiplier,
    );
    const updatedDifficulty = this.difficultyManager.getValues(state.neckLength);
    const effectiveGrowthSpeed = updatedDifficulty.growthSpeed * centerBoost.growthMultiplier;
    const surpriseLevel = Phaser.Math.Clamp(
      (effectiveGrowthSpeed - INITIAL_CONFIG.growthSpeed) /
        (INITIAL_CONFIG.growthSpeed * 7),
      0,
      1,
    );
    this.giraffe.update(
      state,
      this.hurtExpressionTime > 0 ? 'hurt' : 'surprised',
      surpriseLevel,
      true,
      deltaSeconds,
    );

    // Continue scrolling the ground after the giraffe body reaches its screen-space limit.
    const groundDescent = Math.max(0, state.neckLength * 4.2 - 340);
    this.background.update(state.height, groundDescent);
    this.windEffect.update(deltaSeconds, obstacles.windCueDirection, obstacles.windIntensity);
    this.hud.update(
      state,
      this.bestHeight,
      obstacles.windDirection,
      obstacles.windIntensity,
    );
    this.touchControls.update(input);

    if (Math.abs(state.angle) > updatedDifficulty.failAngle * 0.75) {
      this.cameras.main.shake(45, 0.0017);
    }

    if (state.isFailed) {
      this.endGame(state.height);
    }

  }

  private createTitleOverlay(): void {
    const title = this.add
      .text(360, 125, 'LONG NECK PANIC', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '62px',
        fontStyle: '900',
        color: '#fff7ed',
        stroke: '#7c2d12',
        strokeThickness: 10,
      })
      .setOrigin(0.5)
      .setDepth(70);
    const button = this.add
      .rectangle(360, 245, 220, 76, 0x111827, 0.82)
      .setStrokeStyle(3, 0xffffff, 0.7)
      .setInteractive({ useHandCursor: true })
      .setDepth(70);
    const buttonIcon = this.add.graphics().setDepth(71);
    buttonIcon.fillStyle(0xffffff, 1);
    buttonIcon.fillTriangle(344, 220, 344, 270, 385, 245);

    button.on('pointerup', this.startGame, this);
    this.input.keyboard?.once('keydown-SPACE', this.startGame, this);
    this.input.keyboard?.once('keydown-ENTER', this.startGame, this);
    this.titleObjects = [title, button, buttonIcon];
  }

  private startGame(): void {
    if (this.gameStarted) {
      return;
    }

    this.gameStarted = true;
    for (const object of this.titleObjects) {
      object.destroy();
    }
    this.titleObjects = [];
    this.hud.setVisible(true);
  }

  private endGame(height: number): void {
    this.gameEnded = true;
    const finalHeight = Math.floor(height);
    const bestHeight = Math.max(this.bestHeight, finalHeight);

    if (bestHeight > this.bestHeight) {
      this.saveManager.saveBestHeight(bestHeight);
      this.bestHeight = bestHeight;
    }

    this.obstacleSpawner.destroy();
    this.time.delayedCall(260, () => {
      this.scene.start('GameOverScene', {
        height: finalHeight,
        bestHeight,
      });
    });
  }
}
