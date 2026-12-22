import { useEffect, useRef } from 'react';
import { useSegments } from 'expo-router';
import { Toaster as SonnerToaster, toast } from 'sonner-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useResolveClassNames } from 'uniwind';
import { motion } from './motion';

// Screens without the tab bar and FAB send toasts here, so they sit low and leave the screen's buttons free.
export const stackToaster = 'stack';
// Above the tab bar and the floating button of a tab screen.
const overTabsOffset = 212;

type ToastOptions = Parameters<typeof toast>[1];

export function Toaster({ id }: { id?: typeof stackToaster }) {
  const insets = useSafeAreaInsets();
  const toastStyle = useResolveClassNames('bg-primary rounded-2xl min-h-[54px] px-4');
  const title = useResolveClassNames('font-body text-base text-primary-foreground');
  const action = useResolveClassNames('bg-transparent');
  const actionText = useResolveClassNames('font-label text-base text-yellow');
  // After Back to a tab, a toast raised on a stack screen would sit on the tab bar and swallow its taps.
  const isTabScreenOnTop = useSegments()[0] === '(tabs)';
  const offset = id && !isTabScreenOnTop ? insets.bottom + 16 : overTabsOffset;
  // With no height, Android treats the toast as outside the screen and leaves it out of accessibility (TalkBack, tests).
  // A top margin moves only top toasts (a bottom-anchored box ignores it), so they sit under the 60 dp screen header.
  const positioner = {
    ...useResolveClassNames('h-16'),
    marginTop: Math.max(0, insets.top + 68 - offset),
  };
  return (
    <SonnerToaster
      id={id}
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

// On list screens a bottom toast covers the rows the worker taps next.
export const overHeader: ToastOptions = { position: 'top-center' };

// Android gives no Modal dismiss callback, and a toast that animates while a sheet's window is destroyed crashes
// the app in dispatchDraw, so a sheet's toast starts one sheet-close duration after the sheet unmounts.
function toastAfterSheetWindow(message: string, options?: ToastOptions) {
  setTimeout(() => toast(message, options), motion.slide);
}

// For a sheet drawn by its screen: the toast waits until `open` turns false and the sheet's window is gone.
export function useToastAfterSheet(open: boolean, toasterId?: typeof stackToaster) {
  const pending = useRef<{ message: string; options?: ToastOptions } | null>(null);
  useEffect(() => {
    if (open || !pending.current) return;
    toastAfterSheetWindow(pending.current.message, { ...pending.current.options, toasterId });
    pending.current = null;
  }, [open, toasterId]);
  return (message: string, options?: ToastOptions) => {
    pending.current = { message, options };
  };
}

// For a sheet that is its own route: the toast waits until the route unmounts and the sheet's window is gone.
export function useToastOnUnmount(toasterId?: typeof stackToaster) {
  const pending = useRef<string | null>(null);
  useEffect(
    () => () => {
      const message = pending.current;
      if (message) toastAfterSheetWindow(message, { toasterId });
    },
    [toasterId]
  );
  return (message: string) => {
    pending.current = message;
  };
}
