import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { landingPath } from "@/features/auth/access";
import { getFileUrl } from "@/features/approvals/service";
import { getAccess } from "@/features/auth/session";

/** Opens a file for someone who may see it. The database and Storage both check. */
export async function GET(request: NextRequest, { params }: RouteContext<"/files/[id]">) {
  const landing = landingPath(await getAccess());
  if (landing !== "/admin" && landing !== "/client") {
    return NextResponse.redirect(new URL(landing, request.url));
  }
  const id = z.uuid().safeParse((await params).id);
  const url = id.success ? await getFileUrl(id.data) : null;
  if (!url) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(url, {
    headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" },
  });
}
