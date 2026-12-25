module.exports = {
  content: ['./src/**/*.{[hH][tT][mM],[hH][tT][mM][lL],ts}'],
  theme: {
    screens: {
      xs: { raw: 'screen and (min-width: 0px) and (max-width: 599.98px)' },
      sm: { raw: 'screen and (min-width: 600px) and (max-width: 959.98px)' },
      md: { raw: 'screen and (min-width: 960px) and (max-width: 1279.98px)' },
      lg: { raw: 'screen and (min-width: 1280px) and (max-width: 1919.98px)' },
      xl: { raw: 'screen and (min-width: 1920px) and (max-width: 4999.98px)' },
      'lt-sm': { raw: 'screen and (max-width: 599.98px)' },
      'lt-md': { raw: 'screen and (max-width: 959.98px)' },
      'lt-lg': { raw: 'screen and (max-width: 1279.98px)' },
      'lt-xl': { raw: 'screen and (max-width: 1919.98px)' },
      'gt-xs': { raw: 'screen and (min-width: 600px)' },
      'gt-sm': { raw: 'screen and (min-width: 960px)' },
      'gt-md': { raw: 'screen and (min-width: 1280px)' },
      'gt-lg': { raw: 'screen and (min-width: 1920px)' },
    },
    extend: {},
  },
  plugins: [],
}
