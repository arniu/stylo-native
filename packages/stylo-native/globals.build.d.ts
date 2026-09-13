// 빌드 전용(테스트 tsconfig는 @types/node를 쓴다). 라이브러리 소스가 Node 타입 없이 process/module을 참조하기 위한 최소 선언.
declare const process: { env: { NODE_ENV?: string } };
declare const module: { hot?: unknown } | undefined;
