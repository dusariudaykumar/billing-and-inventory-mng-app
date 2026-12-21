import { cn } from '@/lib/utils';
import { TextInput } from 'react-native';

function Textarea({
  className,
  multiline = true,
  numberOfLines = 8,
  ...props
}: React.ComponentProps<typeof TextInput>) {
  return (
    <TextInput
      className={cn(
        'border-input bg-card font-body text-foreground min-h-24 w-full rounded-[14px] border px-3.5 py-3 text-[17px]',
        props.editable === false && 'opacity-50',
        className
      )}
      placeholderTextColorClassName='accent-muted-foreground'
      selectionColorClassName='accent-yellow'
      multiline={multiline}
      numberOfLines={numberOfLines}
      textAlignVertical='top'
      {...props}
    />
  );
}

export { Textarea };
