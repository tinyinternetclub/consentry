/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
        mono: [
          '"Chivo Mono"',
          'ui-monospace',
          'SFMono-Regular',
          '"SF Mono"',
          'Menlo',
          'Consolas',
          'monospace',
        ],
      },
      colors: {
        neutral: {
          bg: '#f8f8f8',
          50: '#f8f8f8',
          100: '#f1f0f0',
          200: '#e5e3e0',
          300: '#d4d1cc',
          400: '#b0aca6',
          500: '#8b8780',
          600: '#6e6a63',
          700: '#57524c',
          800: '#3a3632',
          nearblack: '#4a4a4a',
          900: '#232323',
          950: '#1e1e1e',
        },
        status: {
          red: '#dc3545',
          orange: '#ea8801',
          amber: '#f5b048',
          green: '#2cb356',
          blue: '#0b85f4',
        },
        teal: {
          tint: '#d5e8e8',
        },
        slate: {
          850: '#172033',
          950: '#0b1120',
        },
      },
      fontSize: {
        'page-title': ['28px', { lineHeight: '1.2', fontWeight: '700' }],
        'section-heading': ['20px', { lineHeight: '1.2', fontWeight: '600' }],
        'card-title': ['16px', { lineHeight: '1.2', fontWeight: '600' }],
        'body-md': ['14px', { lineHeight: '1.5', fontWeight: '500' }],
        'body': ['14px', { lineHeight: '1.5', fontWeight: '400' }],
        'table-cell': ['13px', { lineHeight: '1.5', fontWeight: '400' }],
        'table-header': ['12px', { lineHeight: '1.5', fontWeight: '500' }],
        'caption': ['12px', { lineHeight: '1.5', fontWeight: '400' }],
      },
    },
  },
  plugins: [],
};
