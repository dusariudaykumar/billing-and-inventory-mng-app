import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { useFocusEffect, useSegments } from 'expo-router';
import { Toaster as SonnerToaster, toast } from 'sonner-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useResolveClassNames } from 'uniwind';
import { motion } from './motion';

// Above the tab bar and the floating button of a tab screen.
const overTabsOffset = 212;
const gapAboveControl = 8;

type ToastOptions = Parameters<typeof toast>[1];

// The focused screen's lowest control: the toast sits above it and never takes its taps.
let lowestControl: { owner: object; top: number } | null = null;
const listeners = new Set<() => void>();

function setLowestControl(next: typeof lowestControl) {
  lowestControl = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Put the returned onLayout on the screen's bottom control; `spaceBelow` is its room above the safe area.
export function useToastAboveControl(spaceBelow = 0) {
  const owner = useRef({}).current;
  const insets = useSafeAreaInsets();
  const [height, setHeight] = useState<number | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (height === null) return;
      setLowestControl({ owner, top: insets.bottom + spaceBelow + height });
      return () => {
        // The next screen may have set its own control before this one lost focus.
        if (lowestControl?.owner === owner) setLowestControl(null);
      };
    }, [owner, height, insets.bottom, spaceBelow])
  );
  return (event: LayoutChangeEvent) => setHeight(event.nativeEvent.layout.height);
}

export function Toaster() {
  const insets = useSafeAreaInsets();
  const toastStyle = useResolveClassNames('bg-primary rounded-2xl min-h-[54px] px-4');
  const title = useResolveClassNames('font-body text-base text-primary-foreground');
  const action = useResolveClassNames('bg-transparent');
  const actionText = useResolveClassNames('font-label text-base text-yellow');
  const control = useSyncExternalStore(subscribe, () => lowestControl);
  // After Back to a tab, a toast raised on a stack screen would sit on the tab bar and swallow its taps.
  const isTabScreenOnTop = useSegments()[0] === '(tabs)';
  const offset = isTabScreenOnTop
    ? overTabsOffset
    : (control?.top ?? insets.bottom + gapAboveControl) + gapAboveControl;
  // With no height, Android treats the toast as outside the screen and leaves it out of accessibility (TalkBack, tests).
  const positioner = useResolveClassNames('h-16');
  return (
    <SonnerToaster
      position='bottom-center'
      offset={offset}
      icons={{ info: null }}
      positionerStyle={positioner}
      duration={5000}
      // An expanded stack pauses every timer until tapped again, so a toast could stay over the screen for good.
      enableStacking={false}
      pauseWhenPageIsHidden={false}
      // sonner-native 0.28 never resumes the timer after a short drag with swipeToDismissDirection; this path does.
      // Every direction is listed: an unlisted one runs its elastic path, which crashes on the UI thread.
      swipeDirections={['left', 'right', 'top', 'bottom']}
      toastOptions={{
        style: toastStyle,
        titleStyle: title,
        actionButtonStyle: action,
        actionButtonTextStyle: actionText,
      }}
    />
  );
}

// Android gives no Modal dismiss callback, and a toast that animates while a sheet's window is destroyed crashes
// the app in dispatchDraw, so a sheet's toast starts one sheet-close duration after the sheet unmounts.
function toastAfterSheetWindow(message: string, options?: ToastOptions) {
  setTimeout(() => toast(message, options), motion.slide);
}

// For a sheet drawn by its screen: the toast waits until `open` turns false and the sheet's window is gone.
export function useToastAfterSheet(open: boolean) {
  const pending = useRef<{ message: string; options?: ToastOptions } | null>(null);
  useEffect(() => {
    if (open || !pending.current) return;
    toastAfterSheetWindow(pending.current.message, pending.current.options);
    pending.current = null;
  }, [open]);
  return (message: string, options?: ToastOptions) => {
    pending.current = { message, options };
  };
}

// For a sheet that is its own route: the toast waits until the route unmounts and the sheet's window is gone.
export function useToastOnUnmount() {
  const pending = useRef<string | null>(null);
  useEffect(
    () => () => {
      const message = pending.current;
      if (message) toastAfterSheetWindow(message);
    },
    []
  );
  return (message: string) => {
    pending.current = message;
  };
}
