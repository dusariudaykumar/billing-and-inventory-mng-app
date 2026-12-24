import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Keyboard,
  Pressable,
  ScrollView,
  View,
  type ScrollViewInstance,
} from 'react-native';
import Animated, {
  SlideInLeft,
  SlideInRight,
} from 'react-native-reanimated';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import X from 'lucide-react-native/icons/x';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import Pencil from 'lucide-react-native/icons/pencil';
import FileText from 'lucide-react-native/icons/file-text';
import RotateCw from 'lucide-react-native/icons/rotate-cw';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import { api } from '@/data/api';
import { isCustomerDeleted } from '@/data/customer-status';
import {
  isChangedElsewhere,
  isEditKeyReused,
  isItemRemovedFromStock,
  isResultUnknown,
  isSaveUnconfirmed,
  isUsedInvoiceNumber,
} from '@/data/api-error';
import { useReloadOnReturn } from '@/data/reload-on-return';
import type { CreatedInvoice, Item, Sale } from '@/data/types';
import { invoiceNumberText, money } from '@/format';
import { cn } from '@/lib/utils';
import { CustomerSheet } from '@/forms/customer-sheet';
import { ItemSheet } from '@/forms/item-sheet';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { motion } from '@/ui/motion';
import { Sheet, useKeyboardHeight } from '@/ui/sheet';
import { SafeAreaView } from '@/ui/tab-screen';
import { Tile } from '@/ui/list';
import { billTotalError, readPaise, rupeesText } from '@/numbers';
import { ErrorCard } from '@/ui/feedback';
import { BillView, OpenStockButton } from './bill-view';
import { priceChanges, type PriceChangeInput } from './after-save';
import { CheckStep, type DetailSheet } from './check-step';
import { CustomerStep } from './customer-step';
import {
  addStockItem,
  billTotal,
  changeLine,
  createPayload,
  customerTitle,
  customerFromRecord,
  editPayload,
  subtotal,
  type BillCustomer,
  type BillMode,
  type CreateAttempt,
  type CustomLine,
  type Draft,
  type EditAttempt,
  type Line,
} from './draft';
import { billNumberError, invoiceNumberStatus } from './invoice-number';
import { ItemsBar } from './items-bar';
import {
  restoreLine,
  undoRemovalByAdding,
  type RemovedLine,
} from './line-edits';
import {
  BarToast,
  BottomBar,
  LabelWithAmount,
  StepBar,
  type Measurable,
} from './parts';
import { blankCustomLine, DateSheet, LineSheet, TextSheet } from './sheets';
import { StockView } from './stock-view';

type Step = 0 | 1 | 2;
// Step 0 shows either the bill's lines or the stock picker; the picker's search ends with it.
type ItemsView =
  | { kind: 'bill' }
  | { kind: 'stock'; initialSearch: string; autoFocus: boolean };
// The bill's top padding (pt-5): a field scrolled into view keeps this gap under the step bar.
const contentTop = 20;
const undoMilliseconds = 5000;

function lineKeys(lines: Line[]): ReadonlySet<string> {
  return new Set(lines.map((line) => line.key));
}

// What the failure sheet offers: only a failure that sending again can cure offers Try again.
type FailureAction = 'tryAgain' | 'changeNumber' | 'backToBill';
type Failure = { title: string; message: string; action: FailureAction };
type ApiError = { status: unknown; message: string; code?: string };

function canSendAgain(error: ApiError) {
  return (
    isResultUnknown(error) ||
    (typeof error.status === 'number' && error.status >= 500)
  );
}

function toApiError(error: {
  status?: unknown;
  message?: string;
  code?: string;
}): ApiError {
  return {
    status: 'status' in error ? error.status : 'CUSTOM_ERROR',
    message: error.message ?? 'The bill was not saved. Try again.',
    code: error.code,
  };
}

const pendingFailure: Failure = {
  title: 'Invoice not confirmed',
  message:
    'The last Generate got no reply, so the invoice may already be made. Try again opens it, or makes it once. Your bill is still here.',
  action: 'tryAgain',
};
const pendingEditFailure: Failure = {
  title: 'Changes not confirmed',
  message:
    'The last save got no reply, so your changes may already be saved. Try again saves them once. Your changes are still here.',
  action: 'tryAgain',
};

function useInvoiceNumber(draft: Draft, mode: BillMode) {
  const usesNextNumber = mode.kind === 'new' && draft.invoiceNumber === null;
  const next = api.useNextInvoiceNumberQuery(undefined, {
    skip: !usesNextNumber,
  });
  useReloadOnReturn(() => {
    if (usesNextNumber) next.refetch();
  });
  return {
    ...invoiceNumberStatus(draft.invoiceNumber, {
      currentData: next.currentData,
      isFetching: next.isFetching,
      error: next.error && {
        message:
          'Could not get the next invoice number. ' +
          (next.error.message ?? ''),
      },
    }),
    refetch: usesNextNumber ? next.refetch : undefined,
  };
}

export function BillFlow({
  draft,
  mode,
  update,
  initialStep,
  attempt = null,
  setAttempt,
  onCreated,
  onEdited,
  onReload,
  restored = false,
  onStartOver,
}: {
  draft: Draft;
  mode: BillMode;
  update: (change: (draft: Draft) => Draft) => void;
  initialStep: Step;
  attempt?: CreateAttempt | null;
  setAttempt?: (attempt: CreateAttempt | null) => void;
  onCreated?: (invoice: CreatedInvoice, changes: PriceChangeInput[]) => void;
  onEdited?: (invoice: Sale, changes: PriceChangeInput[]) => void;
  onReload?: (reason: string) => void;
  /** Set when the screen opened on a bill left unsaved earlier. */
  restored?: boolean;
  onStartOver?: () => void;
}) {
  const editing = mode.kind === 'edit';
  const [step, setStep] = useState<Step>(initialStep);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [itemsView, setItemsView] = useState<ItemsView>(
    draft.lines.length === 0
      ? { kind: 'stock', initialSearch: '', autoFocus: false }
      : { kind: 'bill' }
  );
  // The lines the bill had when the worker last left it; any other line is new to them.
  const [seenLines, setSeenLines] = useState(() => lineKeys(draft.lines));
  const inStock = step === 0 && itemsView.kind === 'stock';
  const [line, setLine] = useState<{ line: Line; isNew?: boolean } | null>(
    null
  );
  const [itemSheet, setItemSheet] = useState(false);
  const [customerSheet, setCustomerSheet] = useState(false);
  const [detail, setDetail] = useState<DetailSheet | null>(null);
  const [problem, setProblem] = useState<string>();
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set());
  const [failure, setFailure] = useState<Failure | undefined>(
    attempt ? pendingFailure : undefined
  );
  const sending = useRef(false);
  // A new bill keeps its unconfirmed send as the attempt, outside this screen; an edit keeps it here.
  const [editAttempt, setEditAttempt] = useState<EditAttempt | null>(null);
  const [finished, setFinished] = useState(false);
  const locked = attempt !== null || editAttempt !== null;
  const scroll = useRef<ScrollViewInstance>(null);
  const scrollBox = useRef<React.ComponentRef<typeof View>>(null);
  const scrollY = useRef(0);
  // Set when the bill has a new line to show; it stays at its end through layout changes until the worker touches it.
  const showsNewLine = useRef(false);
  const stepScrollY = useRef<Partial<Record<Step, number>>>({});
  const [removed, setRemoved] = useState<RemovedLine | null>(null);
  const keyboardHeight = useKeyboardHeight();
  const [hiddenAmount, setHiddenAmount] = useState<string | null>(null);
  const [create, created] = api.useCreateInvoiceMutation();
  const [save, saved] = api.useUpdateInvoiceMutation();
  const busy = created.isLoading || saved.isLoading;
  // An edit may keep a deleted customer (the server refuses only a higher due); a new bill may not.
  const chosenCustomer = api.useCustomerQuery(draft.customer?.id ?? '', {
    skip: editing || !draft.customer,
  });
  const deletedCustomerNotice =
    draft.customer && chosenCustomer.currentData && isCustomerDeleted(chosenCustomer.currentData)
      ? customerTitle(draft.customer) + ' was deleted. Choose another customer for this bill.'
      : undefined;
  const invoiceNumber = useInvoiceNumber(draft, mode);
  const shownNumber = attempt?.payload.invoiceNumber ?? invoiceNumber.number;

  // While a Generate has no answer, the bill stays exactly as sent: only Try again or close.
  function unlessLocked<T extends unknown[]>(action: (...args: T) => void) {
    return (...args: T) => {
      if (locked) setFailure(editing ? pendingEditFailure : pendingFailure);
      else action(...args);
    };
  }

  const [restoredNotice, setRestoredNotice] = useState(restored);
  const [barHeight, setBarHeight] = useState(0);
  useEffect(() => {
    if (!restoredNotice) return;
    const timer = setTimeout(() => setRestoredNotice(false), undoMilliseconds);
    return () => clearTimeout(timer);
  }, [restoredNotice]);

  useEffect(() => {
    if (!removed) return;
    const timer = setTimeout(() => setRemoved(null), undoMilliseconds);
    return () => clearTimeout(timer);
  }, [removed]);

  const showStep = useCallback(
    (next: Step) => {
      stepScrollY.current[step] = scrollY.current;
      showsNewLine.current = false;
      setSeenLines(lineKeys(draft.lines));
      setItemsView({ kind: 'bill' });
      const y = next > step ? 0 : stepScrollY.current[next] ?? 0;
      setDirection(next > step ? 1 : -1);
      setStep(next);
      requestAnimationFrame(() =>
        scroll.current?.scrollTo({ y, animated: false })
      );
    },
    [step, draft.lines]
  );

  const showBill = useCallback(() => {
    const lastLine = draft.lines[draft.lines.length - 1];
    if (lastLine && !seenLines.has(lastLine.key)) showsNewLine.current = true;
    Keyboard.dismiss();
    setDirection(-1);
    setItemsView({ kind: 'bill' });
  }, [draft.lines, seenLines]);

  function openStock(initialSearch: string, autoFocus: boolean) {
    showsNewLine.current = false;
    setProblem(undefined);
    setSeenLines(lineKeys(draft.lines));
    setDirection(1);
    setItemsView({ kind: 'stock', initialSearch, autoFocus });
  }

  function go(next: Step) {
    if (locked && next !== 2) {
      setFailure(editing ? pendingEditFailure : pendingFailure);
      return;
    }
    showStep(next);
    setProblem(undefined);
  }

  const hasLines = draft.lines.length > 0;
  const back = useCallback(() => {
    if (busy) return true;
    if (locked) return false;
    if (inStock && hasLines) {
      showBill();
      return true;
    }
    if (editing && step !== 2) {
      showStep(2);
      return true;
    }
    if (!editing && step > 0) {
      showStep((step - 1) as Step);
      return true;
    }
    return false;
  }, [busy, editing, locked, inStock, hasLines, step, showStep, showBill]);

  /** Scrolls the bill so `target` sits inside the visible area, never so far that `keepInView` leaves the top. */
  function scrollIntoView(target: Measurable, keepInView: Measurable) {
    scrollBox.current?.measureInWindow((_x, boxTop, _width, height) => {
      // The keyboard and the notice bar cover the bill instead of shrinking it.
      const keyboardTop = Keyboard.metrics()?.screenY ?? Infinity;
      const top = boxTop + contentTop;
      const bottom = Math.min(boxTop + height - barHeight, keyboardTop) - 12;
      target.measureInWindow((_left, targetY, _w, targetHeight) => {
        keepInView.measureInWindow((_l, keepY) => {
          const below = targetY + targetHeight - bottom;
          // A target taller than the visible area keeps its top in view; its end is cut instead.
          const room = Math.max(Math.min(keepY, targetY) - top, 0);
          const change =
            below > 0 ? Math.min(below, room) : Math.min(targetY - top, 0);
          if (change !== 0) {
            scroll.current?.scrollTo({
              y: Math.max(scrollY.current + change, 0),
            });
          }
        });
      });
    });
  }

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        back
      );
      return () => subscription.remove();
    }, [back])
  );

  function leave() {
    if (!back()) router.back();
  }

  function pickCustomer(customer: BillCustomer) {
    update((current) => ({ ...current, customer }));
    go(2);
  }

  function scrollToNewLine() {
    if (showsNewLine.current) scroll.current?.scrollToEnd();
  }

  function showNewLine() {
    showsNewLine.current = true;
    showBill();
  }

  function addItem(item: Item) {
    if (undoRemovalByAdding(draft.lines, item._id, removed)) setRemoved(null);
    update((current) => ({
      ...current,
      lines:
        undoRemovalByAdding(current.lines, item._id, removed) ??
        addStockItem(current.lines, item),
    }));
  }

  function setQuantity(target: Line, quantity: number) {
    update((current) => ({
      ...current,
      lines: current.lines.map((candidate) =>
        candidate.key === target.key
          ? changeLine(candidate, { quantity })
          : candidate
      ),
    }));
  }

  function saveLine(changed: Line) {
    if (!draft.lines.some((candidate) => candidate.key === changed.key)) {
      void Haptics.selectionAsync();
      showNewLine();
    }
    update((current) => {
      const exists = current.lines.some(
        (candidate) => candidate.key === changed.key
      );
      return {
        ...current,
        lines: exists
          ? current.lines.map((candidate) =>
              candidate.key === changed.key ? changed : candidate
            )
          : [...current.lines, changed],
      };
    });
  }

  function removeLine(target: Line) {
    // Behind the stock view nobody sees the row slide away, and the picker must offer Add at once.
    if (inStock) finishRemove(target);
    else setLeaving((current) => new Set(current).add(target.key));
  }

  function finishRemove(target: Line) {
    const index = draft.lines.findIndex(
      (candidate) => candidate.key === target.key
    );
    if (index >= 0) setRemoved({ line: target, index });
    update((current) => ({
      ...current,
      lines: current.lines.filter((candidate) => candidate.key !== target.key),
    }));
    setLeaving((current) => {
      const next = new Set(current);
      next.delete(target.key);
      return next;
    });
  }

  function replaceLine(target: Line) {
    openStock(target.name, false);
    finishRemove(target);
  }

  // The search gives up the keyboard first, so it does not come back over the list when the sheet closes.
  function openLine(target: Line) {
    Keyboard.dismiss();
    setLine({ line: target });
  }

  function openCustom(kind: CustomLine['kind']) {
    Keyboard.dismiss();
    setLine({ line: blankCustomLine(kind), isNew: true });
  }

  function openNewItem() {
    Keyboard.dismiss();
    setItemSheet(true);
  }

  function undoRemove() {
    if (!removed) return;
    setRemoved(null);
    update((current) => ({
      ...current,
      lines: restoreLine(current.lines, removed),
    }));
  }

  function check(): string | undefined {
    if (draft.lines.length === 0) {
      go(0);
      return 'Add at least one item or service.';
    }
    if (
      draft.lines.some(
        (candidate) => candidate.kind === 'stock' && candidate.removedFromStock
      )
    ) {
      go(0);
      return 'Remove or replace the items that were removed from stock.';
    }
    if (!draft.customer) {
      go(1);
      return 'Choose a customer for this bill.';
    }
    if (deletedCustomerNotice) {
      go(1);
      return deletedCustomerNotice;
    }
    if (draft.discount > subtotal(draft.lines))
      return 'The discount is more than the subtotal.';
    if (
      mode.kind === 'edit' &&
      billTotal(draft, mode) < Math.round(mode.customerPaid * 100)
    ) {
      return `This bill already has ${money(
        mode.customerPaid
      )} paid, so the total cannot be less than that.`;
    }
    const totalError = billTotalError(billTotal(draft, mode));
    if (totalError) return totalError;
    if (!shownNumber) {
      setDetail('number');
      return 'Set the invoice number.';
    }
  }

  function explain(error: ApiError, isUnconfirmed: boolean): Failure | null {
    if (isUnconfirmed) {
      const reason = isResultUnknown(error)
        ? error.message
        : editing
        ? 'The server did not answer, so it is still not known whether your changes were saved.'
        : 'The server did not answer, so it is still not known whether the invoice was made.';
      return {
        title: editing ? 'Changes not confirmed' : 'Invoice not confirmed',
        message: editing
          ? `${reason} Your changes are still here.`
          : `${reason} If the invoice was made, Try again opens it and never makes a second one. Your bill is still here.`,
        action: 'tryAgain',
      };
    }
    const title = editing ? 'Changes not saved' : 'Invoice not made';
    if (error.status === 409) {
      const removed =
        isItemRemovedFromStock(error) &&
        draft.lines.find(
          (candidate) =>
            candidate.kind === 'stock' &&
            error.message.startsWith(candidate.name + ' ')
        );
      if (removed) {
        update((current) => ({
          ...current,
          lines: current.lines.map((candidate) =>
            candidate.key === removed.key
              ? { ...candidate, removedFromStock: error.message }
              : candidate
          ),
        }));
        go(0);
        return null;
      }
      if (editing && (isChangedElsewhere(error) || isEditKeyReused(error))) {
        onReload?.(error.message);
        return null;
      }
      if (isUsedInvoiceNumber(error)) {
        // A suggested number taken meanwhile is replaced by the next free one.
        invoiceNumber.refetch?.();
        return { title, message: error.message, action: 'changeNumber' };
      }
    }
    if (error.status === 503) {
      return {
        title,
        message:
          'The server is unavailable. Your bill is still here. Trying again is safe.',
        action: 'tryAgain',
      };
    }
    return {
      title,
      message: error.message,
      action: canSendAgain(error) ? 'tryAgain' : 'backToBill',
    };
  }

  function submit() {
    if (sending.current) return;
    setFailure(undefined);
    if (mode.kind === 'new' && attempt) {
      void send(
        attempt.changes,
        () => create(attempt.payload),
        onCreated,
        true
      );
      return;
    }
    if (editAttempt) {
      void send(editAttempt.changes, () => save(editAttempt.payload), onEdited, true);
      return;
    }
    const issue = check();
    setProblem(issue);
    if (issue) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      requestAnimationFrame(() => scroll.current?.scrollToEnd());
      return;
    }
    const changes = priceChanges(draft.lines);
    const number = shownNumber!;
    if (mode.kind === 'edit') {
      const nextEdit = { payload: editPayload(draft, number, mode), changes };
      setEditAttempt(nextEdit);
      void send(changes, () => save(nextEdit.payload), onEdited, false);
      return;
    }
    const next = { payload: createPayload(draft, number), changes };
    setAttempt!(next);
    void send(changes, () => create(next.payload), onCreated, false);
  }

  async function send<Saved extends Sale>(
    changes: PriceChangeInput[],
    request: () => Promise<
      | { data: Saved; error?: undefined }
      | {
          data?: undefined;
          error: { status?: unknown; message?: string; code?: string };
        }
    >,
    onSaved: ((saved: Saved, changes: PriceChangeInput[]) => void) | undefined,
    wasUnconfirmed: boolean
  ) {
    sending.current = true;
    const result = await request();
    sending.current = false;
    if (result.error) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      const error = toApiError(result.error);
      const isUnconfirmed = isSaveUnconfirmed(wasUnconfirmed, error);
      if (!isUnconfirmed) {
        if (editing) setEditAttempt(null);
        else setAttempt!(null);
      }
      setFailure(explain(error, isUnconfirmed) ?? undefined);
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setFinished(true);
    onSaved?.(result.data, changes);
  }

  // Mid-Generate the icon stays as it was: the screen changes as soon as the reply comes.
  const leftIcon =
    (locked && !busy && !finished) ||
    (editing ? step === 2 : step === 0 && !(inStock && hasLines))
      ? X
      : ArrowLeft;
  const count = draft.lines.length;
  const amount = money(
    attempt ? attempt.payload.totalAmount : billTotal(draft, mode) / 100
  );
  const Entering = direction > 0 ? SlideInRight : SlideInLeft;

  return (
    <SafeAreaView edges={['top', 'bottom']} className='bg-background flex-1'>
      {/* While typing, the header steps aside so a search match and its Add button fit above the keyboard. */}
      <View
        className={cn(
          'border-border gap-3.5 border-b px-5',
          // On the bill it stays: coming back late, it would push the new line out of view.
          keyboardHeight > 0 && (inStock || step > 0)
            ? 'h-0 overflow-hidden'
            : 'pb-3 pt-2'
        )}
      >
        {/* The title sits beside Back, so a changing invoice number never moves it. */}
        <View className='flex-row items-center gap-3'>
          <Button
            size='icon'
            variant='outline'
            accessibilityLabel={leftIcon === X ? 'Close' : 'Back'}
            onPress={leave}
          >
            <Icon as={leftIcon} size={22} />
          </Button>
          {editing ? (
            <Text
              variant='label'
              className='flex-1 text-lg'
              accessibilityLabel={
                'Edit bill ' + invoiceNumberText(shownNumber ?? '').spoken
              }
            >
              {'Edit bill ' + invoiceNumberText(shownNumber ?? '').shown}
            </Text>
          ) : (
            // When the title and the number do not fit on one row, the number wraps under the title.
            <View className='min-w-0 flex-1 flex-row flex-wrap items-center justify-between gap-x-3 gap-y-2'>
              <Text variant='label' numberOfLines={1} className='shrink-0 text-lg'>
                New bill
              </Text>
              <Pressable
                accessibilityRole='button'
                accessibilityLabel={
                  'Change invoice number' +
                  (shownNumber ? ', ' + invoiceNumberText(shownNumber).spoken : '')
                }
                onPress={unlessLocked(() => setDetail('number'))}
                className='border-input bg-card min-h-12 max-w-full flex-row items-center gap-1.5 rounded-[14px] border px-3 py-2'
              >
                <Text variant='label' className='min-w-0 shrink tabular-nums'>
                  {shownNumber
                    ? invoiceNumberText(shownNumber).shown
                    : invoiceNumber.loading
                    ? '#…'
                    : 'No.'}
                </Text>
                <Icon as={Pencil} size={16} />
              </Pressable>
            </View>
          )}
        </View>
        <StepBar step={step} />
      </View>
      {step === 0 && !inStock && (
        <OpenStockButton onPress={() => openStock('', true)} />
      )}
      <View ref={scrollBox} collapsable={false} className='flex-1'>
          <ScrollView
            ref={scroll}
            removeClippedSubviews
            // The bill stays built behind the stock view: a long one takes long to build again on each View bill.
            className={cn('flex-1', inStock && 'opacity-0')}
            pointerEvents={inStock ? 'none' : 'auto'}
            importantForAccessibility={inStock ? 'no-hide-descendants' : 'auto'}
            onTouchStart={() => {
              showsNewLine.current = false;
            }}
            onLayout={scrollToNewLine}
            keyboardShouldPersistTaps='handled'
            onScroll={(event) => {
              scrollY.current = event.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={32}
            onContentSizeChange={scrollToNewLine}
            // No side padding: each step pads itself, so the chip row can run to the screen edges.
            contentContainerClassName='gap-4 pt-5'
            // Room under the last customer so any row can scroll above the open keyboard.
            contentContainerStyle={{
              paddingBottom: 32 + barHeight + (step === 1 ? keyboardHeight : 0),
            }}
          >
            <Animated.View
              key={step}
              removeClippedSubviews={step === 0}
              collapsable={false}
              // The bill has no entrance: a slide makes Android leave out its rows, which start off screen.
              entering={
                step === 0 ? undefined : Entering.duration(motion.progress)
              }
            >
              {step === 0 && (
                <BillView
                  draft={draft}
                  mode={mode}
                  isShown={!inStock}
                  seenLines={seenLines}
                  leaving={leaving}
                  openNewItem={openNewItem}
                  openCustom={openCustom}
                  onOpen={openLine}
                  onQuantity={setQuantity}
                  onRemove={removeLine}
                  onReplace={replaceLine}
                  onGone={finishRemove}
                />
              )}
              {step === 1 && (
                <CustomerStep
                  draft={draft}
                  mode={mode}
                  onPick={pickCustomer}
                  onNewCustomer={() => setCustomerSheet(true)}
                  onShowItems={() => go(0)}
                  scrollToTop={() => scroll.current?.scrollTo({ y: 0 })}
                  scrollIntoView={scrollIntoView}
                  deletedCustomerNotice={deletedCustomerNotice}
                />
              )}
              {step === 2 && (
                <CheckStep
                  draft={draft}
                  mode={mode}
                  onCustomer={() => go(1)}
                  onItems={() => go(0)}
                  onLine={unlessLocked((target: Line) =>
                    setLine({ line: target })
                  )}
                  leaving={leaving}
                  finishRemove={finishRemove}
                  onDetail={unlessLocked(setDetail)}
                  invoiceNumber={shownNumber}
                />
              )}
            </Animated.View>
            {step === 2 && invoiceNumber.error && invoiceNumber.refetch && (
              <View className='px-5'>
                <ErrorCard
                  error={invoiceNumber.error}
                  retry={invoiceNumber.refetch}
                  isRetrying={invoiceNumber.loading}
                />
              </View>
            )}
            {/* The customer step shows the deleted-customer sentence at its top, in view; not again under the list. */}
            {problem && problem !== deletedCustomerNotice && (
              <View className='flex-row items-start gap-2 px-5'>
                <Icon as={TriangleAlert} size={18} className='text-red mt-0.5' />
                <Text
                  accessibilityLiveRegion='polite'
                  className='text-red flex-1'
                >
                  {problem}
                </Text>
              </View>
            )}
          </ScrollView>
        {inStock && (
          <Animated.View
            className='bg-background absolute inset-0'
            entering={Entering.duration(motion.progress)}
          >
            <StockView
              lines={draft.lines}
              mode={mode}
              initialSearch={itemsView.initialSearch}
              autoFocus={itemsView.autoFocus}
              roomBelow={barHeight}
              openNewItem={openNewItem}
              openCustom={openCustom}
              onAdd={(item) => {
                addItem(item);
                void Haptics.selectionAsync();
              }}
              onQuantity={setQuantity}
              onOpen={openLine}
              onRemove={removeLine}
            />
          </Animated.View>
        )}
        <BarToast
          onHeightChange={setBarHeight}
          toast={
            removed
              ? {
                  message: 'Line removed.',
                  action: 'Undo',
                  onAction: undoRemove,
                }
              : restoredNotice
              ? {
                  message: 'Unsaved bill restored.',
                  action: 'Start over',
                  onAction: () => {
                    setRestoredNotice(false);
                    onStartOver?.();
                  },
                }
              : null
          }
        />
      </View>
      {step === 0 && (
        <ItemsBar
          count={count}
          amount={amount}
          compact={inStock && keyboardHeight > 0}
          label={inStock ? 'View bill' : editing ? 'Done' : 'Next'}
          onPress={
            inStock
              ? showBill
              : () =>
                  go(
                    editing || (draft.customer && !deletedCustomerNotice)
                      ? 2
                      : 1
                  )
          }
        />
      )}
      {/* The keyboard covers the screen instead of shrinking it, so the bar is lifted above it. */}
      {inStock && <View style={{ height: keyboardHeight }} />}
      {step === 2 && (
        <BottomBar>
          {hiddenAmount === amount && (
            <View className='flex-row flex-wrap items-baseline justify-between gap-x-2'>
              <Text variant='label'>Total</Text>
              <Text variant='amount'>{amount}</Text>
            </View>
          )}
          <Button busy={busy} className='overflow-hidden' onPress={submit}>
            <Icon as={FileText} size={22} />
            <LabelWithAmount
              words={editing ? 'Save changes' : 'Generate invoice'}
              amount={amount}
              onAmountHidden={setHiddenAmount}
            />
          </Button>
          <Text
            variant='hint'
            textBreakStrategy='balanced'
            className='text-center text-[13px]'
          >
            {editing
              ? 'Stock moves only if you changed\u00a0the\u00a0items.'
              : 'Stock goes down now. You can take payment next,\u00a0or\u00a0later.'}
          </Text>
        </BottomBar>
      )}

      <LineSheet
        line={line?.line ?? null}
        isNew={line?.isNew}
        onClose={() => setLine(null)}
        onSave={saveLine}
        onRemove={removeLine}
      />
      <ItemSheet
        open={itemSheet}
        saveLabel='Add to stock and bill'
        note='Goes into stock and onto this bill.'
        onClose={() => setItemSheet(false)}
        onSaved={(item) => {
          addItem(item);
          showNewLine();
        }}
      />
      <CustomerSheet
        open={customerSheet}
        saveLabel='Save and use on this bill'
        onClose={() => setCustomerSheet(false)}
        onSaved={(customer) => pickCustomer(customerFromRecord(customer))}
      />
      <TextSheet
        open={detail === 'number'}
        title='Change invoice number'
        label='Invoice number'
        initial={shownNumber ?? ''}
        help={invoiceNumber.error?.message}
        validate={billNumberError}
        onClose={() => setDetail(null)}
        onSave={(value) =>
          update((current) => ({ ...current, invoiceNumber: value.trim() }))
        }
      />
      <TextSheet
        open={detail === 'discount'}
        title='Discount'
        label='Discount on this bill'
        keyboard='decimal-pad'
        initial={draft.discount ? rupeesText(draft.discount) : ''}
        help={'Subtotal is ' + money(subtotal(draft.lines) / 100) + '.'}
        validate={(value) => {
          if (!value.trim()) return;
          const discount = readPaise(value, { aboveZero: false });
          if (discount.value === undefined) return discount.error;
          if (discount.value > subtotal(draft.lines))
            return (
              'The discount cannot be more than the subtotal, ' +
              money(subtotal(draft.lines) / 100) +
              '.'
            );
        }}
        onClose={() => setDetail(null)}
        onSave={(value) =>
          update((current) => ({
            ...current,
            discount: value.trim()
              ? readPaise(value, { aboveZero: false }).value!
              : 0,
          }))
        }
      />
      <TextSheet
        open={detail === 'vehicle'}
        title='Vehicle number'
        label='Vehicle number'
        initial={draft.vehicleNumber}
        onClose={() => setDetail(null)}
        onSave={(value) =>
          update((current) => ({
            ...current,
            vehicleNumber: value.trim().toUpperCase(),
          }))
        }
      />
      <TextSheet
        open={detail === 'note'}
        title='Note'
        label='Note'
        help='Kept with the bill. Not printed.'
        multiline
        initial={draft.notes}
        onClose={() => setDetail(null)}
        onSave={(value) => update((current) => ({ ...current, notes: value }))}
      />
      <DateSheet
        open={detail === 'date'}
        value={draft.invoiceDate}
        onClose={() => setDetail(null)}
        onSave={(invoiceDate) =>
          update((current) => ({ ...current, invoiceDate }))
        }
      />
      <Sheet
        open={!!failure}
        title={failure?.title ?? ''}
        onClose={() => setFailure(undefined)}
        footer={
          <View className='gap-2.5'>
            {failure?.action === 'tryAgain' && (
              <Button busy={busy} onPress={submit}>
                <Icon as={RotateCw} size={22} />
                <Text>Try again</Text>
              </Button>
            )}
            {failure?.action === 'changeNumber' && (
              <Button
                onPress={() => {
                  setFailure(undefined);
                  setDetail('number');
                }}
              >
                <Text>Change invoice number</Text>
              </Button>
            )}
            <Button
              variant={
                failure?.action === 'backToBill' ? 'default' : 'secondary'
              }
              onPress={() => setFailure(undefined)}
            >
              <Text>Back to bill</Text>
            </Button>
          </View>
        }
      >
        <Tile className='bg-rose rounded-full'>
          <Icon as={TriangleAlert} size={22} className='text-red' />
        </Tile>
        <Text accessibilityLiveRegion='polite'>{failure?.message}</Text>
      </Sheet>
    </SafeAreaView>
  );
}
