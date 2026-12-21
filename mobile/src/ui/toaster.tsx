import { useEffect, useRef } from 'react';
import { Toaster as SonnerToaster, toast } from 'sonner-native';
import { useResolveClassNames } from 'uniwind';

type ToastOptions = Parameters<typeof toast>[1];

export function Toaster() {
  const toastStyle = useResolveClassNames('bg-foreground rounded-2xl min-h-[54px] px-4');
  const title = useResolveClassNames('font-body text-base text-white');
  const action = useResolveClassNames('bg-transparent');
  const actionText = useResolveClassNames('font-label text-base text-yellow');
  // With no height, Android treats the toast as outside the screen and leaves it out of accessibility (TalkBack, tests).
  const positioner = useResolveClassNames('h-16');
  return (
    <SonnerToaster
      position='bottom-center'
      offset={212}
      icons={{ info: null }}
      positionerStyle={positioner}
      duration={5000}
      swipeToDismissDirection='left'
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

// On Android a toast created while a sheet's Modal window is up never becomes visible, so it waits for the sheet to close.
export function useToastAfterSheet(open: boolean) {
  const pending = useRef<{ message: string; options?: ToastOptions } | null>(null);
  useEffect(() => {
    if (open || !pending.current) return;
    toast(pending.current.message, pending.current.options);
    pending.current = null;
  }, [open]);
  return (message: string, options?: ToastOptions) => {
    pending.current = { message, options };
  };
}
