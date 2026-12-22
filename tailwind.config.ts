import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Restrained monochrome + neo-fintech brand palette
        // (inspired by split dark-hero / alabaster-body design language)
        brand: {
          50: "#EEF1F5",
          100: "#E2E6E7",
          200: "#CBD2D9",
          300: "#9AA5B4",
          400: "#63728A",
          500: "#2F3E6E",
          600: "#1C2438",
          700: "#141A29",
          800: "#101010",
          900: "#0D1017",
        },
        accent: {
          500: "#4F7286", // muted steel teal
          600: "#3E5D70",
        },
        cat: {
          indigo: "#2F3E6E", // Present / Primary
          teal: "#4F7286",   // Leave / Info
          taupe: "#6B5A56",  // Late / Warning
          plum: "#8A7996",   // Holiday / Special
          rose: "#8C3B46",   // Absent / Alert
        },
        surface: {
          DEFAULT: "var(--bg)",
          elevated: "var(--bg-elevated)",
          subtle: "var(--bg-subtle)",
          glass: "var(--bg-glass)",
        },
        ink: {
          DEFAULT: "var(--text)",
          muted: "var(--text-muted)",
          subtle: "var(--text-subtle)",
        },
        line: {
          DEFAULT: "var(--border)",
          strong: "var(--border-strong)",
        },
      },
      fontFamily: {
        sans: [
          "var(--font-inter)",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif",
        ],
        display: [
          "var(--font-oxanium)",
          "var(--font-inter)",
          "sans-serif",
        ],
        serif: [
          "var(--font-serif)",
          "Georgia",
          "serif",
        ],
      },
      borderRadius: {
        "2xl": "1.125rem", // 18px flat row cards
        "3xl": "1.75rem",  // 28px hero / sheet transitions
      },
      boxShadow: {
        soft: "0 1px 2px rgba(16, 16, 16, 0.04)",
        card: "0 1px 2px rgba(16, 16, 16, 0.03), 0 4px 16px -8px rgba(16, 16, 16, 0.07)",
        elevated: "0 16px 36px -14px rgba(13, 16, 23, 0.24), 0 2px 6px rgba(13, 16, 23, 0.08)",
        nav: "0 10px 30px -10px rgba(13, 16, 23, 0.22), 0 1px 3px rgba(13, 16, 23, 0.06)",
        glow: "0 0 0 8px rgba(255, 255, 255, 0.08), 0 16px 32px -10px rgba(0, 0, 0, 0.45)",
        "glow-danger": "0 0 0 8px rgba(140, 59, 70, 0.22), 0 16px 32px -10px rgba(140, 59, 70, 0.35)",
        "glow-success": "0 0 0 8px rgba(79, 114, 134, 0.24), 0 16px 32px -10px rgba(79, 114, 134, 0.35)",
      },
      keyframes: {
        "pulse-ring": {
          "0%": { transform: "scale(0.94)", opacity: "0.45" },
          "80%, 100%": { transform: "scale(1.26)", opacity: "0" },
        },
        "fade-up": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      animation: {
        "pulse-ring": "pulse-ring 2.6s cubic-bezier(0.2, 0.6, 0.35, 1) infinite",
        "fade-up": "fade-up 0.35s cubic-bezier(0.22, 1, 0.36, 1) both",
        shimmer: "shimmer 1.6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
