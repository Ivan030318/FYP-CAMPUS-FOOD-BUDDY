# Google Maps in the restaurant picker

The profile and chat pickers use the same in-app map. Tap a restaurant label on
Google Maps to preview its name and distance. Tap **Use this spot** on your profile
or **Add to options** in a chat. Send up to three options within 2 km. No invitation
is sent by tapping the map. A long press lets you name a spot yourself.

Google determines which labels are visible. Zoom in to see more. The native
point-of-interest event supplies a name and coordinates, including for some
non-food businesses. Check the name before choosing it. The app does not request
ratings, categories or opening hours. The separate nearby list and its name
filter use OpenStreetMap. A Google label does not need to be in that list.

## Which map appears

| Environment | Map |
| --- | --- |
| Installed iPhone build with an iOS Maps SDK key | Google Maps |
| Android Expo Go or an installed build with an Android Maps SDK key | Google Maps |
| iPhone Expo Go, web, or an installed build without its key | OpenStreetMap |

The project uses the standard native map with no map ID. It does not call the
Google Places API, Maps JavaScript API, Directions API or Geocoding API. Google
requires an enabled billing account for Maps SDK keys. Review the current
[iOS pricing](https://developers.google.com/maps/documentation/ios-sdk/usage-and-billing)
and [Android pricing](https://developers.google.com/maps/documentation/android-sdk/usage-and-billing)
before enabling a project. Signing and cloud builds can have separate costs.

## Configure an iPhone build

1. Choose the iOS bundle identifier for the app in your build configuration. Enable
   **Maps SDK for iOS** in your Google Cloud project. Restrict the key to that
   bundle identifier and only this SDK.
2. Provide `GOOGLE_MAPS_IOS_API_KEY` in your ignored local `.env` for development
   and the matching EAS build environment when using EAS. Keep keys out of
   GitHub and chat. The native binary includes its key, so restrictions matter.
3. Install dependencies with `npm ci`. Build and install a new signed iOS app
   using [Expo's iOS build guide](https://docs.expo.dev/build/setup/). Use the
   same configuration when starting the development server or publishing updates.
   Changing a key requires a new native build. Reloading Expo Go cannot add the
   iOS Google Maps framework.
4. For Android builds, use a separate key in `GOOGLE_MAPS_ANDROID_API_KEY`.
   Restrict it to **Maps SDK for Android**, the package name and the signing
   certificate SHA-1 for the build.

## Verify on a device

- Open the picker from the profile and from chat. Grant foreground location access.
- Tap a nearby Google restaurant label absent from the list. Check the name and
  distance, then cancel. Reopen it and select it. Confirm that the chat recipient
  sees the same restaurant only after the sender taps **Send**.
- Check removal, the three-option limit, a point outside 2 km, an unmarked spot
  and the recenter button. After the other account confirms, test arrival as usual.
- If the map is blank, verify the bundle identifier or signing certificate, Maps
  SDK enablement and key restrictions in the build environment.

CI checks the JavaScript bundles and generates disposable native projects
with placeholder keys. Rendering real Google tiles and tapping labels on a
phone require a correctly configured build.
