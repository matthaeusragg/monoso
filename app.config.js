module.exports = ({ config }) => {
  const isDevelopment = process.env.APP_VARIANT === "development";

  return {
    ...config,
    name: isDevelopment ? "monoso dev" : config.name,
    scheme: isDevelopment ? "monoso-dev" : config.scheme,
    ios: {
      ...config.ios,
      bundleIdentifier: isDevelopment
        ? "com.matthaeusragg.monoso.dev"
        : config.ios.bundleIdentifier,
    },
    android: {
      ...config.android,
      package: isDevelopment
        ? "com.matthaeusragg.monoso.dev"
        : config.android.package,
    },
  };
};
