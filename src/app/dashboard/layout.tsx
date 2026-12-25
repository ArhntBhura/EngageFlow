import { Workspace } from "@/components/workspace";
import { config, initialSettings } from "@/lib/config";
export default function Layout({ children }: { children: React.ReactNode }) {
  const env = config();
  return (
    <Workspace
      postgres={env.DATA_MODE === "postgres"}
      seed={env.SIMULATION_SEED}
      settings={initialSettings(env)}
    >
      {children}
    </Workspace>
  );
}
