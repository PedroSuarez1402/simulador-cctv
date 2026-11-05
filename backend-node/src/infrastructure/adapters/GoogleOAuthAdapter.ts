/**
 * Capa de Infraestructura: Adaptador OAuth 2.0 / OpenID Connect de Google Workspace.
 * Implementa:
 * - Construcción de URL de autorización con prompt=select_account y anti-CSRF state.
 * - Intercambio de authorization_code por tokens y consulta de identidad verificada (OIDC).
 */
import { GoogleOAuthProfile, normalizeEmail } from "../../domain/entities/Usuario";

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo";

export class GoogleOAuthAdapter {
  public static getClientId(): string {
    return (
      process.env.GOOGLE_CLIENT_ID ||
      "469692434377-tdjvqavckhl5f291mmb58njedhqha0p1.apps.googleusercontent.com"
    ).trim();
  }

  public static getClientSecret(): string {
    return (
      process.env.GOOGLE_CLIENT_SECRET ||
      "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"
    ).trim();
  }

  public static getDefaultRedirectUri(): string {
    return (
      process.env.GOOGLE_REDIRECT_URI ||
      "http://localhost:4000/api/auth/google/callback"
    ).trim();
  }

  public static isConfigured(): boolean {
    return Boolean(this.getClientId() && this.getClientSecret());
  }

  /**
   * Construye la URL de redirección hacia Google Identity Services.
   */
  public static buildAuthorizationUrl(state: string, redirectUri?: string): string {
    const clientId = this.getClientId();
    if (!clientId) {
      throw new Error(
        "Falta GOOGLE_CLIENT_ID en la configuración del backend (.env)."
      );
    }

    const effectiveRedirectUri = (redirectUri || this.getDefaultRedirectUri()).trim();

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: effectiveRedirectUri,
      response_type: "code",
      scope: "openid email profile",
      access_type: "offline",
      prompt: "select_account",
      state,
    });

    return `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`;
  }

  /**
   * Intercambia el código temporal por tokens con Google y obtiene los datos del perfil verificado.
   */
  public static async exchangeCodeForProfile(
    code: string,
    redirectUri?: string
  ): Promise<GoogleOAuthProfile> {
    const clientId = this.getClientId();
    const clientSecret = this.getClientSecret();
    const effectiveRedirectUri = (redirectUri || this.getDefaultRedirectUri()).trim();

    if (!clientId || !clientSecret) {
      throw new Error("Faltan credenciales de Google Cloud OAuth en el servidor.");
    }

    // 1. Intercambiar código por token de acceso
    const tokenResponse = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: effectiveRedirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenResponse.ok) {
      const errText = await tokenResponse.text();
      console.error("[GoogleOAuthAdapter] Error en intercambio de token Google:", errText);
      throw new Error("No fue posible validar el código de autorización con Google.");
    }

    const tokenData = (await tokenResponse.json()) as { access_token?: string };
    const accessToken = tokenData.access_token;

    if (!accessToken) {
      throw new Error("Google no devolvió un access_token válido.");
    }

    // 2. Consultar perfil OpenID Connect
    const userinfoResponse = await fetch(GOOGLE_USERINFO_ENDPOINT, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!userinfoResponse.ok) {
      const errText = await userinfoResponse.text();
      console.error("[GoogleOAuthAdapter] Error consultando userinfo:", errText);
      throw new Error("No fue posible obtener los datos del perfil desde Google.");
    }

    const profileData = (await userinfoResponse.json()) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
      sub?: string;
    };

    if (!profileData.email || profileData.email_verified !== true) {
      throw new Error("La cuenta de Google no posee un correo electrónico verificado.");
    }

    return {
      email: normalizeEmail(profileData.email),
      name: (profileData.name || "").trim(),
      picture: (profileData.picture || "").trim() || null,
      sub: String(profileData.sub || "").trim(),
    };
  }
}
