/**
 * Capa de Infraestructura: Seguridad Criptográfica, Hashing y Tokens JWT.
 * Implementa:
 * - Hashing scrypt (RFC 7914) con sal criptográfica de 128 bits compatible con ANSLINKS.
 * - Firma y verificación de JSON Web Tokens (HS256 RFC 7519) con vigencia configurable (24 horas).
 * - Generación y validación de tokens anti-CSRF 'state' (HMAC-SHA256, vigencia 10 minutos).
 */
import crypto from "crypto";

const SCRYPT_N = 16384; // 2^14
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_DKLEN = 32;

export function b64urlEncode(data: Buffer): string {
  return data
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function b64urlDecode(segment: string): Buffer {
  let base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
  const rem = base64.length % 4;
  if (rem > 0) {
    base64 += "=".repeat(4 - rem);
  }
  return Buffer.from(base64, "base64");
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, SCRYPT_DKLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });

  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${b64urlEncode(salt)}$${b64urlEncode(derived)}`;
}

export function verifyPassword(plainPassword: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !plainPassword) return false;

  try {
    const parts = storedHash.split("$");
    if (parts.length !== 6 || parts[0] !== "scrypt") {
      return false;
    }

    const n = parseInt(parts[1], 10);
    const r = parseInt(parts[2], 10);
    const p = parseInt(parts[3], 10);
    const salt = b64urlDecode(parts[4]);
    const expected = b64urlDecode(parts[5]);

    const computed = crypto.scryptSync(plainPassword, salt, expected.length, {
      N: n,
      r,
      p,
    });

    if (computed.length !== expected.length) return false;
    return crypto.timingSafeEqual(computed, expected);
  } catch {
    return false;
  }
}

export function getJwtSecretKey(): string {
  return (
    process.env.JWT_SECRET_KEY ||
    "simulador-cctv-ans-secret-key-default-change-in-production-2026"
  );
}

export function signJwt(payload: Record<string, unknown>, secret = getJwtSecretKey()): string {
  const header = { alg: "HS256", typ: "JWT" };
  const headerB64 = b64urlEncode(Buffer.from(JSON.stringify(header)));
  const payloadB64 = b64urlEncode(Buffer.from(JSON.stringify(payload)));
  const signingInput = `${headerB64}.${payloadB64}`;

  const signature = crypto
    .createHmac("sha256", secret)
    .update(signingInput)
    .digest();

  return `${signingInput}.${b64urlEncode(signature)}`;
}

export function verifyJwt<T extends object = Record<string, unknown>>(
  token: string,
  secret = getJwtSecretKey()
): T {
  if (!token || typeof token !== "string") {
    throw new Error("Token ausente o inválido.");
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Formato de token JWT malformado.");
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const signingInput = `${headerB64}.${payloadB64}`;

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(signingInput)
    .digest();

  let receivedSig: Buffer;
  try {
    receivedSig = b64urlDecode(sigB64);
  } catch {
    throw new Error("Firma de token malformada.");
  }

  if (
    receivedSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(receivedSig, expectedSig)
  ) {
    throw new Error("Firma de token JWT inválida.");
  }

  let header: { alg?: string; typ?: string };
  let payload: T;
  try {
    header = JSON.parse(b64urlDecode(headerB64).toString("utf8"));
    payload = JSON.parse(b64urlDecode(payloadB64).toString("utf8"));
  } catch {
    throw new Error("Carga útil del token JWT corrupta.");
  }

  if (header.alg !== "HS256") {
    throw new Error("Algoritmo de token JWT no soportado.");
  }

  const now = Math.floor(Date.now() / 1000);
  const rawPayload = payload as { exp?: unknown };
  const exp = typeof rawPayload.exp === "number" ? rawPayload.exp : undefined;
  if (exp !== undefined && exp <= now) {
    throw new Error("La sesión ha expirado. Inicia sesión nuevamente.");
  }

  return payload;
}

export interface AccessTokenPayload {
  sub: string;
  email: string;
  auth_method: string;
  iat: number;
  exp: number;
  iss: string;
}

export function createAccessToken(
  userId: bigint | number | string,
  email: string,
  authMethod = "password",
  expiresMinutes?: number
): string {
  const now = Math.floor(Date.now() / 1000);
  const defaultTtl = parseInt(process.env.JWT_EXPIRE_MINUTES || "1440", 10); // 24 hours
  const ttlMinutes = expiresMinutes !== undefined ? expiresMinutes : defaultTtl;

  const payload: AccessTokenPayload = {
    sub: String(userId),
    email: email.trim().toLowerCase(),
    auth_method: authMethod,
    iat: now,
    exp: now + ttlMinutes * 60,
    iss: "simulador-cctv",
  };

  return signJwt(payload as unknown as Record<string, unknown>);
}

export function decodeAccessToken(token: string): AccessTokenPayload {
  const payload = verifyJwt<AccessTokenPayload>(token);
  if (payload.iss !== "simulador-cctv" || !payload.sub) {
    throw new Error("Emisor o sujeto del token de acceso inválido.");
  }
  return payload;
}

export interface OAuthStatePayload {
  purpose: "google_oauth_state";
  nonce: string;
  origin?: string;
  redirect_uri?: string;
  iat: number;
  exp: number;
}

/**
 * Genera un token 'state' firmado con HMAC-SHA256 (vigencia 10 min = 600 s) para proteger el flujo OAuth contra CSRF.
 */
export function createOAuthStateToken(origin?: string, redirectUri?: string): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: OAuthStatePayload = {
    purpose: "google_oauth_state",
    nonce: crypto.randomBytes(16).toString("hex"),
    origin: origin || process.env.FRONTEND_URL || "http://localhost:3000",
    redirect_uri: redirectUri || process.env.GOOGLE_REDIRECT_URI || "http://localhost:4000/api/auth/google/callback",
    iat: now,
    exp: now + 600, // 10 minutos
  };

  return signJwt(payload as unknown as Record<string, unknown>);
}

export function verifyOAuthStateToken(state: string): OAuthStatePayload {
  const payload = verifyJwt<OAuthStatePayload>(state);
  if (payload.purpose !== "google_oauth_state") {
    throw new Error("Parámetro state de Google OAuth inválido.");
  }
  return payload;
}
