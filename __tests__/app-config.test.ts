import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, jest } from "@jest/globals";

import appJson from "../app.json";
import palette from "../constants/themeColors.json";
import easJson from "../eas.json";

const baseConfig = appJson.expo;
const appConfig = jest.requireActual("../app.config") as (args: {
  config: typeof baseConfig;
}) => typeof baseConfig;

describe("app icon assets", () => {
  const { adaptiveIcon } = baseConfig.android;

  it("uses the sage tile color for the Android icon background fallback", () => {
    expect(adaptiveIcon.backgroundColor).toBe(palette.dark.accent);
  });

  it.each([
    [baseConfig.icon, 1024, 2],
    [adaptiveIcon.backgroundImage, 1024, 2],
    [adaptiveIcon.foregroundImage, 1024, 6],
    [adaptiveIcon.monochromeImage, 1024, 6],
    [baseConfig.web.favicon, 512, 6],
    ["./assets/images/splash-icon.png", 1024, 6],
    ["./assets/images/play-console/android-app-icon.png", 512, 6],
  ])("ships %s as a square PNG with the expected color type", (file, size, colorType) => {
    const png = readFileSync(resolve(__dirname, "..", file));

    expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(png.toString("ascii", 12, 16)).toBe("IHDR");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
    // PNG color type 2 is RGB and type 6 is RGBA.
    expect(png[25]).toBe(colorType);
  });
});

describe("app variants", () => {
  const originalVariant = process.env.APP_VARIANT;

  afterEach(() => {
    if (originalVariant === undefined) {
      delete process.env.APP_VARIANT;
    } else {
      process.env.APP_VARIANT = originalVariant;
    }
  });

  it.each(["development", "production"])("sources both %s splash colors from the palette", variant => {
    process.env.APP_VARIANT = variant;
    const config = appConfig({ config: baseConfig });

    expect(config.plugins).toContainEqual(["expo-splash-screen", {
      image: "./assets/images/splash-icon.png",
      imageWidth: 200,
      resizeMode: "contain",
      backgroundColor: palette.light.canvas,
      dark: { backgroundColor: palette.dark.canvas },
    }]);
    expect(config.android.adaptiveIcon).toEqual(baseConfig.android.adaptiveIcon);
    expect(config.web.favicon).toBe(baseConfig.web.favicon);
  });

  it("uses separate identifiers and a distinct name and scheme for development", () => {
    process.env.APP_VARIANT = "development";

    const config = appConfig({ config: baseConfig });

    expect(config.name).toBe("monoso dev");
    expect(config.scheme).toBe("monoso-dev");
    expect(config.android.package).toBe("com.matthaeusragg.monoso.dev");
    expect(config.ios.bundleIdentifier).toBe("com.matthaeusragg.monoso.dev");
    expect(config.android.adaptiveIcon).toEqual(baseConfig.android.adaptiveIcon);
  });

  it("uses the dev scheme for a local config with a development bundle ID", () => {
    delete process.env.APP_VARIANT;
    const config = appConfig({
      config: { ...baseConfig, ios: { ...baseConfig.ios, bundleIdentifier: "com.matthaeusragg.monoso.dev" } },
    });

    expect(config.scheme).toBe("monoso-dev");
    expect(config.android.package).toBe("com.matthaeusragg.monoso.dev");
    expect(config.ios.bundleIdentifier).toBe("com.matthaeusragg.monoso.dev");
  });

  it("keeps production identifiers for a default production config or an explicit production build", () => {
    for (const variant of [undefined, "production"]) {
      if (variant === undefined) {
        delete process.env.APP_VARIANT;
      } else {
        process.env.APP_VARIANT = variant;
      }

      const bundleIdentifier = variant === undefined ? "com.matthaeusragg.monoso" : "com.matthaeusragg.monoso.dev";
      const config = appConfig({ config: { ...baseConfig, ios: { ...baseConfig.ios, bundleIdentifier } } });

      expect(config.name).toBe(baseConfig.name);
      expect(config.scheme).toBe("monoso");
      expect(config.android.package).toBe("com.matthaeusragg.monoso");
      expect(config.ios.bundleIdentifier).toBe("com.matthaeusragg.monoso");
    }
  });

  it("targets the release build's Android package and a closed testing track", () => {
    process.env.APP_VARIANT = easJson.build.production.env.APP_VARIANT;
    const config = appConfig({ config: baseConfig });
    const submission = easJson.submit["closed-testing"].android;

    expect(submission.applicationId).toBe(config.android.package);
    expect(submission.releaseStatus).toBe("completed");
    expect(submission.track).toBeTruthy();
    expect(["production", "beta", "internal", "qa"]).not.toContain(submission.track);
  });
});

describe("Android release versioning", () => {
  it("uses Expo's remote counter for every production build", () => {
    expect(easJson.cli.appVersionSource).toBe("remote");
    expect(easJson.build.production.autoIncrement).toBe(true);
  });
});
