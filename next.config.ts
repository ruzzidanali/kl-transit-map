import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The bundled timetable is read on the server as a fallback when the live download fails.
  outputFileTracingIncludes: { "/": ["./data/gtfs/*.txt"] },
};

export default nextConfig;
