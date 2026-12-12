import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#14110e",
        charcoal: "#211c17",
        gold: {
          DEFAULT: "#c6a15a",
          bright: "#e6cd8d",
          deep: "#8c6424",
        },
        paper: "#f4efe6",
        card: "#fffdfb",
        stone: "#6f675e",
        line: "#e5dccf",
      },
      fontFamily: {
        sans: ["var(--font-outfit)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-fraunces)", "ui-serif", "Georgia", "serif"],
      },
      boxShadow: {
        card: "0 18px 50px rgba(20, 17, 14, 0.08)",
      },
    },
  },
  plugins: [],
};

export default config;
