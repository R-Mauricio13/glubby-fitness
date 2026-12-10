// Signs release builds with the upload key when CI provides it (env vars), otherwise falls back to the debug key.
// Keeps android/ fully generated (Continuous Native Generation): no hand edits to native files.
const { withAppBuildGradle } = require('expo/config-plugins');

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, cfg => {
    let g = cfg.modResults.contents;
    if (g.includes('CHADDIFY_UPLOAD_STORE_FILE')) return cfg;
    g = g.replace(
      /signingConfigs\s*\{/,
      `signingConfigs {
        release {
            if (System.getenv('CHADDIFY_UPLOAD_STORE_FILE')) {
                storeFile file(System.getenv('CHADDIFY_UPLOAD_STORE_FILE'))
                storePassword System.getenv('CHADDIFY_UPLOAD_STORE_PASSWORD')
                keyAlias System.getenv('CHADDIFY_UPLOAD_KEY_ALIAS')
                keyPassword System.getenv('CHADDIFY_UPLOAD_KEY_PASSWORD')
            }
        }`,
    );
    g = g.replace(
      /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
      `$1signingConfig System.getenv('CHADDIFY_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug`,
    );
    cfg.modResults.contents = g;
    return cfg;
  });
};
