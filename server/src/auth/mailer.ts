import type { FastifyInstance } from 'fastify';

export interface Mailer {
  /** Sender engangskoden. Kastes ved leveringsfeil. */
  sendLoginCode(to: string, code: string): Promise<void>;
}

/**
 * E-post via Resends REST-API (kun i produksjon med API-nøkkel).
 * Uten nøkkel (utvikling) logges koden til konsollen.
 */
export function createResendMailer(apiKey: string, emailFrom: string, isProduction: boolean): Mailer {
  return {
    async sendLoginCode(to, code) {
      if (apiKey === '') {
        if (!isProduction) {
          // Utvikling: koden logges, ingen e-posttjeneste trengs.
          console.log(`[dev] Focusly-innloggingskode for ${to}: ${code}`);
          return;
        }
        // Produksjon uten nøkkel er en konfigurasjonsfeil.
        console.error('RESEND_API_KEY mangler – kan ikke sende innloggingskode.');
        throw new Error('E-posttjeneste er ikke konfigurert.');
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
