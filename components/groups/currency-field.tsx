import { FieldError } from '@/components/groups/ledger-fields';
import { RowChevron } from '@/components/groups/group-row';
import { className } from '@/constants/classNames';
import { useCurrencySelection } from '@/context/currency-selection';
import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import TextInput from '@/components/elements/themed-text-input';
import TouchableOpacity from '@/components/elements/themed-touchable-opacity';

function CurrencyControl({ value, onChange, disabled }: { value: string; onChange?: (code: string) => void; disabled?: boolean }) {
  const router = useRouter();
  const { setRequest } = useCurrencySelection();
  const content = <Text className={disabled ? className.text.disabled : className.text.subheading2}>{value || 'Currency'}</Text>;
  if (!onChange) return <View className="min-w-10 items-center">{content}</View>;
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={value ? `Currency, ${value}` : 'Choose currency'}
    disabled={disabled} onPress={() => {
      setRequest({ selected: value, onSelect: onChange });
      router.navigate('/currency-picker');
    }} className={`min-h-12 flex-row items-center gap-1 rounded-xl border px-2.5 ${className.outline.control} ${className.surface.inset} ${className.surface.press}`}>
    {content}<RowChevron />
  </TouchableOpacity>;
}

export function CurrencyField({ label, currency, onCurrency, disabled }: {
  label: string; currency: string; onCurrency: (code: string) => void; disabled?: boolean;
}) {
  return <View className="items-start gap-2">
    <Text className={className.text.subheading2}>{label}</Text>
    <CurrencyControl value={currency} onChange={onCurrency} disabled={disabled} />
  </View>;
}

export function CurrencyAmountField({ label, currency, onCurrency, amount, onAmount, disabled, error }: {
  label: string; currency: string; onCurrency?: (code: string) => void;
  amount: string; onAmount: (value: string) => void; disabled?: boolean; error?: string;
}) {
  return <View>
    <Text className={className.text.subheading2}>{label}</Text>
    <View className="flex-row items-center gap-2">
      <CurrencyControl value={currency} onChange={onCurrency} disabled={disabled} />
      <TextInput className={`${className.input.textinput} flex-1 text-right`} accessibilityLabel={label} value={amount}
        onChangeText={onAmount} inputMode="decimal" editable={!disabled} placeholder="0.00" />
    </View>
    <FieldError message={error} />
  </View>;
}
