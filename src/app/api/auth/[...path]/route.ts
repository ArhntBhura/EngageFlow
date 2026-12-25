import { auth } from "@/lib/auth-server";

async function handle(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const provider = auth();
  if (!provider)
    return Response.json({ error: "Neon Auth unavailable" }, { status: 503 });
  const handlers = provider.handler();
  const method = request.method === "HEAD" ? "GET" : request.method;
  return handlers[method as keyof typeof handlers](request, context);
}

export {
  handle as GET,
  handle as POST,
  handle as PUT,
  handle as PATCH,
  handle as DELETE,
};
