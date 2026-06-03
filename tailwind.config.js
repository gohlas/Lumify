/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans:  ['DM Sans',  'sans-serif'],
        mono:  ['DM Mono',  'monospace'],
        display: ['DM Sans', 'sans-serif'],  // no more Syne for display text
      },
      colors: {
        bg:     'rgb(var(--color-bg)     / <alpha-value>)',
        bg2:    'rgb(var(--color-bg2)    / <alpha-value>)',
        accent: 'rgb(var(--color-accent) / <alpha-value>)',
        danger: 'rgb(var(--color-danger) / <alpha-value>)',
        warn:   'rgb(var(--color-warn)   / <alpha-value>)',
        ok:     'rgb(var(--color-ok)     / <alpha-value>)',
      },
    },
  },
  plugins: [],
}
