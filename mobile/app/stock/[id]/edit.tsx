import { router } from 'expo-router';
import { ItemSheet } from '@/forms/item-sheet';
import { ItemRoute } from '@/stock/item-route';
import { useSnackbar } from '@/ui/feedback';

export default function EditItem() {
  const notify = useSnackbar();
  return (
    <ItemRoute>
      {(item, loadError) => (
        <ItemSheet
          open
          item={item}
          loadError={loadError}
          onClose={router.back}
          onSaved={(saved) => notify({ message: saved.name + ' saved.' })}
        />
      )}
    </ItemRoute>
  );
}
