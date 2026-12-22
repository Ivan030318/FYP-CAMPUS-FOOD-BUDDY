# Google Maps in the restaurant picker

Profile and chat use the same Google Maps picker on iPhone and Android.
Tap a restaurant label, check the name and distance, then choose **Use this spot**
or **Add to options**. A tap never sends an invitation. Each proposal holds up to
three restaurants within 2 km. Both buddies receive the selected names and coordinates.

The nearby text list still uses OpenStreetMap data. Filtering it does not query Google.
A venue can be chosen on the map even if the list omits it. Google controls the labels
shown at a particular zoom. The app never substitutes another map provider. Without
the required configuration the picker explains that the nearby list remains available.

## Choose the configuration for your environment

| Environment | Google Maps configuration |
| --- | --- |
| Installed iOS or Android app | Native SDK with a restricted key for that platform |
| iPhone Expo Go | Browser preview with a website key and preview origin |
| Android Expo Go | Same browser preview when configured, otherwise the built-in Google SDK |
| Web | Website key and the included page on the same origin |

Google requires billing setup for these keys. The standard native picker uses no map ID
and obtains labels directly from the SDK. It does not call the Places API.
Review [iOS pricing](https://developers.google.com/maps/documentation/ios-sdk/usage-and-billing)
and [Android pricing](https://developers.google.com/maps/documentation/android-sdk/usage-and-billing).
Signing and cloud builds can have separate costs.

## Preview on iPhone with Expo Go

The native Google SDK is missing from iPhone Expo Go. The optional preview below
works inside the app using a WebView. It is disabled by default. Maps JavaScript
API loads can incur charges. Check the [pricing](https://developers.google.com/maps/documentation/javascript/usage-and-billing)
and set project quotas before enabling it. Leave the website key blank to avoid those calls.

1. Run `npm ci`, then `npx expo start --lan`. Connect the phone to the same trusted
   Wi-Fi. For a Metro address like `exp://192.168.1.10:8081`, the preview origin
   is `http://192.168.1.10:8081`. Use the actual host and port printed by Expo.
   Expo serves `public/restaurant-map.html` at `/restaurant-map.html`. For a
   separately hosted page, serve this file at the root of a trusted HTTPS site.
   The page waits for a message from the app and will be empty when opened alone.
2. In Google Cloud, create a separate **browser** key for the Maps JavaScript API.
   Restrict it to the exact website origin with a wildcard path, for example
   `http://192.168.1.10:8081/*`. Never reuse either mobile SDK key or a server
   credential. Public Expo variables are visible in the bundle.
3. Put these settings in your ignored local `.env`. Replace both example values.

```dotenv
EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY=YOUR_RESTRICTED_BROWSER_KEY
EXPO_PUBLIC_GOOGLE_MAPS_PREVIEW_ORIGIN=http://192.168.1.10:8081
EXPO_PUBLIC_GOOGLE_MAPS_PLACE_DETAILS=false
```

4. Restart with `npx expo start --lan --clear`. Open the QR code in Expo Go,
   then open the picker in Profile or chat. A browser tap supplies coordinates.
   Enter the restaurant name and confirm. The browser and Expo Go can share the
   same key if both website origins are permitted by the key restrictions.
5. Optional automatic naming for browser label taps requires **Places API (New)**.
   Allow this API on the browser key and set `EXPO_PUBLIC_GOOGLE_MAPS_PLACE_DETAILS=true`
   only after reviewing [Place Details billing](https://developers.google.com/maps/documentation/places/web-service/place-details#fields).
   Requesting the display name and location can incur a separate charge per tap.
   An unsuccessful lookup keeps the pin and allows manual entry. The default
   preview makes no Places requests.

## Configure installed builds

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
- Check removal, the three-option limit, a point outside 2 km, an unmarked spot (long press in native builds, tap in browser previews)
  and the recenter button. After the other account confirms, test arrival as usual.
- If the map is blank, verify the bundle identifier or signing certificate, Maps
  SDK enablement and key restrictions in the build environment.

CI checks the JavaScript bundles and generates disposable native projects
with placeholder keys. Browser tests simulate Google events without network calls. Real maps require valid keys and a device check.
