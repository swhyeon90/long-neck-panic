import Phaser from 'phaser';

export type GameInputState = {
  leftPressed: boolean;
  rightPressed: boolean;
  justPressedLeft: boolean;
  justPressedRight: boolean;
  confirmPressed: boolean;
  pausePressed: boolean;
};

export class InputManager {
  private readonly leftKey: Phaser.Input.Keyboard.Key;
  private readonly rightKey: Phaser.Input.Keyboard.Key;
  private readonly aKey: Phaser.Input.Keyboard.Key;
  private readonly dKey: Phaser.Input.Keyboard.Key;
  private readonly spaceKey: Phaser.Input.Keyboard.Key;
  private readonly enterKey: Phaser.Input.Keyboard.Key;
  private readonly escKey: Phaser.Input.Keyboard.Key;
  private readonly activeTouches = new Map<number, 'left' | 'right'>();
  private touchJustPressedLeft = false;
  private touchJustPressedRight = false;

  constructor(private readonly scene: Phaser.Scene) {
    const keyboard = scene.input.keyboard;

    if (!keyboard) {
      throw new Error('Keyboard input is unavailable.');
    }

    this.leftKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT);
    this.rightKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT);
    this.aKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.dKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.spaceKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.enterKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    this.escKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);

    scene.input.on('pointerdown', this.handlePointerDown, this);
    scene.input.on('pointermove', this.handlePointerMove, this);
    scene.input.on('pointerup', this.handlePointerUp, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  update(): GameInputState {
    const keyLeft = this.leftKey.isDown || this.aKey.isDown;
    const keyRight = this.rightKey.isDown || this.dKey.isDown;
    const touchLeft = [...this.activeTouches.values()].includes('left');
    const touchRight = [...this.activeTouches.values()].includes('right');
    const justPressedLeft =
      Phaser.Input.Keyboard.JustDown(this.leftKey) ||
      Phaser.Input.Keyboard.JustDown(this.aKey) ||
      this.touchJustPressedLeft;
    const justPressedRight =
      Phaser.Input.Keyboard.JustDown(this.rightKey) ||
      Phaser.Input.Keyboard.JustDown(this.dKey) ||
      this.touchJustPressedRight;
    const state: GameInputState = {
      leftPressed: keyLeft || touchLeft,
      rightPressed: keyRight || touchRight,
      justPressedLeft,
      justPressedRight,
      confirmPressed:
        Phaser.Input.Keyboard.JustDown(this.spaceKey) ||
        Phaser.Input.Keyboard.JustDown(this.enterKey),
      pausePressed: Phaser.Input.Keyboard.JustDown(this.escKey),
    };

    this.touchJustPressedLeft = false;
    this.touchJustPressedRight = false;

    return state;
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    const side = pointer.x < this.scene.scale.width / 2 ? 'left' : 'right';
    this.activeTouches.set(pointer.id, side);

    if (side === 'left') {
      this.touchJustPressedLeft = true;
    } else {
      this.touchJustPressedRight = true;
    }
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.activeTouches.has(pointer.id)) {
      return;
    }

    this.activeTouches.set(pointer.id, pointer.x < this.scene.scale.width / 2 ? 'left' : 'right');
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    this.activeTouches.delete(pointer.id);
  }

  private destroy(): void {
    this.scene.input.off('pointerdown', this.handlePointerDown, this);
    this.scene.input.off('pointermove', this.handlePointerMove, this);
    this.scene.input.off('pointerup', this.handlePointerUp, this);
    this.activeTouches.clear();
  }
}
