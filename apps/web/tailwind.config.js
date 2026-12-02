/** @type {import('tailwindcss').Config} */
module.exports = {
  // FIX: `./components/**` (and `./lib/**`, which builds Tailwind class strings
  // in lib/kitchen.ts) were missing, so classes used in components were purged.
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Dark premium palette taken from mockups/*.jpg.
        // bg: #0F0F10 / #141414 → night.* ; surface: #1E1E1E–#2B2B2B → surface.*
        night: { 950: "#080809", 900: "#0F0F10", 800: "#141414" },
        surface: {
          DEFAULT: "#1E1E1E",
          card: "#22262B",
          high: "#2B2B2B",
          drawer: "#1C1C1C",
        },
        gold: { DEFAULT: "#E8A93C", light: "#F4C877", dark: "#B9842A" },
        coral: { DEFAULT: "#F47C6D", dark: "#DE6A5C" },
        line: "#3A3A3A", // divider
      },
      fontFamily: {
        // CSS variables are provided by next/font/local in app/layout.tsx.
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        script: ["var(--font-script)", "cursive"],
      },
      borderRadius: {
        card: "18px",
        tile: "14px",
        sheet: "24px",
        pill: "9999px",
      },
      boxShadow: {
        card: "0 12px 30px -12px rgba(0,0,0,0.75)",
        gold: "0 10px 26px -10px rgba(232,169,60,0.55)",
        drawer: "-24px 0 60px -12px rgba(0,0,0,0.85)",
      },
      keyframes: {
        "slide-in-right": {
          from: { transform: "translateX(100%)" },
          to: { transform: "translateX(0)" },
        },
        "slide-in-up": {
          from: { transform: "translateY(100%)" },
          to: { transform: "translateY(0)" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
      },
      animation: {
        "slide-in-right": "slide-in-right 280ms ease-out",
        "slide-in-up": "slide-in-up 280ms ease-out",
        "fade-in": "fade-in 200ms ease-out",
      },
    },
  },
  plugins: [],
};
