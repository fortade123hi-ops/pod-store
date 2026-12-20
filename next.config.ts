import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Serve AVIF first, then WebP, with automatic fallback for older browsers.
    formats: ["image/avif", "image/webp"],
    // Supabase Storage public URLs (product-images bucket).
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    serverActions: {
      // Admin product image uploads allow files up to 4 MB; leave room for
      // multipart/form-data boundaries and field metadata. (Vercel Functions
      // also cap request bodies at 4.5 MB, which is why the file limit is 4 MB.)
      bodySizeLimit: "6mb",
    },
  },
};

export default nextConfig;
