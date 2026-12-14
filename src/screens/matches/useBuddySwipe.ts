import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, PanResponder, Platform, useWindowDimensions } from 'react-native';
import { swipeDecision } from './swipeDecision';

type Direction = -1 | 1;
type Options = {
  uid: string;
  busy: boolean;
  onSkip: () => void;
  onInterest: (exit: Promise<void>) => Promise<boolean>;
};

export function useBuddySwipe({ uid, busy, onSkip, onInterest }: Options) {
  const { width: windowWidth } = useWindowDimensions();
  const width = useRef(340);
  const ignoreClicksUntil = useRef(0);
  const reduced = useRef(false);
  const card = useMemo(() => ({
    x: new Animated.Value(0), y: new Animated.Value(0), locked: false, active: true, dragging: false,
  }), [uid]);
  const { x, y } = card;

  useLayoutEffect(() => {
    card.active = true;
    return () => {
      card.active = false;
      if (card.dragging) ignoreClicksUntil.current = Date.now() + 280;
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
    const spring = { toValue: 0, stiffness: 260, damping: 26, mass: 0.82, useNativeDriver: Platform.OS !== 'web' };
    Animated.parallel([Animated.spring(x, spring), Animated.spring(y, spring)]).start();
  }

  function exit(direction: Direction, distance: number): Promise<void> {
    if (reduced.current || !card.active) return Promise.resolve();
    const offscreen = Math.max(width.current + 70, (windowWidth + width.current) / 2 + 60);
    // A drag already has momentum. Continue from its current position without snapping back.
    return new Promise(resolve => {
      Animated.timing(x, {
        toValue: direction * offscreen, duration: distance ? 205 : 275,
        easing: distance ? Easing.out(Easing.quad) : Easing.inOut(Easing.quad),
        useNativeDriver: Platform.OS !== 'web',
      }).start(() => resolve());
    });
  }

  async function choose(direction: Direction, distance = 0) {
    if (busy || !card.active || card.locked || card.dragging) return;
    card.locked = true;
    try {
      const animation = exit(direction, distance);
      if (direction === -1) {
        await animation;
        if (card.active) onSkip();
      } else {
        const sent = await onInterest(animation);
        if (!sent && card.active) settle();
      }
    } finally {
      card.locked = false;
    }
  }

  // Keep the gesture state if a toast fades or the parent refreshes mid-drag.
  const latest = useRef({ busy, choose, settle });
  useLayoutEffect(() => { latest.current = { busy, choose, settle }; });
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, { dx, dy }) =>
      !latest.current.busy && !card.locked && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.35,
    onPanResponderGrant: () => {
      card.dragging = true;
      ignoreClicksUntil.current = Infinity;
      x.stopAnimation();
      y.stopAnimation();
    },
    onPanResponderMove: (_, { dx, dy }) => {
      if (!card.dragging || !card.active) return;
      x.setValue(dx);
      y.setValue(reduced.current ? 0 : Math.max(-52, Math.min(52, dy * 0.45)));
    },
    onPanResponderRelease: (_, { dx, dy, vx }) => {
      // An async refresh may replace the profile between the press and release.
      if (!card.dragging || !card.active) return;
      card.dragging = false;
      // Web may emit a click on release even after a drag.
      ignoreClicksUntil.current = Date.now() + 280;
      const direction = swipeDecision(width.current, dx, dy, vx);
      if (direction) void latest.current.choose(direction, dx);
      else latest.current.settle();
    },
    onPanResponderTerminate: () => {
      if (!card.dragging || !card.active) return;
      card.dragging = false;
      ignoreClicksUntil.current = Date.now() + 280;
      latest.current.settle();
    },
  }), [card, x, y]);

  return {
    x, y, choose, width, panHandlers: pan.panHandlers,
    canOpen: () => !busy && !card.locked && Date.now() >= ignoreClicksUntil.current,
  };
}
