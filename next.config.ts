import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/**
 * Listing photos are served through Next.js image optimization only on the
 * listing cards (search, home page, saved ads), where a phone needs a much
 * smaller copy than the 1600px original. Everything else shows the original
 * with a plain <img>. Vercel Hobby includes 5,000 transformations a month, so:
 * - only the listing-photos folder of our own Supabase project is allowed;
 * - few widths and one quality, so each photo has few variants;
 * - optimized copies are kept for 7 days. A photo's path never changes (every
 *   upload gets a new name), so a long cache is safe; a deleted photo's small
 *   copy can stay reachable at its /_next/image address for up to 7 days.
 */
const supabaseUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "https://example.supabase.co");
const isLocalSupabase = ["localhost", "127.0.0.1"].includes(supabaseUrl.hostname);

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: supabaseUrl.protocol === "http:" ? "http" : "https",
        hostname: supabaseUrl.hostname,
        port: supabaseUrl.port,
        pathname: "/storage/v1/object/public/listing-photos/**",
        search: "",
      },
    ],
    deviceSizes: [640, 828, 1080, 1600],
    imageSizes: [128, 256, 384],
    qualities: [75],
    formats: ["image/webp"],
    minimumCacheTTL: 604800,
    // Only for a laptop running a local Supabase stand-in, never on Vercel.
    dangerouslyAllowLocalIP: isLocalSupabase,
  },
};

export default withNextIntl(nextConfig);
