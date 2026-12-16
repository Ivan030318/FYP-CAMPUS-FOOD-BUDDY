export function swipeThreshold(width: number) {
  return Math.max(44, Math.min(68, width * 0.15));
}

/** Distances are in points, velocity in points per second (Gesture Handler units). */
export function swipeDecision(width: number, dx: number, dy: number, velocityX: number): -1 | 0 | 1 {
  const distance = Math.abs(dx);
  if (width <= 0 || distance <= Math.abs(dy)) return 0;
  const outwardSpeed = velocityX * Math.sign(dx);
  if (outwardSpeed <= -600) return 0;
  const flick = distance >= 32 && outwardSpeed >= 600;
  if (distance < swipeThreshold(width) && !flick) return 0;
  return dx > 0 ? 1 : -1;
}
