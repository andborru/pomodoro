import type { FastifyInstance } from 'fastify';

export interface Mailer {
  /** Sender engangskoden. Kastes ved leveringsfeil. */
  sendLoginCode(to: string, code: string): Promise<void>;
}

/**
 * E-post via Resends REST-API (krever RESEND_API_KEY).
 * Uten nøkkel logges koden til konsollen/Render-loggene i stedet –
 * praktisk i utvikling og frem til Resend er satt opp.
 */
export function createResendMailer(apiKey: string, emailFrom: string): Mailer {
  return {
    async sendLoginCode(to, code) {
      if (apiKey === '') {
        // Uten nøkkel logges koden i stedet for å sendes. Loggene er private,
        // men dette er ment for utvikling/enkeltbruk – sett RESEND_API_KEY
        // for ekte e-post.
        console.warn('RESEND_API_KEY mangler – innloggingskoden logges i stedet for å sendes.');
        console.log(`[kode] Focusly-innloggingskode for ${to}: ${code}`);
        return;
      }
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to,
          subject: 'Din Focusly-innloggingskode',
          text: `Din engangskode er ${code}. Den er gyldig i 10 minutter.\n\nEr det ikke deg? Ignorer denne e-posten.`,
        }),
      });
      if (!response.ok) {
        // Logg aldri koden eller e-posten i produksjonslogger.
        console.error(`Resend feilet med status ${response.status}.`);
        throw new Error('Kunne ikke sende e-post.');
      }
    },
  };
}

/** Registrerer maileren slik at Fastify-inkrementet lukkes ordentlig. */
export function registerMailer(app: FastifyInstance, mailer: Mailer): void {
  app.decorate('mailer', mailer);
}

declare module 'fastify' {
  interface FastifyInstance {
    mailer: Mailer;
  }
}
