import { serveRoute } from '../server/vercel-adapter.mjs';
export default { fetch(request) { return serveRoute(request, '/sitemap.xml'); } };
