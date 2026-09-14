// babel-preset-expo(SDK 57)는 react-native-worklets가 설치돼 있으면 worklets plugin을 자동 포함한다. 명시 추가는 Reanimated 4 요구사항을 드러내기 위한 것이며 변환 결과는 동일하다.
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: ['react-native-worklets/plugin'],
  };
};
