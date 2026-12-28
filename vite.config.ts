import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  build: {
    // The licenses of React and the other bundled packages ask for their text in each copy.
    license: { fileName: "licenses.md" },
  },
});
