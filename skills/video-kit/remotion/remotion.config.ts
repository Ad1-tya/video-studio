// Used by `npx remotion studio src/index.ts` from this folder (the kit's own preview).
// Renders go through scripts/render.mjs, which applies the same webpack override.
import { Config } from "@remotion/cli/config";
import os from "node:os";
import path from "node:path";

const home = process.env.VIDEO_STUDIO_HOME || path.join(os.homedir(), ".video-studio");
const modules = path.join(home, "engine", "remotion", "node_modules");

Config.setVideoImageFormat("jpeg");
Config.overrideWebpackConfig((c) => ({
  ...c,
  resolve: {
    ...c.resolve,
    modules: [modules, ...(c.resolve?.modules ?? ["node_modules"])],
    alias: { ...(c.resolve?.alias as object), "@project": path.join(process.cwd(), process.env.VIDEO_PROJECT_CUSTOM || "src/custom"), "@kit": path.join(process.cwd(), "src") },
  },
  resolveLoader: { ...c.resolveLoader, modules: [modules, ...(c.resolveLoader?.modules ?? ["node_modules"])] },
}));
