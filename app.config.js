module.exports = ({ config }) => {
  const productionId = "com.matthaeusragg.monoso";
  const developmentId = `${productionId}.dev`;
  const variant = process.env.APP_VARIANT;
  const localDevelopmentId = [config.ios?.bundleIdentifier, config.android?.package].includes(developmentId);
  const isDevelopment = variant === "development" || (!variant && localDevelopmentId);
  const applicationId = isDevelopment ? developmentId : productionId;

  return {
    ...config,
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
