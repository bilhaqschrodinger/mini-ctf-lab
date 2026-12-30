import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/session";

export async function GET() {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    { user: session.user },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
