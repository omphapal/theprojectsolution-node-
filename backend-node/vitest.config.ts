import { defineConfig } from "vitest/config";

// Unit tests need no database. Integration tests (tests/integration) need TEST_DB_* variables pointing at a MySQL
// server where the test account may create and drop its own scratch databases (named tps_test_*); they never touch
// DB_NAME. See docs/NODE_BACKEND_ARCHITECTURE.md, "Tests".
export default defineConfig({
  test: {
    root: __dirname,
    include: ["tests/**/*.test.ts"],
    environment: "node",
    testTimeout: 60_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
});
