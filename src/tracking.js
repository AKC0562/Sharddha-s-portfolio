export function wrapAngle(angle) {
  return ((angle % 360) + 360) % 360;
}

export function shortestAngle(from, to) {
  return ((wrapAngle(to) - wrapAngle(from) + 540) % 360) - 180;
}

export function buildAngleLookup(frames, step = 0.5) {
  const steps = Math.round(360 / step);
  return Array.from({ length: steps }, (_, index) => {
    const angle = index * step;
    let closest = frames[0];
    let closestDistance = Infinity;
    for (const frame of frames) {
      const distance = Math.abs(shortestAngle(angle, frame.angle));
      if (distance < closestDistance) {
        closest = frame;
        closestDistance = distance;
      }
    }
    return closest;
  });
}

export function createTracker(frames, { ease = 0.16, maxDegreesPerSecond = 420, step = 0.5 } = {}) {
  const lookup = buildAngleLookup(frames, step);
  let angle = frames[0]?.angle ?? 270;
  let target = angle;
  const frameAtAngle = (value) => lookup[Math.round(wrapAngle(value) / step) % lookup.length];
  const frameDistance = (left, right) => {
    const difference = Math.abs(left.sourceFrame - right.sourceFrame);
    return Math.min(difference, frames.length - difference);
  };

  return {
    get angle() {
      return angle;
    },
    get target() {
      return target;
    },
    setTarget(nextAngle) {
      target = wrapAngle(nextAngle);
    },
    tick(deltaSeconds = 1 / 60) {
      const difference = shortestAngle(angle, target);
      const eased = difference * ease;
      const maximumStep = maxDegreesPerSecond * deltaSeconds;
      let delta = Math.max(-maximumStep, Math.min(maximumStep, eased));
      const currentFrame = frameAtAngle(angle);
      if (frameDistance(currentFrame, frameAtAngle(angle + delta)) > 3) {
        let low = 0;
        let high = 1;
        for (let iteration = 0; iteration < 16; iteration += 1) {
          const progress = (low + high) / 2;
          if (frameDistance(currentFrame, frameAtAngle(angle + delta * progress)) <= 3) {
            low = progress;
          } else {
            high = progress;
          }
        }
        delta *= low;
      }
      angle = wrapAngle(angle + delta);
      return frameAtAngle(angle);
    },
  };
}

export function angleToPoint(originX, originY, pointX, pointY) {
  return wrapAngle(Math.atan2(pointY - originY, pointX - originX) * (180 / Math.PI));
}
