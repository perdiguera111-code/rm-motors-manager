const CLAVE_GUIA_COMPLETADA = "rm_onboarding_v1_completed_workshops";

export function guiaCompletadaParaTaller(
  metadata: Record<string, unknown> | null | undefined,
  tallerId: string,
): boolean {
  if (!metadata || !tallerId) return false;
  const completados = metadata[CLAVE_GUIA_COMPLETADA];
  return Array.isArray(completados) && completados.includes(tallerId);
}

export function metadataConGuiaCompletada(
  metadata: Record<string, unknown> | null | undefined,
  tallerId: string,
): Record<string, unknown> {
  const actual = metadata ?? {};
  const completados = Array.isArray(actual[CLAVE_GUIA_COMPLETADA])
    ? actual[CLAVE_GUIA_COMPLETADA].filter((id): id is string => typeof id === "string")
    : [];
  return {
    ...actual,
    [CLAVE_GUIA_COMPLETADA]: completados.includes(tallerId)
      ? completados
      : [...completados, tallerId],
  };
}
