import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    tsconfig: "./tsconfig.build.json",
    format: "esm",
    platform: "node",
    deps: { neverBundle: ["virtual:effront/server-fn-codecs"] },
    entry: {
      "*": ["src/**/*.ts", "!src/**/*.test.ts", "!src/**/*.d.ts"],
    },
    dts: true,
    unbundle: true,
    outExtensions: () => ({ js: ".js", dts: ".d.ts" }),
  },
  run: {
    tasks: {
      pack: {
        command: "vp pack",
        cache: {
          input: [{ auto: true }, "!dist/**"],
          output: ["dist/**"],
        },
      },
    },
  },
});
