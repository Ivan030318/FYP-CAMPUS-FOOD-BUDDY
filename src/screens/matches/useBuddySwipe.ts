import { useEffect, useMemo, useRef } from 'react';
import { AccessibilityInfo, Animated, PanResponder } from 'react-native';

type Direction = -1 | 1;
type SwipeOptions = {
  uid: string;
  busy: boolean;
  onSkip: () => void;
  onInterest: (animateOut: () => Promise<void>) => Promise<void>;
};

export function useBuddySwipe({ uid, busy, onSkip, onInterest }: SwipeOptions) {
  const width = useRef(340);
  // Web emits a click on mouseup even if the pan responder claimed a short drag.
  const ignoreClicksUntil = useRef(0);
  const reduceMotion = useRef(false);
  // A filter change can replace the visible student while an invite is in flight.
  const card = useMemo(() => ({ x: new Animated.Value(0), locked: false, active: true }), [uid]);
  const { x } = card;
  useEffect(() => {
    card.active = true;
    return () => { card.active = false; x.stopAnimation(); };
  }, [card, x]);

  useEffect(() => {
    const update = (enabled: boolean) => { reduceMotion.current = enabled; };
    void AccessibilityInfo.isReduceMotionEnabled().then(update);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', update);
    return () => subscription.remove();
  }, []);

  function settle() {
    if (reduceMotion.current) x.setValue(0);
    else Animated.spring(x, { toValue: 0, speed: 24, bounciness: 4, useNativeDriver: true }).start();
  }

  function exit(direction: Direction): Promise<void> {
    if (!card.active || reduceMotion.current) return Promise.resolve();
    return new Promise(resolve => {
      Animated.timing(x, {
        toValue: direction * (width.current + 80), duration: 190, useNativeDriver: true,
      }).start(() => resolve());
    });
  }

  async function choose(direction: Direction, fromSwipe = false) {
    if (!card.active || busy || card.locked) return;
    card.locked = true;
    try {
      if (direction === -1) {
        await exit(-1);
        if (card.active) onSkip();
      } else {
        // Keep the profile visible until the request succeeds. A failed invite can be retried.
        if (fromSwipe && !reduceMotion.current) {
          Animated.timing(x, { toValue: 54, duration: 125, useNativeDriver: true }).start();
        } else x.setValue(0);
        let sent = false;
        await onInterest(() => {
          sent = true;
          return exit(1);
        });
        if (!sent && card.active) settle();
      }
    } finally {
      card.locked = false;
    }
  }

  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_, { dx, dy }) =>
      !busy && !card.locked && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.4,
    onPanResponderGrant: () => {
      ignoreClicksUntil.current = Infinity;
      x.stopAnimation();
    },
    onPanResponderMove: (_, { dx }) => x.setValue(dx),
    onPanResponderRelease: (_, { dx, dy }) => {
      ignoreClicksUntil.current = Date.now() + 300;
      const threshold = Math.max(64, Math.min(115, width.current * 0.25));
      if (Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy)) void choose(dx > 0 ? 1 : -1, true);
      else settle();
    },
    onPanResponderTerminate: () => {
      ignoreClicksUntil.current = Date.now() + 300;
      settle();
    },
  });

  return { x, choose, width, panHandlers: pan.panHandlers, canOpen: () => !busy && !card.locked && Date.now() >= ignoreClicksUntil.current };
}
