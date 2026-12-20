import { Text } from 'react-native';
import type { InvoiceStatus } from '@/data/types';
import { color, ui } from '@/ui/theme';

const chips = {
  Paid: { label: 'Paid', color: color.green, backgroundColor: color.mint },
  'Partially Paid': {
    label: 'Partly paid',
    color: color.orange,
    backgroundColor: color.peach,
  },
  Unpaid: { label: 'Not paid', color: color.red, backgroundColor: color.rose },
};

export function BillStatus({ status }: { status: InvoiceStatus }) {
  const { label, ...style } = chips[status];
  return (
    <Text
      numberOfLines={1}
      style={[
        ui.label,
        style,
        {
          fontSize: 13,
          paddingVertical: 3,
          paddingHorizontal: 9,
          borderRadius: 16,
        },
      ]}
    >
      {label}
    </Text>
  );
}
