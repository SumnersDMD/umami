import { afterEach, expect, test, vi } from 'vitest';
import service from './service';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test('list_websites calls the bound app with the verified API key', async () => {
  vi.stubEnv('MCP_ENABLED', '1');
  vi.stubEnv('UMAMI_APP_URL', 'https://app.test');
  vi.stubEnv('BASE_PATH', '/analytics');
  const api = vi
    .fn()
    .mockResolvedValue(Response.json({ data: [], count: 0, page: 1, pageSize: 10 }));
  vi.stubGlobal('fetch', api);
  const request = new Request('https://private.test/mcp', {
    method: 'POST',
    headers: {
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
      authorization: 'Bearer test-key',
      'x-umami-client-id': 'api-key:1',
      'x-umami-user-id': 'user',
      'x-umami-request-id': 'request',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'list_websites', arguments: {} },
    }),
  });
  const response = await service.fetch(request);
  const body = await response.text();
  expect(response.status, body).toBe(200);
  expect(api, body).toHaveBeenCalledOnce();
  const [url, init] = api.mock.calls[0];
  expect(url.href).toMatch(/^https:\/\/app\.test\/analytics\/api\/websites\?/);
  expect(new Headers(init.headers).get('authorization')).toBe('Bearer test-key');
  expect(body).toContain('websites');
});
