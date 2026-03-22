/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Primary blue palette — trust, intelligence, professionalism
        primary: {
          50:  '#EFF6FF',
          100: '#DBEAFE',
          200: '#BFDBFE',
          300: '#93C5FD',
          400: '#60A5FA',
          500: '#3B82F6',
          600: '#2563EB',
          700: '#1D4ED8',
          800: '#1E40AF',
          900: '#1E3A8A',
          950: '#172554',
        },
        // Accent cyan — elevation, aspiration, sky
        accent: {
          50:  '#ECFEFF',
          100: '#CFFAFE',
          200: '#A5F3FC',
          300: '#67E8F9',
          400: '#22D3EE',
          500: '#06B6D4',
          600: '#0891B2',
        },
        // Light mode surfaces
        surface: {
          primary:   '#FFFFFF',
          secondary: '#F8FAFC',
          tertiary:  '#F1F5F9',
          elevated:  '#FFFFFF',
          border:    '#E2E8F0',
          'border-subtle': '#F1F5F9',
        },
        // Dark mode surfaces
        dark: {
          primary:   '#0B0F1A',
          secondary: '#111827',
          tertiary:  '#1F2937',
          elevated:  '#1A2035',
          border:    '#1F2937',
          'border-subtle': '#374151',
        },
        // Text
        content: {
          primary:   '#0F172A',
          secondary: '#475569',
          tertiary:  '#94A3B8',
          inverse:   '#F8FAFC',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Display"',
          '"Segoe UI"',
          'system-ui',
          'sans-serif',
        ],
        mono: ['"SF Mono"', '"JetBrains Mono"', '"Fira Code"', 'monospace'],
      },
      backgroundImage: {
        'gradient-light': 'linear-gradient(135deg, #F8FAFC 0%, #EFF6FF 50%, #F0F9FF 100%)',
        'gradient-dark':  'linear-gradient(135deg, #0B0F1A 0%, #0F172A 50%, #0B1120 100%)',
        'gradient-blue':  'linear-gradient(135deg, #3B82F6, #2563EB)',
        'gradient-ai':    'linear-gradient(135deg, #3B82F6, #06B6D4)',
        'gradient-glass-light': 'linear-gradient(135deg, rgba(255,255,255,0.9), rgba(255,255,255,0.7))',
        'gradient-glass-dark':  'linear-gradient(135deg, rgba(26,32,53,0.8), rgba(17,24,39,0.7))',
        'mesh-light': 'radial-gradient(at 20% 20%, rgba(59,130,246,0.08) 0%, transparent 50%), radial-gradient(at 80% 80%, rgba(6,182,212,0.06) 0%, transparent 50%)',
        'mesh-dark': 'radial-gradient(at 20% 20%, rgba(59,130,246,0.12) 0%, transparent 50%), radial-gradient(at 80% 80%, rgba(6,182,212,0.08) 0%, transparent 50%)',
      },
      boxShadow: {
        'glass':      '0 4px 30px rgba(0, 0, 0, 0.04)',
        'glass-lg':   '0 8px 40px rgba(0, 0, 0, 0.06)',
        'glass-xl':   '0 12px 60px rgba(0, 0, 0, 0.08)',
        'glass-dark': '0 4px 30px rgba(0, 0, 0, 0.3)',
        'glow-blue':  '0 0 20px rgba(59, 130, 246, 0.15)',
        'glow-blue-lg': '0 0 40px rgba(59, 130, 246, 0.2)',
        'inner-glow': 'inset 0 1px 0 rgba(255,255,255,0.1)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.25rem',
        '4xl': '1.5rem',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'float': 'float 6s ease-in-out infinite',
        'shimmer': 'shimmer 2s linear infinite',
        'fade-in': 'fadeIn 0.5s ease-out',
        'slide-up': 'slideUp 0.5s ease-out',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-12px)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
}
