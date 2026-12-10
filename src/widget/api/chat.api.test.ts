import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const cfg = { apiBaseUrl: 'https://api.example.invalid/api', jwtToken: 'old-token', tenantSlug: 't', locationSlug: 'main' };
const refreshWidgetJwt = vi.fn(async () => {
    cfg.jwtToken = 'new-token';
});

vi.mock('../../connect', async (orig) => ({
    ...(await orig<typeof import('../../connect')>()),
    getWidgetConfig: () => cfg,
    refreshWidgetJwt: () => refreshWidgetJwt(),
}));

import { fetchLive } from './chat.api';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('fetchLive', () => {
    beforeEach(() => {
        cfg.jwtToken = 'old-token';
        refreshWidgetJwt.mockClear();
    });
    afterEach(() => vi.unstubAllGlobals());

    it('renews an expired visitor token and asks again, keeping the live handoff state', async () => {
        const live = { aiPaused: true, handoffState: 'JOINED', messages: [{ id: 'm1', kind: 'staff', text: 'Hi', displayName: 'Sam', at: '2026-01-01T00:00:00.000Z' }] };
        const fetchMock = vi.fn().mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(json(200, { data: live }));
        vi.stubGlobal('fetch', fetchMock);

        const out = await fetchLive({ apiBaseUrl: cfg.apiBaseUrl, jwtToken: 'old-token', conversationId: 'c1' });

        expect(refreshWidgetJwt).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect((fetchMock.mock.calls[1]![1] as RequestInit).headers).toEqual({ Authorization: 'Bearer new-token' });
        expect(out.aiPaused).toBe(true);
        expect(out.handoffState).toBe('JOINED');
        expect(out.messages).toHaveLength(1);
    });

    it('fails loudly when the renewed token is still refused, instead of reporting "AI, nothing new"', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(401, {})));
        await expect(fetchLive({ apiBaseUrl: cfg.apiBaseUrl, jwtToken: 'old-token', conversationId: 'c1' })).rejects.toThrow(/live HTTP 401/);
    });
});
