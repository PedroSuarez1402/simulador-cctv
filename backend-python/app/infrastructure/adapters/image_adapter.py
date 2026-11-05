"""
Patrón Estructural: Adapter (refactoring.guru/design-patterns/adapter)
Capa de Infraestructura - Adaptadores:
Adapta formatos binarios externos (DataURLs en Base64, documentos PDF vía pypdfium2 e imágenes Pillow)
a flujos de bytes PNG normalizados y tuplas de dimensiones utilizadas por los constructores de informes y la API.
"""
import base64
from io import BytesIO
from typing import Optional, Tuple
from PIL import Image, ImageDraw
import pypdfium2 as pdfium


class ImageDocumentAdapter:
    """Normaliza imágenes DataURL y documentos PDF en buffers PNG limpios."""

    @staticmethod
    def decode_data_url_to_png(
        data_url: Optional[str],
        fallback_label: str = "Sin captura disponible",
        fallback_size: Tuple[int, int] = (800, 450),
    ) -> Tuple[BytesIO, int, int]:
        """Decodifica una cadena data:image/...;base64,... en un BytesIO PNG RGB normalizado y (ancho, alto)."""
        if data_url and data_url.strip():
            raw_b64 = data_url.strip()
            if "," in raw_b64 and raw_b64.startswith("data:"):
                raw_b64 = raw_b64.split(",", 1)[1]
            try:
                decoded = base64.b64decode(raw_b64)
                with Image.open(BytesIO(decoded)) as img:
                    if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
                        bg = Image.new("RGB", img.size, (15, 23, 42))
                        rgba = img.convert("RGBA")
                        bg.paste(rgba, mask=rgba.split()[3])
                        out_img = bg
                    else:
                        out_img = img.convert("RGB")
                    buf = BytesIO()
                    out_img.save(buf, format="PNG", optimize=True)
                    buf.seek(0)
                    return buf, out_img.width, out_img.height
            except Exception:
                pass

        # Banner de respaldo limpio en caso de que no haya imagen capturada
        w, h = fallback_size
        placeholder = Image.new("RGB", (w, h), (15, 23, 42))
        draw = ImageDraw.Draw(placeholder)
        draw.rectangle([16, 16, w - 16, h - 16], outline=(56, 189, 248), width=2)
        draw.text((36, h // 2 - 10), fallback_label, fill=(226, 232, 240))
        buf = BytesIO()
        placeholder.save(buf, format="PNG")
        buf.seek(0)
        return buf, w, h

    @staticmethod
    def pdf_bytes_to_png_data_url(
        pdf_bytes: bytes, page_index: int = 0, scale: float = 2.0
    ) -> Tuple[str, int, int, int]:
        """
        Renderiza una página de un archivo PDF a PNG DataURL utilizando pypdfium2.
        Retorna (data_url, width_px, height_px, page_count).
        """
        doc = pdfium.PdfDocument(pdf_bytes)
        try:
            page_count = len(doc)
            if page_count == 0:
                raise ValueError("El archivo PDF no contiene páginas.")
            idx = max(0, min(page_count - 1, page_index))
            page = doc[idx]
            bitmap = page.render(scale=max(0.5, min(4.0, scale)))
            pil_image = bitmap.to_pil().convert("RGB")
            buf = BytesIO()
            pil_image.save(buf, format="PNG", optimize=True)
            b64 = base64.b64encode(buf.getvalue()).decode("ascii")
            return f"data:image/png;base64,{b64}", pil_image.width, pil_image.height, page_count
        finally:
            doc.close()

