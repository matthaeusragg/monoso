const { light, dark } = require("./constants/themeColors.json");

module.exports = ({ config }) => {
  const productionId = "com.matthaeusragg.monoso";
  const developmentId = `${productionId}.dev`;
  const variant = process.env.APP_VARIANT;
  const localDevelopmentId = [config.ios?.bundleIdentifier, config.android?.package].includes(developmentId);
  const isDevelopment = variant === "development" || (!variant && localDevelopmentId);
  const applicationId = isDevelopment ? developmentId : productionId;

  return {
    ...config,
    primaryColor: light.accent,
    plugins: [
      // Register first so the Android styles mod runs after Expo creates the splash theme.
      "./plugins/with-android-theme",
      ...config.plugins.map(plugin => {
        if (!Array.isArray(plugin) || plugin[0] !== "expo-splash-screen") return plugin;
        const [name, options] = plugin;
        return [name, {
          ...options,
          backgroundColor: light.canvas,
          dark: { ...options.dark, backgroundColor: dark.canvas },
        }];
      }),
    ],
    name: isDevelopment ? "monoso dev" : config.name,
    scheme: isDevelopment ? "monoso-dev" : "monoso",
    ios: {
      ...config.ios,
      bundleIdentifier: applicationId,
    },
    android: {
      ...config.android,
      package: applicationId,
    },
  };
};
