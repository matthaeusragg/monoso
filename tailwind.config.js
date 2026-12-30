/** @type {import('tailwindcss').Config} */
const colors = require("./constants/nativewindColors.ts").default;
const plugin = require("tailwindcss/plugin");

const webRoles = ({ theme, content, surface, outline }) => ({
  "--app-canvas": theme.background,
  "--app-ink": content.primary,
  "--app-accent": content.accent,
  "--app-outline": outline.control,
  "--app-selected": surface.selected,
});

module.exports = {
  content: ["App.tsx", "./app/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}", "./constants/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  darkMode: "class",
  theme: { extend: { colors } },
  plugins: [
    plugin(({ addBase }) => {
      addBase({
        ":root": webRoles(colors.light),
        ":root.dark": webRoles(colors.dark),
      });
    }),
  ],
};
