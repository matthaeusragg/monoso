import { AccountText } from '@/components/account/account-page';
import { TagButtonRow } from '@/components/containers/tag-button-row';
import { GroupMissing, GroupPage, useGroupEntry } from '@/components/groups/group-page';
import { HeaderIconButton } from '@/components/navigation/header-icon-button';
import { useRouter } from 'expo-router';

export default function GroupDetailsScreen() {
  const { group } = useGroupEntry();
  const router = useRouter();
  if (!group) return <GroupMissing />;
  const params = { id: group.id };

  return <GroupPage title={group.name} headerActions={
    <HeaderIconButton label="Group settings" icon="gearshape"
      onPress={() => router.push({ pathname: '/group/[id]/settings', params })} />
  }>
    <TagButtonRow buttons={[
      { label: 'Members', onPress: () => router.push({ pathname: '/group/[id]/members', params }) },
      { label: 'Activity', onPress: () => router.push({ pathname: '/group/[id]/activity', params }) },
      { label: 'Invitations', onPress: () => router.push({ pathname: '/group/[id]/invitations', params }) },
    ]} />
    {group.leaving && <AccountText>Leaving group · Pending sync</AccountText>}
  </GroupPage>;
}
