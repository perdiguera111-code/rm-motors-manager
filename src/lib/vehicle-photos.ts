import { supabase } from "@/integrations/supabase/client";

export async function obtenerUrlsFotosVehiculos(paths: Array<string | null | undefined>): Promise<Record<string, string>> {
  const unicos = [...new Set(paths.filter((path): path is string => Boolean(path)))];
  const pares = await Promise.all(unicos.map(async (path) => {
    const { data, error } = await supabase.storage.from("vehicle-photos").createSignedUrl(path, 3600);
    if (error || !data?.signedUrl) return [path, ""] as const;
    return [path, data.signedUrl] as const;
  }));
  return Object.fromEntries(pares);
}
