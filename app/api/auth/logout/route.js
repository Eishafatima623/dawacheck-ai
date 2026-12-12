import { NextResponse } from "next/server";
import { getSessionCookieOptions } from "@/lib/auth";

export async function POST() {
  const response = NextResponse.json({ ok: true }, { status: 200 });
  const cookieOpts = getSessionCookieOptions(0);
  response.cookies.set(cookieOpts.name, "", {
    ...cookieOpts,
    expires: new Date(0),
  });
  return response;
}
