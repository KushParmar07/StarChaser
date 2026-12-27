/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        serif: ['"Instrument Serif"', 'Georgia', 'serif'],
        sans: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        obsidian: '#09070F',
        panel: '#120E1D',
        borderline: '#271F3A',
        starlight: '#C8B6FF',
        silver: '#F3EFFA',
        slateviolet: '#9488B0',
        brass: '#E6C77E',
      },
    },
  },
  plugins: [],
};
