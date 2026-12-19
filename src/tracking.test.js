import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { angleToPoint, buildAngleLookup, createTracker, shortestAngle } from './tracking.js';

const frames = Array.from({ length: 192 }, (_, sourceFrame) => ({
  sourceFrame,
  file: `frames/frame-${String(sourceFrame).padStart(3, '0')}.webp`,
  angle: (sourceFrame * 360) / 192,
}));

test('screen angle uses right, down, left, up convention', () => {
  assert.equal(angleToPoint(0, 0, 1, 0), 0);
  assert.equal(angleToPoint(0, 0, 0, 1), 90);
  assert.equal(angleToPoint(0, 0, -1, 0), 180);
  assert.equal(angleToPoint(0, 0, 0, -1), 270);
});

test('lookup table contains one nearest still for each half-degree', () => {
  const lookup = buildAngleLookup(frames);
  assert.equal(lookup.length, 720);
  assert.equal(lookup[0].sourceFrame, 0);
  assert.equal(lookup[180].sourceFrame, 48);
  assert.equal(lookup[360].sourceFrame, 96);
  assert.equal(lookup[540].sourceFrame, 144);
});

test('tracker takes the shortest route and limits movement on a 60 fps tick', () => {
  assert.equal(shortestAngle(359, 1), 2);
  const tracker = createTracker(frames);
  tracker.setTarget(180);
  const before = tracker.angle;
  tracker.tick(1 / 60);
  assert.ok(Math.abs(shortestAngle(before, tracker.angle)) <= 7);
});

test('a fast direction change walks through neighboring frames instead of jumping', () => {
  const tracker = createTracker(frames);
  tracker.setTarget(180);
  let previousFrame = 0;
  const trace = [];
  for (let tick = 0; tick < 30; tick += 1) {
    const frame = tracker.tick(1 / 60);
    const movement = Math.min(
      (frame.sourceFrame - previousFrame + frames.length) % frames.length,
      (previousFrame - frame.sourceFrame + frames.length) % frames.length,
    );
    assert.ok(movement <= 3, `tick ${tick}: jumped ${movement} frames`);
    trace.push(frame.sourceFrame);
    previousFrame = frame.sourceFrame;
  }
  console.log('60 fps turn trace:', trace.join(', '));
});

test('real extracted frames stay within three source frames per 60 fps tick', () => {
  const manifest = JSON.parse(readFileSync(new URL('../public/frames.json', import.meta.url), 'utf8'));
  const tracker = createTracker(manifest.frames);
  tracker.setTarget(180);
  let previousFrame = 0;
  const trace = [];
  for (let tick = 0; tick < 40; tick += 1) {
    const frame = tracker.tick(1 / 60);
    const movement = Math.min(
      (frame.sourceFrame - previousFrame + manifest.frames.length) % manifest.frames.length,
      (previousFrame - frame.sourceFrame + manifest.frames.length) % manifest.frames.length,
    );
    assert.ok(movement <= 3, `tick ${tick}: jumped ${movement} frames`);
    trace.push(frame.sourceFrame);
    previousFrame = frame.sourceFrame;
  }
  console.log('Extracted 60 fps turn trace:', trace.join(', '));
});
