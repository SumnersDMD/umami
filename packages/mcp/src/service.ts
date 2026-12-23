import { UmamiClient } from '@umami/api-client';
import { createUmamiMcpHttpHandler } from './http';

const handler = createUmamiMcpHttpHandler({
  createClient({ token }) {
    const app = process.env.UMAMI_APP_URL;
    if (!app) throw new Error('Missing Umami service binding');
    const path = (process.env.BASE_PATH ?? '').replace(/^\/+|\/+$/g, '');
    const baseUrl = new URL(path ? `${path}/api` : 'api', app.replace(/\/?$/, '/'));
    return new UmamiClient({
      baseUrl: baseUrl.href,
      token,
      fetch: (input, init) => {
        const url = new URL(input.toString());
        if (url.origin !== baseUrl.origin || !url.pathname.startsWith(`${baseUrl.pathname}/`)) {
          throw new Error('Invalid Umami API destination');
        }
        return fetch(url, { ...init, redirect: 'error' });
      },
    });
  },
});

// Private service only. The public Next.js route verifies the key and supplies identity.
export default {
  async fetch(request: Request) {
    if (process.env.MCP_ENABLED !== '1' || new URL(request.url).pathname !== '/mcp') {
      return new Response(null, { status: 404 });
    }
    const token = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
    const clientId = request.headers.get('x-umami-client-id');
    const userId = request.headers.get('x-umami-user-id');
    const requestId = request.headers.get('x-umami-request-id');
    if (!token || !clientId || !userId || !requestId) {
      return new Response(null, { status: 401 });
    }
    return handler.fetch(request, {
      authInfo: { token, clientId, scopes: [], extra: { userId, requestId, authType: 'api-key' } },
    });
  },
};
