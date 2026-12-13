/**
 * The Toss Payments JS SDK v2 (docs.tosspayments.com/sdk/v2/js), loaded once by script tag: no npm
 * dependency. Only what the checkouts use is typed.
 * Outside lib/pay and free of imports on purpose (plan 2026-12-07 task 10.1): the English checkout's Toss variant loads the
 * same widget, and English pages may not reach lib/pay (lib/i18n/enLinks.test.tsx). A copy of lib/pay/tossSdk.ts, the Korean
 * checkout's loader, which is left exactly as it was so the Korean bundle does not change (a re-export would add this module to
 * it, and a module both checkouts import may be split into a chunk of its own). Both check window.TossPayments first, so a tab
 * that loaded the SDK through one never adds a second script tag through the other.
 */

export const TOSS_SDK_URL = "https://js.tosspayments.com/v2/standard";

export interface TossWidgets {
  setAmount(amount: { currency: "KRW"; value: number }): Promise<void>;
  renderPaymentMethods(options: { selector: string; variantKey?: string }): Promise<unknown>;
  renderAgreement(options: { selector: string; variantKey?: string }): Promise<unknown>;
  /** Redirect mode: the browser goes to successUrl or failUrl; it rejects if the buyer closes the window. */
  requestPayment(request: { orderId: string; orderName: string; successUrl: string; failUrl: string }): Promise<void>;
}

type TossPaymentsFactory = (clientKey: string) => { widgets(options: { customerKey: string }): TossWidgets };

declare global {
  interface Window {
    TossPayments?: TossPaymentsFactory;
  }
}

let loading: Promise<TossPaymentsFactory> | null = null;

export function loadTossSdk(): Promise<TossPaymentsFactory> {
  if (window.TossPayments) return Promise.resolve(window.TossPayments);
  loading ??= new Promise<TossPaymentsFactory>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = TOSS_SDK_URL;
    script.async = true;
    script.onload = () => (window.TossPayments ? resolve(window.TossPayments) : reject(new Error("TossPayments missing")));
    script.onerror = () => {
      loading = null;
      reject(new Error("Toss SDK failed to load"));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/** The buyer closed the payment window (minor 8): every other requestPayment error is a real failure. */
export function isPaymentWindowClosed(error: unknown): boolean {
  const code = typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : "";
  return code === "USER_CANCEL" || code === "PAY_PROCESS_CANCELED";
}
