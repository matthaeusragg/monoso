import { useAppTheme } from '@/hooks/use-app-theme';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { SymbolWeight } from 'expo-symbols';
import { ComponentProps } from 'react';
import { OpaqueColorValue } from 'react-native';

// Allow mapping to either MaterialIcons or MaterialCommunityIcons
type MaterialIconName =
  | ComponentProps<typeof MaterialIcons>['name']
  | ComponentProps<typeof MaterialCommunityIcons>['name'];

type IconSymbolName = keyof typeof MAPPING;

/**
 * Add your SF Symbols → Material Icons/MCI mappings here.
 */
const MAPPING = {
  'house.fill': 'home',
  'paperplane.fill': 'send',
  'chevron.left.forwardslash.chevron.right': 'code',
  'chevron.right': 'chevron-right',
  'chart.bar.fill': 'bar-chart',
  'list.fill': 'list',
  'pie-chart.fill': 'pie-chart',
  'line.3.horizontal': 'menu',
  'pencil': 'edit',
  'trash': 'delete-outline', // MCI icon
  'save': 'save',
  'square.and.arrow.down': 'file-import', // MCI icon
  'document-text-outline' : 'file-document-outline',
  'settings' : 'settings',
  'chevron.down' : 'chevron-down',
  'chevron.up' : 'chevron-up',
  'person.crop.circle': 'account-circle',
  'arrow.left': 'arrow-back',
  'ellipsis': 'more-vert',
  'eye': 'visibility',
  'eye.slash': 'visibility-off',
  'person.3.fill': 'people',
  'plus': 'add',
  'link': 'link',
  'gearshape': 'settings',
  'checkmark': 'done',
  'square.and.arrow.up': 'share',
  'doc.on.doc': 'content-copy',
  'xmark.circle': 'cancel',
} satisfies Record<string, MaterialIconName>;

type IconSymbolProps = {
  name: IconSymbolName;
  weight?: SymbolWeight;
  size?: number;
  color?: string | OpaqueColorValue;
} & Omit<ComponentProps<typeof MaterialIcons>, 'name'> &
  Omit<ComponentProps<typeof MaterialCommunityIcons>, 'name'>;

/**
 * Cross-platform icon component:
 * - iOS: uses SF Symbols automatically (via expo-symbols)
 * - Android/web: uses MaterialIcons or MaterialCommunityIcons
 */
export function IconSymbol({ name, size = 24, color, ...restProps }: IconSymbolProps) {
  const theme = useAppTheme();
  const iconName = MAPPING[name];

  // Determine which icon set the mapped name belongs to
  const isCommunityIcon = !!Object.hasOwn(MaterialCommunityIcons.glyphMap, iconName);

  const IconComponent = isCommunityIcon ? MaterialCommunityIcons : MaterialIcons;

  return (
    <IconComponent
      name={iconName as any}
      size={size}
      color={color ?? theme.content.primary}
      {...restProps}
    />
  );
}
