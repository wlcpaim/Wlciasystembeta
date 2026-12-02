import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#06080c",
          900: "#0b0f15",
          800: "#111721",
          700: "#1a212c",
          600: "#252e3b",
        },
        grok: {
          bg: "#0a0a0a",
          surface: "#111111",
          border: "#1f1f1f",
          accent: "#10a37f",
          text: "#ececec",
          muted: "#8e8e8e",
        },
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"],
      },
      animation: {
        "spin-slow": "spin 3s linear infinite",
        "fade-in": "fadeIn 0.6s ease-out forwards",
        "logo-float": "logoFloat 2s ease-in-out infinite",
        fade: "overlayIn 0.18s ease-out both",
        sheet: "sheetIn 0.26s cubic-bezier(0.22,1,0.36,1) both",
      },
      keyframes: {
        overlayIn: { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        sheetIn: { "0%": { opacity: "0", transform: "translateY(24px) scale(0.985)" }, "100%": { opacity: "1", transform: "translateY(0) scale(1)" } },
        fadeIn: {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        logoFloat: {
          "0%, 100%": { transform: "translateY(0) rotate(0deg)" },
          "50%": { transform: "translateY(-6px) rotate(3deg)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
