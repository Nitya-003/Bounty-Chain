import { sha256, toUtf8Bytes } from 'ethers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sha256Hex } from '../utils/hash';
import { api, setStoredTokens } from './api';

describe('Frontend API & Hash Utilities', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('produces deterministic SHA-256 hex digest matching ethers even without crypto.subtle', async () => {
    vi.stubGlobal('crypto', undefined);
    const payload = JSON.stringify({ scopeAssets: ['https://app.example.sec'], outOfScope: [] });
    const digest = await sha256Hex(payload);
    expect(digest).toBe(sha256(toUtf8Bytes(payload)));
  });

  it('deduplicates concurrent 401 token refreshes into a single /auth/refresh request', async () => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
      dispatchEvent: vi.fn(),
    });
    vi.stubGlobal(
      'CustomEvent',
      class {
        type: string;
        constructor(type: string) {
          this.type = type;
        }
      },
    );

    setStoredTokens({ accessToken: 'expired-access', refreshToken: 'valid-refresh' });

    let refreshCalls = 0;
    const fetchMock = vi.fn(async (input: string) => {
      if (input.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        return new Response(
          JSON.stringify({
            success: true,
            data: { accessToken: 'fresh-access', refreshToken: 'fresh-refresh' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (refreshCalls === 0) {
        return new Response(JSON.stringify({ success: false, error: { message: 'Expired' } }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ success: true, data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const [subs, disputes] = await Promise.all([api.getMySubmissions(), api.getDisputes()]);
    expect(subs).toEqual([]);
    expect(disputes).toEqual([]);
    expect(refreshCalls).toBe(1);
  });
});
