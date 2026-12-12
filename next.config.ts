import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  allowedDevOrigins: [
    "*.run.app",
    "*.asia-northeast1.run.app",
    "ais-dev-ndizuyz4kl6crxzievbhin-936044270173.asia-northeast1.run.app",
    "ais-pre-ndizuyz4kl6crxzievbhin-936044270173.asia-northeast1.run.app",
    "localhost",
    "127.0.0.1",
  ],
};

export default nextConfig;
