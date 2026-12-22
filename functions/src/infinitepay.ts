import type { Firestore } from 'firebase-admin/firestore';

export const INFINITEPAY_LINKS_URL = 'https://api.checkout.infinitepay.io/links';
export const INFINITEPAY_CHECK_URL = 'https://api.checkout.infinitepay.io/payment_check';
export const DEFAULT_WEBHOOK_URL =
  'https://southamerica-east1-sylvan-storm-417618.cloudfunctions.net/infinitepayWebhook';

export interface SaasBillingConfigDoc {
  infinitepayHandle?: string;
  whatsappSuporte?: string;
  diasProrrogacaoPadrao?: number;
  valorMensalPadraoCentavos?: number;
  webhookUrl?: string;
}

export interface ResolvedInfinitePayConfig {
  apiKey: string;
  apiKeyConfigurada: boolean;
  handle: string;
  webhookUrl: string;
  whatsappSuporte: string;
  diasProrrogacaoPadrao: number;
  valorMensalPadraoCentavos: number;
}

function cleanHandle(raw?: string): string {
  return (raw || '').replace(/^[$@]+/, '').trim();
}

export async function loadInfinitePayConfig(db: Firestore): Promise<ResolvedInfinitePayConfig> {
  const snap = await db.doc('saasConfig/billing').get();
  const docData = (snap.exists ? snap.data() : {}) as SaasBillingConfigDoc;

  const apiKey = (process.env.INFINITEPAY_API_KEY || process.env.Infinity || '').trim();
  const handle = cleanHandle(process.env.INFINITEPAY_HANDLE || docData.infinitepayHandle);
  const webhookUrl = (
    process.env.INFINITEPAY_WEBHOOK_URL ||
    docData.webhookUrl ||
    DEFAULT_WEBHOOK_URL
  ).trim();

  return {
    apiKey,
    apiKeyConfigurada: Boolean(apiKey),
    handle,
    webhookUrl,
    whatsappSuporte: (docData.whatsappSuporte || '').replace(/\D/g, ''),
    diasProrrogacaoPadrao:
      typeof docData.diasProrrogacaoPadrao === 'number' ? docData.diasProrrogacaoPadrao : 10,
    valorMensalPadraoCentavos:
      typeof docData.valorMensalPadraoCentavos === 'number'
        ? docData.valorMensalPadraoCentavos
        : 9900,
  };
}

export interface CreateInfinitePayLinkInput {
  apiKey: string;
  handle: string;
  orderNsu: string;
  description: string;
  amountCentavos: number;
  redirectUrl: string;
  webhookUrl: string;
  customer?: {
    name?: string;
    email?: string;
    phone_number?: string;
  };
}

export interface CreateInfinitePayLinkResult {
  checkoutUrl: string;
  slug?: string;
}

export async function createInfinitePayLink(
  input: CreateInfinitePayLinkInput
): Promise<CreateInfinitePayLinkResult> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (input.apiKey) {
    headers['X-Api-Key'] = input.apiKey;
  }

  const payload: Record<string, unknown> = {
    order_nsu: input.orderNsu,
    items: [
      {
        description: input.description,
        quantity: 1,
        price: Math.round(input.amountCentavos),
      },
    ],
    redirect_url: input.redirectUrl,
    webhook_url: input.webhookUrl,
  };

  if (input.handle) {
    payload.handle = input.handle;
  }

  if (input.customer && (input.customer.name || input.customer.email || input.customer.phone_number)) {
    payload.customer = {
      ...(input.customer.name ? { name: input.customer.name } : {}),
      ...(input.customer.email ? { email: input.customer.email } : {}),
      ...(input.customer.phone_number ? { phone_number: input.customer.phone_number } : {}),
    };
  }

  const resp = await fetch(INFINITEPAY_LINKS_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const rawText = await resp.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    json = {};
  }

  if (!resp.ok) {
    const errMsg =
      (typeof json.message === 'string' && json.message) ||
      (typeof json.error === 'string' && json.error) ||
      `InfinitePay HTTP ${resp.status}`;
    throw new Error(`Falha ao gerar link na InfinitePay: ${errMsg}`);
  }

  const checkoutUrl =
    (typeof json.url === 'string' && json.url) ||
    (typeof json.checkout_url === 'string' && json.checkout_url) ||
    '';

  if (!checkoutUrl) {
    throw new Error('A InfinitePay não retornou a URL do checkout.');
  }

  const slug =
    (typeof json.slug === 'string' && json.slug) ||
    (typeof json.invoice_slug === 'string' && json.invoice_slug) ||
    undefined;

  return { checkoutUrl, slug };
}

export interface CheckInfinitePayPaymentInput {
  apiKey: string;
  handle: string;
  orderNsu: string;
  transactionNsu?: string;
  slug?: string;
}

export interface CheckInfinitePayPaymentResult {
  paid: boolean;
  amount?: number;
  paidAmount?: number;
  captureMethod?: string;
  installments?: number;
  receiptUrl?: string;
  slug?: string;
  transactionNsu?: string;
}

export async function checkInfinitePayPayment(
  input: CheckInfinitePayPaymentInput
): Promise<CheckInfinitePayPaymentResult> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (input.apiKey) {
    headers['X-Api-Key'] = input.apiKey;
  }

  const payload: Record<string, unknown> = {
    order_nsu: input.orderNsu,
  };
  if (input.handle) payload.handle = input.handle;
  if (input.transactionNsu) payload.transaction_nsu = input.transactionNsu;
  if (input.slug) payload.slug = input.slug;

  const resp = await fetch(INFINITEPAY_CHECK_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const rawText = await resp.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    json = {};
  }

  if (!resp.ok) {
    const errMsg =
      (typeof json.message === 'string' && json.message) ||
      (typeof json.error === 'string' && json.error) ||
      `InfinitePay payment_check HTTP ${resp.status}`;
    throw new Error(errMsg);
  }

  const paid = json.paid === true;
  return {
    paid,
    amount: typeof json.amount === 'number' ? json.amount : undefined,
    paidAmount: typeof json.paid_amount === 'number' ? json.paid_amount : undefined,
    captureMethod: typeof json.capture_method === 'string' ? json.capture_method : undefined,
    installments: typeof json.installments === 'number' ? json.installments : undefined,
    receiptUrl: typeof json.receipt_url === 'string' ? json.receipt_url : undefined,
    slug:
      (typeof json.slug === 'string' && json.slug) ||
      (typeof json.invoice_slug === 'string' && json.invoice_slug) ||
      input.slug,
    transactionNsu:
      (typeof json.transaction_nsu === 'string' && json.transaction_nsu) ||
      input.transactionNsu,
  };
}
