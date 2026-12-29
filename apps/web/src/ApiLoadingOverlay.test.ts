import { afterEach, describe, expect, it, vi } from 'vitest';
import { getApiLoadingMessage, installApiLoadingTracker } from './ApiLoadingOverlay';

type PendingFetch = {
  resolve: (response: Response) => void;
  reject: (reason: Error) => void;
};

describe('API loading tracker', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows only after 500ms and clears after success, failure, and concurrent requests', async () => {
    vi.useFakeTimers();
    const pending: PendingFetch[] = [];
    const fetchMock = vi.fn(() => new Promise<Response>((resolve, reject) => {
      pending.push({ resolve, reject });
    }));
    const testWindow = {
      location: { origin: 'https://www.nsrimpulse.com' },
      fetch: fetchMock,
    } as unknown as Window & typeof globalThis;
    vi.stubGlobal('window', testWindow);

    installApiLoadingTracker();

    const fastRequest = window.fetch('/api/v1/fast');
    expect(window.__nsrApiLoadingState?.visibleRequests).toBe(0);
    expect(window.__nsrApiLoadingState?.pending.size).toBe(1);
    vi.advanceTimersByTime(499);
    expect(window.__nsrApiLoadingState?.visibleRequests).toBe(0);
    pending.shift()!.resolve(new Response('{}', { status: 200 }));
    await fastRequest;
    expect(window.__nsrApiLoadingState?.visibleRequests).toBe(0);

    const successfulRequest = window.fetch('/api/v1/payments/student', { method: 'POST' });
    const failedRequest = window.fetch('/api/v1/admin/auth/login', { method: 'POST' }).catch((reason: unknown) => reason);
    vi.advanceTimersByTime(500);
    expect(window.__nsrApiLoadingState?.visibleRequests).toBe(2);
    expect(Array.from(window.__nsrApiLoadingState?.visibleMessages.values() ?? [])).toEqual([
      'Recording your payment securely',
      'Signing in to College Admin',
    ]);

    pending.shift()!.resolve(new Response('{}', { status: 200 }));
    await successfulRequest;
    expect(window.__nsrApiLoadingState?.visibleRequests).toBe(1);
    expect(Array.from(window.__nsrApiLoadingState?.visibleMessages.values() ?? [])).toEqual(['Signing in to College Admin']);

    pending.shift()!.reject(new Error('Network failure'));
    await failedRequest;
    expect(window.__nsrApiLoadingState?.visibleRequests).toBe(0);
    expect(window.__nsrApiLoadingState?.pending.size).toBe(0);
    expect(window.__nsrApiLoadingState?.visibleMessages.size).toBe(0);
  });

  it('does not overlay background session, workspace, or registration setup requests', async () => {
    vi.useFakeTimers();
    const pending: PendingFetch[] = [];
    const testWindow = {
      location: { origin: 'https://www.nsrimpulse.com' },
      fetch: vi.fn(() => new Promise<Response>((resolve, reject) => {
        pending.push({ resolve, reject });
      })),
    } as unknown as Window & typeof globalThis;
    vi.stubGlobal('window', testWindow);
    installApiLoadingTracker();

    const backgroundRequests = [
      '/api/v1/auth/session',
      '/api/v1/admin/session',
      '/api/v1/super-admin/session',
      '/api/v1/admin/context',
      '/api/v1/super-admin/context?refresh=true',
      '/api/v1/public/metadata',
    ].map((url) => window.fetch(url));
    const transaction = window.fetch('/api/v1/payments/student', { method: 'POST' });
    const nonGetSetup = window.fetch(new Request('https://www.nsrimpulse.com/api/v1/admin/context'), { method: 'POST' });
    const overview = window.fetch('/api/v1/super-admin/overview?collegeId=1');
    const audit = window.fetch('/api/v1/super-admin/audit-logs?page=1');
    vi.advanceTimersByTime(500);

    expect(window.__nsrApiLoadingState?.pending.size).toBe(4);
    expect(window.__nsrApiLoadingState?.visibleRequests).toBe(4);
    expect(Array.from(window.__nsrApiLoadingState?.visibleMessages.values() ?? [])).toContain('Recording your payment securely');
    expect(Array.from(window.__nsrApiLoadingState?.visibleMessages.values() ?? [])).toContain('Loading the Super Admin overview');
    expect(Array.from(window.__nsrApiLoadingState?.visibleMessages.values() ?? [])).toContain('Loading audit logs');

    pending.forEach(({ resolve }) => resolve(new Response('{}', { status: 200 })));
    await Promise.all([...backgroundRequests, transaction, nonGetSetup, overview, audit]);
    expect(window.__nsrApiLoadingState?.visibleRequests).toBe(0);
    expect(window.__nsrApiLoadingState?.pending.size).toBe(0);
  });

  it('maps Student, Admin, Super Admin, and transaction requests to useful messages', () => {
    const testWindow = { location: { origin: 'https://www.nsrimpulse.com' } } as Window & typeof globalThis;
    vi.stubGlobal('window', testWindow);

    expect(getApiLoadingMessage('/api/v1/auth/login', { method: 'POST' })).toBe('Signing in to your student account');
    expect(getApiLoadingMessage('/api/v1/admin/auth/login', { method: 'POST' })).toBe('Signing in to College Admin');
    expect(getApiLoadingMessage('/api/v1/super-admin/auth/login', { method: 'POST' })).toBe('Signing in to Super Admin');
    expect(getApiLoadingMessage('/api/v1/payments/student', { method: 'POST' })).toBe('Recording your payment securely');
    expect(getApiLoadingMessage('/api/v1/students/5540463/payments')).toBe('Loading your payment history');
    expect(getApiLoadingMessage('/api/v1/admin/students/5540463/fee-plan', { method: 'POST' })).toBe('Saving the student fee plan');
    expect(getApiLoadingMessage('/api/v1/admin/students/5540463')).toBe('Loading the student record');
    expect(getApiLoadingMessage('/api/v1/admin/students', { method: 'POST' })).toBe('Creating the student account');
    expect(getApiLoadingMessage('/api/v1/admin/students/5540463/offline-payments', { method: 'POST' })).toBe('Recording the offline payment');
  });
});