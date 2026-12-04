import { describe, expect, it } from "vitest";
import { validarArchivoEvidencia } from "../lib/evidencias";

describe("validación de evidencia fotográfica", () => {
  it("acepta imágenes JPG, PNG y WebP de hasta 8 MB", () => {
    expect(() => validarArchivoEvidencia({ type: "image/jpeg", size: 1024 })).not.toThrow();
    expect(() => validarArchivoEvidencia({ type: "image/png", size: 1024 })).not.toThrow();
    expect(() => validarArchivoEvidencia({ type: "image/webp", size: 1024 })).not.toThrow();
  });

  it("rechaza formatos no permitidos y archivos demasiado grandes", () => {
    expect(() => validarArchivoEvidencia({ type: "image/gif", size: 1024 })).toThrow(/JPG, PNG o WebP/);
    expect(() => validarArchivoEvidencia({ type: "image/jpeg", size: 9 * 1024 * 1024 })).toThrow(/8 MB/);
    expect(() => validarArchivoEvidencia({ type: "image/jpeg", size: 0 })).toThrow(/8 MB/);
  });
});
