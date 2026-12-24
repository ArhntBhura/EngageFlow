import { WorkspacePage } from "@/components/workspace";
import { notFound } from "next/navigation";
export default async function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const [page = "", id, ...extra] = (await params).path ?? [];
  if (
    extra.length ||
    ![
      "",
      "customers",
      "segments",
      "campaigns",
      "copilot",
      "automations",
      "templates",
      "experiments",
      "analytics",
      "insights",
      "settings",
    ].includes(page) ||
    (id &&
      ![
        "customers",
        "segments",
        "campaigns",
        "automations",
        "experiments",
      ].includes(page))
  )
    notFound();
  return <WorkspacePage page={page} id={id} />;
}
