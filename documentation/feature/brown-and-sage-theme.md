# Brown and sage color themes

## For you

- **What changes** — Monoso gets an oat-brown light theme with deep sage and a cocoa-brown dark theme with the selected darker sage `#8CB687`. This covers screens, navigation, controls, charts and launch backgrounds.
- **Scope** — Keep the current system-driven theme choice. Give categories coordinated shades in both themes and use their colors in swatches and charts. Financial values keep signs or words that explain the amount. The app icon, favicon, store artwork, and existing splash illustration are outside this feature.
- **Decisions to review** — Use neutral rows with category swatches in place of full-width category fills. Use rust for amounts owed or spending above average, blue for amounts receivable or spending below average, and rose for errors and destructive actions. This updates the red-and-green treatment in the group expenses design. Keep the 20 current color choices and make the existing Gifts sand selectable as well.

![Light and dark examples showing sage actions, financial labels, and the 21 category colors](brown-and-sage-theme-preview.png)

## Implementation details

- **Feature branch** — `feature/brown-and-sage-theme`
- **Base and pull request target** — `develop`
- **Repo context** — The previous [UI polish spec](ui-theme-and-navigation-polish.md) establishes the shared surfaces and controls. The [group expenses spec](group-expenses.md) establishes balance wording, currency display, and existing red/green intent. The audit below references paths from the repository root.
- **Behavior and constraints** — Apply the palette throughout the app, including loading, empty, error, disabled, selected, focused, and pressed states. Preserve existing layout and interaction except for the contrast and meaning changes listed here. Preserve calculation, navigation, category ordering, transaction links, sync and storage behavior.

- **Narrow Home cards** — Recent transaction amounts sit below the name and category when the two-column layout leaves less room for text.

### Palette

The following are app-owned values. Reuse a role through an alias when it shares a value with another role. Use these values at full opacity for meaningful text and control outlines unless the specified composite is itself verified.

| Role | Light | Dark | Use |
| --- | --- | --- | --- |
| Canvas | `#F3E7D8` | `#2C221C` | Screen, safe area, stack transition, native splash background |
| Raised surface | `#FFF8EE` | `#382C24` | Cards, chart surface and donut center, dialogs, popovers, default tab/header background |
| Inset surface | `#EBDECD` | `#241B16` | Secondary controls, grouped input surfaces, CSV header |
| Selected or pressed surface | `#E1E9DD` | `#333F33` | Selected low-emphasis rows, neutral control press feedback and text selection background |
| Primary text | `#342820` | `#F3E7D8` | Body where higher emphasis is needed, titles, inputs, neutral icons |
| Secondary text | `#5D4C40` | `#D3C0B0` | Body, metadata, neutral finance captions, chart axes labels and pointer values |
| Muted text | `#6A574A` | `#C0AA9A` | Footnotes, placeholders and inactive tab labels |
| Disabled text | `#685B50` | `#C0AA9A` | Disabled control label on an inset surface |
| Sage accent | `#406349` | `#8CB687` | Primary button fill, active navigation, focus ring, cursor, progress, actual chart series |
| On accent | `#FFF8EE` | `#2C221C` | Label, icon or checkmark on a solid sage control |
| Divider | `#CDBAA6` | `#544236` | Decorative separators, borders around grouped content, chart grid lines |
| Control outline | `#8B7360` | `#A58F7B` | Input or control boundaries required for recognition, chart axes and off-switch track |
| Error and destructive | `#963E3C` | `#F3AAA5` | Validation text, destructive actions on a neutral surface, navigation notifications |
| Financial outflow or above average | `#8A472D` | `#EFB28E` | Owed amounts and higher spending in the Home comparison |
| Financial receivable or below average | `#2C5A75` | `#9FCEE3` | Amounts owed to someone and lower spending in the Home comparison |
| Average chart series | `#72547F` | `#C9AED5` | Dashed reference line and its legend sample |
| Uncategorized | `#6D645B` | `#ADA196` | Neutral category marker and slice for no recognized category |
| Modal scrim | `#2C221C99` | `#180F0AB3` | Shared dimming behind modal dialogs and the Analysis options menu |
| Shadow | `#34282029` | `#180F0A80` | App-controlled elevation shadows |

Use the outline with a raised thumb in light mode and a canvas-colored thumb in dark mode for the off switch. Use the sage track and on-accent thumb when on. Preserve the native thumb position and its accessible checked state. Use inset plus disabled text for disabled controls instead of dimming an entire row containing a readable label. Use a sage focus ring with a surface-colored gap around a solid sage control. Use a bold label for the active bottom tab. Keep visible underlines or checkmarks for segmented controls, invite choices, and ledger selections. Keep the programmatic selection states. Disabled period chevrons use the disabled ink on the canvas.

The normal contrast ratios for sage against the canvas are 5.56:1 and 6.77:1, and for on-accent text against sage they are 6.43:1 and 6.77:1. Regular text must reach 4.5:1 on its actual background, including chart readouts, as must meaningful captions and placeholders. Essential control boundaries, state indicators and graphical marks must reach 3:1 against adjacent colors. Check the actual composited color for opacity, focus and press states. Decorative separators and shadows can be subtler. Also check grayscale and simulated protanopia and deuteranopia, especially when colors are similar or adjacent. The simulations supplement the WCAG contrast check. [WCAG 2.2 contrast minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [Non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) · [Use of color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) · [Machado simulation model](https://lume.ufrgs.br/bitstream/handle/10183/27630/000751721.pdf#page=1)

### Color ownership and audit

Use a single dependency-free palette file such as `constants/themeColors.json` for app-owned literals, both sets of category shades, and the stable category preset keys. Expose typed theme access in app code and derive NativeWind names and React Navigation colors from the palette. Keep existing NativeWind role names as aliases where they still describe the right role. Share the scheme resolution with inline styles and use explicit `=== 'dark'` behavior, with a light fallback when the scheme is unavailable or before web hydration. Remove old runtime palette tables and default-theme color fallbacks for roles the app can set.

| Area and references | Finding and change |
| --- | --- |
| `constants/nativewindColors.ts`, `constants/classNames.ts`, `tailwind.config.js`, `styles/global.css` | Navigation and surface colors repeat and shared helpers bypass tokens for red and implicit shadows. Derive navigation `primary`, `background`, `card`, `text`, `border`, and `notification` from theme roles. Separate subtle dividers from control boundaries. Theme default app-owned icon/text ink, caret, placeholders, scroll controls where supported, selection and elevation. |
| `App.tsx`, `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, shared screen/header/card components, `app.json`, `app.config.js` | Route and tab colors are configurable, but splash light/dark colors are duplicated in static config and generated native resources. Source splash colors through Expo config and verify fresh prebuild output on Android and iOS, including generated AppTheme tint where the app controls it. Match the root, safe areas and stack background to canvas and ensure system bar foreground remains legible. Leave the adaptive icon configuration and artwork intact. Let the OS own native dialogs, keyboards, system tint and controls where the app has no supported override. |
| `components/input-dialogs/input-dialog.tsx`, `app/(tabs)/analysis.tsx` | Dialogs currently use different scrims, including a light scrim in dark mode and a literal black overlay in Analysis. Use the shared tinted scrim and raised surface. |
| `components/elements/custom-text-input.tsx`, `styled-picker.tsx`, `date-time-picker-component.tsx`, `switch-and-description.tsx`, `components/elements/data-table/table-row.tsx`, `components/account/account-page.tsx`, `components/groups/group-page.tsx`, `app/group/[id]/balances.tsx` | Theme supported props on native and library inputs, pickers, switches, checkbox glyphs and indicators, spinners and pull-to-refresh. The CSV checkbox currently picks dark colors when the scheme is `'light'` because both scheme strings are truthy. Fix scheme resolution and verify checked, mixed and unchecked states, including the actual checkmark contrast when the component supplies its own glyph color. |
| `app/group-invite.tsx`, `components/groups/ledger-fields.tsx`, `components/containers/tag-button-row.tsx`, `components/containers/top-tab-bar.tsx` | Keep visible and accessible selection markers. Give invitation choices a checkmark or radio dot because surface tint alone currently signals the choice. Keep error text and destructive action labels independent of financial colors. |
| `app/categories.tsx`, `app/category-keywords/[id].tsx`, `components/containers/recent-transactions-list.tsx`, `wrapped-transaction-section-list.tsx`, `app/category-analysis/[id].tsx`, `components/elements/render-item-transaction-content.tsx`, `components/elements/color-picker.tsx`, `components/input-dialogs/category-input-dialog.tsx` | Raw category fills sit behind shared on-accent text, drag handles, delete icons and transaction amounts. Move category color to a leading swatch and use primary text, contrast-safe icons and neutral row surfaces. Keep keyword rows neutral and preview the category color beside the picker. Replace the picker’s fixed black ring and white dot with a theme focus/selection ring separated from the swatch and a checkmark with at least 3:1 contrast on the fill. |
| `app/(tabs)/analysis.tsx`, `components/charts/donut-chart.tsx`, `components/charts/line-chart.tsx`, `components/groups/period-value-line-chart-group.tsx` | Donut slices and legend currently use raw category hex, and Uncategorized uses brand sage. Resolve category display colors consistently, use the raised surface for slice separators and center, and match the legend. Remove duplicated red/blue series literals and use the line treatment below. |

Only theme-owned color definitions move into the palette. Existing icon and illustration pixels, platform-rendered UI, persisted user-stored category values, and test fixtures have their own ownership. Where NativeWind, Expo, or a supported native config plugin needs a different representation, derive it from the palette. Leave generated `android/` and `ios/` directories out of source control.

### Category colors

Keep recognizable hue families with stronger contrast against the new surfaces. Reuse the legacy hex as the stored preset key so existing choices, sync, and older app versions keep their current data format. Use a single case-insensitive lookup for the picker, swatches, and chart slices. Keep the current picker order and add Sand at the end. Fresh defaults can reference the preset in `data/default_categories.json` and resolve to the original stored hex when `services/account/dataset.ts` constructs records. All 19 default categories keep their current identity, ordering, and saved color string. A theme switch or display-only recolor causes zero category writes or sync revisions.

| Preset | Stored hex | Light display | Dark display |
| --- | --- | --- | --- |
| Rose | `#A35D5D` | `#9B5360` | `#DB8895` |
| Terracotta | `#B36D4F` | `#9F5739` | `#DB8C65` |
| Ochre | `#B58B4C` | `#90621D` | `#D8A752` |
| Olive | `#A1925E` | `#746321` | `#B6A65C` |
| Sage | `#949E67` | `#666E36` | `#A8B66D` |
| Forest | `#5D8A66` | `#3D6F50` | `#78B48B` |
| Seafoam | `#6B9681` | `#347660` | `#70B9A1` |
| Teal | `#5B8A8A` | `#2F7072` | `#69B4B8` |
| Deep teal | `#4A7A7A` | `#305D64` | `#589BA9` |
| Mint | `#7BA89B` | `#457562` | `#95C5B0` |
| Steel blue | `#628B96` | `#426B83` | `#7EADC8` |
| Slate gray | `#8E9699` | `#686B73` | `#ABAEB9` |
| Muted slate | `#708090` | `#4D6777` | `#90A9BC` |
| Storm blue | `#54667A` | `#3E5370` | `#7F9AC3` |
| Denim | `#6682A3` | `#4B6297` | `#8DACE0` |
| Sky slate | `#7A99AC` | `#497486` | `#9DC6D5` |
| Charcoal | `#4A5D66` | `#4B545C` | `#8F969E` |
| Plum | `#846A91` | `#765281` | `#C091CF` |
| Lavender | `#967FA3` | `#725F96` | `#B2A3E0` |
| Raspberry | `#A36D83` | `#8B4E6F` | `#CB83AD` |
| Sand | `#D1B894` | `#886C50` | `#CEAD89` |

Raw Sand reaches only 1.81:1 on the proposed light card, and raw Charcoal reaches 1.96:1 on the dark card. Across canvas, raised, and inset surfaces, the proposed preset fills reach at least 3.68:1 in light mode and 4.29:1 in dark mode before simulation. Several hues remain close to each other, especially under red–green deficiency. Keep clearly separated slices and a labeled, navigable legend with name, amount, and percentage. Keep category names available as text on the Categories screen and make the category name available alongside financial content when a transaction row uses a category swatch.

For a saved color outside the preset map, show an existing-color option in the picker. Preserve the stored string. Resolve valid colors to RGB and composite any alpha on the raised surface. Keep that opaque color if it meets 3:1 against the canvas, raised and inset surfaces for that theme. Otherwise move it toward the darkest theme ink in light mode or the lightest theme ink in dark mode until it meets all three checks. Keep the same display shade across the theme. Use the neutral swatch if the stored value is absent or invalid, with the text `Uncategorized` only for an unassigned or missing category. Edit and save the stored choice only on an explicit picker change and normal save. Give each swatch accessible color names and selected states, and preserve the visible selection checkmark when switching scheme or reopening the editor.

### Financial meaning and related presentation

| Location | Current behavior | Specified change |
| --- | --- | --- |
| Home Expenses comparison (`app/(tabs)/index.tsx`) | Shows a signed delta in red or green, with equal spending falling into the red branch. Current dark red is about 2.56:1 on the proposed cocoa canvas. | Preserve the total and comparison math. Show `↑ Above average` in rust, `↓ Below average` in blue, or `In line with average` in neutral text, alongside the localized signed delta where applicable. Treat a delta that rounds to zero at the displayed precision as neutral and avoid signed zero. With zero previous comparison periods, show `No previous periods to compare` and the total instead of an apparent comparison against zero. Retain the period-to-date and prior-period context. Set the comparison line in 16 px type. |
| Groups list, detail, balances and member detail (`app/(tabs)/groups.tsx`, `app/group/[id]/index.tsx`, `balances.tsx`, `member/[memberId].tsx`, `components/groups/group-row.tsx`) | Most balances already have explicit wording. Red and green mix theme tokens with Tailwind defaults. | Use rust for `You owe`/`Owes` and blue for `You are owed`/`Is owed`. Keep settled and multiple-currency states neutral, preserve per-currency amounts, and keep the payer → recipient wording on suggested and recorded payments. Keep `Voided`, pending sync, and failed sync distinguishable by words. |
| Personal transactions, recent rows, regular and spread entries, CSV preview, edit and detail | Category fill dominates the lists, while amounts and income/expense choice carry the actual financial sign. | Keep list amounts in neutral ink with visible signs for nonzero entries, including positive income in rendered transaction lists. Keep currency, CSV source values, edit input behavior, and explicit `Income`/`Expense` labels. Category color signals membership only. |
| Category Analysis history | Actuals are blue and the average is red, making a reference line look like a deficit or problem. Legend and readouts rely on hue for part of the distinction. | Use solid sage for `Actual` and dashed plum for `Average`, with matching labeled line samples. Drop the area fill so both strokes retain contrast when they overlap. Keep the points, date/currency formatting, horizontal scrolling and long-press behavior. Label each displayed pointer value with the series name so coincident or similar-looking lines remain understandable. |
| Error and destructive actions | Red is shared or bypasses theme tokens in some places, including group field errors and category/keyword deletes. | Keep rose for validation and destructive actions. Use action text or a recognizable icon with an accessible label and preserve confirmations. Keep other account, sync and invite messages readable with their existing wording. Place destructive controls on a neutral surface so their contrast never depends on category hue. |

### Acceptance criteria

- The palette appears consistently on Home, Analysis, Groups and their detail routes, Accounts, settings, category editors, transaction and CSV flows, menus, alerts owned by the app, and loading/error states. A system theme change updates current content, navigation and charts without reopening the app. A cold start uses a matching splash and root background. Launcher and favicon assets are unchanged.
- App-owned runtime colors and splash settings trace back to the shared palette. Standard NativeWind classes, inline styles, charts, and Expo configuration agree. The audit produces no unaccounted hardcoded light/dark color literals or generic red, green, or black utility overrides within scope.
- All preset choices remain available, including Sand in editing and creation. Existing categories retain their order, assignments, stored colors and sync behavior. An old hex, valid non-preset color, invalid or missing color, and a theme switch each produce the specified swatch, chart and editor behavior. Neutral rows and controls remain legible for every category.
- Numeric direction, balance status, destructive actions, chart series and selected controls are understandable in grayscale. Measured normal text and essential graphics pass the thresholds above in their actual states. CSV checkbox previews select matching colors in both schemes and show checked, unchecked and mixed states with distinguishable marks.
- Existing routes and features remain operable, including category edit/save/delete/reorder, donut drill-down, period and series navigation, transaction editing, account setup, group settlement and invite selection.

### Verification

1. Run `npm run lint`, `npm test -- --runInBand` and `npx tsc --noEmit`. Use the existing app config, account dataset, category ordering, group ledger and analytics suites. Check Expo config for both build variants and verify splash values after native prebuild in a disposable checkout, with a native cold start on Android and iOS.
2. Audit app code, CSS, Expo config, library defaults and the generated native configuration against the inventory above. Measure text and meaningful controls on canvas, raised, inset, selected and accent fills as applicable. Include the pressed, focused, error, mixed checkbox and disabled states. Verify all preset swatches and chart dividers against their backgrounds and run grayscale, protanopia and deuteranopia checks on the palette and rendered screens.
3. Switch light/dark on Android, iOS and web. Check a narrow viewport and at least one device with a top inset. Walk Home → transactions and CSV preview, Analysis → category chart and color picker, Groups → balances/payment/edit/invite, and Account → form or confirmation. Include a cold start, a nested dialog, a pending or failed state, above/below/equal/no-history comparisons, and one group with owed, receivable, settled and multiple-currency cases.
4. Open an existing default category, a user category with an old preset, and a record with a non-preset or invalid color. Verify picker selection, list marker, donut/legend consistency, edit/save, and no dataset change from appearance alone. Test two nearly identical adjacent slices and a chart whose Actual equals Average. Verify the labeled legend or pointer values make the data readable in both cases.
