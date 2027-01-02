# Set up monoso from a fresh clone

Guest expense tracking runs locally and can be previewed in a browser. Account sign-in and cloud sync use an Android or iOS development build and a deployed Neon `account` Function over HTTPS.

## 1. Install and run in guest mode

Install Git and Node.js 24 LTS (24.3 or later on the 24.x line) with npm. The repo uses Expo SDK 58. [Expo SDK compatibility](https://docs.expo.dev/versions/v58.0.0/)

```sh
git clone --branch feature/account-creation-sign-in https://github.com/matthaeusragg/monoso.git
cd monoso
npm ci
npm run web
```

Open the URL printed by Expo and try adding an expense. Reload the page to check that it persists. Git includes the app assets, dependency lockfile, Neon configuration and SQL schema. `npm ci` restores `node_modules/`, and Expo regenerates its local state and native project directories as needed. The checkout starts with fresh device data. Guest expenses from your old machine live in that installation's local storage.

Run the remaining commands from the repository root in a POSIX-compatible shell such as Bash or Zsh.

## 2. Choose a Neon development branch

**Reuse the existing backend.** If you have access to the monoso Neon project, use its `develop` branch. In the Neon Console, select that branch, open **Functions → account**, and copy its invocation URL. Alternatively, link the CLI to the branch as shown below and run `neon functions get account`. If the Function and database are already set up, go straight to step 4 with that URL. This is the usual path when you only changed machines.

**Set up a backend you can manage.** If you lack access, create a Neon project in a region that supports Functions and Realtime, such as AWS Frankfurt (`aws-eu-central-1`). In the Console, create or select a dedicated development branch. A fresh project starts with an empty database. You need permission to deploy Functions, configure Managed Better Auth, and apply SQL on the branch. [Neon Functions availability](https://neon.com/functions) · [Neon branch architecture](https://neon.com/docs/get-started/backend-overview)

To recreate the gitignored `.neon` link on this machine, use the project ID and branch name from the Console. Replace `YOUR_PROJECT_ID` and use the actual development branch name in place of `develop` if it differs.

```sh
npm install -g neon@latest
neon login
neon link --project-id YOUR_PROJECT_ID --branch develop --no-env-pull
```

The Git branch selects the app code. The Neon branch selects the database, Auth configuration, and Function deployment. Keep the Function URL pointed at the Neon branch you intend to use.

## 3. Initialize Neon on a new branch

Use this step when the development backend needs provisioning. The checked-in [`neon.ts`](../neon.ts) enables Managed Better Auth, declares the `account` Function and enables Realtime. If you create a new non-default branch through `neon checkout` with this policy, it gets a seven-day expiration. [Neon configuration reference](https://neon.com/docs/reference/neon-ts)

Create `.env.neon` in the repository root for Function deployment values. For a development branch using Neon's shared SMTP, start with the following. Omit the deletion entries if you are testing sign-in and import only.

```dotenv
MONOSO_EMAIL_ENABLED=true
MONOSO_NEON_PROJECT_ID=YOUR_PROJECT_ID
MONOSO_NEON_API_KEY=YOUR_PROJECT_SCOPED_API_KEY
```

Create the key in Neon for the selected project. The Function needs it for account deletion. `MONOSO_AUTH_ORIGIN` is optional and defaults to the Auth service's origin. If your branch requires a specific origin, set it to the full HTTPS origin trusted by Managed Better Auth. Neon injects `DATABASE_URL`, `NEON_AUTH_BASE_URL`, and `NEON_BRANCH_ID` into the deployed Function. Keep `.env.neon`, database credentials, and API keys out of Git and the Expo client environment. [Neon API keys](https://neon.com/docs/manage/api-keys) · [Function environment variables](https://neon.com/docs/compute/functions/environment-variables)

```sh
neon config plan --env .env.neon
neon deploy --env .env.neon --no-env-pull
neon functions get account
```

Copy the `invocation_url` for step 4. In the selected branch's **Better Auth** settings, enable email/password sign-up and sign-in, select verification codes (OTP), and turn on session revocation after a password reset. Turn off sending verification emails at sign-up and sign-in, and turn off requiring verification to sign in. The app explicitly requests a code when the user confirms their address. It requires a verified address for cloud expense reads and imports. For development, select shared SMTP and leave email-delivery webhooks disabled so Neon sends the codes. Use an inbox you control for testing. [Neon email/password settings](https://neon.com/docs/reference/api/auth/update-neon-auth-email-and-password-config) · [Neon email OTP](https://neon.com/docs/auth/guides/plugins/email-otp) · [Neon email providers](https://neon.com/docs/auth/production-checklist#email-provider)

After Auth is enabled, open the Neon **SQL Editor**, select the same branch and database used by Auth and the Function (normally `neondb`), and run [`server/account/schema.sql`](../server/account/schema.sql) as the database owner. It creates separate category and transaction tables, account settings and revision metadata, import operation IDs, and deletion receipts. It references `neon_auth."user"`, which Managed Better Auth creates. If you run the file with `psql`, use the owner's direct connection string for that branch and database, with `ON_ERROR_STOP=1`. [Neon SQL Editor](https://neon.com/docs/get-started/query-with-neon-sql-editor) · [Neon connection pooling](https://neon.com/docs/connect/connection-pooling)

### Enable groups and invitations

1. Rehearse on an isolated Neon branch. In its database, run [`server/groups/schema.sql`](../server/groups/schema.sql) as the owner. This additive migration can also run on an existing backend before updating its Function.
2. Generate a branch-specific invite signing key with `openssl rand -hex 32`. Put the value in the Function deployment file as `MONOSO_GROUP_INVITE_KEY`. Keep that file private and reuse the same value across deployments. Changing the key invalidates outstanding links.
3. Run `neon config plan --branch YOUR_BRANCH --env .env.neon` and review the plan. Then run `neon deploy --branch YOUR_BRANCH --env .env.neon --no-env-pull`. Check the invocation URL with `neon functions get account --branch YOUR_BRANCH`. [Function environment variables](https://neon.com/docs/compute/functions/environment-variables)
4. Point a new iOS or Android development build at the rehearsal URL. Create a group with a verified test account and share a link. Join as a guest on another installation, change a setting offline, and reconnect to confirm the setting and Activity. Keep an older client pointed at the rehearsal Function long enough to check sign-in and expense sync. Rebuild the native app to register its invite scheme and include the application ID, clipboard, and network modules.

After rehearsing, repeat the schema and Function steps on each backend you ship to. Generate and retain each backend's own signing key.

### Enable group expenses and settlements

The ledger and its currency default live in the existing group state. Existing groups open with an empty ledger and an unset default. Backends with the groups schema already installed can deploy the updated account Function without another SQL migration.

Deploy to an isolated branch using the Function steps above, then point iOS and Android development builds at that branch. Use the [group expenses verification checklist](feature/group-expenses.md#verification) to check a signed-in account and a guest on separate installations. Deploy the updated Function before distributing the app that exposes the ledger controls.

### Upgrade an existing Neon deployment

1. Rehearse on a temporary Neon branch cloned from the target branch. Run the steps below on the rehearsal branch first, then repeat them for each existing backend you use, such as `develop` and `production`. The Git checkout supplies the new Function code, and `--branch` selects the Neon backend to upgrade. Use the existing `.env.neon` deployment settings for the branch. [Neon branching](https://neon.com/docs/introduction/branching)
2. From the repository root with this change checked out, install the locked dependencies and run the plan. Set the project ID and branch to the values shown in the Neon Console. Review the plan before deploying.

   ```sh
   npm ci
   neon login
   MONOSO_TARGET_PROJECT='YOUR_PROJECT_ID'
   MONOSO_TARGET_BRANCH='develop'
   neon config plan --project-id "$MONOSO_TARGET_PROJECT" --branch "$MONOSO_TARGET_BRANCH" --env .env.neon
   ```

   If the branch predates continuous sync and `monoso.datasets` has no `revision` column, first run this in the branch's SQL Editor as the database owner.

   ```sql
   ALTER TABLE monoso.datasets ADD COLUMN IF NOT EXISTS revision uuid NOT NULL DEFAULT gen_random_uuid();
   ```

3. Deploy the updated `account` Function **before applying the SQL migration**. Wait for the deployment to finish successfully and confirm the invocation URL is the one for the intended branch. The new Function works with the existing schema, so check that a verified account can still load and sync its data before continuing. On a rehearsal branch, point a development build at the rehearsal URL. [Neon deploy and plan flags](https://neon.com/docs/cli/config)

   ```sh
   neon deploy --project-id "$MONOSO_TARGET_PROJECT" --branch "$MONOSO_TARGET_BRANCH" --env .env.neon --no-env-pull
   neon functions get account --project-id "$MONOSO_TARGET_PROJECT" --branch "$MONOSO_TARGET_BRANCH"
   ```

4. In the Neon **SQL Editor**, select that same branch and the Function's database, normally `neondb`. As the database owner, run the **entire** [`server/account/schema.sql`](../server/account/schema.sql) file. The migration locks account snapshots during the backfill, keeps existing revisions, compares each rebuilt array with its source, and drops the old `dataset` column in the same transaction. Use a quiet period. If the lock times out, retry the script. If validation or another statement fails, the transaction rolls back and the updated Function can continue using the legacy schema. [Neon SQL Editor](https://neon.com/docs/get-started/query-with-neon-sql-editor)

5. In SQL Editor, check that the first two columns below show the table names and `legacy_column_removed` is `true`. Sign in with a verified test account, check its existing data and category order, then edit an expense and a category and confirm they reload after signing out and back in. Existing app builds can use the same Function URL.

   ```sql
   SELECT to_regclass('monoso.categories') AS categories,
          to_regclass('monoso.transactions') AS transactions,
          NOT EXISTS (
              SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'monoso' AND table_name = 'datasets' AND column_name = 'dataset'
          ) AS legacy_column_removed;
   ```

   After the cutover, keep the updated Function deployed. A Function build from before this change expects the removed column. Restoring a pre-migration database branch also rewinds any later database writes.

## 4. Connect and build the native app

Create `.env.local` in the repository root with the Function's HTTPS base URL. Replace the placeholder with the invocation URL from your chosen branch.

```dotenv
EXPO_PUBLIC_MONOSO_ACCOUNT_URL=https://YOUR_ACCOUNT_FUNCTION_HOST
```

Expo embeds `EXPO_PUBLIC_` values in the JavaScript bundle. The Function URL is the only Neon configuration the client needs. The `eas.json` profiles carry their own preset URLs for EAS builds. If you use EAS with a different backend, update the URL for the profile you build. The local commands below use `.env.local`. [Expo environment variables](https://docs.expo.dev/guides/environment-variables/)

| Target | Install first | Build and run |
| --- | --- | --- |
| Android | Android Studio, Android SDK Platform 37, platform tools, and JDK 17. Start an emulator or connect a device with USB debugging. Configure `ANDROID_HOME` and `JAVA_HOME`. | `APP_VARIANT=development npx expo run:android` |
| iOS | macOS, Xcode 26.4 or newer, its command-line tools, CocoaPods, and an iOS Simulator runtime. A physical iPhone also needs development signing. | `APP_VARIANT=development npx expo run:ios` |

The first local native build generates `android/` or `ios/` and includes the app's native dependencies, including SecureStore and Expo Crypto. The development variant installs as **monoso dev** with its own app ID. Use the same `APP_VARIANT` when starting Metro for later sessions. [Expo development environment](https://docs.expo.dev/get-started/set-up-your-environment/) · [Local Expo development builds](https://docs.expo.dev/guides/local-app-development/)

```sh
APP_VARIANT=development npx expo start --dev-client
```

If you change the Function URL, fully reload the app so Metro bundles the new value. Changes to native dependencies or app IDs require a new native build.

## 5. Verify the setup

1. Replace the placeholder below with the Function URL. A `401` with a JSON session error confirms the account handler is reachable and rejects a request without a session.

   ```sh
   curl -i -X POST 'https://YOUR_ACCOUNT_FUNCTION_HOST/session' \
     -H 'Content-Type: application/json' --data '{}'
   ```

2. In **monoso dev**, add a sample guest expense. Open **Account**, create an account with a test address, confirm the email using the code, and choose **Sync guest data to this account**. Confirm that the expense appears in account mode.
3. Change an expense, a category, and a setting after sign-in. Relaunch the app to check session restore. Sign out and sign back in to check that your changes reload from Neon. On a second device signed into the same account, return the app to the foreground or allow up to a minute for a refresh.
4. Take the app offline, make another edit, and relaunch. Check that the edit is still available and that sign-out asks before discarding pending changes. Reconnect with the app in the foreground and check that the edit syncs to the second device.
4. To check the rest of the account flow, request a password reset and check the test inbox. Try account deletion with a disposable account if you configured the management key.

| Symptom | Check |
| --- | --- |
| Account options are unavailable | Run the native development build and confirm `.env.local` has the HTTPS Function URL. Reload the app after editing the file. The browser build runs in guest mode. |
| Sign-in works, but loading or importing expenses fails | Check the user's email verification and confirm the SQL schema was applied to the Function's branch and database. |
| Verification or reset codes fail to arrive | Check `MONOSO_EMAIL_ENABLED=true` on the deployed Function, confirm the branch's SMTP settings, and check the test inbox and spam folder. |
| Account deletion is unavailable | Check that `MONOSO_NEON_PROJECT_ID` and a project-scoped `MONOSO_NEON_API_KEY` are set in the Function deployment. |

Run `npm test` and `npm run lint` for local checks. See the [architecture diagram](architecture.svg) for the application boundaries and data flow.

## 6. Publish Android releases to Google Play closed testing

The [Expo workflow](../.eas/workflows/android-closed-testing.yml) runs on pushes to `main`. It builds a signed Android App Bundle with the `production` build profile, then submits that bundle using the `closed-testing` profile. The production build profile supplies the monoso package and the production Neon Function URL. Expo increments Android's `versionCode` for each build. The version testers see comes from `expo.version` in `app.json`.

### Before the first release

1. In Expo's GitHub settings for monoso, install or link the Expo GitHub app, grant it access to `matthaeusragg/monoso`, and connect that repository to the project with the base directory set to `/`. [monoso GitHub settings](https://expo.dev/accounts/matthaeusragg/projects/monoso/github) · [Expo GitHub setup](https://docs.expo.dev/eas/workflows/automating-eas-cli/#configure-your-project)
2. In Play Console, open **monoso → Test and release → Testing → Closed testing** and confirm the track your testers already use. The workflow targets the default Alpha track (`alpha`). If you use a custom track, set `submit.closed-testing.android.track` in `eas.json` to its exact Play API track ID before merging to `main`. [Play Console](https://play.google.com/console/) · [Play track IDs](https://developers.google.com/android-publisher/tracks) · [Submit profile](../eas.json)
3. In Expo Credentials, select **Android → `com.matthaeusragg.monoso`** and confirm that the default build keystore’s certificate matches the **Upload key certificate** in Play Console's **App integrity** page. [monoso credentials](https://expo.dev/accounts/matthaeusragg/projects/monoso/credentials)
4. In Google Cloud, enable the Google Play Developer API and create or reuse a service account. In Play Console, invite its email under **Users and permissions** and grant **View app information (read-only)** and **Release apps to testing tracks** for monoso. In Google Cloud, open that service account and select **Keys → Add key → Create new key → JSON**. Assign the downloaded key in Expo under **Google service account key for Expo Submit**. Keep the key outside the repo. [Google Play API setup](https://developers.google.com/android-publisher/getting_started) · [Play permissions](https://support.google.com/googleplay/android-developer/answer/9844686) · [Expo Submit credentials](https://docs.expo.dev/submit/android/#create-a-google-service-account-key-and-upload-it-to-expo-services)
5. Compare the highest Android `versionCode` in Play Console's **App bundle explorer** with the value reported by Expo. If Play's value is higher or Expo has no value, use `npx eas-cli@latest build:version:set --platform android --profile production` and enter the highest code already uploaded to Play. The next build increments it. [Expo version management](https://docs.expo.dev/build-reference/app-versions/)

   ```sh
   npx eas-cli@latest build:version:get --platform android --profile production
   ```

6. Confirm Expo's production environment has `SENTRY_AUTH_TOKEN` for source map uploads. [Sentry with Expo Build](https://docs.expo.dev/guides/using-sentry/#usage-with-expo-build)
7. For `2.0.0`, verify the production Neon database and `account` Function are ready. Publish the updated `docs/privacy_policy.html` to GitHub Pages before rolling out the app. If Pages deploys from `main`, merge the policy update separately before merging the workflow and app release. Check that the account deletion section opens without signing in, then add its URL to Play Console's **Data safety** form and update the disclosures for accounts and cloud sync. [Public account deletion page](https://matthaeusragg.github.io/monoso/privacy_policy.html#account-deletion) · [Backend upgrade steps](#upgrade-an-existing-neon-deployment) · [Account release requirements](feature/account-creation-sign-in.md) · [Google Play Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)

### Verify the first push to main

Merge the release into `main` and open [monoso’s Expo Workflows](https://expo.dev/accounts/matthaeusragg/projects/monoso/workflows). Confirm both jobs succeed, then check Play Console's closed track for the new version and build code. With standard publishing, Google makes the release available to opted-in testers after any required review. If Managed publishing is enabled, use **Publishing overview → Publish changes** after approval. Verify the update from an opted-in tester's Play Store account. [Google Play publishing controls](https://support.google.com/googleplay/android-developer/answer/9859654)
