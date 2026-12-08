import { effrontCloudflare } from "@effront/cloudflare";
import { effront } from "@effront/vite";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [effront(), effrontCloudflare({ inspectorPort: false, persistState: false })],
  root: `${import.meta.dirname}/fixture`,
});
