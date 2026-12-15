export const dailyLimitMessage =
  "GeFi alcanzó el límite diario de escrituras de Firestore. Volvé a intentar después de la medianoche del Pacífico (entre las 4 y las 5 de la mañana en Argentina).";

export function isDailyWriteLimit(error: unknown) {
  const { message = "" } = (error ?? {}) as { message?: string };
  return /daily write|write units per project|writes per day/i.test(
    String(message),
  );
}

export function writeMessage(error: unknown, fallback: string) {
  if (isDailyWriteLimit(error)) return dailyLimitMessage;
  const { code = "", message = "" } = (error ?? {}) as {
    code?: string;
    message?: string;
  };
  if (
    String(code).endsWith("resource-exhausted") ||
    /quota (limit )?exceeded/i.test(String(message))
  )
    return "Firestore alcanzó un límite de uso. Volvé a intentar más tarde.";
  if (code || /firestore|firebase|project_number/i.test(String(message)))
    return fallback;
  return error instanceof Error ? error.message : fallback;
}
