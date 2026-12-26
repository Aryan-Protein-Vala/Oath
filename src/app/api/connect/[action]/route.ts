import { connect, json } from "@/lib/mcp/oauth";
export async function POST(
  req: Request,
  ctx: { params: Promise<{ action: string }> },
) {
  try {
    return await connect(req, (await ctx.params).action);
  } catch {
    return json({ error: "server_error" }, 500);
  }
}
