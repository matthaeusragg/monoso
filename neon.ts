import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  // Declare your Neon services here
  preview: {
    realtime: true,
  },
  auth: true,
  functions: {
    account: {
      name: "monoso account API",
      source: "server/account/index.ts",
      env: {
        MONOSO_AUTH_ORIGIN: { value: process.env.MONOSO_AUTH_ORIGIN, required: false, onUndefined: "skip" },
        MONOSO_EMAIL_ENABLED: { value: process.env.MONOSO_EMAIL_ENABLED, required: false, onUndefined: "skip" },
        MONOSO_NEON_PROJECT_ID: { value: process.env.MONOSO_NEON_PROJECT_ID, required: false, onUndefined: "skip" },
        MONOSO_NEON_API_KEY: { value: process.env.MONOSO_NEON_API_KEY, required: false, onUndefined: "skip" },
        MONOSO_GROUP_INVITE_KEY: { value: process.env.MONOSO_GROUP_INVITE_KEY, required: false, onUndefined: "skip" },
      },
    },
  },
  // Branch policy: per-branch tuning
  branch: (branch) => {
    if (branch.isDefault) {
      // Default branch: no overrides, uses project defaults
      return {};
    }
    if (!branch.exists) {
      // New non-default branches: auto-expire
      // Run `neon checkout <name>` to create a new branch with these settings
      return { ttl: "7d" };
    }
    // Existing branch: no changes
    return {};
  },
});
