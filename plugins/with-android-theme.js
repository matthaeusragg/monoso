const { AndroidConfig, withAndroidColors, withAndroidColorsNight, withAndroidStyles } = require("expo/config-plugins");
const { dark } = require("../constants/themeColors.json");

const systemBarFlag = "monoso_use_dark_system_bar_icons";

function setSystemBarFlag(mod, useDarkIcons) {
  const { resources } = mod.modResults;
  resources.bool = [
    ...(resources.bool ?? []).filter(item => item.$.name !== systemBarFlag),
    { $: { name: systemBarFlag }, _: String(useDarkIcons) },
  ];
  return mod;
}

module.exports = config => {
  config = withAndroidColors(config, mod => setSystemBarFlag(mod, true));
  // Expo supplies light colorPrimary from app.config.js. Android picks this override in night mode.
  config = withAndroidColorsNight(config, mod => {
    mod.modResults = AndroidConfig.Colors.assignColorValue(mod.modResults, {
      name: "colorPrimary",
      value: dark.accent,
    });
    return setSystemBarFlag(mod, false);
  });

  return withAndroidStyles(config, mod => {
    const appTheme = AndroidConfig.Styles.getAppThemeGroup();
    const splashTheme = { name: "Theme.App.SplashScreen", parent: "Theme.SplashScreen" };
    const setStyle = (parent, name, value) => {
      mod.modResults = AndroidConfig.Styles.assignStylesValue(mod.modResults, { add: true, parent, name, value });
    };
    // The activity can be visible between the native splash and the first React frame.
    setStyle(appTheme, "android:windowBackground", "@color/splashscreen_background");
    for (const theme of [appTheme, splashTheme]) {
      setStyle(theme, "android:windowLightStatusBar", `@bool/${systemBarFlag}`);
      setStyle(theme, "android:windowLightNavigationBar", `@bool/${systemBarFlag}`);
    }
    return mod;
  });
};
