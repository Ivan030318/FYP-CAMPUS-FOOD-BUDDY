/** Keep vertical scrolling and short, accidental flicks from sending an invitation. */
export function swipeDecision(width: number, dx: number, dy: number, vx: number): -1 | 0 | 1 {
  const distance = Math.abs(dx);
  if (width <= 0 || distance <= Math.abs(dy)) return 0;
  const outwardSpeed = vx * Math.sign(dx);
  if (outwardSpeed <= -0.75) return 0;
  const threshold = Math.max(64, Math.min(116, width * 0.26));
  const flick = distance >= Math.max(52, width * 0.17) && outwardSpeed >= 0.75;
  if (distance < threshold && !flick) return 0;
  return dx > 0 ? 1 : -1;
}
