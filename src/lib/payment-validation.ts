export function minorUnits(value: unknown) {
  if (typeof value !== "number" && typeof value !== "string") return 0;
  const parts = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(String(value));
  return parts
    ? Number(parts[1]) * 100 + Number((parts[2] ?? "").padEnd(2, "0"))
    : 0;
}

export function paypalCapture(
  order: {
    id?: string;
    status?: string;
    purchase_units?: {
      payments?: {
        captures?: {
          status?: string;
          id?: string;
          amount?: { currency_code?: string; value?: string };
        }[];
      };
    }[];
  },
  expected: string,
) {
  const captures = order.purchase_units?.[0]?.payments?.captures;
  const capture = captures?.[0];
  if (
    order.id !== expected ||
    order.status !== "COMPLETED" ||
    order.purchase_units?.length !== 1 ||
    captures?.length !== 1 ||
    capture?.status !== "COMPLETED" ||
    !capture.id ||
    capture.amount?.currency_code !== "USD" ||
    !minorUnits(capture.amount.value)
  )
    return null;
  return { id: capture.id, amount: minorUnits(capture.amount.value) / 100 };
}

export async function bounded<T>(operation: Promise<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Provider timeout")), 10000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
