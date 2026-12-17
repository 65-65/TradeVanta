export const MAIL_PROVIDER_SEED_CATALOGUE = [
  { providerKey: 'DEMO', displayName: 'Demo Mail', integrationStatus: 'DEMO_ONLY', isDemo: true, isSelectable: false },
  { providerKey: 'ZOHO', displayName: 'Zoho Mail', integrationStatus: 'PROVISIONING_ONLY', isDemo: false, isSelectable: false },
  { providerKey: 'GOOGLE_WORKSPACE', displayName: 'Google Workspace', integrationStatus: 'PLANNED', isDemo: false, isSelectable: false },
  { providerKey: 'MICROSOFT_365', displayName: 'Microsoft 365', integrationStatus: 'PLANNED', isDemo: false, isSelectable: false },
] as const;

type MailProviderSeed = typeof MAIL_PROVIDER_SEED_CATALOGUE[number];

type MailProviderUpsertArgs = {
  where: { providerKey: MailProviderSeed['providerKey'] };
  update: Pick<MailProviderSeed, 'displayName' | 'integrationStatus' | 'isDemo' | 'isSelectable'>;
  create: MailProviderSeed;
};

export interface MailProviderRegistrySeedClient {
  mailProviderRegistry: {
    upsert(args: MailProviderUpsertArgs): Promise<unknown>;
  };
}

/** Seeds provider catalogue metadata without changing operational lifecycle or credentials. */
export async function seedMailProviderRegistry(client: MailProviderRegistrySeedClient): Promise<void> {
  for (const provider of MAIL_PROVIDER_SEED_CATALOGUE) {
    await client.mailProviderRegistry.upsert({
      where: { providerKey: provider.providerKey },
      update: {
        displayName: provider.displayName,
        integrationStatus: provider.integrationStatus,
        isDemo: provider.isDemo,
        isSelectable: provider.isSelectable,
      },
      create: provider,
    });
  }
}
