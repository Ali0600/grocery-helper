import { api, isRetryable } from '../api';

// Build an Error with a specific `name` (e.g. the AbortController's "AbortError" on timeout).
function named(name: string, message = ''): Error {
  const e = new Error(message);
  e.name = name;
  return e;
}

describe('isRetryable', () => {
  it('retries a timeout (AbortError) and network-level failures', () => {
    expect(isRetryable(named('AbortError'))).toBe(true);
    expect(isRetryable(new TypeError('Network request failed'))).toBe(true);
    expect(isRetryable(new Error('Failed to fetch'))).toBe(true);
  });

  it('retries 5xx (a waking / redeploying backend) but not 4xx (a real client error)', () => {
    expect(isRetryable(new Error('API 500'))).toBe(true);
    expect(isRetryable(new Error('API 502'))).toBe(true);
    expect(isRetryable(new Error('API 503'))).toBe(true);
    expect(isRetryable(new Error('API 404'))).toBe(false);
    expect(isRetryable(new Error('API 403'))).toBe(false);
    expect(isRetryable(new Error('API 400'))).toBe(false);
  });

  it('does not retry a non-Error value', () => {
    expect(isRetryable('nope')).toBe(false);
    expect(isRetryable(null)).toBe(false);
    expect(isRetryable(undefined)).toBe(false);
  });
});

// The app holds no admin credential, so no client call may reach an admin endpoint or carry
// a credential header. Every function on `api` is driven here, so a call added later is
// covered without editing this test.
describe('api client', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it('calls no admin endpoint and sends no credential header', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    globalThis.fetch = jest.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return { ok: true, json: async () => ({}) } as Response;
    }) as unknown as typeof fetch;

    const fns = Object.entries(api).filter(([, v]) => typeof v === 'function');
    for (const [, fn] of fns) {
      await (fn as (...args: unknown[]) => Promise<unknown>)('10115', 'lidl');
    }

    expect(fns.length).toBeGreaterThan(5); // the loop really drove the client
    expect(calls.length).toBe(fns.length);
    for (const { url, init } of calls) {
      expect(url).not.toMatch(/\/api\/(reset|recategorize)\b/);
      expect(init.headers).toBeUndefined();
    }
  });
});
