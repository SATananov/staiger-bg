import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  async redirects() { return [{source:"/",destination:"/bg",permanent:false}]; },
  turbopack: {
    root: __dirname,
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};
export default nextConfig;
