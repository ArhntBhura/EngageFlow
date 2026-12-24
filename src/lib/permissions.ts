export function permitted(role: string, action: string, approval: boolean) {
  if (["OWNER", "ADMIN"].includes(role)) return true;
  if (action === "insight" && role === "ANALYST") return true;
  return (
    role === "MARKETER" &&
    !["settings", "reset", "members"].includes(action) &&
    !(
      approval &&
      ["enroll", "launch", "workflow", "transition", "simulate"].includes(
        action,
      )
    )
  );
}
export function membership<T extends { workspace: string }>(
  rows: T[],
  requested: string | null,
) {
  const record = requested
    ? rows.find((x) => x.workspace === requested)
    : rows[0];
  if (!record) throw Error("Workspace access denied");
  return record;
}
