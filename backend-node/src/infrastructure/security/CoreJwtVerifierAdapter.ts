/**
 * Capa de Infraestructura - Seguridad: CoreJwtVerifierAdapter
 * Verifica tokens JWT RS256 emitidos por `ans-core` obteniendo y cacheando
 * en memoria la llave pública desde `GET ${ANS_CORE_API_URL}/auth/public-key`,
 * con refresco automático si falla la firma por rotación o reinicio en desarrollo.
 */
import crypto from "crypto";
import { b64urlDecode } from "./CryptoSecurity";

export type CoreAuthMethod = "google" | "password";

export interface CoreSsoClaims {
  sub: string;
  email: string;
  roleId: number;
  authMethod: CoreAuthMethod;
  permissions: string[];
  iss: string;
  iat?: number;
  exp?: number;
}

interface PublicKeyResponse {
  algorithm?: string;
  issuer?: string;
  publicKey?: string;
}

interface CachedPublicKey {
  pem: string;
  issuer: string;
}

export class CoreJwtVerificationError extends Error {
  public readonly statusCode = 401;

  constructor(message: string) {
    super(message);
    this.name = "CoreJwtVerificationError";
  }
}

export class CoreJwtVerifierAdapter {
  private readonly coreApiUrl: string;
  private readonly expectedIssuer: string;
  private cachedKey: CachedPublicKey | null = null;
  private inFlightFetch: Promise<CachedPublicKey> | null = null;

  constructor(
    coreApiUrl = process.env.ANS_CORE_API_URL || "http://localhost:4100/api/core",
    expectedIssuer = "ans-core"
  ) {
    this.coreApiUrl = coreApiUrl.trim().replace(/\/+$/, "");
    this.expectedIssuer = expectedIssuer;
  }

  public async verifyAccessToken(token: string): Promise<CoreSsoClaims> {
    if (!token || typeof token !== "string") {
      throw new CoreJwtVerificationError("Token SSO ausente o inválido.");
    }

    const parts = token.trim().split(".");
    if (parts.length !== 3) {
      throw new CoreJwtVerificationError("Formato de token SSO JWT malformado.");
    }

    const [headerB64, payloadB64, signatureB64] = parts;
    const header = this.parseJsonSegment<{ alg?: unknown }>(
      headerB64,
      "Encabezado de token SSO corrupto."
    );
    if (header.alg !== "RS256") {
      throw new CoreJwtVerificationError("Algoritmo JWT no soportado (se requiere RS256).");
    }

    const signingInput = `${headerB64}.${payloadB64}`;
    let signature: Buffer;
    try {
      signature = b64urlDecode(signatureB64);
    } catch {
      throw new CoreJwtVerificationError("Firma de token SSO malformada.");
    }

    const hadCachedKey = this.cachedKey !== null;
    let keyData = await this.getPublicKey(false);
    let signatureValid = this.verifyRsaSignature(signingInput, signature, keyData.pem);

    // Si falla con llave cacheada, refrescar una vez ante rotación o reinicio de ans-core
    if (!signatureValid && hadCachedKey) {
      keyData = await this.getPublicKey(true);
      signatureValid = this.verifyRsaSignature(signingInput, signature, keyData.pem);
    }

    if (!signatureValid) {
      throw new CoreJwtVerificationError("Firma criptográfica RS256 del token SSO inválida.");
    }

    const payload = this.parseJsonSegment<Record<string, unknown>>(
      payloadB64,
      "Carga útil del token SSO corrupta."
    );

    const issuer = typeof payload.iss === "string" ? payload.iss : "";
    const requiredIssuer = keyData.issuer || this.expectedIssuer;
    if (issuer !== requiredIssuer && issuer !== this.expectedIssuer) {
      throw new CoreJwtVerificationError("Emisor (issuer) del token SSO inválido.");
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    const exp = typeof payload.exp === "number" ? payload.exp : undefined;
    if (exp === undefined || exp <= nowSeconds) {
      throw new CoreJwtVerificationError("La sesión SSO ha expirado. Inicia sesión nuevamente.");
    }

    const sub = typeof payload.sub === "string" ? payload.sub.trim() : "";
    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    const roleId = typeof payload.roleId === "number" && Number.isFinite(payload.roleId)
      ? payload.roleId
      : 0;

    if (!sub || !email) {
      throw new CoreJwtVerificationError("Claims obligatorios ausentes en el token SSO.");
    }

    const authMethod: CoreAuthMethod = payload.authMethod === "google" ? "google" : "password";
    const permissions = Array.isArray(payload.permissions)
      ? payload.permissions.filter((item): item is string => typeof item === "string")
      : [];

    return {
      sub,
      email,
      roleId,
      authMethod,
      permissions,
      iss: issuer,
      iat: typeof payload.iat === "number" ? payload.iat : undefined,
      exp,
    };
  }

  private verifyRsaSignature(signingInput: string, signature: Buffer, publicKeyPem: string): boolean {
    try {
      const verifier = crypto.createVerify("RSA-SHA256");
      verifier.update(signingInput);
      verifier.end();
      return verifier.verify(publicKeyPem, signature);
    } catch {
      return false;
    }
  }

  private parseJsonSegment<T>(segmentB64: string, errorMessage: string): T {
    try {
      const raw = b64urlDecode(segmentB64).toString("utf8");
      return JSON.parse(raw) as T;
    } catch {
      throw new CoreJwtVerificationError(errorMessage);
    }
  }

  private async getPublicKey(forceRefresh: boolean): Promise<CachedPublicKey> {
    if (!forceRefresh && this.cachedKey) {
      return this.cachedKey;
    }
    if (!forceRefresh && this.inFlightFetch) {
      return this.inFlightFetch;
    }

    const fetchPromise = this.fetchPublicKeyFromCore().finally(() => {
      if (this.inFlightFetch === fetchPromise) {
        this.inFlightFetch = null;
      }
    });

    this.inFlightFetch = fetchPromise;
    return fetchPromise;
  }

  private async fetchPublicKeyFromCore(): Promise<CachedPublicKey> {
    const endpoint = `${this.coreApiUrl}/auth/public-key`;
    let res: Response;
    try {
      res = await fetch(endpoint, { method: "GET" });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new CoreJwtVerificationError(
        `No se pudo contactar a ans-core (${endpoint}) para verificar la llave SSO: ${detail}`
      );
    }

    if (!res.ok) {
      throw new CoreJwtVerificationError(
        `Error consultando la llave pública SSO en ans-core (HTTP ${res.status}).`
      );
    }

    const body = (await res.json()) as PublicKeyResponse;
    const pem = typeof body.publicKey === "string" ? body.publicKey.trim() : "";
    if (!pem) {
      throw new CoreJwtVerificationError("ans-core devolvió una llave pública RS256 vacía.");
    }

    const resolved: CachedPublicKey = {
      pem,
      issuer: typeof body.issuer === "string" && body.issuer.trim()
        ? body.issuer.trim()
        : this.expectedIssuer,
    };
    this.cachedKey = resolved;
    return resolved;
  }
}
