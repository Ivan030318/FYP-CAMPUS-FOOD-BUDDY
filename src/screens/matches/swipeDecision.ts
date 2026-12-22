export function swipeThreshold(width: number) {
  return Math.max(30, Math.min(40, Math.round(width * 0.1)));
}

// Signed distance at which the check mark is active, or zero. Gesture Handler
// reports points and points per second. A flick can slow down before release.
export function swipeReadyAt(width: number, dx: number, dy: number, velocityX: number, previous = 0) {
  const distance = Math.abs(dx);
  if (width <= 0 || distance <= Math.abs(dy)) return 0;
  const direction = Math.sign(dx);
  const outwardSpeed = velocityX * direction;
  if (outwardSpeed <= -600) return 0;
  const threshold = swipeThreshold(width);
  if (distance >= threshold) return direction * threshold;

  // Tolerate three points of finger drift from the peak. Don't move the peak
  // back with the finger or a gradual retreat could still send an invitation.
  const peak = previous * direction;
  if (peak > 0 && distance >= peak - 3) return direction * Math.max(peak, distance);
  return distance >= 24 && outwardSpeed >= 500 ? dx : 0;
}

export function swipeDecision(width: number, dx: number, dy: number, velocityX: number, previous = 0): -1 | 0 | 1 {
  const ready = swipeReadyAt(width, dx, dy, velocityX, previous);
  return ready === 0 ? 0 : ready > 0 ? 1 : -1;
}
