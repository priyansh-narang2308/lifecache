const { hairlineWidth } = require('nativewind/theme');

const channel = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        background: channel('background'),
        foreground: channel('foreground'),
        surface: channel('surface'),
        accent: { DEFAULT: channel('accent'), foreground: '#FFFFFF' },
        conflict: channel('conflict'),
        ok: channel('ok'),
        // Source colours (design brief §3), identical in both themes.
        src: {
          photo: '#FF7A70',
          screenshot: '#5B8CFF',
          voice: '#B48CFF',
          location: '#3DD6B0',
          calendar: '#FF9F45',
          message: '#4CD964',
          usage: '#8A94A6',
          document: '#F2C94C',
        },
        // shadcn tokens used by React Native Reusables components.
        border: channel('border'),
        input: channel('input'),
        ring: channel('ring'),
        primary: { DEFAULT: channel('primary'), foreground: channel('primary-foreground') },
        secondary: { DEFAULT: channel('secondary'), foreground: channel('secondary-foreground') },
        destructive: { DEFAULT: channel('destructive'), foreground: '#FFFFFF' },
        muted: { DEFAULT: channel('muted'), foreground: channel('muted-foreground') },
        popover: { DEFAULT: channel('popover'), foreground: channel('popover-foreground') },
        card: { DEFAULT: channel('card'), foreground: channel('card-foreground') },
      },
      fontFamily: {
        inter: ['Inter_400Regular'],
        'inter-medium': ['Inter_500Medium'],
        'inter-semibold': ['Inter_600SemiBold'],
        'inter-bold': ['Inter_700Bold'],
      },
      borderRadius: {
        card: '24px',
        sheet: '28px',
        thumb: '16px',
        tile: '10px',
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 4px)',
        sm: 'calc(var(--radius) - 8px)',
      },
      borderWidth: {
        hairline: hairlineWidth(),
      },
    },
  },
  future: {
    hoverOnlyWhenSupported: true,
  },
  plugins: [require('tailwindcss-animate')],
};
