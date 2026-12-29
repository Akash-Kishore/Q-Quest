import type { MetadataRoute } from 'next';
import { SITE_URL } from './site';

const PAGES = ['', '/home', '/sandbox/circuit', '/sandbox/research', '/about', '/website-resources'];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((path) => ({ url: `${SITE_URL}${path}` }));
}
