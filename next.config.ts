import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  distDir: process.env.M09_IMPORT_SERVER === "1" ? ".next-m09-local" : ".next",
  serverExternalPackages: ["pdfjs-dist"],
  async redirects() { return [{source:"/",destination:"/bg",permanent:false}]; },
  turbopack: {
    root: __dirname,
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};
export default nextConfig;
