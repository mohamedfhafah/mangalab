import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow large file uploads through middleware/proxy
  // Default is 10MB, we increase to 100MB for manga PDFs
  experimental: {
    middlewareClientMaxBodySize: '100mb',
  },
  images: {
    // Allow images from Google Cloud Storage, Vercel Blob Storage, and local uploads
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'storage.googleapis.com',
      },
      {
        protocol: 'https',
        hostname: '*.googleusercontent.com',
      },
      {
        protocol: 'https',
        hostname: 'storage.cloud.google.com',
      },
      // Vercel Blob Storage
      {
        protocol: 'https',
        hostname: '*.blob.vercel-storage.com',
      },
      {
        protocol: 'https',
        hostname: '*.public.blob.vercel-storage.com',
      },
    ],
    // Enable modern formats
    formats: ['image/avif', 'image/webp'],
    // Device sizes for responsive images
    deviceSizes: [150, 300, 640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    // Image sizes for thumbnails
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },
};

export default nextConfig;
