import type { NextConfig } from "next";

/**
 * Supabase project «eventus»: the URL and the publishable key are public (they ship to every browser,
 * RLS guards the data), so the deployed site gets them even without Vercel env vars. Env overrides.
 */
const SUPABASE_URL = "https://gtftnpvgdsfkpstdnolf.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_aygC0iyFw6-nY4A6X4CS4A_z4yKYpUF";

/**
 * This build's id: the Vercel deployment, else the commit, else the build time. The page and the
 * server each keep their own copy, so an app opened from the home screen can tell it is old
 * (components/layout/update-watcher.tsx asks /api/version).
 */
const BUILD_ID = process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || `local-${Date.now().toString(36)}`;

const nextConfig: NextConfig = {
  // a client on an older deployment gets a full reload on its next navigation instead of mixing versions
  deploymentId: process.env.VERCEL_DEPLOYMENT_ID || undefined,
  env: {
    NEXT_PUBLIC_BUILD_ID: BUILD_ID,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLISHABLE_KEY,
  },
  // 127.0.0.1 has its own localStorage: a second, separately signed-in copy of the app next to localhost
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [{ source: "/apple-touch-icon.png", destination: "/icons/apple-touch-icon.png" }];
  },
  async headers() {
    // the home-screen app must never start from a stale manifest or icon set
    return [{ source: "/manifest.webmanifest", headers: [{ key: "Cache-Control", value: "no-cache, must-revalidate" }] }];
  },
  images: {
    // vendors' own photos live in Supabase Storage (bucket «media»): without this host next/image refuses them and the feed shows grey boxes
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || SUPABASE_URL).hostname, pathname: "/storage/v1/object/public/**" },
      { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" },
    ],
  },
};

export default nextConfig;
