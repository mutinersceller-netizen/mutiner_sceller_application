/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Lint runs separately (`npm run lint`); type errors still fail the build.
  eslint: { ignoreDuringBuilds: true },
  // @hashgraph/sdk uses gRPC/Node APIs: keep it out of the server bundle.
  serverExternalPackages: ['@hashgraph/sdk'],
};

export default nextConfig;
