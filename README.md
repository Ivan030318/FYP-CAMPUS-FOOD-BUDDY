# Campus Food Buddy

A mobile app that helps Multimedia University (MMU) students find a companion to eat with
on campus, based on shared food preferences, available meal times and dining location.
Built with **React Native (Expo)** and **Firebase** per the FYP1 system design
(Use Case Diagram, ERD and Data Dictionary in Chapter 4 of the FYP1 report).

## Features implemented

- **Auth** — email/password registration & login (Firebase Authentication), session persists
  across app restarts. If signup is interrupted, the app restores missing profile documents
  without replacing saved preferences or blocked users. Verification email delivery runs separately.
  Use **Profile → Settings → Email verification** to resend the link or check your status.
- **Profile** — set food preferences and available meal times; a usual dining spot is optional.
  Students can upload one photo or keep their initials. The app resizes and compresses photos before
  saving them in Firestore; this feature does not need Cloud Storage or a separate billing plan.
- **Accessibility** — reusable buttons, tags and avatars expose descriptive labels for screen readers.
- **Matching** — shared meal times (50 points), food preferences (30 points), and a shared usual
  dining spot (20 points when both profiles specify one). With either spot blank, the score is
  calculated out of 80. “No preference” adds no food points. The card shows shared meal times or
  **Times differ**. Tap for details, swipe left to skip, or swipe right to invite. A check mark
  appears when you can release. The buttons also let you skip, undo a skip or send an invite.
  You can review skipped buddies. Pending, accepted and declined requests hide that pair from
  Discover. Withdrawing a pending request makes the pair eligible again. Firestore only returns
  students with a matching meal time or specific food choice. These results are reused for up to
  30 seconds on return. Pull down to refresh them immediately.
- **Food buddy requests** — one request per pair; only the recipient can accept/reject a
  pending request. **Sent** shows **Awaiting reply**, **Accepted** or **Declined**.
  You can open an accepted request’s chat directly from this list.
- **Real-time chat** — one chat per accepted match. A message and its chat-list preview are saved
  atomically. The chat starts with the latest 40 messages. Scroll up for earlier messages, or tap
  **New messages** to return to the latest ones. Incoming messages stay unread while you read older ones.
- **Meal plan and live arrival** — in a chat, one student suggests a restaurant and the other
  confirms it. Either student can then share their arrival status while the chat is open. The
  phone checks whether it is within 150 m of the confirmed restaurant; only a status and
  timestamps are shared, never the student's GPS coordinates. Expired or inaccurate readings
  do not count as arrivals.
- **Updates** — a free in-app activity feed for buddy-request outcomes and chat activity, with a
  live badge for pending incoming requests.
- **Optional phone alerts** — on configured native builds, use **Profile → Settings → Phone alerts**
  for new meal invitations and chat messages. Alerts are off by default. See the
  [setup and testing guide](docs/PUSH_NOTIFICATIONS.md) before enabling them.
- **Dining history and ratings** — both buddies confirm they finished the agreed meal. The app
  locks the restaurant after the first confirmation and lets you plan another meal after the second.
  It records one completed meal for each student. Each can then leave one 1–5 star rating for the other,
  either in that chat or in Dining history. Profiles show completed-meal totals and average ratings;
  individual meal records are readable only by the participants.
- **Report / Block** — report a user once per pair or block/unblock them. A block hides the user
  from matching and prevents new requests in either direction.
- **Admin safety console** — a role-protected dashboard shows pending, resolved, and suspended-account
  counts and seven days of activity. Open a count to filter the queue or search by name, ID or
  reason. An assigned admin can resolve reports, suspend a reported account, and later restore it.

## Project structure

```
src/
  config/firebase.ts      Firebase app/auth/firestore initialization (reads .env)
  types/                  Shared TypeScript types matching the Data Dictionary (Table 4.1-4.6)
  services/               Firestore read/write functions (userService, matchService, ...)
  context/AuthContext.tsx Auth state + profile, exposed via useAuth()
  navigation/              Auth stack, bottom tabs, per-tab stacks
  screens/                 One folder per feature area (auth, profile, matches, requests, chat, history)
  components/              Reusable UI (Button, TextField, Tag, Avatar)
  theme/colors.ts           Shared color palette
firestore.rules            Security rules matching the ERD (users/requests/chats/messages/reports)
```

## 1. Create your Firebase project

1. Go to the [Firebase Console](https://console.firebase.google.com/) and create a new project
   (free Spark plan is enough).
2. **Authentication** → Sign-in method → enable **Email/Password**.
3. **Firestore Database** → Create database → start in **production mode** (the rules file
   below replaces the defaults).
4. In Project settings → General → "Your apps", add a **Web app** (yes, web — the Firebase JS
   SDK used by Expo works the same for a React Native app) and copy the config values.
5. Deploy the security rules: either paste the contents of [`firestore.rules`](firestore.rules)
   into Firestore → Rules in the console and click Publish, or install the
   [Firebase CLI](https://firebase.google.com/docs/cli) and run:
   ```bash
   firebase init firestore   # point it at this folder, keep firestore.rules as-is
   firebase deploy --only firestore:rules
   ```

On an existing project, publish the latest rules before testing profile photos, meal confirmations,
or ratings. The new collections are created on first use and do not require a data migration for this
update. Past chat matches are not counted as completed meals.

### Run local checks

Use Node.js 22.18 or newer and Java 25 for the Firebase emulator. These tests use the
demo project and a local Firestore instance. They do not deploy rules or use production data.

```bash
npm ci
npm run typecheck
node --test tests/*.test.mjs
npx --yes firebase-tools@16.0.1 emulators:exec --config firebase.emulator.json --only firestore --project demo-campus-dining "node tests/discover.emulator.mjs 8207 && node tests/meal-plan.emulator.mjs 8207 && node tests/dining.emulator.mjs 8207 && node tests/push.emulator.mjs 8207"
```

### Phase 1 data migration (required for existing accounts)

Phase 1 separates public matching profiles from private account data. New accounts are created
with both documents automatically. Before publishing the Phase 1 rules, migrate existing account
documents so email addresses and block lists are no longer stored in the public `users` collection.

1. Firebase Console → **Project settings** → **Service accounts** → **Generate new private key**.
   Save it outside this repository (it is ignored if named `service-account*.json`). Never commit it.
2. Install the migration dependency once: `npm install --save-dev firebase-admin`.
3. In PowerShell, point the Admin SDK at the downloaded file and run a dry run:
   ```powershell
   $env:GOOGLE_APPLICATION_CREDENTIALS = 'C:\path\to\service-account.json'
   npm run migrate:profiles -- --dry-run
   ```
4. If the count is correct, rerun without `--dry-run`:
   ```powershell
   npm run migrate:profiles
   ```
5. Confirm Firestore now has `privateUsers/{uid}` documents and `users/{uid}` contains no
   `university_email` or `blocked_users` fields. Then publish [`firestore.rules`](firestore.rules).

The migration is idempotent for legacy profiles: running it again simply rewrites the same public
and private values. Delete the downloaded service-account JSON when you finish.

## 2. Configure the app

The restaurant picker uses **Google Maps** in configured native iOS and Android builds and in
Android Expo Go. Tap a restaurant label, check its name and distance, then choose it. A place
can be selected even when it is missing from the separate OpenStreetMap list. Press and hold
to name an unmarked point. See [Google Maps setup](docs/GOOGLE_MAPS.md) before building for iPhone.

iPhone Expo Go, web and native builds without the appropriate key keep the OpenStreetMap map.
The nearby list filters named places from the OpenStreetMap vector tiles for areas viewed
within 2 km. See the [tile policy](https://operations.osmfoundation.org/policies/tiles/) and
[vector tile policy](https://operations.osmfoundation.org/policies/vector/).

```bash
cp .env.example .env
```

Fill in `.env` with the values from step 1.4 (apiKey, authDomain, projectId, storageBucket,
messagingSenderId, appId). These are `EXPO_PUBLIC_*` variables, so Expo inlines them into the
JS bundle at build time — restart the dev server after editing `.env`.

### Enable the admin report dashboard

After publishing the updated [`firestore.rules`](firestore.rules), assign the admin role once:

1. Firebase Console → **Authentication** → **Users** → copy the UID of your own test account.
2. Firestore Database → start collection **adminUsers** → set the document ID to that UID.
3. Add one field: `role` (string) with the value `admin`, then save.
4. Sign out and sign in again. That account opens the separate **Admin Console** directly.

Only a Firebase Console administrator can create this document; the app's own Firestore Rules do
not permit any user to assign themselves a role.

To sign in as **admin** instead of typing the email, set `EXPO_PUBLIC_ADMIN_LOGIN_EMAIL`
in your local `.env` to that account's existing Firebase Authentication email. Reload the app
after changing it (for web, restart with `npm run web`). Type `admin` and the account's usual
password on the login page. The app verifies that the account's UID has an admin role before
opening the dashboard; student sign-in still uses email. To reset a password, enter the actual
email in the login form or use Firebase Console.

That email is bundled into the app, so use a dedicated address you are comfortable exposing.
Never put the admin password in `.env` or GitHub. This setting does not create an account or
grant any privileges.

### Admin account safety

The Admin Console's **Reports** screen includes **Suspend Account** for a reported student. A
suspended student sees a clear account-review screen and cannot use matching, requests, blocks,
or chats. Use **Account Safety** in the Admin Console to restore access when the review is complete.
These controls rely on the latest `accountSuspensions` rules in [`firestore.rules`](firestore.rules),
so publish that file before testing them.

## 3. Install & run

```bash
npm install
npx expo start -c
```

Scan the QR code with the **Expo Go** app on an Android phone (per the FYP1 methodology,
Chapter 3.4), or press `a` to launch an Android emulator, or `w` for a quick web preview.

Create two accounts (e.g. on two phones, or one phone + web preview) to test matching,
sending a request, accepting it, and chatting.

For a faster supervisor demonstration, open **Profile → Edit Profile → Fill Demo Details** for
each test account, review the values, and tap **Save Profile**. This fills matching-friendly sample
preferences without creating hidden accounts or writing any data until you save.

### Quality checks

For a quick TypeScript check and web bundle before a demo, run

```bash
npm run verify
```

This runs the TypeScript check and produces a web build in the ignored `dist/` folder.

## Data model

Matches the ERD/Data Dictionary in FYP1 Chapter 4, implemented as Firestore collections:

| Collection | Purpose |
|---|---|
| `users/{uid}` | **public** matching profile: display_name, photo, food_preferences[], available_meal_times[], dining_location |
| `privateUsers/{uid}` | **owner-only** university_email and blocked_users[] |
| `blocks/{blockerId}_{blockedId}` | private enforcement record used by Rules to prevent future requests in either direction |
| `foodBuddyRequests/{id}` | requester_id, recipient_id, status (pending/accepted/rejected) |
| `chats/{id}` | request_id, user_ids[], last_message_preview, last_message_time |
| `chats/{id}/messages/{id}` | sender_id, text_content, sent_at (subcollection, not a top-level collection, so security rules can scope access to just the two chat members) |
| `chats/{id}/meeting/current` | current restaurant proposal, venue coordinates, proposer and confirmation state |
| `chats/{id}/meetingArrivals/{venueId}/participants/{uid}` | latest proximity status and timestamps for a confirmed proposal; no student coordinates |
| `reports/{id}` | reporter_id, reported_user_id, reason, status |
| `accountSuspensions/{uid}` | admin-managed moderation record: user_id, reason, suspended_at, suspended_by |

## Known limitations (matches FYP1 Chapter 6 scope)

- Expo Go and web use the in-app Updates tab. Device alerts require a separate native build and
  deployed notification functions. Request outcomes remain in Updates.
- Matching is a simple weighted rule-based score, not a learned/optimized algorithm.

## Demonstration testing

Use [`docs/TESTING_CHECKLIST.md`](docs/TESTING_CHECKLIST.md) for the two-account FYP test and
for collecting evidence screenshots before meeting your supervisor.
