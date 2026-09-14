// 벤치 theme 토큰(apps/benchmark의 light/dark 값과 동일). 다크 전환은 darkMode: 'class'(setColorScheme 수동 전환 요구사항).
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.tsx', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        bg: { DEFAULT: '#ffffff', dark: '#000000' },
        fg: { DEFAULT: '#111111', dark: '#eeeeee' },
        accent: { DEFAULT: '#0066ff', dark: '#66aaff' },
        card: { DEFAULT: '#f2f2f2', dark: '#1e1e1e' },
      },
      spacing: { sm: '4px', md: '8px', lg: '16px' },
      borderRadius: { sm: '4px', md: '12px' },
    },
  },
  plugins: [],
};
