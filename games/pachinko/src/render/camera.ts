import { FLOOR_HEIGHT, SHAFT_WIDTH } from '../sim/constants';
import type { GameEngine } from '../sim/engine';
import type { CameraMode, Vec2 } from '../sim/types';

export class TowerCamera {
  public mode: CameraMode = 'focus';
  public worldY = FLOOR_HEIGHT * 0.5;
  public targetWorldY = FLOOR_HEIGHT * 0.5;
  public scale = 1.0;
  public targetScale = 1.0;

  public viewportWidth = 700;
  public viewportHeight = 800;
  public shakeOffsetX = 0;
  public shakeOffsetY = 0;

  private manualScrollLockTimer = 0;

  public setMode(mode: CameraMode): void {
    this.mode = mode;
    this.manualScrollLockTimer = 0;
  }

  public jumpToFloor(floorIndex: number): void {
    const clamped = Math.max(1, floorIndex);
    this.targetWorldY = (clamped - 0.5) * FLOOR_HEIGHT;
    if (this.mode === 'deepest' || this.mode === 'chosen') {
      this.manualScrollLockTimer = 4.0;
    }
  }

  public scrollBy(deltaScreenY: number): void {
    const deltaWorld = deltaScreenY / Math.max(0.08, this.scale);
    this.targetWorldY += deltaWorld;
    if (this.mode === 'deepest' || this.mode === 'chosen') {
      this.manualScrollLockTimer = 4.5;
    }
  }

  public update(engine: GameEngine, viewportWidth: number, viewportHeight: number, dt: number): void {
    this.viewportWidth = Math.max(1, viewportWidth);
    this.viewportHeight = Math.max(1, viewportHeight);

    const maxWorldHeight = Math.max(2, engine.run.maxUnlockedFloor) * FLOOR_HEIGHT;
    const widthFitScale = this.viewportWidth / (SHAFT_WIDTH + 58);

    if (this.mode === 'panorama') {
      const targetFloorsVisible = Math.min(4.0, Math.max(2, engine.run.maxUnlockedFloor));
      const heightFit = this.viewportHeight / (targetFloorsVisible * FLOOR_HEIGHT);
      this.targetScale = Math.max(0.09, Math.min(widthFitScale, heightFit));
    } else {
      // One complete playfield, including the inlet and the exit gate.
      this.targetScale = Math.min(widthFitScale, this.viewportHeight / FLOOR_HEIGHT);
    }

    if (this.manualScrollLockTimer > 0) {
      this.manualScrollLockTimer = Math.max(0, this.manualScrollLockTimer - dt);
    }

    if (this.manualScrollLockTimer <= 0) {
      if (this.mode === 'chosen') {
        const chosen = engine.activeChosenMarbleId !== null
          ? engine.marbles.find((m) => m.id === engine.activeChosenMarbleId)
          : undefined;
        if (chosen) {
          this.targetWorldY = chosen.y + 40;
        } else {
          this.trackDeepest(engine);
        }
      } else if (this.mode === 'deepest') {
        this.trackDeepest(engine);
      }
    }

    const halfViewWorldH = (this.viewportHeight * 0.5) / Math.max(0.08, this.targetScale);
    const minCenterY = Math.min(halfViewWorldH, maxWorldHeight * 0.5);
    const maxCenterY = Math.max(minCenterY, maxWorldHeight - halfViewWorldH);
    this.targetWorldY = Math.max(minCenterY, Math.min(maxCenterY, this.targetWorldY));

    const smooth = dt === 0 || Math.abs(this.worldY - this.targetWorldY) > FLOOR_HEIGHT*4
      ? 1 : 1 - Math.exp(-dt * 10.5);
    this.scale += (this.targetScale - this.scale) * smooth;
    this.worldY += (this.targetWorldY - this.worldY) * smooth;
  }

  private trackDeepest(engine: GameEngine): void {
    let deepestY = (Math.max(1, engine.run.maxUnlockedFloor - 1) - 0.35) * FLOOR_HEIGHT;
    if (engine.marbles.length > 0) {
      let maxY = 0;
      for (const m of engine.marbles) {
        if (m.y > maxY) maxY = m.y;
      }
      deepestY = maxY + 50;
    }
    this.targetWorldY = deepestY;
  }

  public getShaftLeftScreenX(): number {
    return (this.viewportWidth - SHAFT_WIDTH * this.scale) * 0.5 + this.shakeOffsetX;
  }

  public worldToScreen(wx: number, wy: number): Vec2 {
    const sx = this.getShaftLeftScreenX() + wx * this.scale;
    const sy = this.viewportHeight * 0.5 + (wy - this.worldY) * this.scale + this.shakeOffsetY;
    return { x: sx, y: sy };
  }

  public screenToWorld(sx: number, sy: number): Vec2 {
    const wx = (sx - this.getShaftLeftScreenX()) / Math.max(0.08, this.scale);
    const wy = this.worldY + (sy - this.shakeOffsetY - this.viewportHeight * 0.5) / Math.max(0.08, this.scale);
    return { x: wx, y: wy };
  }

  public getVisibleFloorRange(maxFloor: number): { startFloor: number; endFloor: number; centerFloor: number } {
    const halfH = (this.viewportHeight * 0.5) / Math.max(0.08, this.scale);
    const topY = this.worldY - halfH - 80;
    const botY = this.worldY + halfH + 80;
    const startFloor = Math.max(1, Math.floor(topY / FLOOR_HEIGHT) + 1);
    const endFloor = Math.min(maxFloor, Math.floor(botY / FLOOR_HEIGHT) + 1);
    const centerFloor = Math.max(1, Math.min(maxFloor, Math.floor(this.worldY / FLOOR_HEIGHT) + 1));
    return { startFloor, endFloor, centerFloor };
  }
}
