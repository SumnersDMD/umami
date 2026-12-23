import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { authenticateMcpRequest } from '@/lib/mcp/auth';
import { DELETE, GET, POST } from './route';

vi.mock('@umami/mcp', () => ({
  createUmamiMcpHttpHandler: () => ({ fetch: vi.fn() }),
}));
vi.mock('@/lib/mcp/auth', () => ({
  authenticateMcpRequest: vi.fn(),
  mcpAuthErrorResponse: () => new Response(null, { status: 401 }),
}));

beforeEach(() => {
  vi.mocked(authenticateMcpRequest).mockReset();
  vi.mocked(authenticateMcpRequest).mockResolvedValue({
    ok: false,
    status: 401,
    error: 'invalid_request',
    description: 'Missing bearer API key.',
  });
});

afterEach(() => vi.unstubAllEnvs());

test.each([undefined, '', '0', 'true'])('MCP stays disabled for MCP_ENABLED=%s', async value => {
  vi.stubEnv('MCP_ENABLED', value);
  for (const handler of [GET, POST, DELETE]) {
    const response = await handler(new Request('http://localhost/mcp'));
    expect(response.status).toBe(404);
  }
  expect(authenticateMcpRequest).not.toHaveBeenCalled();
});

test('MCP_ENABLED=1 enables API-key authentication', async () => {
  vi.stubEnv('MCP_ENABLED', '1');
  const request = new Request('http://localhost/mcp');
  const response = await POST(request);
  expect(response.status).toBe(401);
  expect(authenticateMcpRequest).toHaveBeenCalledWith(request);
});

test('forwards only authenticated identity and protocol headers to the private service', async () => {
  vi.stubEnv('MCP_ENABLED', '1');
  vi.stubEnv('MCP_URL', 'http://private.test');
  vi.mocked(authenticateMcpRequest).mockResolvedValue({
    ok: true,
    userId: 'verified',
    authInfo: { token: 'verified-key', clientId: 'api-key:1', scopes: [] },
  });
  const forward = vi.fn().mockResolvedValue(new Response('ok'));
  vi.stubGlobal('fetch', forward);
  try {
    const response = await POST(
      new Request('https://example.test/mcp', {
        method: 'POST',
        headers: { 'x-umami-user-id': 'fake', cookie: 'session=x', 'mcp-protocol-version': '1' },
        body: '{}',
      }),
    );
    expect(await response.text()).toBe('ok');
    const [url, init] = forward.mock.calls[0];
    expect(url.href).toBe('http://private.test/mcp');
    expect(init.headers.get('authorization')).toBe('Bearer verified-key');
    expect(init.headers.get('x-umami-user-id')).toBe('verified');
    expect(init.headers.get('mcp-protocol-version')).toBe('1');
    expect(init.headers.has('cookie')).toBe(false);
    expect(new TextDecoder().decode(init.body)).toBe('{}');
  } finally {
    vi.unstubAllGlobals();
  }
});
