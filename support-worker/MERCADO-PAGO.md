# Prueba de lectura de Mercado Pago en Argentina

Esta rama no sincroniza movimientos. Verifica si la cuenta puede consultar el listado de reportes de Todas las transacciones. Una respuesta positiva no confirma cobertura de compras, transferencias personales o QR.

1. En [Tus integraciones](https://www.mercadopago.com.ar/developers/panel/app) crear una aplicación de desarrollo propio para GeFi. Confirmar con Mercado Pago si admite el caso de uso de finanzas personales y lectura de reportes. No seleccionar permisos de cobro para esta prueba.
2. Habilitar PKCE S256 y registrar como URL de redirección exacta `https://gefi-support.denislautaro6.workers.dev/mp/callback`.
3. En Cloudflare, Worker gefi-support, configurar como secretos MP_CLIENT_ID, MP_CLIENT_SECRET y MP_TEST_UID (UID de Firebase Authentication del único usuario de prueba). Conservar el enlace GEFI_SYNC. Excluir parámetros de consulta de los registros de solicitudes antes de desplegar para evitar registrar el código temporal de OAuth. Revisar la configuración de observabilidad y los destinos de logs.
4. Desplegar el Worker de esta rama desde support-worker con Wrangler y probar el frontend de la misma rama en localhost:3000 con el parámetro ?pruebaMP=1. El despliegue de GitHub Pages no actualiza el Worker.
5. En Cuentas pulsar Probar acceso de lectura. Verificar el dominio y cancelar si los permisos exceden lectura. No enviar contraseñas ni tokens por chat. El servidor conserva el verificador temporal por hasta 10 minutos y descarta el token tras la prueba. Revocar la autorización desde Mercado Pago al finalizar.

Antes de automatizar, validar con una muestra consentida la cobertura del reporte, el tratamiento de reintegros y el reconocimiento de transferencias propias. Conciliar identificadores contra los movimientos previos sin modificar saldos iniciales.

[OAuth](https://www.mercadopago.com.ar/developers/es/docs/security/oauth/creation) · [Consulta de reportes](https://www.mercadopago.com.ar/developers/es/reference/settlements-report/search-report/get)
