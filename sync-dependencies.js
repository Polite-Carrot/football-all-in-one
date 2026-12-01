'use strict';
const fs = require('fs');
const path = require('path');

// AGP 9 rejects proguard-android.txt; in-app-review 8.0.0 still ships it (minify is off, so the swap changes nothing else).
function patchInAppReviewGradle() {
  const file = path.join(__dirname, 'node_modules/@capacitor-community/in-app-review/android/build.gradle');
  if (!fs.existsSync(file)) return;
  const src = fs.readFileSync(file, 'utf8');
  const fixed = src.replace("getDefaultProguardFile('proguard-android.txt')", "getDefaultProguardFile('proguard-android-optimize.txt')");
  if (fixed !== src) fs.writeFileSync(file, fixed);
}

// Keep the plain-script entry point derived from the installed, pinned package.
module.exports = function syncDependencies() {
  const target = path.join(__dirname, 'vendor/unity-ads.js');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  /* The website build (CI) cannot install the private package, and js/ads.js stays inert on the web anyway. */
  if (process.env.WEB_ONLY) {
    fs.writeFileSync(target, '/* Web build: Unity Ads is native-only. */\n');
    return;
  }
  fs.copyFileSync(require.resolve('@politecarrot/capacitor-unity-ads'), target);
  patchInAppReviewGradle();
};
