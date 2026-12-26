/** @type {import('next').NextConfig} */
const {
  SITE_AUTHOR,
  SITE_NAME,
  SITE_DESCRIPTION,
  SITE_EMAIL,
  SITE_URL,
  SITE_LOCALE,
  SITE_LOGO,
  SITE_TITLE,
  SITE_TYPE,
  MONGODB_URI,
  SITEMAP_URL,
  API_BASEURL,
} = process.env;
const nextConfig = {
  // reactStrictMode: true,
  swcMinify: true,
  // The website does not use tests/, so its build does not type-check them; `npm run typecheck` does.
  typescript: { tsconfigPath: 'tsconfig.build.json' },
  productionBrowserSourceMaps: true,
  // Otherwise webpack reads all 1,750 icons to use 49. An alias such as StoreIcon has no file, so import Store.
  experimental: {
    modularizeImports: {
      'lucide-react': {
        transform: 'lucide-react/icons/{{kebabCase member}}',
      },
    },
  },
  webpack: (config) => {
    config.devtool = 'source-map';
    config.resolve.fallback = {
      fs: false,
      path: false,
    };
    return config;
  },
  env: {
    SITE_AUTHOR,
    SITE_NAME,
    SITE_DESCRIPTION,
    SITE_EMAIL,
    SITE_URL,
    SITE_LOCALE,
    SITE_LOGO,
    SITE_TITLE,
    SITE_TYPE,
    MONGODB_URI,
    SITEMAP_URL,
    API_BASEURL,
  },
};

module.exports = nextConfig;
