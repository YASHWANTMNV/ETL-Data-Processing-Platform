/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ivory: {
          50: '#F3F4E4',
          100: '#E5E8CE',
          200: '#D5DAB8',
          300: '#C4CAA8',
          400: '#AEB693',
        },
        sage: {
          50: '#EDF1EC',
          100: '#D7E0D6',
          200: '#B5C5B3',
          300: '#93AB90',
          400: '#789575',
          500: '#658062',
          600: '#547054',
          700: '#435B43',
          800: '#314431',
          900: '#1D241C',
          950: '#121811',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Menlo', 'monospace'],
      }
    },
  },
  plugins: [],
}
