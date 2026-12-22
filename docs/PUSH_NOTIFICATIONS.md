# Phone alerts for Campus Food Buddy

The default build keeps the Updates tab and never asks for notification permission.
Web and Expo Go always use this mode. Android and iOS builds can opt in to remote
alerts for new meal invitations and unread chat messages. No configuration is needed
to keep using the rest of the app.

## Set up a test build

1. Use a test Firebase project with the current Firestore rules. Check that student
   clients cannot read or write `pushDevices` or `pushWindows`. The existing rules
   deny access to collections without a matching allow rule.
2. Choose the app's permanent Android package name and iOS bundle identifier.
   Configure `expo.android.package` and `expo.ios.bundleIdentifier` in `app.json`.
   Link the Expo project with `npx eas-cli@latest init` and verify
   `expo.extra.eas.projectId`. This is the EAS identifier, distinct from the Firebase project ID.
3. Follow Expo's [push setup](https://docs.expo.dev/push-notifications/push-notifications-setup/).
   For Android, register the package with Firebase, supply the matching
   `android.googleServicesFile` in the build environment and configure
   [FCM v1 credentials](https://docs.expo.dev/push-notifications/fcm-credentials/) in EAS.
   For iOS, set up signing and the APNs key in EAS. Use secure build file variables for
   ignored files. Keep service account credentials and APNs keys outside the repository.
4. Review billing before deploying. Cloud Functions requires the Blaze plan and
   native signing or build services may have costs. The optional functions use the
   default Firebase region (`us-central1`). Use Node 22 and an account authorized
   for the test project. After checking the target project, run the following from
   the repository root, replacing `YOUR_TEST_PROJECT_ID` with its Firebase project ID.

```sh
npm install --prefix functions
npx --yes firebase-tools@16.0.1 deploy --config firebase.push.json --only functions:phone-alerts --project YOUR_TEST_PROJECT_ID
```

5. If Expo push access-token security is enabled, bind `EXPO_ACCESS_TOKEN` to the
   two delivery functions with [Firebase Secret Manager](https://firebase.google.com/docs/functions/config-env#secret-manager)
   before deployment. The sender reads it from the server environment. Never put
   an access token in an `EXPO_PUBLIC_*` variable.
6. Set `EXPO_PUBLIC_ENABLE_PUSH_NOTIFICATIONS=true` only in the configured native
   build environment. Rebuild and install a development or internal distribution build
   on a phone. A JavaScript refresh alone cannot install the native notification plugin.

## Test delivery

Use two consenting test accounts. In **Profile → Settings → Phone alerts**, turn on
alerts for the recipient. Check permission denial and retry from system settings.
Background that phone, send a meal invitation, then accept it and try an unread message.
Alerts use generic text without names, message contents or identifiers. Tapping an
alert opens the app. Use Updates to view the activity. When the app is in the
foreground, use its existing badges and Updates tab.

Check that opting out prevents the next alert, that blocked accounts do not send
alerts, and that signing in as a different user does not turn on alerts for them.
A message burst triggers at most one alert per direction in 15 seconds. Repeated
invitations have a two-minute cooldown. Wait for the window to pass between tests.
A push already queued by the delivery service cannot be recalled.

## Privacy and operations

- The callable requires Firebase Authentication. Local preferences keep an installation
  ID and state per account. The Expo token is sent to the callable and never added to
  a public profile. Up to five devices per account are kept. A new registration for
  the same token replaces the old one.
- Registration refreshes on launch or resume at most once per day, without requesting
  permission again. Disabling or signing out requests removal. If the phone is offline
  at logout, generic alerts can continue until cleanup retries on that account's next
  session, the token is replaced or the 30-day registration expires. Disable alerts
  online before handing a phone to another person.
- Expired devices are ignored. To remove old records automatically, review Firestore
  TTL charges and set TTL policies on `expiresAt` for `pushDevices` and `pushWindows`.
  The app does not create these policies. No composite index is needed for registration.
- The sender checks immediate Expo tickets and removes invalid registrations on
  `DeviceNotRegistered`. A successful ticket does not prove device delivery. The
  sender does not poll later receipts or retry failed pushes. Use Updates as the
  persistent record and review delivery receipts before a wider rollout.
- CI uses a local demo Firestore instance and a fake delivery function. It builds
  JavaScript bundles and imports the function entry points, without deploying,
  accessing real student data or sending real notifications.
