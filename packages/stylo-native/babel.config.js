// Jest(babel-jest) 전용. bob 빌드는 bob 자체 preset(configFile:false)을 쓴다.
// 두 preset 모두 초기화자 없는 타입 전용 클래스 필드(ThemedSheet.__stylo)를 제거한다(allowDeclareFields=false).
module.exports = {
  presets: ['module:@react-native/babel-preset'],
};
