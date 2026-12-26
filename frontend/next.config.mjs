/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allows validation builds to run without interfering with an active local dev server.
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
