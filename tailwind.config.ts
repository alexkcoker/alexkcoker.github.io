import type { Config } from 'tailwindcss';

/**
 * Light, academic theme. The token names are the same ones the old dark
 * theme used (bg, surface, border, text-primary, ...) so components refer to
 * roles, not colors, and the palette can change here alone.
 *
 * WCAG contrast, measured against bg / paper / surface:
 *   text-primary 16.3 / 17.2 / 15.1, text-secondary 7.3 / 7.6 / 6.7,
 *   text-faint 5.1 / 5.4 / 4.7, accent 7.6 / 8.0 / 7.0, danger 6.3 / 6.6 / 5.8,
 *   warn 5.6 / 5.9 / 5.2. All clear AA (4.5) for body-size text.
 */
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    // md is where the sidebar appears; below it the site uses the top bar
    // and drawer. The brief puts that switch at ~768px.
    screens: {
      md: '769px',
      lg: '1024px',
      xl: '1280px',
    },
    extend: {
      colors: {
        /** Page background: a very light warm gray. */
        bg: '#FAF9F7',
        /** Pure white for panels that need to sit "on" the page (sandbox, callout). */
        paper: '#FFFFFF',
        /** Subtle warm-gray fill (code blocks, hover). */
        surface: '#F2F0EC',
        border: '#E3DFD8',
        'text-primary': '#1B1B1F',
        'text-secondary': '#57534E',
        /** Smallest labels (dates, captions). Still AA. */
        'text-faint': '#6F6A63',
        /** Deep ink blue. */
        accent: '#1F4E9C',
        'accent-soft': '#EBF0F8',
        danger: '#B42318',
        warn: '#8A5A00',
        /** Success dot ("reached goal"). */
        ok: '#2F7D4F',
      },
      fontFamily: {
        main: ['var(--font-inter)', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['var(--font-serif)', 'Georgia', 'serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        DEFAULT: '10px',
        sm: '6px',
      },
      maxWidth: {
        prose: '68ch',
      },
      transitionTimingFunction: {
        ease: 'ease-out',
      },
      transitionDuration: {
        fast: '150ms',
        medium: '250ms',
      },
      boxShadow: {
        card: '0 1px 2px rgba(27, 27, 31, 0.06), 0 8px 24px rgba(27, 27, 31, 0.06)',
      },
    },
  },
  plugins: [],
};

export default config;
