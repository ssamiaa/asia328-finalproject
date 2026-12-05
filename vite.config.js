import { defineConfig } from "vite";

// Served from the root of masjidalmuzn.com. To serve from a sub-path instead
// (e.g. username.github.io/asia328-finalproject/), set BASE_PATH when building.
export default defineConfig({
  base: process.env.BASE_PATH || "/",
});
