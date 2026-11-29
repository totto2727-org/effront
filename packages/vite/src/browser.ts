import { startBrowser } from "@effront/core/internal/client-entry";
import { lookup } from "virtual:effront/server-fn-codecs";

startBrowser(lookup);
