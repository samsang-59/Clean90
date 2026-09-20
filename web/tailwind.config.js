/** @type {import('tailwindcss').Config} */
// Design tokens from docs/design/README.md (high-fidelity handoff).
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        base: '#0a0918',
        ink: '#f4f3ff', // text-primary
        lime: { DEFAULT: '#c6ff3d', deep: '#7ce000' },
        danger: { DEFAULT: '#ff5a6e', warm: '#ffb27a' },
        history: {
          done: '#3f8f5f',
          off: '#ff5a6e',
          today: '#c6ff3d',
          future: 'rgba(255,255,255,.08)',
        },
      },
      fontFamily: {
        sans: ["'Space Grotesk'", 'system-ui', 'sans-serif'],
        mono: ["'JetBrains Mono'", 'ui-monospace', 'monospace'],
      },
      borderRadius: { badge: '24px' },
      boxShadow: {
        lime: '0 8px 20px -6px rgba(182,242,44,.5)',
        'lime-lg': '0 12px 30px -8px rgba(182,242,44,.6)',
        'lime-btn': '0 10px 24px -8px rgba(182,242,44,.5)',
      },
      backgroundImage: {
        'accent-gradient': 'linear-gradient(145deg, #c6ff3d, #7ce000)',
        'app-shell': 'radial-gradient(120% 70% at 15% 0%, #1a1440 0%, #0d0b22 50%, #0a0918 100%)',
        'app-shell-mobile': 'radial-gradient(130% 60% at 50% 0%, #1a1440 0%, #0d0b22 55%, #0a0918 100%)',
      },
      keyframes: {
        climb: {
          '0%': { transform: 'translateY(6px)', opacity: '.3' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        popIn: {
          '0%': { transform: 'scale(.96)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
      },
      animation: {
        climb: 'climb .5s ease-out',
        popIn: 'popIn .3s ease-out',
      },
    },
  },
  plugins: [],
};
