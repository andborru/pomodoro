import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBrevoMailer, createMailer, parseEmailFrom } from '../auth/mailer.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('parseEmailFrom', () => {
  it('parser "Navn <epost>"', () => {
    expect(parseEmailFrom('Focusly <andreas@epost.no>')).toEqual({
      name: 'Focusly',
      email: 'andreas@epost.no',
    });
  });

  it('feller tilbake paa bare adressen', () => {
    expect(parseEmailFrom('andreas@epost.no')).toEqual({
      name: 'Focusly',
      email: 'andreas@epost.no',
    });
  });
});

describe('createBrevoMailer', () => {
  it('poster til Brevo med nokkel, strukturert avsender og kode', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201 });
    vi.stubGlobal('fetch', fetchMock);

    const mailer = createBrevoMailer('xkeysib-test', 'Focusly <andreas@epost.no>');
    await mailer.sendLoginCode('venn@epost.no', '123456');

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, { headers: Record<string, string>; body: string }];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.headers['api-key']).toBe('xkeysib-test');
    const body = JSON.parse(init.body);
    expect(body.sender).toEqual({ name: 'Focusly', email: 'andreas@epost.no' });
    expect(body.to).toEqual([{ email: 'venn@epost.no' }]);
    expect(body.textContent).toContain('123456');
  });

  it('kaster ved leveringsfeil uten aa logge koden', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 401 });
    vi.stubGlobal('fetch', fetchMock);

    const mailer = createBrevoMailer('xkeysib-test', 'Focusly <andreas@epost.no>');
    await expect(mailer.sendLoginCode('venn@epost.no', '123456')).rejects.toThrow(
      'Kunne ikke sende e-post.',
    );
    expect(error).toHaveBeenCalledWith('Brevo feilet med status 401.');
    expect(log).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('createMailer (leverandørvalg)', () => {
  const base = { resendApiKey: '', emailFrom: 'Focusly <andreas@epost.no>' };

  it('velger Brevo nar BREVO_API_KEY er satt', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);

    const mailer = createMailer({ ...base, brevoApiKey: 'xkeysib-test' });
    await mailer.sendLoginCode('a@b.no', '111111');
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.brevo.com/v3/smtp/email');
  });

  it('velger Resend nar bare RESEND_API_KEY er satt', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);

    const mailer = createMailer({ ...base, brevoApiKey: '', resendApiKey: 're-test' });
    await mailer.sendLoginCode('a@b.no', '111111');
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.resend.com/emails');
  });

  it('velger logging uten nokler', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const mailer = createMailer({ ...base, brevoApiKey: '', resendApiKey: '' });
    await mailer.sendLoginCode('a@b.no', '222222');
    expect(log).toHaveBeenCalledWith(expect.stringContaining('222222'));
  });
});
