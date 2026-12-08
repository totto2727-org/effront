import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    dts: true,
    entry: {
      "*": ["src/**/*.ts", "!src/**/*.test.ts", "!src/**/*.fixture.ts"],
    },
    format: "esm",
    outExtensions: () => ({ dts: ".d.ts", js: ".js" }),
    platform: "node",
    tsconfig: "./tsconfig.build.json",
    unbundle: true,
  },
  run: {
    tasks: {
      pack: {
        cache: {
          input: [{ auto: true }, "!dist/**"],
          output: ["dist/**"],
        },
        command: "vp pack",
      },
    },
  },
});
