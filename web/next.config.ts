import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"] },
    },
  },
  serverExternalPackages: ["firebase-admin", "draco3dgltf", "meshoptimizer", "sharp"],
  // Make sure link-preview crawlers get Open Graph tags in <head> (SP-5).
  htmlLimitedBots: /WhatsApp|facebookexternalhit|Facebot|Instagram|Twitterbot|TelegramBot|Slackbot|LinkedInBot|Discordbot|Pinterest|Snapchat/i,
  experimental: {
    serverActions: { bodySizeLimit: "30mb" },
  },
};

export default nextConfig;
