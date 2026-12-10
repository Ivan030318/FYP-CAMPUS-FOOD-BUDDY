type VerticalKeyboardFrame = { screenY: number; height: number };

export function getChatKeyboardInset(viewY: number, viewHeight: number, keyboard?: VerticalKeyboardFrame): number {
  if (!keyboard || !Number.isFinite(viewY) || !Number.isFinite(viewHeight) || viewHeight <= 0) return 0;

  const viewBottom = viewY + viewHeight;
  const { screenY: keyboardTop, height: keyboardHeight } = keyboard;
  if (!Number.isFinite(keyboardTop) || !Number.isFinite(keyboardHeight) || keyboardTop <= 0 || keyboardHeight <= 0) return 0;

  // An undocked keyboard above the bottom edge should not push up the entire composer.
  if (keyboardTop + keyboardHeight < viewBottom - 1) return 0;

  return Math.min(viewHeight, Math.max(0, viewBottom - keyboardTop));
}
