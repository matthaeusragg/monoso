import { AccountButton, AccountText } from '@/components/account/account-page';
import { GroupRow } from '@/components/groups/group-row';
import { FieldError } from '@/components/groups/ledger-fields';
import { HeaderIconButton } from '@/components/navigation/header-icon-button';
import StandardScreen from '@/components/screens/standard-screen';
import { className } from '@/constants/classNames';
import { useCurrencySelection } from '@/context/currency-selection';
import { currencies, currencyCatalog } from '@/services/groups/currencies';
import { currencyCode } from '@/services/groups/money';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import TextInput from '@/components/elements/themed-text-input';

const customCurrencyKey = 'monoso.custom-currencies.v1';
type Currency = readonly [code: string, name: string, symbol: string];

export default function CurrencyPickerScreen() {
  const { request } = useCurrencySelection();
  const router = useRouter();
  const navigation = useNavigation();
  const selected = request?.selected ?? '';

  function back() {
    if (router.canGoBack()) router.back();
    else router.replace('/groups');
  }

  function onSelect(code: string) {
    request?.onSelect(code);
    back();
  }

  const [query, setQuery] = useState('');
  const [custom, setCustom] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(customCurrencyKey).then(value => {
      const parsed: unknown = value && JSON.parse(value);
      if (active && Array.isArray(parsed)) setCustom(parsed.filter(code => typeof code === 'string'));
    }).catch(() => {
      if (active) setError('Couldn’t load saved custom currencies.');
    }).finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, []);

  const extra = [...new Set([...custom, selected].filter(code => code && !currencyCatalog.has(code)))].sort();
  const options: Currency[] = [...currencies, ...extra.map(code => [code, 'Custom currency', ''] as const)];
  const search = query.trim().toLocaleLowerCase();
  const results = options.filter(row => row.some(value => value.toLocaleLowerCase().includes(search)));
  const proposed = query.trim().toUpperCase();
  const canAdd = loaded && /^[A-Z][A-Z0-9]{2,7}$/.test(proposed) && !options.some(([code]) => code === proposed);

  async function add() {
    setSaving(true);
    setError('');
    try {
      const code = currencyCode(proposed);
      await AsyncStorage.setItem(customCurrencyKey, JSON.stringify([...extra, code]));
      if (navigation.isFocused()) onSelect(code);
    } catch {
      setError('Couldn’t save the custom currency. Try again.');
    } finally { setSaving(false); }
  }

  return <StandardScreen title="Choose currency" leading={
    <HeaderIconButton label="Back" icon="arrow.left" onPress={back} />
  }>
    {request ? <View className="flex-1 gap-2">
      <TextInput className={className.input.textinput} accessibilityLabel="Search currencies" placeholder="Search name, code, or symbol"
        value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" />
      {canAdd && <View className="mb-2 gap-1">
        <AccountButton title={`Add ${proposed}`} busy={saving} onPress={() => void add()} />
        <Text className={className.text.note}>Custom currencies use two decimal places.</Text>
      </View>}
      <FieldError message={error} />
      <FlatList data={results} keyExtractor={([code]) => code} keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<AccountText>Enter a currency name or a custom code with 3–8 letters or digits.</AccountText>}
        renderItem={({ item: [code, name, symbol] }) => <GroupRow onPress={() => onSelect(code)}>
          <View className="flex-row items-center gap-3">
            <Text className={`${className.text.subheading} flex-1`}>{name}</Text>
            <Text className={className.text.paragraph}>{code}{symbol && ` · ${symbol}`}</Text>
            {selected === code && <Text accessibilityLabel="Selected" className={className.text.subheading}>✓</Text>}
          </View>
        </GroupRow>} />
    </View> : <AccountText>Open the currency picker from a currency field.</AccountText>}
  </StandardScreen>;
}
