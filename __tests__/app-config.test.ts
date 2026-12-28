import { afterEach, describe, expect, it, jest } from "@jest/globals";

import appJson from "../app.json";

const baseConfig = appJson.expo;
const appConfig = jest.requireActual("../app.config") as (args: {
  config: typeof baseConfig;
}) => typeof baseConfig;

describe("app variants", () => {
  const originalVariant = process.env.APP_VARIANT;

  afterEach(() => {
    if (originalVariant === undefined) {
      delete process.env.APP_VARIANT;
    } else {
      process.env.APP_VARIANT = originalVariant;
    }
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
});
