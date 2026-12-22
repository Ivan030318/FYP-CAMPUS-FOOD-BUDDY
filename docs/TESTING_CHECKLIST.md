# Campus Food Buddy — Demonstration Testing Checklist

Use two separate accounts (Student A and Student B). Record **Pass / Fail** and a screenshot for
each test when preparing the FYP demonstration.

| ID | Test | Steps | Expected result |
|---|---|---|---|
| T01 | Register | Register Student A with a valid email and password. | Account is created and a profile is available. |
| T02 | Invalid login feedback | Attempt login with an incorrect password. | Clear “Incorrect email or password” feedback appears. |
| T03 | Password reset | Enter a registered email and tap **Forgot password?**. | Firebase reset email confirmation appears. |
| T04 | Profile guidance | Use a new account with no dining choices. | Matches shows **Complete Profile** and opens Edit Profile. |
| T05 | Matching | Give A and B no food preference or spot. Set A to lunch and B to dinner, then change B to lunch and refresh. | They appear only after their times overlap. No shared food tag appears. |
| T05a | Swipe and tap | Tap a card and return. Scroll vertically. Slide a short distance left until the check mark appears and release, then tap **Undo**. | The tap opens details. Scrolling sends no invite. Skipping and undoing restores the same card. |
| T06 | Request | Student A swipes right on B until the check mark appears and releases. | Student B sees it in Requests and Updates shows a badge. |
| T07 | Accept + chat | Student B accepts the request. | Both students see one chat. The meal enters Dining History after both confirm they finished eating. |
| T08 | Live message + unread state | Send a message from Student A to Student B while Student B is outside the chat. | Message and chat preview update; Student B sees a Chats badge and unread dot, which clear after opening the chat. |
| T09 | Block | Block a student from their profile. | They disappear from Matches and cannot receive a new request. |
| T10 | Report | Submit a report with a reason, then try reporting the same student again. | The first report is created and unavailable to normal users; the duplicate is rejected. |
| T11 | Admin review | Configure the admin email, sign in with username `admin` and the existing password, then open and resolve a report. | The Admin Console opens directly. The report becomes Resolved and displays its resolution timestamp. |
| T12 | Security check | Sign in as a normal user and try to access admin-related data through the app. | Admin dashboard is hidden and report records are not readable. |
| T13 | Declined request | Use a fresh pair. Send an invite, decline it and refresh Discover on both devices. | Neither student is recommended to the other. |
| T14 | Invite retry | With a fresh pair already visible, disconnect the sender, try an invite, reconnect and retry after the error. | The failure gives a retry message. The card stays available. A successful retry creates one request. |
| T15 | Profile recovery | In the emulator, interrupt profile creation, then log back in. Simulate a failed verification email. | The existing account opens. Preferences and blocked users survive. Profile links to verification settings. |
| T16 | Meal confirmation | Confirm a restaurant. A opens the restaurant picker. B marks the meal finished. A tries to replace the restaurant, then confirms the original meal. | The original restaurant stays selected. Each buddy gets one completed meal. Both can plan again. |
| T17 | Chat history | Open a long chat, scroll up for more and have the other buddy send a message. | Earlier messages stay visible. Tap **New messages** to jump back and clear the unread badge. |
| T18 | Profile photo | Change a photo in Profile. Check the same account in Discover, Requests, Chats and Updates from another account. Remove the photo. | Discover shows the photo across the top of the card. After removal, it shows initials on a pale background. The other screens also return to initials. |

## Before demonstrating

1. Confirm the latest `firestore.rules` is published in Firebase Console.
2. Confirm your own UID is in `adminUsers/{uid}` only if demonstrating the admin page.
3. Sign in with two different accounts in separate browser profiles or devices.
4. Keep the app open at `http://localhost:8082` and prepare the Firebase Console only as a backup.
