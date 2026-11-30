export type ProviderCreateInput = {
  reference: string; amountMinor: number; currency: string; email: string;
  firstName?: string; lastName?: string; phone?: string; callbackUrl: string; redirectUrl: string;
};
export type ProviderCheckout = { providerReference: string; checkoutUrl?: string; raw: any };
export type ProviderVerification = {
  successful: boolean; pending?: boolean; reversed?: boolean; amountMinor: number;
  currency: string; providerTransactionId: string; reference?: string; reason?: string;
};
export interface PaymentProviderAdapter {
  createCheckout(input: ProviderCreateInput): Promise<ProviderCheckout>;
  verify(reference: string, providerTransactionId?: string): Promise<ProviderVerification>;
}
