/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        canvas: {
          DEFAULT: '#FAFAFA',
          dark: '#000000',
        },
        surface: {
          DEFAULT: '#FFFFFF',
          dark: '#0A0A0C',
        },
        elevated: {
          DEFAULT: '#F4F4F5',
          dark: '#111114',
        },
        subtle: {
          DEFAULT: '#E4E4E7',
          dark: 'rgba(255, 255, 255, 0.1)',
        },
        ink: {
          DEFAULT: '#09090B',
          muted: '#52525B',
          dark: '#FAFAFA',
          'dark-muted': '#A1A1AA',
        },
        branch: {
          bg: '#F4F4F5',
          text: '#18181B',
          border: '#D4D4D8',
          'dark-bg': 'rgba(255, 255, 255, 0.06)',
          'dark-text': '#E4E4E7',
          'dark-border': 'rgba(255, 255, 255, 0.16)',
        },
      },
      fontFamily: {
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
