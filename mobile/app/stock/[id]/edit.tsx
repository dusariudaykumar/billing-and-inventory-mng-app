import { router } from 'expo-router';
import { ItemSheet } from '@/forms/item-sheet';
import { ItemRoute } from '@/stock/item-route';
import { stackToaster, useToastOnUnmount } from '@/ui/toaster';

export default function EditItem() {
  const toastOnClose = useToastOnUnmount(stackToaster);
  return (
    <ItemRoute>
      {({ item, loadError }) => (
        <ItemSheet
          open
          item={item}
          loadError={loadError}
          onClose={() => router.back()}
          onSaved={() => toastOnClose('Item saved.')}
        />
      )}
    </ItemRoute>
  );
}
