/**
 * Capa de Infraestructura: FloorplanLoader
 * Responsabilidad Única (SRP): Procesar la carga y decodificación de planos arquitectónicos
 * soportando múltiples formatos:
 * - Documentos vectoriales y escaneados PDF (.pdf) -> rasterización mediante microservicio backend
 * - Imágenes rasterizadas (.png, .jpg, .jpeg, .webp, .bmp) -> decodificación nativa de alta fidelidad en navegador
 */
import { CctvApiFacade } from "@/infrastructure/api/CctvApiFacade";

export interface LoadedFloorplanResult {
  dataUrl: string;
  width: number;
  height: number;
  filename: string;
  format: "pdf" | "image";
}

export class FloorplanLoader {
  private static readonly SUPPORTED_EXTENSIONS = /\.(pdf|png|jpe?g|webp|bmp)$/i;

  public static isSupportedFile(file: File): boolean {
    if (this.SUPPORTED_EXTENSIONS.test(file.name)) return true;
    if (file.type === "application/pdf") return true;
    if (file.type.startsWith("image/")) return true;
    return false;
  }

  public static async loadFromFile(file: File): Promise<LoadedFloorplanResult> {
    const isPdf =
      file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

    if (isPdf) {
      return this.loadPdf(file);
    }

    const isImage =
      file.type.startsWith("image/") || /\.(png|jpe?g|webp|bmp)$/i.test(file.name);

    if (isImage) {
      return this.loadImage(file);
    }

    throw new Error(
      `Formato de archivo '${file.name}' no compatible. Por favor sube un documento PDF o una imagen (JPG, JPEG, PNG, WEBP).`
    );
  }

  private static async loadImage(file: File): Promise<LoadedFloorplanResult> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onerror = () => {
        reject(new Error("Error de lectura al cargar el archivo de imagen."));
      };

      reader.onload = () => {
        const dataUrl = reader.result as string;
        const img = new Image();

        img.onerror = () => {
          reject(new Error("La imagen seleccionada no se pudo decodificar correctamente."));
        };

        img.onload = () => {
          const width = img.naturalWidth || img.width || 1200;
          const height = img.naturalHeight || img.height || 750;

          resolve({
            dataUrl,
            width,
            height,
            filename: file.name,
            format: "image",
          });
        };

        img.src = dataUrl;
      };

      reader.readAsDataURL(file);
    });
  }

  private static async loadPdf(file: File): Promise<LoadedFloorplanResult> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onerror = () => {
        reject(new Error("Error de lectura al cargar el archivo PDF."));
      };

      reader.onload = async () => {
        try {
          const b64 = reader.result as string;
          const res = await CctvApiFacade.convertPdfFloorPlan(b64);
          resolve({
            dataUrl: res.dataUrl,
            width: res.width,
            height: res.height,
            filename: file.name,
            format: "pdf",
          });
        } catch (err) {
          reject(err);
        }
      };

      reader.readAsDataURL(file);
    });
  }
}
