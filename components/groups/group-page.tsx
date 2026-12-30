import { AccountButton, AccountText } from '@/components/account/account-page';
import { HeaderIconButton } from '@/components/navigation/header-icon-button';
import StandardScreen from '@/components/screens/standard-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { className } from '@/constants/classNames';
import { useAccount } from '@/context/account-context';
import { groupNameLimit } from '@/services/groups/model';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, Text, View } from 'react-native';
import TextInput from '@/components/elements/themed-text-input';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const useGroups = () => useAccount().groups;
export const groupDate = (time?: number) => time === undefined ? 'Never' : new Date(time).toLocaleString();

export function useGroupAction() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(action: () => Promise<unknown>) {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
      return true;
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Something went wrong. Try again.');
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return { busy, error, submit };
}

export function confirmGroupChange(title: string, message: string, action: string, confirmed: () => void) {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: action, style: 'destructive', onPress: confirmed },
  ]);
}

export function GroupPanel({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return <View className={`${className.card} gap-3 p-4`}>
    {action ? <View className="flex-row items-center gap-2">
      <Text className={`${className.text.subheading} flex-1`}>{title}</Text>
      {action}
    </View> : !!title && <Text className={className.text.subheading}>{title}</Text>}
    {children}
  </View>;
}

export function GroupNameField({ label, value, onChangeText, disabled = false }:
  { label: string; value: string; onChangeText: (value: string) => void; disabled?: boolean }) {
  return <View>
    <Text className={className.text.subheading2}>{label}</Text>
    <TextInput className={className.input.textinput} accessibilityLabel={label} value={value}
      onChangeText={onChangeText} editable={!disabled} maxLength={groupNameLimit} />
  </View>;
}

export function GroupPage({ title, subtitle, headingSize = 'heading2', headerActions, children, message, error, leading, onBack, floatingAction }: {
  title: string; subtitle?: string; headingSize?: 'heading1' | 'heading2'; headerActions?: ReactNode;
  children?: ReactNode; message?: string; error?: string; leading?: ReactNode; onBack?: () => void; floatingAction?: ReactNode;
}) {
  const groups = useGroups();
  const theme = useAppTheme();
  const { watchGroups } = groups;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  useFocusEffect(watchGroups);

  function back() {
    if (onBack) onBack();
    else if (router.canGoBack()) router.back();
    else router.replace('/groups');
  }

  return <StandardScreen title={title} subtitle={subtitle} headingSize={headingSize} headerActions={headerActions} leading={leading ??
    <HeaderIconButton label="Back" icon="arrow.left" onPress={back} />}>
    {groups.offline && <View className="mb-3">
      <GroupPanel title="Offline">
        <AccountText>Last successful sync: {groupDate(groups.cache.lastSyncedAt)}</AccountText>
        <AccountText>Last sync attempt: {groupDate(groups.cache.lastAttemptAt)}</AccountText>
        <AccountText>Next sync attempt: {groups.nextAttemptAt === undefined ? 'On reconnect' : groupDate(groups.nextAttemptAt)}</AccountText>
        <AccountText>Unsynced changes: {groups.queued ? 'Yes' : 'No'}</AccountText>
      </GroupPanel>
    </View>}
    <View className="flex-1">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + (floatingAction ? 136 : 88) }}
        refreshControl={groups.enabled ? <RefreshControl refreshing={groups.syncing} onRefresh={groups.refresh}
          colors={[theme.content.accent]} tintColor={theme.content.accent} progressBackgroundColor={theme.surface.elevated} /> : undefined}>
        <View className="gap-3">
          {!groups.enabled && <AccountText>Group access is available in configured iOS and Android builds.</AccountText>}
          {groups.enabled && !groups.loaded && !groups.notice && <ActivityIndicator color={theme.content.accent} accessibilityLabel="Loading groups" />}
          {!groups.offline && groups.queued && <AccountText>Pending sync</AccountText>}
          {!!groups.notice && <Text accessibilityLiveRegion="polite" className={className.text.paragraph}>{groups.notice}</Text>}
          {!!(error || message) && <Text accessibilityLiveRegion="polite" className={error ? `text-sm ${className.text.error}` : className.text.note}>{error || message}</Text>}
          {children}
        </View>
      </ScrollView>
      {floatingAction && <View className="absolute right-3" style={{ bottom: insets.bottom + 16 }} pointerEvents="box-none">
        {floatingAction}
      </View>}
    </View>
  </StandardScreen>;
}

export function useGroupEntry() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const groups = useGroups();
  const router = useRouter();
  const group = groups.groups.find(item => item.id === id);
  const previous = useRef<{ id: string; scope?: string; leaving?: boolean } | null>(null);
  const leaving = group?.leaving;

  useEffect(() => {
    if (group) {
      previous.current = { id, scope: groups.scope, leaving };
    } else if (previous.current?.id === id && (groups.loaded || groups.scope !== previous.current.scope)) {
      const notice = previous.current.leaving ? 'You left the group.' : 'You no longer have access to this group.';
      previous.current = null;
      router.dismissTo({ pathname: '/groups', params: { notice } });
    }
  }, [group, id, groups.scope, groups.loaded, leaving, router]);

  return { group, groups };
}

export function GroupMissing() {
  const groups = useGroups();
  const router = useRouter();
  return <GroupPage title="Group">
    {groups.enabled && groups.loaded && <AccountText>{groups.cache.lastSyncedAt
      ? 'This group is unavailable for your current membership.' : 'This group has yet to sync on this device.'}</AccountText>}
    <AccountButton title="Back to Groups" onPress={() => router.dismissTo('/groups')} />
  </GroupPage>;
}
