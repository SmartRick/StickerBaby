const { withAndroidManifest } = require('expo/config-plugins');
// The desktop receiver deliberately uses HTTP on the user's private network.
module.exports = (config) => withAndroidManifest(config, (mod) => {
  const application = mod.modResults.manifest.application?.[0];
  if (application) application.$['android:usesCleartextTraffic'] = 'true';
  return mod;
});
