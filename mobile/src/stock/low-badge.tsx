import { Text } from 'react-native';
import { color, ui } from '@/ui/theme';
import { stockUnit } from './inventory';

export function LowBadge({
  quantity,
  units,
}: {
  quantity: number;
  units?: string;
}) {
  const unit = units && stockUnit(units);
  return (
    <Text
      numberOfLines={1}
      style={[
        ui.label,
        {
          fontSize: 13,
          paddingVertical: 4,
          paddingHorizontal: 9,
          borderRadius: 16,
          alignSelf: 'flex-start',
          color: quantity > 0 ? color.amber : color.red,
          backgroundColor: quantity > 0 ? color.cream : color.rose,
        },
      ]}
    >
      {unit
        ? quantity + (unit === 'pcs' ? '' : ' ' + unit) + ' left'
        : 'Running low'}
    </Text>
  );
}
