/**
 * Typed execution errors for credential and provider failures.
 *
 * These error classes are thrown by llm-gateway.ts and handled explicitly
 * by error-normalizer.ts — they must NOT be mapped to generic provider
 * HTTP errors. Each carries a clear, user-actionable message.
 */

export class MissingCredentialError extends Error {
  public readonly provider: string
  public readonly userId: string

  constructor(provider: string, userId: string) {
    super(`No API key stored for ${provider}. Add one in Settings \u2192 API Keys.`)
    this.name = "MissingCredentialError"
    this.provider = provider
    this.userId = userId
  }
}

export class CredentialDecryptionError extends Error {
  public readonly provider: string

  constructor(provider: string) {
    super(
      `Stored ${provider} API key could not be decrypted. ` +
      `ENCRYPTION_KEY may have changed. Re-save your key in Settings \u2192 API Keys.`
    )
    this.name = "CredentialDecryptionError"
    this.provider = provider
  }
}
