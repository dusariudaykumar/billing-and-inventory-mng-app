import { useState } from 'react';
import { nativeApplicationVersion } from 'expo-application';
import Info from 'lucide-react-native/icons/info';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { Icon } from '@/components/ui/icon';
import { updateUrl } from '@/data/update';
import { ListRow, Tile } from './list';
import { UpdateSheet } from './update-sheet';

export function Version() {
  const [open, setOpen] = useState(false);
  const current = 'Version ' + nativeApplicationVersion;
  return (
    <>
      <ListRow
        title={updateUrl ? 'Check for updates' : current}
        subtitle={updateUrl ? current : undefined}
        leading={
          <Tile>
            <Icon as={Info} className='text-body' />
          </Tile>
        }
        trailing={updateUrl && <Icon as={ChevronRight} className='text-muted-foreground' />}
        onPress={updateUrl ? () => setOpen(true) : undefined}
      />
      {open && updateUrl && <UpdateSheet source={updateUrl} onClose={() => setOpen(false)} />}
    </>
  );
}
