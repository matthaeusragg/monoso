import DateTimePickerComponent from '@/components/elements/date-time-picker-component';
import StyledPicker from '@/components/elements/styled-picker';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { className } from '@/constants/classNames';
import colors from '@/constants/nativewindColors';
import type { LedgerMember } from '@/services/groups/ledger';
import { Text, TextInput, TouchableOpacity, useColorScheme, View } from 'react-native';

export function LedgerField({ label, value, onChange, error, inputMode, maxLength, disabled = false }:
  { label: string; value: string; onChange: (value: string) => void; error?: string; maxLength?: number;
    inputMode?: 'decimal' | 'numeric' | 'text'; disabled?: boolean }) {
  return <View className="gap-1">
    <Text className={className.text.subheading2}>{label}</Text>
    <TextInput className={className.input.textinput} accessibilityLabel={label} value={value}
      onChangeText={onChange} inputMode={inputMode} editable={!disabled} maxLength={maxLength}
      autoCapitalize={label.toLowerCase().includes('currency') ? 'characters' : 'sentences'}
      autoCorrect={label === 'Description'} />
    <FieldError message={error} />
  </View>;
}

export function FieldError({ message }: { message?: string }) {
  return message ? <Text accessibilityLiveRegion="polite" className="text-sm font-medium text-light-content-negative dark:text-red-300">{message}</Text> : null;
}

export function LedgerDateField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return <View>
    <Text className={className.text.subheading2}>{label}</Text>
    <DateTimePickerComponent timestamp={new Date(value).toISOString()} setTimestamp={time => onChange(new Date(time).getTime())} />
  </View>;
}

export const financialName = (member: LedgerMember) => member.status === 'former' ? `${member.name} (left)` : member.name;

export function LedgerMemberPicker({ label, value, members, onChange, disabled }: {
  label: string; value: string; members: LedgerMember[]; onChange: (value: string) => void; disabled?: boolean;
}) {
  const missing = value && !members.some(member => member.id === value);
  return <View className="gap-1">
    <Text className={className.text.subheading2}>{label}</Text>
    <StyledPicker accessibilityLabel={label} selectedValue={value} enabled={!disabled}
      onValueChange={item => { if (typeof item === 'string') onChange(item); }}>
      <StyledPicker.Item label="Choose a member" value="" />
      {!!missing && <StyledPicker.Item label="Member no longer available" value={value} />}
      {members.map(member => <StyledPicker.Item key={member.id} label={financialName(member)} value={member.id} />)}
    </StyledPicker>
  </View>;
}

export function LedgerMemberCheck({ label, amount, selected, disabled, onPress }: {
  label: string; amount?: string; selected: boolean; disabled?: boolean; onPress: () => void;
}) {
  const theme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return <TouchableOpacity accessibilityRole="checkbox" accessibilityLabel={amount ? `${label}, ${amount}` : label}
    aria-checked={selected} disabled={disabled} onPress={onPress}
    className="min-h-11 flex-row items-center gap-3">
    <View className={`h-8 w-8 items-center justify-center rounded-lg border-2 ${selected
      ? 'border-light-content-accent bg-light-content-accent dark:border-dark-content-accent dark:bg-dark-content-accent'
      : 'border-light-outline-default dark:border-dark-outline-default'}`}>
      {selected && <IconSymbol name="checkmark" size={20} color={colors[theme].content.onAccent} />}
    </View>
    <Text className={`${className.text.subheading} flex-1`}>{label}</Text>
    {amount && <Text className={className.text.subheading}>{amount}</Text>}
  </TouchableOpacity>;
}
