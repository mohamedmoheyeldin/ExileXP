import { defineConfig } from "vitest/config";

// Separate from vite.config.ts: the tests cover plain TypeScript (log
// parsing, data checks) and don't need the React plugins.
export default defineConfig({
	test: {
		environment: "node",
		include: ["tests/**/*.test.ts"],
	},
});
