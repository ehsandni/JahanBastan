import { fileURLToPath } from "node:url";

const config = {
  plugins: {
    "@tailwindcss/postcss": {},
    [fileURLToPath(new URL("./scripts/mobile-hover.cjs", import.meta.url))]: {},
  },
};

export default config;
