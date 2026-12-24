/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        canvas: {
          DEFAULT: '#F8FAFC',
          dark: '#0D1117',
        },
        surface: {
          DEFAULT: '#FFFFFF',
          dark: '#161B22',
        },
        subtle: {
          DEFAULT: '#E2E8F0',
          dark: '#30363D',
        },
        ink: {
          DEFAULT: '#0F172A',
          muted: '#475569',
          dark: '#E6EDF3',
          'dark-muted': '#8B949E',
        },
        branch: {
          bg: '#EEF2FF',
          text: '#4338CA',
          border: '#C7D2FE',
          'dark-bg': 'rgba(99, 102, 241, 0.16)',
          'dark-text': '#A5B4FC',
          'dark-border': 'rgba(129, 140, 248, 0.32)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
