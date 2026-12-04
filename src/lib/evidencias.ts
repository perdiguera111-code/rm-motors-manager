const TIPOS_IMAGEN = new Set(["image/jpeg", "image/png", "image/webp"]);
const TAMANO_MAXIMO = 8 * 1024 * 1024;

export function validarArchivoEvidencia(archivo: Pick<File, "type" | "size">): void {
  if (!TIPOS_IMAGEN.has(archivo.type)) throw new Error("Usá una imagen JPG, PNG o WebP");
  if (archivo.size <= 0 || archivo.size > TAMANO_MAXIMO) throw new Error("La imagen debe pesar hasta 8 MB");
}

/**
 * Genera una copia rasterizada para compartir con el cliente. Al decodificar y
 * volver a codificar la imagen se eliminan EXIF/GPS; el original se conserva
 * por separado en el bucket privado de evidencia.
 */
export async function crearCopiaPublicableSinExif(archivo: File): Promise<File> {
  validarArchivoEvidencia(archivo);
  if (typeof createImageBitmap !== "function") {
    throw new Error("Este navegador no permite preparar una copia segura de la imagen");
  }
  const bitmap = await createImageBitmap(archivo);
  try {
    const escala = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * escala));
    canvas.height = Math.max(1, Math.round(bitmap.height * escala));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No se pudo procesar la imagen");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => result ? resolve(result) : reject(new Error("No se pudo generar la copia de la imagen")), "image/webp", 0.86);
    });
    const nombre = archivo.name.replace(/\.[^.]+$/, "") || "evidencia";
    return new File([blob], `${nombre}-cliente.webp`, { type: "image/webp", lastModified: Date.now() });
  } finally {
    bitmap.close();
  }
}
