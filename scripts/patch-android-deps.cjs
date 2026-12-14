const fs = require('fs');
const path = require('path');

const PATCHED_SMS_BUILD_GRADLE = `buildscript {
    repositories {
        google()
        mavenCentral()
    }

    dependencies {
        classpath 'com.android.tools.build:gradle:3.3.1'
    }
}

apply plugin: 'com.android.library'

def safeExtGet(prop, fallback) {
    rootProject.ext.has(prop) ? rootProject.ext.get(prop) : fallback
}

android {
    compileSdkVersion safeExtGet('compileSdkVersion', 28)

    defaultConfig {
        minSdkVersion safeExtGet('minSdkVersion', 16)
        targetSdkVersion safeExtGet('targetSdkVersion', 28)
        versionCode 1
        versionName "1.0.0"
    }
    lintOptions {
        abortOnError false
    }
}

repositories {
    google()
    maven {
        // All of React Native (JS, Obj-C sources, Android binaries) is installed from npm
        url "$rootDir/../node_modules/react-native/android"
    }
    mavenCentral()
}

dependencies {
    compileOnly "com.facebook.react:react-native:\${safeExtGet('reactNativeVersion', '+')}"
}
`;

/**
 * Patches legacy Android Gradle syntax (e.g. removed jcenter() and compile)
 * in react-native-get-sms-android so Gradle 9+ builds succeed in CI and locally.
 */
function patchAndroidDeps() {
  const targetGradle = path.join(
    __dirname,
    '..',
    'node_modules',
    'react-native-get-sms-android',
    'android',
    'build.gradle'
  );

  if (!fs.existsSync(targetGradle)) {
    console.log('[patch-android-deps] react-native-get-sms-android/android/build.gradle not found; skipping.');
    return;
  }

  const content = fs.readFileSync(targetGradle, 'utf8');
  if (content.includes('jcenter()') || /^\s*compile\s+["']/m.test(content)) {
    fs.writeFileSync(targetGradle, PATCHED_SMS_BUILD_GRADLE, 'utf8');
    console.log('[patch-android-deps] Patched react-native-get-sms-android/android/build.gradle for Gradle 9 compatibility.');
    return;
  }

  console.log('[patch-android-deps] react-native-get-sms-android/android/build.gradle already compatible.');
}

module.exports = { patchAndroidDeps };

if (require.main === module) {
  patchAndroidDeps();
}
