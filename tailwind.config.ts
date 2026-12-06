import type { Config } from 'tailwindcss';

/**
 * Light-first editorial palette. Semantic colors (success / danger / progress) are
 * reserved for system states and notifications — never decorative.
 */
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F8FAFC', // app background (pearl grey)
        line: '#E2E8F0', // card borders
        ink: '#16193B', // brand + headings (deep indigo)
        brand: {
          500: '#6C63FF', // electric purple: accents, icons, logo, focus
          600: '#5A52E8', // CTA background (5.5:1 with white)
          700: '#4F46E5', // CTA hover / active indigo
        },
        lavender: '#EEF0FF',
        success: { fg: '#059669', bg: '#ECFDF5', line: '#A7F3D0' },
        danger: { fg: '#DC2626', bg: '#FEF2F2', line: '#FECACA' },
        progress: { fg: '#4F46E5', bg: '#EEF2FF' },
      },
      fontFamily: {
        sans: ['var(--font-jakarta)', 'Plus Jakarta Sans', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      borderRadius: { card: '16px', ctl: '12px' },
      keyframes: {
        indeterminate: { '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'translateX(250%)' } },
        'toast-in': { '0%': { opacity: '0', transform: 'translateY(-8px)' }, '100%': { opacity: '1', transform: 'none' } },
      },
      animation: {
        indeterminate: 'indeterminate 1.4s ease-in-out infinite',
        'toast-in': 'toast-in 200ms ease-out',
      },
    },
  },
  plugins: [],
};

export default config;
