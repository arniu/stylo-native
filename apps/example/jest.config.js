const preset = require('jest-expo/jest-preset');
// watchPlugins는 전역 옵션이라 project 설정에서는 뺀다.
const { watchPlugins: _watchPlugins, ...android } = require('jest-expo/android/jest-preset');

// 워크스페이스 심링크는 realpath(packages/stylo-native/lib/)로 해석돼 node_modules 패턴에 안 걸린다.
// lib/commonjs는 이미 변환된 CJS이므로 변환에서 제외한다.
const transformIgnorePatterns = [...preset.transformIgnorePatterns, '/packages/stylo-native/lib/'];

// jest-expo의 플랫폼 preset(jest-expo/android)은 babel-jest 항목을 caller만 있는 것으로 바꿔 끼우므로,
// babel 설정 파일이 없는 이 앱에서는 root preset이 넣어 주는 기본 babel preset이 사라진다. root 것을 platform만 바꿔 다시 넣는다.
const babelKey = '\\.[jt]sx?$';
const [, babelOpts] = preset.transform[babelKey];
android.transform[babelKey] = ['babel-jest', { ...babelOpts, caller: { ...babelOpts.caller, platform: 'android' } }];

module.exports = {
  projects: [
    { preset: 'jest-expo', transformIgnorePatterns },
    // Platform.OS로 분기하는 화면(dynamic-color)만 Android preset으로 한 번 더 돌린다.
    { ...android, transformIgnorePatterns, testMatch: ['<rootDir>/__tests__/dynamic-color.test.tsx'] },
  ],
};
