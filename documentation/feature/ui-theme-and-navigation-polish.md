# UI theme and navigation polish

## For you

- **What changes** — Correct dark mode backgrounds and refine the app’s shared controls, analysis layout, screen spacing, and detail headers. Analysis categories and recent transactions become separate full-width cards that follow the home screen’s card style.
- **Scope** — Covers the root and screen surfaces, shared buttons and custom headers, the Analysis tab, account/back controls, transaction details, category keyword editing, and category analysis details. Existing transaction and category behavior stays intact.
- **Decisions to review** — Proposed visual direction: rounded, quieter controls that use the theme’s accent for primary actions and tonal or transparent surfaces for secondary/icon actions; back navigation is a subtle arrow with a transparent hit area. Safe-area insets should be applied dynamically at the screen/header boundary rather than as fixed top offsets. Confirm this direction before implementation if you prefer a different button treatment.

## Implementation details

- **Feature branch** — `feature/ui-theme-and-navigation-polish`
- **Base and pull request target** — `develop`
- **Repo context** — Theme tokens and navigation theme: `constants/nativewindColors.ts`, `app/_layout.tsx`, `constants/classNames.ts`. Shared home cards: `components/containers/card.tsx`, `components/containers/card-masonry.tsx`, `app/(tabs)/index.tsx`. Analysis: `app/(tabs)/(analysis)/analysis.tsx`, `components/charts/donut-chart.tsx`, `components/containers/recent-transactions-list.tsx`. Shared header and leading control: `components/elements/custom-header.tsx`, `components/navigation/header-icon-button.tsx`. Detail screens: `components/screens/transaction-details-screen.tsx`, `app/categories/[id].tsx`, `app/(tabs)/(analysis)/category/[id].tsx`, and `app/(tabs)/(analysis)/_layout.tsx`. Safe-area support is already installed via `react-native-safe-area-context`.
- **Behavior and constraints** — Keep light mode appearance and all current actions, labels, accessibility roles, and navigation outcomes. Theme canvas, safe-area background, cards, and controls must use the active color scheme consistently. Use safe-area context values so the header starts below the device status bar/notch on different phones; avoid hard-coded top spacing. Use the existing home card surface, outline, radius, and spacing language for both Analysis cards. The category-analysis route should render the same custom header treatment used by other app screens instead of the default stack header. Back controls should retain an accessible label and an adequate touch target despite the visually transparent treatment.

### Acceptance criteria

- In dark mode, the app canvas and screen backgrounds use the dark theme surface/background tokens; light mode continues to use the light tokens. This holds on tab screens and pushed detail screens, including areas around safe-area insets.
- Shared buttons have a consistent modern rounded treatment. Primary actions remain visually distinct; secondary and icon actions use quieter theme-aware surfaces without reducing touch target or legibility.
- The Analysis tab shows the donut chart and category legend together in one full-width card, and recent transactions in a separate full-width card. Both cards match the home screen’s visual language, remain usable on narrow screens, and preserve chart/category and transaction navigation.
- The account and back controls have clear spacing on their right side before the header title or adjacent content, while remaining fully visible and easy to reach.
- Transaction details and category keyword screens place their custom headers below the device’s status bar/notch using dynamic safe-area insets. Content remains usable on devices with differing inset sizes and orientations.
- Category analysis details use the custom header, including the subtle transparent arrow back control. The native default “sidelayer” header is not shown alongside it.
- Header titles and action buttons remain visible and usable on narrow screens, and existing save/delete/back behavior continues to work.

### Verification

Manually inspect light and dark themes on Home, Analysis, Category Analysis, Transaction Details, and Category Keywords screens. Check a device/simulator with a top inset and a narrow layout; verify headers stay below system UI and controls remain reachable. Confirm both Analysis cards fill the content width and preserve their existing navigation. Run the existing lint and test commands (`npm run lint`, `npm test`) during implementation if appropriate.
