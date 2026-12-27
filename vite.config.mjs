import { install } from "./rooms.mjs";
export default {
  build: { assetsInlineLimit: 600000 },
  plugins: [
    {
      name: "spl-rooms",
      configureServer: install,
      configurePreviewServer: install,
    },
  ],
};
