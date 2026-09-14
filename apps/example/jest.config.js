const preset = require('jest-expo/jest-preset');

module.exports = {
  preset: 'jest-expo',
  // 워크스페이스 심링크는 realpath(packages/stylo-native/lib/)로 해석돼 node_modules 패턴에 안 걸린다.
  // lib/commonjs는 이미 변환된 CJS이므로 변환에서 제외한다.
  transformIgnorePatterns: [...preset.transformIgnorePatterns, '/packages/stylo-native/lib/'],
};
