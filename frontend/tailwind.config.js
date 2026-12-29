/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        sidebar: {
          bg: '#1e293b',
          hover: '#334155',
          text: '#f8fafc',
          muted: '#94a3b8',
        },
        overdose: {
          bg: '#f8fafc',
          success: '#10b981',
          warning: '#f59e0b',
          danger: '#ef4444',
          blue: '#2563eb',
        },
      },
    },
  },
  plugins: [],
};
