import type { FastifyInstance } from 'fastify';

export interface Mailer {
  /** Sender engangskoden. Kastes ved leveringsfeil. */
  sendLoginCode(to: string, code: string): Promise<void>;
}

/** Uten e-postnøkkel: koden logges i stedet (dev, eller prod før e-post er satt opp). */
export function createLogMailer(): Mailer {
  return {
    async sendLoginCode(to, code) {
      // Loggene er private, men dette er ment for utvikling/enkeltbruk –
      // sett en e-postnøkkel (BREVO_API_KEY/RESEND_API_KEY) for ekte e-post.
      console.warn('Ingen e-postnøkkel satt – innloggingskoden logges i stedet for å sendes.');
      console.log(`[kode] Focusly-innloggingskode for ${to}: ${code}`);
    },
  };
}

/** "Navn <epost@domene.no>" -> strukturert avsender (Brevo krever det). */
export function parseEmailFrom(from: string): { name: string; email: string } {
  const match = from.match(/^\s*(.*?)\s*<([^<>\s]+)>\s*$/);
  const name = match?.[1];
  const email = match?.[2];
  if (email != null) {
    return { name: name == null || name === '' ? 'Focusly' : name, email };
  }
  return { name: 'Focusly', email: from.trim() };
}

/**
 * E-post via Brevo (gratisplan: 300/dag, kan levere til ALLE mottakere fra
 * en verifisert avsenderadresse – til forskjell fra Resend gratisplan).
 * Krever BREVO_API_KEY.
 */
export function createBrevoMailer(apiKey: string, emailFrom: string): Mailer {
  const sender = parseEmailFrom(emailFrom);
  return {
    async sendLoginCode(to, code) {
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender,
          to: [{ email: to }],
          subject: 'Din Focusly-innloggingskode',
          textContent: `Din engangskode er ${code}. Den er gyldig i 10 minutter.\n\nEr det ikke deg? Ignorer denne e-posten.`,
        }),
      });
      if (!response.ok) {
        // Logg aldri koden eller e-posten i produksjonslogger.
        console.error(`Brevo feilet med status ${response.status}.`);
        throw new Error('Kunne ikke sende e-post.');
      }
    },
  };
}

/** E-post via Resends REST-API (krever RESEND_API_KEY). */
export function createResendMailer(apiKey: string, emailFrom: string): Mailer {
  return {
    async sendLoginCode(to, code) {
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

/** Velger leverandør etter konfigurasjon: Brevo > Resend > logging. */
export function createMailer(config: {
  brevoApiKey: string;
  resendApiKey: string;
  emailFrom: string;
}): Mailer {
  if (config.brevoApiKey !== '') return createBrevoMailer(config.brevoApiKey, config.emailFrom);
  if (config.resendApiKey !== '') return createResendMailer(config.resendApiKey, config.emailFrom);
  return createLogMailer();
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
