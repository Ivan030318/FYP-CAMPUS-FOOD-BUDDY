import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, View, type KeyboardEvent, type KeyboardMetrics, type StyleProp, type ViewStyle } from 'react-native';
import { getChatKeyboardInset } from './chatKeyboardInset';

export function ChatKeyboardView({ focused, style, children }: {
  focused: boolean;
  style: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const container = useRef<React.ComponentRef<typeof View>>(null);
  const keyboardFrame = useRef<KeyboardMetrics | undefined>(undefined);
  const measurement = useRef(0);
  const appliedInset = useRef(0);
  const [inset, setInset] = useState(0);

  const measure = useCallback((event?: KeyboardEvent) => {
    const request = ++measurement.current;
    const frame = keyboardFrame.current;
    const apply = (nextInset: number) => {
      if (request !== measurement.current || nextInset === appliedInset.current) return;
      appliedInset.current = nextInset;
      if (event) Keyboard.scheduleLayoutAnimation(event);
      setInset(nextInset);
    };

    if (!frame) {
      apply(0);
      return;
    }

    // Use window coordinates for both edges: the native header and the tab bar can change their size.
    container.current?.measureInWindow((_x, y, _width, height) => apply(getChatKeyboardInset(y, height, frame)));
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'ios' || !focused) {
      keyboardFrame.current = undefined;
      measure();
      return;
    }

    const updateFrame = (event: KeyboardEvent) => {
      keyboardFrame.current = event.endCoordinates;
      measure(event);
    };
    const hide = (event: KeyboardEvent) => {
      keyboardFrame.current = undefined;
      measure(event);
    };
    const listeners = [
      Keyboard.addListener('keyboardWillShow', updateFrame),
      Keyboard.addListener('keyboardDidShow', updateFrame),
      Keyboard.addListener('keyboardWillChangeFrame', updateFrame),
      Keyboard.addListener('keyboardDidChangeFrame', updateFrame),
      Keyboard.addListener('keyboardWillHide', hide),
      Keyboard.addListener('keyboardDidHide', hide),
    ];
    keyboardFrame.current = Keyboard.metrics() ?? undefined;
    measure();
    return () => {
      measurement.current++;
      listeners.forEach(listener => listener.remove());
    };
  }, [focused, measure]);

  return <View ref={container} collapsable={false} style={[style, inset > 0 && { paddingBottom: inset }]}
    onLayout={Platform.OS === 'ios' && focused ? () => measure() : undefined}>
    {children}
  </View>;
}
