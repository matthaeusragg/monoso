import colors, { resolveThemeScheme } from '@/constants/nativewindColors';
import { useColorScheme } from './use-color-scheme';

export function useThemeScheme() {
  return resolveThemeScheme(useColorScheme());
}

export function useAppTheme() {
  return colors[useThemeScheme()];
}
