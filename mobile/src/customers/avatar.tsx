import { Text } from '@/components/ui/text';
import { Tile } from '@/ui/list';
import { initials } from '@/format';

export function Avatar({ name }: { name: string }) {
  return (
    <Tile className='rounded-full'>
      <Text variant='label'>{initials(name)}</Text>
    </Tile>
  );
}
