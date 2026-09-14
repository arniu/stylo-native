// core가 react-native에서 import하는 유일한 모듈. 공개 StyleSheet만 쓴다(deep import 금지: 내부 경로는 RN 버전마다 바뀌어 pure JS·`expo install` 호환을 깨뜨린다).
import { StyleSheet } from 'react-native';

/** plain style 객체만 넘긴다(배열·함수·marker 절대 안 넘김). 반환은 RN에서 같은 객체, RNW에서는 컴파일 결과. @internal */
export function createStyles<T extends object>(obj: T): T {
  return StyleSheet.create(obj as never) as unknown as T;
}
