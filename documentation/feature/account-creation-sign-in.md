# Account creation and email sign-in

## For you

- **What changes** — Users can optionally create a monoso account with email and password, verify their email, sign in, recover a forgotten password, and sign out. Local guest data and account data stay separate: before an account session starts, the user can sync guest data to the account or permanently delete it. Signing out clears account data from the device and returns to an empty guest state.
- **Scope** — Adds account identity and session handling for iOS and Android using the account provider selected by the monoso accounts plan (Neon Managed Auth, subject to the compatibility check), plus the one-time guest-data transfer/deletion choice and account-data visibility boundary. Ongoing cross-device sync and offline conflict resolution remain a linked follow-up capability; the transfer must use an idempotent import path.
- **Decisions to review** — To preserve the plan’s offline-use requirement, this spec treats account-scoped offline data as allowed while signed in, but guest data and account data are never mixed or visible in the same session. Confirm this interpretation. If an account has unsynced offline changes at sign-out, require sync first or offer an explicit discard confirmation; never drop them silently.

## Implementation details

- **Feature branch** — `feature/account-creation-sign-in`
- **Base and pull request target** — `develop`
- **Repo context** — Expo Router app entry is `app/_layout.tsx`; the app currently lands directly in the tabs at `app/(tabs)/_layout.tsx`. Local transactions, categories, and settings are persisted by `context/transaction-context.tsx`, `context/category-context.tsx`, `context/settings-context.tsx`, and `hooks/use-async-storage-state.ts`. `app.json` already declares the `monoso` scheme and native bundle/package IDs. The plan is “Plan monoso accounts and sync” (Page `page_7dce29eb0ca481a4a772f3d0e7841f58`); it names Neon Managed Auth as the preferred provider but calls out the need for an Expo integration spike.
- **Behavior and constraints** — Keep signed-out guest use available without registration. Before account creation or sign-in completes, check whether guest transactions, categories, or settings exist and require a choice: **Sync guest data to this account**, **Permanently delete guest data**, or cancel and remain signed out. Do not activate the account session until the chosen operation has completed. For sync, retain guest data until the server confirms the complete import; use a stable import/operation ID so retries do not duplicate records, and add imported guest records without overwriting existing account records. If offline or import fails, preserve guest data and remain in guest mode. If deletion is selected, explain that it cannot be undone, remove the guest dataset, then continue authentication. After sign-in, load/use only the account-scoped dataset. On sign-out, revoke/clear the session and remove the account-scoped local dataset/cache from the device; server-side account records remain available for the next sign-in. Return to an empty guest dataset, never the pre-sign-in guest dataset. Account-scoped local storage is permitted while authenticated to support offline work, but it must be isolated from guest storage and unavailable after sign-out. Verify the chosen provider’s Expo-compatible email/password, verification, recovery, secure session storage, and authenticated request flow in a small integration spike. Keep provider code behind an app-level auth service/context. Store credentials using platform secure storage, never AsyncStorage. Do not put database admin credentials in the client. Enforce data access server-side; a valid identity alone is not data authorization.

### Acceptance criteria

- A signed-out user can continue to open and use all existing local expense features without being forced to register or sign in.
- The user can open an account screen and choose create account or sign in with email and password.
- Account creation validates required email/password input, shows actionable validation/provider errors, and reports that verification is needed when the provider requires email verification.
- A user with an unverified email is given a clear next step and cannot be treated as a fully authenticated user if provider policy requires verification.
- A verified user can sign in; the authenticated state survives an app restart using secure session storage and can be explicitly signed out.
- A user can request password recovery and receives a neutral confirmation that does not disclose whether an email address has an account; the recovery link returns to monoso and supports setting a replacement password.
- Network failures, invalid credentials, expired recovery links, and provider errors leave the app usable locally and display a recoverable message.
- If guest data exists, account creation/sign-in cannot complete until the user chooses to sync it to the account or permanently delete it; cancel leaves the user signed out with guest data intact.
- A successful sync imports the complete guest dataset without overwriting existing account records. Retries after network/provider failure do not duplicate imported records; guest data is removed only after server confirmation.
- Choosing permanent deletion clears the guest dataset before account activation and clearly warns that the deletion cannot be undone.
- After sign-in, only the account-scoped dataset is visible. The guest dataset is absent from the active account store.
- Signing out clears the authenticated session and account-scoped local cache and returns to an empty guest state; account data is not visible while signed out and remains on the server for a later sign-in.
- If an account has unsynced offline changes, sign-out never silently drops them: it waits for sync or obtains explicit confirmation before discarding them.
- Authentication secrets are not logged or persisted in plaintext app storage. Cloud data access remains denied without a valid authenticated session and server-side authorization (verified when sync is implemented).

### Verification

- Add automated tests for auth state transitions, form validation, provider errors, password recovery responses, and secure session restore/sign-out using a mocked provider adapter.
- Manually verify guest data → sync choice → successful import → authenticated view; guest data → permanent-delete choice → authenticated view; cancel/failure/offline → signed-out guest data remains intact; sign-out → account data is cleared from device and not visible; sign in again → account data returns. Cover both new-account and existing-account sign-in on iOS and Android development builds.
- Verify import retry idempotency, no overwrite of existing account records, and the unsynced-changes sign-out guard. Also verify email verification, app restart/session restore, invalid credentials, and password recovery.
- Run the repo’s `npm test` and `npm run lint` commands when implementing.
