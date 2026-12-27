import { useState } from 'react';
import { useIsFocused } from 'expo-router';
import { skipToken } from '@reduxjs/toolkit/query';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { api } from '@/data/api';
import { useReloadOnReturn } from '@/data/reload-on-return';
import { updateUrl } from '@/data/update';
import { isPostponed } from '@/data/postpone-update';
import { ListRow } from '@/ui/list';
import { UpdateSheet } from '@/ui/update-sheet';

export function UpdateNotice() {
  const { data, error, refetch } = api.useVersionQuery(updateUrl || skipToken);
  const [open, setOpen] = useState(false);
  const focused = useIsFocused();
  useReloadOnReturn(() => {
    if (updateUrl && !open) refetch();
  }, !!error);
  if (!updateUrl) return null;
  const showNotice = focused && data && !error && !isPostponed(data.versionCode);
  return (
    <>
      {showNotice && (
        <Card>
          <ListRow
            title={'Update available · ' + data.versionName}
            onPress={() => setOpen(true)}
            trailing={<Icon as={ChevronRight} className='text-muted-foreground' />}
          />
        </Card>
      )}
      {open && <UpdateSheet source={updateUrl} onClose={() => setOpen(false)} />}
    </>
  );
}
