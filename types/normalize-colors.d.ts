declare module '@react-native/normalize-colors' {
  /** Returns an unsigned RGBA integer for a supported React Native color. */
  export default function normalizeColor(color: string): number | null;
}
