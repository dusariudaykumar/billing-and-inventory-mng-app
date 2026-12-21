import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { quantity, unitLabel } from '@/format';
import { isPieces } from './quantity';

export function LowBadge({
  value,
  units,
}: {
  value: number;
  units?: string;
}) {
  return (
    <Badge variant={value > 0 ? 'warning' : 'destructive'}>
      <Text numberOfLines={1}>
        {units === undefined
          ? 'Running low'
          : quantity(value) +
            (isPieces(units) ? '' : ' ' + unitLabel(units)) +
            ' left'}
      </Text>
    </Badge>
  );
}
