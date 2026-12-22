import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, type GestureResponderEvent, Platform, useWindowDimensions } from 'react-native';
import { usePanGesture, type PanGestureActiveEvent, type PanGestureEvent } from 'react-native-gesture-handler';
import { swipeDecision, swipeReadyAt, swipeThreshold } from './swipeDecision';

const scrollSlop = 10;
type Direction = -1 | 1;
type Options = {
  uid: string;
  busy: boolean;
  onSkip: () => void;
  onInterest: (exit: Promise<void>) => Promise<boolean>;
};

export function useBuddySwipe({ uid, busy, onSkip, onInterest }: Options) {
  const { width: windowWidth } = useWindowDimensions();
  const [width, setWidth] = useState(340);
  const dragged = useRef(false);
  const reduced = useRef(false);
  const card = useMemo(() => ({
    x: new Animated.Value(0), y: new Animated.Value(0), ready: new Animated.Value(0),
    locked: false, active: true, dragging: false, readyAt: 0,
    origin: undefined as PanGestureEvent | undefined,
  }), [uid]);
  const { x, y, ready } = card;
  const restingOpacity = x.interpolate({ inputRange: [-24, 0, 24], outputRange: [0, 1, 0], extrapolate: 'clamp' });

  useLayoutEffect(() => {
    card.active = true;
    return () => {
      card.active = false;
      card.x.stopAnimation();
      card.y.stopAnimation();
    };
  }, [card]);

  useEffect(() => {
    const update = (value: boolean) => { reduced.current = value; };
    void AccessibilityInfo.isReduceMotionEnabled().then(update);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', update);
    return () => sub.remove();
  }, []);

  function settle() {
    if (reduced.current) {
      x.setValue(0);
      y.setValue(0);
      return;
    }
    const spring = { toValue: 0, stiffness: 340, damping: 30, mass: 0.82, useNativeDriver: Platform.OS !== 'web' };
    Animated.parallel([Animated.spring(x, spring), Animated.spring(y, spring)]).start();
  }

  function exit(direction: Direction, distance: number): Promise<void> {
    if (reduced.current || !card.active) return Promise.resolve();
    const offscreen = Math.max(width + 70, (windowWidth + width) / 2 + 60);
    // A drag already has momentum. Continue from its current position without snapping back.
    return new Promise(resolve => {
      Animated.timing(x, {
        toValue: direction * offscreen, duration: distance ? 165 : 230,
        easing: distance ? Easing.out(Easing.quad) : Easing.inOut(Easing.quad),
        useNativeDriver: Platform.OS !== 'web',
      }).start(() => resolve());
    });
  }

  const canAct = () => card.active && !busy && !card.locked && !card.dragging;

  async function choose(direction: Direction, distance = 0) {
    if (!canAct()) return;
    card.locked = true;
    try {
      const animation = exit(direction, distance);
      if (direction === -1) {
        await animation;
        if (card.active) onSkip();
      } else {
        const removed = await onInterest(animation);
        if (!removed && card.active) settle();
      }
    } finally {
      card.locked = false;
    }
  }

  // The recognizer resets translation at activation. Count travel from touch-down,
  // including the first move of a quick flick, in stationary screen coordinates.
  function move(event: PanGestureActiveEvent) {
    if (!card.active || !card.dragging || !card.origin) return;
    const dx = event.absoluteX - card.origin.absoluteX;
    const dy = event.absoluteY - card.origin.absoluteY;
    card.readyAt = swipeReadyAt(width, dx, dy, event.velocityX, card.readyAt);
    ready.setValue(card.readyAt ? 1 : 0);
    x.setValue(dx);
    y.setValue(reduced.current ? 0 : Math.max(-24, Math.min(24, dy * 0.2)));
  }

  const pan = usePanGesture({
    enabled: !!uid && !busy,
    activeOffsetX: [-6, 6],
    failOffsetY: [-scrollSlop, scrollSlop],
    maxPointers: 1,
    onBegin: event => {
      card.readyAt = 0;
      card.origin = canAct() ? event : undefined;
      dragged.current = !card.origin;
    },
    onActivate: event => {
      if (!canAct() || !card.origin) return;
      card.dragging = true;
      dragged.current = true;
      x.stopAnimation();
      y.stopAnimation();
      move(event);
    },
    onUpdate: move,
    onDeactivate: event => {
      if (!card.active || !card.dragging || !card.origin) return;
      card.dragging = false;
      ready.setValue(0);
      const dx = event.absoluteX - card.origin.absoluteX;
      const dy = event.absoluteY - card.origin.absoluteY;
      const direction = event.canceled ? 0 : swipeDecision(width, dx, dy, event.velocityX, card.readyAt);
      if (direction && canAct()) void choose(direction, dx);
      else settle();
    },
    onFinalize: event => {
      // A vertical scroll can fail the pan before it activates, then emit a web click.
      if (Platform.OS === 'web' && card.origin && Math.abs(event.absoluteY - card.origin.absoluteY) > scrollSlop) {
        dragged.current = true;
      }
      card.readyAt = 0;
      card.origin = undefined;
    },
  });

  function canOpen({ nativeEvent }: GestureResponderEvent) {
    // Keyboard and screen-reader activation have no preceding pointer gesture.
    const pointerClick = 'detail' in nativeEvent ? nativeEvent.detail !== 0 : 'touches' in nativeEvent;
    return canAct() && !(pointerClick && dragged.current);
  }

  return { x, y, ready, restingOpacity, choose, canAct, setWidth, pan, threshold: swipeThreshold(width), canOpen };
}
