/** Metro(RN·Expo web)와 RN Jest preset이 정의하는 dev 플래그. 라이브러리는 이 값을 직접 분기한다(release 번들 DCE). 다른 번들러는 DefinePlugin 등으로 정의해야 한다. */
declare const __DEV__: boolean;
