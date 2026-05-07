import type { LanguageChoice, UserRole } from '@opentimetable/shared';

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: {
      userId: string;
      schoolId: string;
      role: UserRole;
      email: string;
      preferredLanguage: LanguageChoice;
      displayName: string;
    };
  }
}

export {};

