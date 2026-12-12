import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "dawacheck_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

function getJwtSecretKey() {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new Error("JWT_SECRET environment variable is not configured.");
  }
  return new TextEncoder().encode(secret);
}

/**
 * Signs a JWT session token for an authenticated user.
 */
export async function createSessionToken(user) {
  return new SignJWT({
    sub: String(user.id || user._id),
    email: user.email,
    name: user.name,
    preferredLanguage: user.preferredLanguage || "en",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecretKey());
}

/**
 * Verifies a JWT session token and returns its payload or null if invalid.
 */
export async function verifySessionToken(token) {
  if (!token) {
    return null;
  }

  try {
    const { payload } = await jwtVerify(token, getJwtSecretKey(), {
      algorithms: ["HS256"],
    });
    if (!payload?.sub || !payload?.email) {
      return null;
    }
    return {
      userId: String(payload.sub),
      email: String(payload.email),
      name: String(payload.name || ""),
      preferredLanguage: payload.preferredLanguage === "ur" ? "ur" : "en",
    };
  } catch {
    return null;
  }
}

/**
 * Returns secure httpOnly cookie options for the session token.
 */
export function getSessionCookieOptions(maxAge = SESSION_MAX_AGE_SECONDS) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  };
}

/**
 * Reads and verifies the current request's session cookie on the server.
 */
export async function getServerSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}
