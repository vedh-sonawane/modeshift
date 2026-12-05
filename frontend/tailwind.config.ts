import type { Config } from 'tailwindcss';

// MODESHIFT "Civic Editorial" tokens. Flat, neutral, one accent.
// Mode palette mirrors schemas.py MODE_COLORS (muted, not neon). Never diverge.
const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        base: '#0A0B0D',
        surface: { 1: '#121316', 2: '#1A1C20', 3: '#232529' },
        hairline: '#2A2D33',
        'hairline-strong': '#3A3E45',
        txt: {
          primary: '#F2F3F5',
          secondary: '#B4B8C0',
          dim: '#7D828C',
          faint: '#565A62',
        },
        accent: { DEFAULT: '#5B6CFF', hover: '#6E7DFF', text: '#A7B1FF' },
        positive: '#4FB477',
        negative: '#D96C6C',
        caution: '#D7A04B',
        // semantic aliases used across components
        good: '#5B6CFF',
        warn: '#D96C6C',
        'co2-down': '#4FB477',
        // refined mode palette (identical to schemas.py)
        mode: {
          car: '#E08A5B',
          bus: '#56A8C9',
          go: '#8E7BC4',
          bike: '#9DBE63',
          walk: '#C9CDD6',
        },
      },
      fontFamily: {
        sans: ['"Hanken Grotesk Variable"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Fraunces Variable"', '"Hanken Grotesk Variable"', 'Georgia', 'serif'],
        mono: ['"Geist Mono Variable"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        sm: '6px',
        md: '8px',
      },
      transitionTimingFunction: {
        shift: 'cubic-bezier(0.2,0,0,1)',
      },
      boxShadow: {
        panel: '0 1px 2px rgba(0,0,0,0.4), 0 8px 24px -12px rgba(0,0,0,0.6)',
        pop: '0 8px 32px -8px rgba(0,0,0,0.7)',
      },
    },
  },
  plugins: [],
};

export default config;
