const api = "https://api.mercadopago.com";
const redirect_uri =
  "https://gefi-support.denislautaro6.workers.dev/mp/callback";
const encode = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
const random = () => encode(crypto.getRandomValues(new Uint8Array(32)));
export async function startProbe(env) {
  const state = random(),
    verifier = random();
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  await env.GEFI_SYNC.put("mp-probe:" + state, verifier, {
    expirationTtl: 600,
  });
  return (
    "https://auth.mercadopago.com/authorization?" +
    new URLSearchParams({
      client_id: env.MP_CLIENT_ID,
      redirect_uri,
      response_type: "code",
      state,
      scope: "read",
      code_challenge: encode(new Uint8Array(digest)),
      code_challenge_method: "S256",
    })
  );
}
export async function finishProbe(params, env, send = fetch) {
  const result = (status, message) =>
    new Response(message, {
      status,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  const state = params.get("state"),
    code = params.get("code");
  if (!state || !/^[\w-]{43}$/.test(state) || !code)
    return result(400, "Autorización incompleta.");
  let stage = "verificar la sesión de prueba";
  try {
    const key = "mp-probe:" + state;
    const code_verifier = await env.GEFI_SYNC.get(key);
    if (!code_verifier)
      return result(400, "Prueba vencida. Volvé a iniciar desde GeFi.");
    await env.GEFI_SYNC.delete(key);
    stage = "conectarse al servicio de tokens de Mercado Pago desde Cloudflare";
    const response = await send(api + "/oauth/token", {
      method: "POST",
      redirect: "manual",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grant_type: "authorization_code",
        client_id: env.MP_CLIENT_ID,
        client_secret: env.MP_CLIENT_SECRET,
        redirect_uri,
        code,
        code_verifier,
      }),
    });
    if (!response.ok)
      return result(502, "El servicio de tokens de Mercado Pago respondió HTTP " + response.status + ".");
    stage = "leer la respuesta del servicio de tokens";
    const token = await response.json();
    if (!token?.access_token)
      return result(403, "Mercado Pago no devolvió un token de acceso.");
    const scopes = typeof token.scope === "string"
      ? token.scope.trim().split(/\s+/).filter(Boolean)
      : Array.isArray(token.scope) ? token.scope : [];
    if (!scopes.length)
      return result(403, "Mercado Pago devolvió un token sin informar sus permisos.");
    if (scopes.some(scope => scope !== "read"))
      return result(403, "Permisos confirmados por Mercado Pago: " +
        ["read", "write", "offline_access"].filter(scope => scopes.includes(scope)).join(", ") +
        (scopes.some(scope => !["read", "write", "offline_access"].includes(scope)) ? " (incluye permisos no reconocidos)" : "") +
        ". Consulta de reportes detenida.");
    stage = "consultar la lista de reportes";
    const reports = await send(
      api + "/v1/account/settlement_report/search?limit=1",
      {
        redirect: "error",
        headers: { Authorization: "Bearer " + token.access_token },
      },
    );
    if (!reports.ok)
      return result(403, "No se pudo consultar la lista de reportes.");
    stage = "interpretar la respuesta de reportes";
    const { results } = await reports.json();
    if (!Array.isArray(results)) throw Error();
    return result(
      200,
      "GeFi pudo consultar la lista de reportes. " +
        (results.length
          ? "Hay reportes disponibles."
          : "No hay reportes disponibles.") +
        " No se descargaron movimientos ni se guardó el acceso.",
    );
  } catch {
    return result(502, "No se pudo completar la prueba al " + stage + ".");
  }
}
