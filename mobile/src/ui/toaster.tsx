import { Toaster as SonnerToaster } from 'sonner-native';
import { useResolveClassNames } from 'uniwind';

export function Toaster() {
  const toast = useResolveClassNames('bg-foreground rounded-2xl min-h-[54px] px-4');
  const title = useResolveClassNames('font-body text-base text-white');
  const action = useResolveClassNames('bg-transparent');
  const actionText = useResolveClassNames('font-label text-base text-yellow');
  return (
    <SonnerToaster
      position='bottom-center'
      offset={164}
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
