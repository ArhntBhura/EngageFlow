import { existsSync } from "node:fs";
import { connect, initialize, randomize } from "../src/lib/db/repository";
import { seed } from "../src/lib/seed";
import { z } from "zod";
import { initialSettings } from "../src/lib/config";
if (existsSync(".env")) process.loadEnvFile(".env");
async function main() {
  const user = z.uuid().parse(process.argv[2]),
    email = z.email().parse(process.argv[3]);
  const { db, client } = connect();
  try {
    const state = randomize(seed(Number(process.env.SIMULATION_SEED || 42)));
    state.settings = initialSettings();
    await initialize(db, state, user, email);
    console.log("Workspace created:", state.workspace);
  } finally {
    await client.end();
  }
}
main().catch(() => {
  console.error(
    "Seed failed. Check connection, migration and owner arguments.",
  );
  process.exitCode = 1;
});
