export function swipeThreshold(width: number) {
  return Math.max(30, Math.min(40, Math.round(width * 0.1)));
}

/** Distances are in points, velocity in points per second (Gesture Handler units). */
export function swipeDecision(width: number, dx: number, dy: number, velocityX: number): -1 | 0 | 1 {
  const distance = Math.abs(dx);
  if (width <= 0 || distance <= Math.abs(dy)) return 0;
  const outwardSpeed = velocityX * Math.sign(dx);
  if (outwardSpeed <= -600) return 0;
  const flick = distance >= 24 && outwardSpeed >= 500;
  if (distance < swipeThreshold(width) && !flick) return 0;
  return dx > 0 ? 1 : -1;
}
