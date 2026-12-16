import { Config } from "@remotion/cli/config";

// If Remotion's bundled browser crashes ("Target closed"), scripts/env.sh points REMOTION_CHROME at installed Chrome.
if (process.env.REMOTION_CHROME) Config.setBrowserExecutable(process.env.REMOTION_CHROME);
Config.setVideoImageFormat("jpeg");
