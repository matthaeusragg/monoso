import palette from './themeColors.json';

const navigation = (theme: typeof palette.light | typeof palette.dark) => ({
  primary: theme.accent,
  background: theme.canvas,
  card: theme.raised,
  text: theme.primary,
  border: theme.divider,
  notification: theme.error,
});

const nativewind = (theme: typeof palette.light, onAccent: string) => ({
  theme: navigation(theme),
  content: {
    primary: theme.primary,
    secondary: theme.secondary,
    tertiary: theme.muted,
    disabled: theme.disabled,
    accent: theme.accent,
    onAccent,
    error: theme.error,
    outflow: theme.outflow,
    receivable: theme.receivable,
  },
  surface: {
    main: theme.canvas,
    elevated: theme.raised,
    sunken: theme.inset,
    selected: theme.selected,
    transparent: theme.scrim,
  },
  outline: {
    default: theme.divider,
    control: theme.outline,
    focus: theme.accent,
  },
  shadow: theme.shadow,
  average: theme.average,
  uncategorized: theme.uncategorized,
});

const colors = {
  light: nativewind({ ...palette.light }, palette.light.raised),
  dark: nativewind({ ...palette.dark, disabled: palette.dark.muted }, palette.dark.canvas),
};

export type ThemeScheme = keyof typeof colors;

export function resolveThemeScheme(scheme?: string | null): ThemeScheme {
  return scheme === 'dark' ? 'dark' : 'light';
}

export default colors;
