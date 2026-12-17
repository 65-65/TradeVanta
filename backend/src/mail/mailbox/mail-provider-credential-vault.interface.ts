export interface MailProviderCredentialContext {
  providerKey: string;
  credentialPurpose: string;
}

export interface EncryptedMailProviderCredential {
  keyVersion: string;
  algorithm: 'AES-256-GCM';
  ciphertext: string;
  iv: string;
  authTag: string;
}

/**
 * Provider-neutral encrypted credential storage contract.
 * Implementations must never expose plaintext credentials through logs or audit events.
 */
export interface MailProviderCredentialVault {
  encrypt(
    plaintext: string,
    context: MailProviderCredentialContext,
  ): EncryptedMailProviderCredential;

  decrypt(
    encrypted: EncryptedMailProviderCredential,
    context: MailProviderCredentialContext,
  ): string;
}
