import { useEffect, useRef } from 'react';
import { Toaster as SonnerToaster, toast } from 'sonner-native';
import { useResolveClassNames } from 'uniwind';

export function Toaster() {
  const toast = useResolveClassNames('bg-foreground rounded-2xl min-h-[54px] px-4');
  const title = useResolveClassNames('font-body text-base text-white');
  const action = useResolveClassNames('bg-transparent');
  const actionText = useResolveClassNames('font-label text-base text-yellow');
  return (
    <SonnerToaster
      position='bottom-center'
      offset={212}
      icons={{ info: null }}
      duration={5000}
      swipeToDismissDirection='left'
      toastOptions={{
        style: toast,
        titleStyle: title,
        actionButtonStyle: action,
        actionButtonTextStyle: actionText,
      }}
    />
  );
}

// On Android a toast created while a sheet's Modal window is up never becomes visible, so it waits for the sheet to close.
export function useToastAfterSheet(open: boolean) {
  const pending = useRef<string | null>(null);
  useEffect(() => {
    if (open || !pending.current) return;
    toast(pending.current);
    pending.current = null;
  }, [open]);
  return (message: string) => {
    pending.current = message;
  };
}
