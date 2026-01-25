import type { NextConfig } from "next";
import createNextIntlPlugin from 'next-intl/plugin';

const isDev = process.env.NODE_ENV !== 'production';

const recaptchaDomains = process.env.RECAPTCHA_SITE_KEY
  ? ['https://www.google.com', 'https://www.gstatic.com']
  : [];

const scriptSrc = ["'self'", "'unsafe-inline'"];
if (isDev) {
  scriptSrc.push("'unsafe-eval'");
}
scriptSrc.push(...recaptchaDomains);

const connectSrc = ["'self'", ...recaptchaDomains];
const frameSrc = recaptchaDomains.length > 0
  ? ["'self'", 'https://www.google.com']
  : ["'none'"];

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  `script-src ${scriptSrc.join(' ')}`,
  "style-src 'self' 'unsafe-inline'",
  [
    "img-src 'self' data: blob:",
    'https://images.unsplash.com',
    'https://avatars.githubusercontent.com',
    'https://storage.googleapis.com',
    'https://storage.cloud.google.com',
    'https://lh3.googleusercontent.com',
    'https://lh4.googleusercontent.com',
    'https://lh5.googleusercontent.com',
    'https://lh6.googleusercontent.com',
    'https://*.blob.vercel-storage.com',
    'https://*.public.blob.vercel-storage.com',
  ].join(' '),
  "font-src 'self' data:",
  `connect-src ${connectSrc.join(' ')}`,
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  `frame-src ${frameSrc.join(' ')}`,
  "upgrade-insecure-requests",
].join('; ');

const permissionsPolicy = [
  'accelerometer=()',
  'camera=()',
  'geolocation=()',
  'gyroscope=()',
  'magnetometer=()',
  'microphone=()',
  'payment=()',
  'usb=()',
  'fullscreen=(self)',
  'clipboard-read=()',
  'clipboard-write=(self)',
].join(', ');

const nextConfig: NextConfig = {
  // Allow large file uploads through middleware/proxy
  // Default is 10MB, we increase to 100MB for manga PDFs
  poweredByHeader: false,
  experimental: {
    proxyClientMaxBodySize: '100mb',
  },
  // Fix workspace root detection (silence lockfile warning)
  turbopack: {
    root: import.meta.dirname,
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
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: 'avatars.githubusercontent.com',
      },
    ],
    // Enable modern formats
    formats: ['image/avif', 'image/webp'],
    // Device sizes for responsive images
    deviceSizes: [150, 300, 640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    // Image sizes for thumbnails
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },
  outputFileTracingExcludes: {
    '*': ['public/uploads/**'],
  },
  // Security Headers
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'Content-Security-Policy',
            value: contentSecurityPolicy,
          },
          {
            key: 'Permissions-Policy',
            value: permissionsPolicy,
          },
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin',
          },
          {
            key: 'Cross-Origin-Embedder-Policy',
            value: 'credentialless',
          },
          {
            key: 'Cross-Origin-Resource-Policy',
            value: 'same-origin',
          },
        ],
      },
    ];
  },
};

// Create next-intl plugin with custom path to i18n config
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

export default withNextIntl(nextConfig);
