// 빌드 전용(테스트 tsconfig는 @types/node를 쓴다). 라이브러리 소스가 Node 타입 없이 module/require를 참조하기 위한 최소 선언.
declare const module: { hot?: unknown } | undefined;
// eslint 없음. 지연 로드 `require` 결과는 호출부에서 `typeof import()`로 주석한다.
declare function require(id: string): any;
