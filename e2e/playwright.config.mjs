// @ts-check
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",

  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 2,
  workers: process.env.CI ? 1 : undefined,

  reporter: [
    ["html", { open: "never" }],
    ["list"],
  ],

  use: {
    baseURL: "http://ovs.odl.local:8089",
    trace: "on-first-retry",
  },

  projects: [
    {
      name: "chromium",
      use: { ...devices.chromiumDesktop },
    },
  ],
});
