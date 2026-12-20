import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import Plus from 'lucide-react-native/icons/plus';
import Pencil from 'lucide-react-native/icons/pencil';
import Truck from 'lucide-react-native/icons/truck';
import Calendar from 'lucide-react-native/icons/calendar';
import NotebookPen from 'lucide-react-native/icons/notebook-pen';
import { api } from '@/data/api';
import { money } from '@/format';
import { Divider } from '@/ui/list';
import { color, ui } from '@/ui/theme';
import {
  customerTitle,
  lineAmount,
  subtotal,
  total,
  usualPriceChange,
  type BillMode,
  type Draft,
  type Line,
} from './draft';
import { Chip, formatPhone, Initials, rateText, RollingText } from './parts';

export type DetailSheet = 'discount' | 'vehicle' | 'date' | 'note';

function dateLabel(iso: string) {
  const date = new Date(iso);
  const day = date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today, ' + day;
  if (date.toDateString() === yesterday.toDateString())
    return 'Yesterday, ' + day;
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Text
      accessibilityRole='button'
      onPress={onPress}
      suppressHighlighting
      style={[ui.link, { paddingVertical: 10, paddingLeft: 12 }]}
    >
      {label}
    </Text>
  );
}

function DetailRow({
  icon,
  title,
  value,
  action,
  onPress,
}: {
  icon: ReactNode;
  title: string;
  value: string;
  action: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole='button'
      onPress={onPress}
      android_ripple={{ color: color.line }}
      style={[ui.row, { padding: 14 }]}
    >
      <View style={ui.tile}>{icon}</View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={ui.label}>{title}</Text>
        <Text style={ui.hint} numberOfLines={2}>
          {value}
        </Text>
      </View>
      <Text style={ui.link}>{action}</Text>
    </Pressable>
  );
}

function Owes({ customerId, mode }: { customerId: string; mode: BillMode }) {
  const details = api.useCustomerQuery(customerId);
  if (details.error)
    return (
      <Text style={[ui.hint, { color: color.red }]}>
        Could not load what they owe: {details.error.message}
      </Text>
    );
  const due = details.currentData?.stats.dueAmount;
  if (due === undefined)
    return <Text style={ui.hint}>Loading what they owe…</Text>;
  if (!due)
    return (
      <Text style={ui.hint}>
        {mode.kind === 'edit' ? 'Owes nothing' : 'No dues'}
      </Text>
    );
  return (
    <Text style={[ui.hint, { color: color.orange }]}>
      {mode.kind === 'edit'
        ? 'Owes ' + money(due) + ' in total'
        : 'Already owes ' + money(due)}
    </Text>
  );
}

function ItemLine({ line, onPress }: { line: Line; onPress: () => void }) {
  const newUsual = usualPriceChange(line);
  return (
    <Pressable
      accessibilityRole='button'
      onPress={onPress}
      android_ripple={{ color: color.line }}
      style={[ui.row, { paddingVertical: 14 }]}
    >
      <View style={{ flex: 1, gap: 4 }}>
        <View style={[ui.row, { gap: 8, flexWrap: 'wrap' }]}>
          <Text style={[ui.label, { flexShrink: 1 }]}>{line.name}</Text>
          {line.kind === 'service' && <Chip label='Service' />}
        </View>
        <Text style={ui.hint}>
          {rateText(line)}
          {newUsual && (
            <Text style={[ui.hint, { color: color.green }]}>
              {' '}
              · new usual price
            </Text>
          )}
        </Text>
      </View>
      <Text style={ui.amount}>{money(lineAmount(line) / 100)}</Text>
    </Pressable>
  );
}

export function CheckStep({
  draft,
  mode,
  error,
  onCustomer,
  onItems,
  onLine,
  onDetail,
}: {
  draft: Draft;
  mode: BillMode;
  error?: ReactNode;
  onCustomer: () => void;
  onItems: () => void;
  onLine: (line: Line) => void;
  onDetail: (sheet: DetailSheet) => void;
}) {
  const customer = draft.customer;
  const paid = mode.kind === 'edit' ? Math.round(mode.customerPaid * 100) : 0;
  return (
    <View style={{ gap: 14 }}>
      {error}
      <Pressable
        accessibilityRole='button'
        onPress={onCustomer}
        style={[ui.row, ui.card, { padding: 16 }]}
      >
        {customer ? (
          <>
            <Initials name={customerTitle(customer)} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={ui.label}>{customerTitle(customer)}</Text>
              <Text style={ui.hint}>{formatPhone(customer.phone)}</Text>
              <Owes customerId={customer.id} mode={mode} />
            </View>
            <Text style={ui.link}>Change</Text>
          </>
        ) : (
          <>
            <View style={{ flex: 1 }}>
              <Text style={ui.label}>No customer yet</Text>
              <Text style={ui.hint}>Choose who this bill is for.</Text>
            </View>
            <Text style={ui.link}>Choose</Text>
          </>
        )}
      </Pressable>
      <View style={[ui.card, { paddingHorizontal: 16 }]}>
        <View style={[ui.spread, { paddingTop: 8 }]}>
          <Text style={ui.label}>Items</Text>
          <Pressable
            accessibilityRole='button'
            onPress={onItems}
            style={[ui.row, { gap: 4, paddingVertical: 10 }]}
          >
            <Plus size={18} color={color.blue} />
            <Text style={ui.link}>Add more</Text>
          </Pressable>
        </View>
        {draft.lines.map((line) => (
          <View key={line.key}>
            <Divider />
            <ItemLine line={line} onPress={() => onLine(line)} />
          </View>
        ))}
      </View>
      <View style={[ui.card, { padding: 16, gap: 10 }]}>
        <View style={ui.spread}>
          <Text style={ui.body}>Subtotal</Text>
          <Text style={ui.body}>{money(subtotal(draft.lines) / 100)}</Text>
        </View>
        <View style={ui.spread}>
          <Text style={ui.body}>Discount</Text>
          <Pressable
            accessibilityRole='button'
            accessibilityLabel='Change discount'
            onPress={() => onDetail('discount')}
            style={[ui.row, { gap: 8 }]}
          >
            {draft.discount ? (
              <>
                <Text style={[ui.body, { color: color.green }]}>
                  − {money(draft.discount / 100)}
                </Text>
                <Pencil size={17} color={color.blue} />
              </>
            ) : (
              <Link label='Add' onPress={() => onDetail('discount')} />
            )}
          </Pressable>
        </View>
        <Divider />
        <View style={ui.spread}>
          <Text style={[ui.heading, { fontSize: 19 }]}>Total</Text>
          <RollingText
            value={money(total(draft) / 100)}
            style={[ui.amount, { fontSize: 21 }]}
          />
        </View>
        {paid > 0 && (
          <>
            <View style={ui.spread}>
              <Text style={ui.body}>Paid</Text>
              <Text style={ui.body}>{money(paid / 100)}</Text>
            </View>
            <View style={ui.spread}>
              <Text style={[ui.label, { color: color.orange }]}>
                Balance due
              </Text>
              <Text style={[ui.amount, { color: color.orange }]}>
                {money(Math.max(total(draft) - paid, 0) / 100)}
              </Text>
            </View>
          </>
        )}
      </View>
      <View style={ui.card}>
        <DetailRow
          icon={<Truck size={21} color={color.text} />}
          title='Vehicle number'
          value={draft.vehicleNumber || 'Not added'}
          action={draft.vehicleNumber ? 'Edit' : 'Add'}
          onPress={() => onDetail('vehicle')}
        />
        <Divider />
        <DetailRow
          icon={<Calendar size={21} color={color.text} />}
          title='Invoice date'
          value={dateLabel(draft.invoiceDate)}
          action='Change'
          onPress={() => onDetail('date')}
        />
        <Divider />
        <DetailRow
          icon={<NotebookPen size={21} color={color.text} />}
          title='Note'
          value={draft.notes || 'Optional, kept with the bill'}
          action={draft.notes ? 'Edit' : 'Add'}
          onPress={() => onDetail('note')}
        />
      </View>
    </View>
  );
}
