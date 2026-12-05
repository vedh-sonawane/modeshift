import type { Config } from 'tailwindcss';

// MODESHIFT design tokens (see BUILD_CONTRACT.md "DESIGN TOKENS").
// Mode palette is identical to schemas.py MODE_COLORS. Never diverge.
const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // base surfaces
        base: '#05070A',
        panel: 'rgba(14,18,24,0.72)',
        'panel-solid': '#0E1218',
        hairline: 'rgba(255,255,255,0.08)',
        // text
        txt: {
          primary: '#E6EDF3',
          secondary: '#8B98A8',
          dim: '#55606E',
        },
        // mode palette (map + charts + legend)
        mode: {
          car: '#FF8A4C',
          bus: '#3CDCF0',
          go: '#A878FF',
          bike: '#B0F050',
          walk: '#E2E8F0',
        },
        // semantic
        good: '#3CDCF0',
        warn: '#FF8A4C',
        'co2-down': '#B0F050',
      },
      fontFamily: {
        sans: ['"Space Grotesk Variable"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono Variable"', 'ui-monospace', 'monospace'],
      },
      letterSpacing: {
        tightest: '-0.02em',
        label: '0.12em',
      },
      fontSize: {
        label: ['11px', { lineHeight: '1', letterSpacing: '0.12em' }],
      },
      backdropBlur: {
        panel: '18px',
      },
      transitionTimingFunction: {
        shift: 'cubic-bezier(0.22,1,0.36,1)',
      },
      boxShadow: {
        panel:
          'inset 0 1px 0 rgba(255,255,255,0.04), 0 24px 60px -20px rgba(0,0,0,0.8)',
        'panel-active':
          'inset 0 1px 0 rgba(255,255,255,0.06), 0 0 0 1px rgba(60,220,240,0.14), 0 24px 60px -20px rgba(0,0,0,0.85), 0 0 40px -8px rgba(60,220,240,0.1)',
      },
    },
  },
  plugins: [],
};

export default config;
