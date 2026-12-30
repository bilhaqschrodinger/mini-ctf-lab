import { NextResponse } from "next/server";
import { revokeCurrentSession } from "@/lib/session";
import { verifySameOrigin } from "@/lib/security";

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  await revokeCurrentSession();

  return NextResponse.json(
    { status: "logged_out" },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
