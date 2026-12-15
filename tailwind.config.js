module.exports = {
  darkMode: 'class',
  presets: [require('nativewind/preset')],
  content: ['./app/**/*.{js,jsx,ts,tsx}', './components/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bondi: '#0095C8',
        navy: '#102A43',
        mist: '#EAF7FC',
        surface: '#EEF8FC',
        active: '#10B981',
        expired: '#EF4444',
        warning: '#F59E0B',
        ink: '#172B3A',
        muted: '#738391',
        line: '#E3EBF0',
      },
    },
  },
  plugins: [],
};
