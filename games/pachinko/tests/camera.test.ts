import { describe, it, expect } from 'vitest';
import { TowerCamera } from '../src/render/camera';
import { GameEngine } from '../src/sim/engine';

describe('TowerCamera modes and coordinate transforms', () => {
  it('computes visible floor range and roundtrips screen<->world coordinates cleanly', () => {
    const cam = new TowerCamera();
    const engine = new GameEngine();
    engine.run.maxUnlockedFloor = 12;
    cam.setMode('focus');
    cam.jumpToFloor(5);
    for (let i = 0; i < 90; i++) cam.update(engine, 700, 900, 1 / 60);
    const range = cam.getVisibleFloorRange(12);
    expect(range.startFloor).toBeLessThanOrEqual(5);
    expect(range.endFloor).toBeGreaterThanOrEqual(5);

    const world = cam.screenToWorld(350, 450);
    const screen = cam.worldToScreen(world.x, world.y);
    expect(screen.x).toBeCloseTo(350, 1);
    expect(screen.y).toBeCloseTo(450, 1);
  });

  it('auto-follows deepest active marble in deepest mode', () => {
    const cam = new TowerCamera();
    const engine = new GameEngine();
    engine.run.maxUnlockedFloor = 8;
    engine.ensureFloorsUpTo(8);
    engine.manualDrop(240);
    engine.marbles[0].floor = 7;
    engine.marbles[0].y = 6 * 640 + 300;
    cam.setMode('deepest');
    for (let i = 0; i < 120; i++) cam.update(engine, 700, 900, 1 / 60);
    expect(cam.targetWorldY).toBeGreaterThan(5 * 640);
  });
});
