import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import Search from 'lucide-react-native/icons/search';
import X from 'lucide-react-native/icons/x';
import { color, ui } from './theme';

/** The typed text, and the search sent to the server once typing pauses. */
export function useSearch() {
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const input = text.trim();
  useEffect(() => {
    const timer = setTimeout(() => setSearch(input), input ? 250 : 0);
    return () => clearTimeout(timer);
  }, [input]);
  return {
    text,
    setText,
    search,
    typing: search !== input,
    clear: () => setText(''),
  };
}

export function SearchBox({
  label,
  placeholder,
  search,
  busy,
}: {
  label: string;
  placeholder: string;
  search: ReturnType<typeof useSearch>;
  busy?: boolean;
}) {
  return (
    <View
      style={[ui.row, ui.card, { borderRadius: 14, paddingHorizontal: 14 }]}
    >
      <Search color={color.subtle} size={22} />
      <TextInput
        accessibilityLabel={label}
        placeholder={placeholder}
        placeholderTextColor={color.subtle}
        selectionColor={color.yellow}
        value={search.text}
        onChangeText={search.setText}
        returnKeyType='search'
        autoCorrect={false}
        style={[ui.body, { flex: 1, minHeight: 50, color: color.ink }]}
      />
      {busy && <ActivityIndicator color={color.ink} />}
      {!!search.text && (
        <Pressable
          accessibilityRole='button'
          accessibilityLabel='Clear search'
          onPress={search.clear}
          hitSlop={10}
        >
          <X size={22} color={color.text} />
        </Pressable>
      )}
    </View>
  );
}
