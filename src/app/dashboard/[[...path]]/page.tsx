import { config } from "@/lib/config";
import { Workspace } from "@/components/workspace";
export default async function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  return (
    <Workspace
      path={(await params).path ?? []}
      postgres={process.env.DATA_MODE === "postgres"}
      seed={config().SIMULATION_SEED}
    />
  );
}
