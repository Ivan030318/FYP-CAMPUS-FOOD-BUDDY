// Keep each platform's SDK key in native configuration, outside the public Expo manifest.
const mapsPlugin = require('react-native-maps/app.plugin.js');
const withMaps = mapsPlugin.default ?? mapsPlugin;

module.exports = function withGoogleMaps(config) {
  const iosGoogleMapsApiKey = process.env.GOOGLE_MAPS_IOS_API_KEY?.trim();
  const androidGoogleMapsApiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY?.trim();
  config.extra = {
    ...config.extra,
    nativeGoogleMaps: { ios: !!iosGoogleMapsApiKey, android: !!androidGoogleMapsApiKey },
  };
  if (!iosGoogleMapsApiKey && !androidGoogleMapsApiKey) return config;
  return withMaps(config, { iosGoogleMapsApiKey, androidGoogleMapsApiKey });
};
