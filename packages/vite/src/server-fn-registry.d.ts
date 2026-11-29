declare module "virtual:effront/server-fn-codecs" {
  export const lookup: Parameters<
    typeof import("@effront/core/internal/client-entry").startBrowser
  >[0];
}
