import { Fragment } from 'react';
import { View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';

/** Long facts, each on its own row with the label above the value; the one place long text may wrap. */
export function DetailsCard({
  title = 'Details',
  rows,
}: {
  title?: string;
  rows: { label: string; value?: string | null }[];
}) {
  const filled = rows.filter((row) => !!row.value?.trim());
  if (!filled.length) return null;
  return (
    <View className='gap-2.5'>
      <Text variant='section'>{title}</Text>
      <Card>
        {filled.map((row, index) => (
          <Fragment key={row.label}>
            {index > 0 && <Separator />}
            <View className='gap-0.5 px-4 py-3'>
              <Text variant='caption' numberOfLines={1}>
                {row.label}
              </Text>
              <Text className='text-foreground'>{row.value}</Text>
            </View>
          </Fragment>
        ))}
      </Card>
    </View>
  );
}
