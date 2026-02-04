/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        primary: '#2463eb',
        'primary-hover': '#145bb5',
        'primary-dark': '#1e40af',
        secondary: '#2b2b2b',
      },
      keyframes: {
        shine: {
          '100%': { transform: 'translateX(100%)' },
        },
      },
      animation: {
        shine: 'shine 2s infinite',
      },
    },
  },
  plugins: [],
};
