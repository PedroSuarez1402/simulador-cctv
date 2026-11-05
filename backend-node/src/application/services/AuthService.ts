/**
 * Capa de Aplicación: Servicio de Autenticación Corporativa Híbrida.
 * Orquesta:
 * - Flujo Google Workspace OAuth 2.0 / OpenID Connect con JIT Provisioning.
 * - Validación estricta de dominios (@anscomunicaciones.com.co, @ansenergia.com.co).
 * - Enriquecimiento de perfil contra el directorio interno de Grupo ANS con comprobación de suspensión.
 * - Autenticación local con contraseña cifrada en scrypt y emisión de JWT de sesión (24 horas).
 */
import {
  AccountSuspendedError,
  AuthConfigResponse,
  CorporateDomainError,
  normalizeEmail,
  TokenResponse,
  toUserPublic,
  UserPublic,
  Usuario,
  validateCorporateDomain,
} from "../../domain/entities/Usuario";
import { GoogleDirectoryAdapter } from "../../infrastructure/adapters/GoogleDirectoryAdapter";
import { GoogleOAuthAdapter } from "../../infrastructure/adapters/GoogleOAuthAdapter";
import { PrismaUserRepository } from "../../infrastructure/repositories/PrismaUserRepository";
import {
  createAccessToken,
  createOAuthStateToken,
  hashPassword,
  verifyOAuthStateToken,
  verifyPassword,
} from "../../infrastructure/security/CryptoSecurity";

export class AuthService {
  constructor(private userRepo = new PrismaUserRepository()) {}

  public getAllowedDomains(): string[] {
    const raw = process.env.ALLOWED_EMAIL_DOMAINS || "anscomunicaciones.com.co,ansenergia.com.co";
    return raw
      .split(",")
      .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
      .filter(Boolean);
  }

  public getAuthConfig(): AuthConfigResponse {
    return {
      google_enabled: GoogleOAuthAdapter.isConfigured(),
      allowed_domains: this.getAllowedDomains(),
    };
  }

  public getGoogleLoginUrl(frontendOrigin?: string, redirectUri?: string): string {
    const state = createOAuthStateToken(frontendOrigin, redirectUri);
    return GoogleOAuthAdapter.buildAuthorizationUrl(state, redirectUri);
  }

  /**
   * Procesa el callback de Google Workspace OAuth 2.0.
   */
  public async handleGoogleCallback(
    code: string,
    state: string
  ): Promise<{ token: string; user: Usuario; targetOrigin: string }> {
    // 1. Validar anti-CSRF state token
    const statePayload = verifyOAuthStateToken(state);
    const targetOrigin = (statePayload.origin || process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/+$/, "");
    const redirectUri = statePayload.redirect_uri || GoogleOAuthAdapter.getDefaultRedirectUri();

    // 2. Intercambiar código por perfil verificado
    const googleProfile = await GoogleOAuthAdapter.exchangeCodeForProfile(code, redirectUri);

    // 3. Validación estricta del dominio corporativo
    const allowed = this.getAllowedDomains();
    const cleanEmail = validateCorporateDomain(googleProfile.email, allowed);

    // 4. Enriquecimiento opcional con Directorio Interno de Grupo ANS
    const dirInfo = await GoogleDirectoryAdapter.fetchUserInfo(cleanEmail);

    // 5. Comprobar suspensión en el directorio
    if (dirInfo?.suspended) {
      throw new AccountSuspendedError(
        "Esta cuenta corporativa se encuentra suspendida en el directorio de Grupo ANS."
      );
    }

    // 6. Auto-aprovisionamiento JIT (Just-In-Time) en MySQL
    const user = await this.userRepo.upsertGoogleUser(googleProfile, dirInfo);

    if (!user.isActive) {
      throw new CorporateDomainError(
        "Tu cuenta se encuentra desactivada en el sistema. Contacta al administrador."
      );
    }

    // 7. Emisión de JWT propio de sesión (vigencia 24h, HS256)
    const token = createAccessToken(user.id, user.email, "google");

    return { token, user, targetOrigin };
  }

  /**
   * Autenticación local mediante correo y contraseña para colaboradores previamente registrados.
   */
  public async loginWithPassword(email: string, password: string): Promise<TokenResponse> {
    const allowed = this.getAllowedDomains();
    const cleanEmail = validateCorporateDomain(email, allowed);

    const user = await this.userRepo.findByEmail(cleanEmail);
    if (!user) {
      throw new Error(
        "Este correo aún no está registrado en el sistema. Ingresa por primera vez con el botón 'Iniciar sesión con Google' para activar tu cuenta."
      );
    }

    if (!user.isActive) {
      throw new CorporateDomainError(
        "Tu cuenta se encuentra desactivada. Contacta al administrador."
      );
    }

    if (!user.passwordHash) {
      throw new Error(
        "Aún no has configurado una contraseña local. Haz clic en 'Iniciar sesión con Google' para crear tu contraseña."
      );
    }

    const isValid = verifyPassword(password, user.passwordHash);
    if (!isValid) {
      throw new Error("Correo electrónico o contraseña incorrectos.");
    }

    await this.userRepo.updateLastAccess(user.id);

    const token = createAccessToken(user.id, user.email, "password");

    return {
      access_token: token,
      token_type: "bearer",
      auth_method: "password",
      requires_password_setup: false,
      user: toUserPublic(user, "password"),
    };
  }

  /**
   * Establece o actualiza la contraseña de acceso directo del colaborador.
   */
  public async setPassword(
    userId: bigint | number,
    newPassword: string,
    confirmPassword: string,
    currentPassword?: string,
    authMethod = "password"
  ): Promise<TokenResponse> {
    if (!newPassword || newPassword.length < 8) {
      throw new Error("La contraseña debe tener al menos 8 caracteres.");
    }

    if (newPassword !== confirmPassword) {
      throw new Error("Las contraseñas ingresadas no coinciden.");
    }

    const user = await this.userRepo.findById(userId);
    if (!user) {
      throw new Error("Usuario no encontrado.");
    }

    // Si ya tenía contraseña y NO inició con Google en esta sesión, validar contraseña actual
    if (user.passwordHash && authMethod !== "google") {
      if (!currentPassword) {
        throw new Error("Debes ingresar tu contraseña actual para cambiarla.");
      }
      if (!verifyPassword(currentPassword, user.passwordHash)) {
        throw new Error("La contraseña actual ingresada no es correcta.");
      }
    }

    const hash = hashPassword(newPassword);
    const updatedUser = await this.userRepo.updatePassword(user.id, hash);

    const token = createAccessToken(updatedUser.id, updatedUser.email, authMethod);

    return {
      access_token: token,
      token_type: "bearer",
      auth_method: authMethod,
      requires_password_setup: false,
      user: toUserPublic(updatedUser, authMethod),
    };
  }

  /**
   * Obtiene la información pública del usuario autenticado a partir de su ID.
   */
  public async getMe(userId: bigint | number, authMethod = "password"): Promise<UserPublic> {
    const user = await this.userRepo.findById(userId);
    if (!user || !user.isActive) {
      throw new Error("Usuario no encontrado o inactivo.");
    }
    return toUserPublic(user, authMethod);
  }
}
