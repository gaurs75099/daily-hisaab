const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { patchAndroidDeps } = require('./patch-android-deps.cjs');

const rootDir = path.resolve(__dirname, '..');
const androidDir = path.join(rootDir, 'android');
const initScriptPath = path.join(__dirname, 'windows-short-cxx.init.gradle');
const apkPath = path.join(
  androidDir,
  'app',
  'build',
  'outputs',
  'apk',
  'release',
  'app-release.apk',
);

function runCommand(cmd, args, cwd, env = process.env) {
  execFileSync(cmd, args, {
    cwd,
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
}

function main() {
  patchAndroidDeps();

  if (!fs.existsSync(androidDir)) {
    console.log('android/ folder not found. Running expo prebuild...');
    runCommand(
      'npx',
      ['expo', 'prebuild', '--platform', 'android', '--non-interactive'],
      rootDir,
      { ...process.env, EXPO_NO_TELEMETRY: '1' },
    );
  }

  const gradleArgs = [
    'assembleRelease',
    '-PreactNativeArchitectures=arm64-v8a',
    '--no-daemon',
  ];

  if (process.platform === 'win32') {
    const driveRoot = path.parse(rootDir).root.replace(/\\/g, '/');
    const shortCxxDir = `${driveRoot}dh_cxx`;
    gradleArgs.push(
      '--init-script',
      initScriptPath,
      `-Ddh.cxx.dir=${shortCxxDir}`,
    );
    console.log(
      `Using short CMake staging directory (${shortCxxDir}) to prevent Windows 260-char MAX_PATH errors.`,
    );
  }

  const gradleCmd = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
  runCommand(gradleCmd, gradleArgs, androidDir);

  if (!fs.existsSync(apkPath)) {
    throw new Error(`Expected APK not found at ${apkPath}`);
  }

  const sizeMb = (fs.statSync(apkPath).size / (1024 * 1024)).toFixed(2);
  console.log(`\nAPK built successfully: ${apkPath} (${sizeMb} MB)`);
}

main();
