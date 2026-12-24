import { z } from "zod";
export function config() {
  return z
    .object({
      DATA_MODE: z.enum(["demo", "postgres"]).default("demo"),
      SCHEDULER_MODE: z.enum(["manual", "cron"]).default("manual"),
      AI_PROVIDER: z.enum(["mock", "groq"]).default("mock"),
      MESSAGING_MODE: z.literal("simulation").default("simulation"),
      SIMULATION_SEED: z.coerce.number().int().default(42),
      JOB_BATCH_SIZE: z.coerce.number().int().min(1).max(100).default(50),
      JOB_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),
    })
    .parse(process.env);
}
