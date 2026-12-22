import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { stockBadgeText, stockStateText } from './stock-words';

/** With units, the stock left ("4 pcs left", "600.25 pcs short"); without, the state ("Running low", "Out"). */
export function LowBadge({ value, units }: { value: number; units?: string }) {
  const out = Number(value.toFixed(3)) <= 0;
  return (
    <Badge variant={out ? 'destructive' : 'warning'}>
      {/* text-red keeps the 4.5 to 1 contrast on rose in dark mode. */}
      <Text numberOfLines={1} className={cn(out && 'text-red')}>
        {units === undefined ? stockStateText(value) : stockBadgeText(value, units)}
      </Text>
    </Badge>
  );
}
