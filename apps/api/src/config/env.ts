import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(12).default('development-secret-change-me'),
  API_PORT: z.coerce.number().default(4000),
  WEB_PORT: z.coerce.number().default(5173),
  DEFAULT_SCHOOL_CODE: z.string().default('ST-MARIA'),
});

export const env = envSchema.parse(process.env);
export type AppEnv = typeof env;

