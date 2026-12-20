// @ts-check
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.js',
  timeout: 30000,
  retries: 0,
  workers: 1,
  reporter: 'list',
  use: {
    headless: true
  }
});
