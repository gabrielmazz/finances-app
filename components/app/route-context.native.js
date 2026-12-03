// Expo Router's route context also feeds Metro's dependency graph.
export const ctx = require.context(
	process.env.EXPO_ROUTER_APP_ROOT,
	true,
	/^\.\/(?!web\/)(?!.*(?:\.web|\+api|\+html|\+middleware)\.[tj]sx?$).*\.[tj]sx?$/,
	process.env.EXPO_ROUTER_IMPORT_MODE,
);
