import { install } from "./rooms.mjs";
export default {
  build: { assetsInlineLimit: 4096, chunkSizeWarningLimit: 900 },
  plugins: [
    {
      name: "spl-rooms",
      configureServer: install,
      configurePreviewServer: install,
    },
  ],
};
