import { z } from "zod";
import { defaults, preferences } from "./model";
export function config() {
  return z
    .object({
      DATA_MODE: z.enum(["demo", "postgres"]).default("demo"),
      SCHEDULER_MODE: z.enum(["manual", "cron"]).default("manual"),
      AI_PROVIDER: z.enum(["mock", "groq"]).default("mock"),
      MESSAGING_MODE: z.literal("simulation").default("simulation"),
      SIMULATION_SEED: z.coerce.number().int().default(42),
      DEFAULT_CURRENCY: preferences.shape.currency.default(defaults.currency),
      DEFAULT_TIMEZONE: z
        .string()
        .refine((zone) => {
          try {
            new Intl.DateTimeFormat("en", { timeZone: zone });
            return true;
          } catch {
            return false;
          }
        })
        .default(defaults.zone),
      DEFAULT_FREQUENCY_CAP: z.coerce
        .number()
        .int()
        .min(1)
        .max(100)
        .default(defaults.cap),
      DEFAULT_CONTROL_GROUP_PERCENT: z.coerce
        .number()
        .int()
        .min(1)
        .max(99)
        .default(defaults.control),
      JOB_BATCH_SIZE: z.coerce.number().int().min(1).max(100).default(50),
      JOB_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),
    })
    .parse(process.env);
}
export function initialSettings(env = config()) {
  return {
    ...defaults,
    currency: env.DEFAULT_CURRENCY,
    zone: env.DEFAULT_TIMEZONE,
    cap: env.DEFAULT_FREQUENCY_CAP,
    control: env.DEFAULT_CONTROL_GROUP_PERCENT,
  };
}
