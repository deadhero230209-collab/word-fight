/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@wordfight/shared'],
  reactStrictMode: true,
  allowedDevOrigins: [
    '192.168.*.*',
    '10.*.*.*',
    '*.trycloudflare.com',
    '*.lhr.life',
    '*.ngrok-free.app',
  ],
};

export default nextConfig;
