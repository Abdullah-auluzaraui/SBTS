/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    // Hover styles stay stuck after a tap on touch screens
    future: { hoverOnlyWhenSupported: true },
    theme: {
        extend: {
            fontFamily: {
                sans: ['"Readex Pro"', 'sans-serif'],
            },
            // Green is the identity (700 is the lightest step that carries white text at AA).
            // Amber is reserved for the bus and for alerts. Everything else is slate.
            colors: {
                primary: {
                    50: '#f0fdf2',
                    100: '#dcfce3',
                    200: '#bbf7c9',
                    300: '#86efa1',
                    400: '#4ade73',
                    500: '#3ca92e',
                    600: '#16a34a',
                    700: '#15803d',
                    800: '#166534',
                    900: '#14532d',
                }
            },
            // Two radii: controls and surfaces. Two elevations: resting and floating.
            borderRadius: {
                control: '0.625rem',
                surface: '1rem',
            },
            boxShadow: {
                raised: '0 1px 2px rgb(15 23 42 / 0.06), 0 1px 1px rgb(15 23 42 / 0.04)',
                floating: '0 24px 48px -12px rgb(15 23 42 / 0.28), 0 2px 8px rgb(15 23 42 / 0.08)',
            },
            transitionTimingFunction: {
                spring: 'cubic-bezier(0.3, 1.4, 0.5, 1)',
                out: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
            },
            keyframes: {
                sheet: { from: { opacity: 0, transform: 'translateY(2rem)' } },
                pop: { from: { opacity: 0, transform: 'translateY(-0.375rem) scale(0.98)' } },
            },
            animation: {
                sheet: 'sheet 320ms cubic-bezier(0.2, 0.9, 0.3, 1.05)',
                pop: 'pop 180ms cubic-bezier(0.2, 0.8, 0.2, 1)',
            },
        },
    },
    plugins: [],
}
