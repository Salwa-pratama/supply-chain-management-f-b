import { getClientKeyApi } from "../api/payment-api";

const SNAP_SANDBOX = "https://app.sandbox.midtrans.com/snap/snap.js";
const SNAP_PRODUCTION = "https://app.midtrans.com/snap/snap.js";

let loading: Promise<void> | null = null;

function injectSnap(clientKey: string): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.snap) return Promise.resolve();
  if (loading) return loading;

  loading = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    // NODE_ENV production di frontend belum tentu sama dengan Midtrans production,
    // jadi gunakan env eksplisit bila ada.
    const isProd = process.env.NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION === "true";
    script.src = isProd ? SNAP_PRODUCTION : SNAP_SANDBOX;
    script.setAttribute("data-client-key", clientKey);
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      reject(new Error("Gagal memuat Midtrans Snap.js"));
    };
    document.head.appendChild(script);
  });

  return loading;
}

/**
 * Pastikan Snap.js siap dipakai. Client key diambil dari env, lalu fallback
 * ke endpoint /payment/client-key (untuk deployment tanpa rebuild frontend).
 */
export async function ensureSnap(
  clientKeyFromEnv?: string
): Promise<void> {
  let clientKey = clientKeyFromEnv?.trim();
  if (!clientKey) {
    const res = await getClientKeyApi();
    clientKey = res.clientKey?.trim();
  }
  if (!clientKey) {
    throw new Error(
      "Midtrans client key belum dikonfigurasi. Isi MIDTRANS_CLIENT_KEY di backend/.env."
    );
  }
  await injectSnap(clientKey);
}
