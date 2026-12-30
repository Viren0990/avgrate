// Owner-only unlock for profit figures.
//
// PROFIT_PASSWORD lives only on the server (no NEXT_PUBLIC_ prefix), so it is
// never sent to the browser. A correct password sets an httpOnly cookie holding
// an HMAC of the password: staff can't read or forge it, and changing the
// password locks every device again.
import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

const COOKIE = "profit_unlock";
const MAX_AGE = 60 * 60 * 12; // 12 hours, then ask again

function token(password: string): string {
  return createHmac("sha256", password).update("gold-avg-profit-unlock").digest("hex");
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Is this device unlocked? */
export async function GET(req: NextRequest) {
  const password = process.env.PROFIT_PASSWORD;
  const cookie = req.cookies.get(COOKIE)?.value;
  const unlocked = Boolean(password && cookie && same(cookie, token(password)));
  return NextResponse.json({ unlocked }, { headers: { "Cache-Control": "no-store" } });
}

/** Unlock with the password. */
export async function POST(req: NextRequest) {
  const password = process.env.PROFIT_PASSWORD;
  if (!password) {
    return NextResponse.json(
      { error: "PROFIT_PASSWORD is not set on the server." },
      { status: 503 },
    );
  }
  const body = (await req.json().catch(() => ({}))) as { password?: unknown };
  const given = typeof body.password === "string" ? body.password : "";
  if (!same(token(given), token(password))) {
    // Small delay makes guessing slow
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ error: "Wrong password." }, { status: 401 });
  }
  const res = NextResponse.json({ unlocked: true });
  res.cookies.set(COOKIE, token(password), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
  return res;
}

/** Hide profits again on this device. */
export async function DELETE() {
  const res = NextResponse.json({ unlocked: false });
  res.cookies.delete(COOKIE);
  return res;;
}
