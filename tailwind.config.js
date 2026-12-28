const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

// Older screens use Tailwind's cool grays; these match the app's neutrals.
const neutral = {
  50: '#FAFAFA',
  100: '#F0F0F0',
  200: '#DEDEDE',
  300: '#CCCCCC',
  400: '#B0B0B0',
  500: '#8A8A8A',
  600: '#4F4F4F',
  700: '#2A2A2A',
  800: '#161616',
  900: '#000000',
  950: '#000000',
};

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/renderer/**/*.{js,jsx,ts,tsx,ejs}'],
  future: { hoverOnlyWhenSupported: true },
  theme: {
    extend: {
      // Room for the seven days of the calendar
      screens: { wide: '1100px' },
      colors: {
        paper: token('paper'),
        surface: token('surface'),
        line: token('line'),
        control: token('control'),
        ink: token('ink'),
        muted: token('muted'),
        spot: token('spot'),
        action: token('action'),
        danger: token('danger'),
        primary: token('action'),
        gray: neutral,
        slate: neutral,
      },
      fontFamily: {
        sans: ['Poppins', '"Cairo Arabic"', '"Segoe UI"', 'sans-serif'],
        // Alias used by the anime screens.
        cairo: ['Poppins', '"Cairo Arabic"', '"Segoe UI"', 'sans-serif'],
        heading: ['"League Spartan"', '"Cairo Arabic"', 'sans-serif'],
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.23, 1, 0.32, 1)',
        'in-out': 'cubic-bezier(0.77, 0, 0.175, 1)',
        drawer: 'cubic-bezier(0.32, 0.72, 0, 1)',
      },
    },
  },
  plugins: [],
};
