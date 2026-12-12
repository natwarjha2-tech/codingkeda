import jwt from "jsonwebtoken";

const SECRET = process.env.JWT_SECRET || "";

// Validate JWT_SECRET strength at module load time (fail-fast)
if (SECRET.length < 32) {
  throw new Error(
    `JWT_SECRET must be at least 32 characters (current: ${SECRET.length}). ` +
    `Use a cryptographically random string. Generate one with: openssl rand -base64 48`
  );
}

export type JwtPayload = {
  userId: string;
  email: string;
  role: string;
  /** Student device this token belongs to (device limit). Absent on older tokens. */
  did?: string;
};

/**
 * How long a login token lasts. Students stay signed in for 90 days (they sign in again after
 * that). Admin roles can see and change every student's data, so theirs last only 12 hours.
 */
export const STUDENT_TOKEN_TTL = "90d";
export const ADMIN_TOKEN_TTL = "12h";
export function tokenTtlFor(role?: string): string {
  return role === "admin" || role === "super-admin" ? ADMIN_TOKEN_TTL : STUDENT_TOKEN_TTL;
}

export function signToken(payload: JwtPayload, expiresIn?: string | number): string {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return jwt.sign(payload, SECRET, { algorithm: "HS256", expiresIn: (expiresIn ?? "365d") as any });
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, SECRET, { algorithms: ["HS256"] }) as JwtPayload;
}
