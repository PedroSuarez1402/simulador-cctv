"""
Patrones Creacionales: Builder y Factory Method
  - Builder (refactoring.guru/design-patterns/builder): Construye paso a paso informes de ingeniería
    de CCTV complejos y multisección (Portada/Encabezado -> Métricas Ejecutivas -> Leyenda DORI ->
    Plano General 2D -> Tabla de Inventario de Cámaras -> Fichas de Punto de Vista 3D por Cámara)
    a través de representaciones heterogéneas (PDF y Word).
  - Factory Method (refactoring.guru/design-patterns/factory-method): Instancia el constructor concreto
    correspondiente al formato de exportación solicitado ('pdf' o 'docx').
"""
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime
from io import BytesIO
from typing import List, Optional, Tuple

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import (
    Image as RLImage,
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

from app.domain.builders.lpr_report_section import (
    ReportLprCameraEntry,
    ReportLprVehicleEntry,
    append_docx_lpr_validation_section,
    append_pdf_lpr_validation_section,
)
from app.domain.builders.nvr_report_section import (
    ReportNvrCameraEntry,
    ReportNvrSizingPayload as NvrSizingReportEntry,
    append_docx_nvr_sizing_section,
    append_pdf_nvr_sizing_section,
)
from app.domain.builders.report_formatting import (
    clamp_physical_vfov_deg,
    format_camera_display_name,
    format_focal_length_mm,
    safe_paragraph_text,
    should_show_project_notes,
)
from app.infrastructure.adapters.image_adapter import ImageDocumentAdapter


@dataclass
class ReportCameraEntry:
    id: str
    name: str
    brand: str
    model: str
    x_m: float
    y_m: float
    mount_height_m: float
    tilt_deg: float
    pan_deg: float
    focal_length_mm: float
    sensor_width_mm: float
    sensor_height_mm: float
    megapixels: float
    hfov_deg: float
    vfov_deg: float
    dead_zone_m: float
    identification_m: float
    recognition_m: float
    observation_m: float
    detection_m: float
    occluded_pct: float
    pov_snapshot_data_url: Optional[str] = None


@dataclass
class ProjectReportPayload:
    project_name: str
    author: str = "Ingeniería CCTV"
    organization: str = "Simulador CCTV"
    notes: str = ""
    scale_px_per_meter: float = 20.0
    total_walls: int = 0
    total_obstacles: int = 0
    plan_2d_data_url: Optional[str] = None
    cameras: List[ReportCameraEntry] = field(default_factory=list)
    nvr_sizing: Optional[NvrSizingReportEntry] = None
    lpr_validations: List[ReportLprCameraEntry] = field(default_factory=list)
    generated_at: str = field(
        default_factory=lambda: datetime.now().strftime("%Y-%m-%d %H:%M")
    )


class AbstractReportBuilder(ABC):
    """Builder interface for step-by-step construction of engineering reports."""

    @abstractmethod
    def reset(self) -> None:
        raise NotImplementedError

    @abstractmethod
    def build_header_and_summary(self, payload: ProjectReportPayload) -> None:
        raise NotImplementedError

    @abstractmethod
    def build_dori_reference_legend(self) -> None:
        raise NotImplementedError

    @abstractmethod
    def build_general_2d_plan(self, payload: ProjectReportPayload) -> None:
        raise NotImplementedError

    @abstractmethod
    def build_camera_inventory_table(self, payload: ProjectReportPayload) -> None:
        raise NotImplementedError

    @abstractmethod
    def build_nvr_sizing_section(self, payload: ProjectReportPayload) -> None:
        raise NotImplementedError

    @abstractmethod
    def build_lpr_validation_section(self, payload: ProjectReportPayload) -> None:
        raise NotImplementedError

    @abstractmethod
    def build_camera_3d_pov_sheets(self, payload: ProjectReportPayload) -> None:
        raise NotImplementedError

    @abstractmethod
    def get_result(self) -> Tuple[bytes, str, str]:
        """Returns (file_bytes, mime_type, file_extension)."""
        raise NotImplementedError


class PdfReportBuilder(AbstractReportBuilder):
    """Concrete Builder generating vector/high-DPI PDF reports via ReportLab Platypus."""

    def __init__(self) -> None:
        self._buffer = BytesIO()
        self._story: list = []
        self._styles = getSampleStyleSheet()
        self._init_custom_styles()

    def _init_custom_styles(self) -> None:
        self._title_style = ParagraphStyle(
            "CCTVTitle",
            parent=self._styles["Heading1"],
            fontName="Helvetica-Bold",
            fontSize=20,
            leading=24,
            textColor=colors.HexColor("#0f172a"),
            spaceAfter=4,
        )
        self._subtitle_style = ParagraphStyle(
            "CCTVSubtitle",
            parent=self._styles["Normal"],
            fontName="Helvetica",
            fontSize=10,
            leading=14,
            textColor=colors.HexColor("#475569"),
            spaceAfter=12,
        )
        self._section_style = ParagraphStyle(
            "CCTVSection",
            parent=self._styles["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=13,
            leading=17,
            textColor=colors.HexColor("#0284c7"),
            spaceBefore=12,
            spaceAfter=6,
        )
        self._body_style = ParagraphStyle(
            "CCTVBody",
            parent=self._styles["Normal"],
            fontName="Helvetica",
            fontSize=9,
            leading=12.5,
            textColor=colors.HexColor("#1e293b"),
        )
        self._table_header_style = ParagraphStyle(
            "CCTVTableHeader",
            parent=self._styles["Normal"],
            fontName="Helvetica-Bold",
            fontSize=7.8,
            leading=9.6,
            textColor=colors.white,
        )
        self._table_cell_style = ParagraphStyle(
            "CCTVTableCell",
            parent=self._styles["Normal"],
            fontName="Helvetica",
            fontSize=7.6,
            leading=9.6,
            textColor=colors.HexColor("#0f172a"),
            wordWrap="CJK",
        )
        self._table_cell_bold_style = ParagraphStyle(
            "CCTVTableCellBold",
            parent=self._table_cell_style,
            fontName="Helvetica-Bold",
        )

    def reset(self) -> None:
        self._buffer = BytesIO()
        self._story = []

    def build_header_and_summary(self, payload: ProjectReportPayload) -> None:
        self._story.append(
            Paragraph(f"Informe Técnico de Diseño — {payload.project_name}", self._title_style)
        )
        self._story.append(
            Paragraph(
                f"Generado por <b>{payload.organization}</b> | Responsable: {payload.author} | Fecha: {payload.generated_at}",
                self._subtitle_style,
            )
        )

        summary_data = [
            [" Cámaras proyectadas", str(len(payload.cameras)), " Muros / Cerramientos", str(payload.total_walls)],
            [
                " Objetos 3D (.glb)",
                str(payload.total_obstacles),
                " Escala calibrada",
                f"{payload.scale_px_per_meter:.2f} px/m",
            ],
        ]
        summary_table = Table(summary_data, colWidths=[4.2 * cm, 4.3 * cm, 4.5 * cm, 4.5 * cm])
        summary_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f1f5f9")),
                    ("BACKGROUND", (2, 0), (2, -1), colors.HexColor("#f1f5f9")),
                    ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#0f172a")),
                    ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                    ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 9),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                    ("PADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        self._story.append(summary_table)
        if should_show_project_notes(payload.notes):
            self._story.append(Spacer(1, 0.25 * cm))
            self._story.append(
                Paragraph(
                    f"<b>Notas del proyecto:</b> {safe_paragraph_text(payload.notes.strip())}",
                    self._body_style,
                )
            )

    def build_dori_reference_legend(self) -> None:
        self._story.append(
            Paragraph("1. Criterios Normativos DORI (IEC / EN 62676-4)", self._section_style)
        )
        dori_rows = [
            ["Zona DORI", "Densidad Mínima", "Propósito Operativo en Videovigilancia"],
            ["Identificación (Rojo)", "250 PPM", "Reconocimiento inequívoco de identidad facial más allá de duda razonable."],
            ["Reconocimiento (Ámbar)", "125 PPM", "Determinación con alta certeza de si un individuo es alguien conocido."],
            ["Observación (Verde)", "62 PPM", "Detalle de vestimenta, porte de objetos y actividad característica."],
            ["Detección (Azul)", "25 PPM", "Detección confiable de presencia humana o vehicular en la escena."],
        ]
        t = Table(dori_rows, colWidths=[4.3 * cm, 3.0 * cm, 10.2 * cm])
        t.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                    ("BACKGROUND", (0, 1), (0, 1), colors.HexColor("#fee2e2")),
                    ("BACKGROUND", (0, 2), (0, 2), colors.HexColor("#fef3c7")),
                    ("BACKGROUND", (0, 3), (0, 3), colors.HexColor("#d1fae5")),
                    ("BACKGROUND", (0, 4), (0, 4), colors.HexColor("#dbeafe")),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                    ("PADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        self._story.append(t)

    def build_general_2d_plan(self, payload: ProjectReportPayload) -> None:
        self._story.append(
            Paragraph("2. Plano General 2D, Cobertura DORI y Puntos Ciegos", self._section_style)
        )
        buf, w, h = ImageDocumentAdapter.decode_data_url_to_png(
            payload.plan_2d_data_url,
            fallback_label="Plano General 2D no adjunto en la solicitud",
            fallback_size=(1200, 720),
        )
        max_w = 17.5 * cm
        max_h = 10.5 * cm
        ratio = min(max_w / max(1, w), max_h / max(1, h))
        rl_img = RLImage(buf, width=w * ratio, height=h * ratio)
        self._story.append(rl_img)
        self._story.append(Spacer(1, 0.3 * cm))

    def build_camera_inventory_table(self, payload: ProjectReportPayload) -> None:
        self._story.append(
            Paragraph("3. Inventario Técnico y Cálculo Óptico de Cámaras", self._section_style)
        )
        headers = [
            Paragraph("Cámara", self._table_header_style),
            Paragraph("Modelo / Sensor", self._table_header_style),
            Paragraph("Óptica / MP", self._table_header_style),
            Paragraph("Altura / Tilt", self._table_header_style),
            Paragraph("HFOV / Ciego", self._table_header_style),
            Paragraph("DORI (m)<br/>I / R / O / D", self._table_header_style),
        ]
        rows: list = [headers]
        for c in payload.cameras:
            display_name = safe_paragraph_text(format_camera_display_name(c.brand, c.model))
            focal_str = format_focal_length_mm(c.focal_length_mm)
            rows.append(
                [
                    Paragraph(safe_paragraph_text(c.name), self._table_cell_bold_style),
                    Paragraph(
                        f"<b>{display_name}</b><br/>"
                        f"<font color='#475569'>({c.sensor_width_mm:.2f}×{c.sensor_height_mm:.2f} mm)</font>",
                        self._table_cell_style,
                    ),
                    Paragraph(f"{focal_str}<br/>{c.megapixels:g} MP", self._table_cell_style),
                    Paragraph(
                        f"H: {c.mount_height_m:.1f} m<br/>Tilt: {c.tilt_deg:.0f}°",
                        self._table_cell_style,
                    ),
                    Paragraph(
                        f"{c.hfov_deg:.1f}°<br/>Ciego: {c.dead_zone_m:.2f} m",
                        self._table_cell_style,
                    ),
                    Paragraph(
                        f"{c.identification_m:.1f} / {c.recognition_m:.1f} /<br/>"
                        f"{c.observation_m:.1f} / {c.detection_m:.1f}",
                        self._table_cell_style,
                    ),
                ]
            )
        if len(rows) == 1:
            rows.append(
                [Paragraph("Sin cámaras", self._table_cell_style)]
                + [Paragraph("-", self._table_cell_style) for _ in range(5)]
            )

        inv_table = Table(
            rows,
            colWidths=[1.9 * cm, 5.4 * cm, 2.2 * cm, 2.1 * cm, 2.4 * cm, 3.5 * cm],
            repeatRows=1,
        )
        inv_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 4),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        self._story.append(inv_table)

    def build_nvr_sizing_section(self, payload: ProjectReportPayload) -> None:
        if payload.nvr_sizing is None:
            return
        append_pdf_nvr_sizing_section(
            story=self._story,
            sizing=payload.nvr_sizing,
            section_style=self._section_style,
            body_style=self._body_style,
            header_style=self._table_header_style,
            cell_style=self._table_cell_style,
            cell_bold_style=self._table_cell_bold_style,
        )

    def build_lpr_validation_section(self, payload: ProjectReportPayload) -> None:
        if not payload.lpr_validations:
            return
        section_num = "5" if payload.nvr_sizing is not None else "4"
        append_pdf_lpr_validation_section(
            story=self._story,
            lpr_validations=payload.lpr_validations,
            section_num=section_num,
            section_style=self._section_style,
            body_style=self._body_style,
            header_style=self._table_header_style,
            cell_style=self._table_cell_style,
            cell_bold_style=self._table_cell_bold_style,
        )

    def build_camera_3d_pov_sheets(self, payload: ProjectReportPayload) -> None:
        if not payload.cameras:
            return
        self._story.append(PageBreak())
        section_num = str(
            4 + (1 if payload.nvr_sizing is not None else 0) + (1 if payload.lpr_validations else 0)
        )
        self._story.append(
            Paragraph(
                f"{section_num}. Simulación 3D de Perspectiva Exacta por Cámara (POV)",
                self._section_style,
            )
        )
        for idx, c in enumerate(payload.cameras, start=1):
            buf, w, h = ImageDocumentAdapter.decode_data_url_to_png(
                c.pov_snapshot_data_url,
                fallback_label=f"Vista 3D POV — {c.name}",
                fallback_size=(960, 540),
            )
            max_w = 16.5 * cm
            max_h = 8.2 * cm
            ratio = min(max_w / max(1, w), max_h / max(1, h))
            pov_img = RLImage(buf, width=w * ratio, height=h * ratio)

            focal_str = format_focal_length_mm(c.focal_length_mm)
            vfov_clamped = clamp_physical_vfov_deg(c.vfov_deg)
            meta_text = (
                f"<b>{idx}. {safe_paragraph_text(c.name)}</b> | "
                f"Posición: ({c.x_m:.2f} m, {c.y_m:.2f} m) | Altura: {c.mount_height_m:.2f} m | "
                f"Pan / Tilt: {c.pan_deg:.0f}° / {c.tilt_deg:.0f}° | "
                f"Lente / Resolución: {focal_str} · {c.megapixels:g} MP | "
                f"HFOV / VFOV: {c.hfov_deg:.1f}° / {vfov_clamped:.1f}° | "
                f"Punto Ciego: {c.dead_zone_m:.2f} m | Sombra por Obstáculos: {c.occluded_pct:.1f}% | "
                f"DORI (I/R/O/D): {c.identification_m:.1f} / {c.recognition_m:.1f} / "
                f"{c.observation_m:.1f} / {c.detection_m:.1f} m"
            )
            card = KeepTogether(
                [
                    Paragraph(meta_text, self._body_style),
                    Spacer(1, 0.18 * cm),
                    pov_img,
                    Spacer(1, 0.45 * cm),
                ]
            )
            self._story.append(card)

    def get_result(self) -> Tuple[bytes, str, str]:
        doc = SimpleDocTemplate(
            self._buffer,
            pagesize=A4,
            leftMargin=1.75 * cm,
            rightMargin=1.75 * cm,
            topMargin=1.6 * cm,
            bottomMargin=1.6 * cm,
            title="Informe Técnico Simulador CCTV",
        )
        doc.build(self._story)
        return self._buffer.getvalue(), "application/pdf", "pdf"


class DocxReportBuilder(AbstractReportBuilder):
    """Concrete Builder generating editable Microsoft Word (.docx) reports via python-docx."""

    def __init__(self) -> None:
        self._doc = Document()
        self._configure_margins()

    def _configure_margins(self) -> None:
        for section in self._doc.sections:
            section.top_margin = Cm(1.8)
            section.bottom_margin = Cm(1.8)
            section.left_margin = Cm(1.8)
            section.right_margin = Cm(1.8)

    @staticmethod
    def _shade_cell(cell, hex_color: str) -> None:
        tc_pr = cell._tc.get_or_add_tcPr()
        shd = OxmlElement("w:shd")
        shd.set(qn("w:fill"), hex_color.lstrip("#"))
        tc_pr.append(shd)

    def reset(self) -> None:
        self._doc = Document()
        self._configure_margins()

    def build_header_and_summary(self, payload: ProjectReportPayload) -> None:
        heading = self._doc.add_heading(f"Informe Técnico de Diseño — {payload.project_name}", level=0)
        heading.alignment = WD_ALIGN_PARAGRAPH.LEFT
        sub = self._doc.add_paragraph(
            f"Organización: {payload.organization} | Responsable: {payload.author} | Fecha: {payload.generated_at}"
        )
        sub.runs[0].font.size = Pt(10)
        sub.runs[0].font.color.rgb = RGBColor(71, 85, 105)

        tbl = self._doc.add_table(rows=2, cols=4)
        tbl.style = "Table Grid"
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        summary_cells = [
            ("Cámaras proyectadas", str(len(payload.cameras)), "Muros / Cerramientos", str(payload.total_walls)),
            ("Objetos 3D (.glb)", str(payload.total_obstacles), "Escala calibrada", f"{payload.scale_px_per_meter:.2f} px/m"),
        ]
        for r_idx, row_vals in enumerate(summary_cells):
            for c_idx, val in enumerate(row_vals):
                cell = tbl.cell(r_idx, c_idx)
                cell.text = val
                if c_idx in (0, 2):
                    self._shade_cell(cell, "F1F5F9")
                    for run in cell.paragraphs[0].runs:
                        run.bold = True

        if should_show_project_notes(payload.notes):
            p = self._doc.add_paragraph()
            r1 = p.add_run("Notas del proyecto: ")
            r1.bold = True
            p.add_run(payload.notes.strip())

    def build_dori_reference_legend(self) -> None:
        self._doc.add_heading("1. Criterios Normativos DORI (IEC / EN 62676-4)", level=1)
        rows = [
            ("Zona DORI", "Densidad", "Criterio Operativo"),
            ("Identificación", "250 PPM", "Identificación inequívoca del rostro del sujeto."),
            ("Reconocimiento", "125 PPM", "Confirmación de si una persona coincide con un sujeto conocido."),
            ("Observación", "62 PPM", "Observación de detalles característicos de vestimenta y actividad."),
            ("Detección", "25 PPM", "Detección confiable de presencia de personas o vehículos."),
        ]
        tbl = self._doc.add_table(rows=len(rows), cols=3)
        tbl.style = "Table Grid"
        row_colors = ["0F172A", "FEE2E2", "FEF3C7", "D1FAE5", "DBEAFE"]
        for r_idx, r_data in enumerate(rows):
            for c_idx, text in enumerate(r_data):
                cell = tbl.cell(r_idx, c_idx)
                cell.text = text
                for run in cell.paragraphs[0].runs:
                    run.font.size = Pt(9)
                    if r_idx == 0:
                        run.bold = True
                        run.font.color.rgb = RGBColor(255, 255, 255)
                if r_idx == 0 or c_idx == 0:
                    self._shade_cell(cell, row_colors[r_idx])

    def build_general_2d_plan(self, payload: ProjectReportPayload) -> None:
        self._doc.add_heading("2. Plano General 2D, Cobertura DORI y Puntos Ciegos", level=1)
        buf, _, _ = ImageDocumentAdapter.decode_data_url_to_png(
            payload.plan_2d_data_url,
            fallback_label="Plano General 2D no adjunto",
            fallback_size=(1200, 720),
        )
        p = self._doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.add_run().add_picture(buf, width=Cm(16.8))

    def build_camera_inventory_table(self, payload: ProjectReportPayload) -> None:
        self._doc.add_heading("3. Inventario Técnico y Cálculo Óptico de Cámaras", level=1)
        headers = [
            "Cámara",
            "Marca / Modelo",
            "Sensor / Lente / MP",
            "Altura / Tilt / Pan",
            "HFOV / Ciego",
            "DORI I/R/O/D (m)",
        ]
        tbl = self._doc.add_table(rows=1 + max(1, len(payload.cameras)), cols=6)
        tbl.style = "Table Grid"
        for c_idx, h_text in enumerate(headers):
            cell = tbl.cell(0, c_idx)
            cell.text = h_text
            self._shade_cell(cell, "0F172A")
            for run in cell.paragraphs[0].runs:
                run.bold = True
                run.font.size = Pt(8.5)
                run.font.color.rgb = RGBColor(255, 255, 255)

        if not payload.cameras:
            tbl.cell(1, 0).text = "Sin cámaras registradas"
            return

        for idx, c in enumerate(payload.cameras, start=1):
            display_name = format_camera_display_name(c.brand, c.model)
            focal_str = format_focal_length_mm(c.focal_length_mm)
            vals = [
                c.name,
                display_name,
                f"{c.sensor_width_mm:.2f}×{c.sensor_height_mm:.2f} mm | {focal_str} | {c.megapixels:g} MP",
                f"{c.mount_height_m:.1f} m | {c.tilt_deg:.0f}° | {c.pan_deg:.0f}°",
                f"{c.hfov_deg:.1f}° | {c.dead_zone_m:.2f} m",
                f"{c.identification_m:.1f} / {c.recognition_m:.1f} / {c.observation_m:.1f} / {c.detection_m:.1f}",
            ]
            for c_idx, val in enumerate(vals):
                cell = tbl.cell(idx, c_idx)
                cell.text = val
                for run in cell.paragraphs[0].runs:
                    run.font.size = Pt(8.5)

    def build_nvr_sizing_section(self, payload: ProjectReportPayload) -> None:
        if payload.nvr_sizing is None:
            return
        append_docx_nvr_sizing_section(
            doc=self._doc,
            sizing=payload.nvr_sizing,
            shade_cell_fn=self._shade_cell,
        )

    def build_lpr_validation_section(self, payload: ProjectReportPayload) -> None:
        if not payload.lpr_validations:
            return
        section_num = "5" if payload.nvr_sizing is not None else "4"
        append_docx_lpr_validation_section(
            doc=self._doc,
            lpr_validations=payload.lpr_validations,
            section_num=section_num,
            shade_cell_fn=self._shade_cell,
        )

    def build_camera_3d_pov_sheets(self, payload: ProjectReportPayload) -> None:
        if not payload.cameras:
            return
        self._doc.add_page_break()
        section_num = str(
            4 + (1 if payload.nvr_sizing is not None else 0) + (1 if payload.lpr_validations else 0)
        )
        self._doc.add_heading(
            f"{section_num}. Simulación 3D de Perspectiva Exacta por Cámara (POV)",
            level=1,
        )
        for idx, c in enumerate(payload.cameras, start=1):
            focal_str = format_focal_length_mm(c.focal_length_mm)
            vfov_clamped = clamp_physical_vfov_deg(c.vfov_deg)
            self._doc.add_heading(f"4.{idx} {c.name}", level=2)
            spec_p = self._doc.add_paragraph(
                f"Posición: ({c.x_m:.2f} m, {c.y_m:.2f} m) | Altura: {c.mount_height_m:.2f} m | "
                f"Pan / Tilt: {c.pan_deg:.0f}° / {c.tilt_deg:.0f}° | "
                f"Lente / Resolución: {focal_str} · {c.megapixels:g} MP | "
                f"HFOV / VFOV: {c.hfov_deg:.1f}° / {vfov_clamped:.1f}° | "
                f"Punto Ciego: {c.dead_zone_m:.2f} m | Sombra por Obstáculos: {c.occluded_pct:.1f}% | "
                f"DORI (I/R/O/D): {c.identification_m:.1f} / {c.recognition_m:.1f} / "
                f"{c.observation_m:.1f} / {c.detection_m:.1f} m"
            )
            for run in spec_p.runs:
                run.font.size = Pt(9)

            buf, _, _ = ImageDocumentAdapter.decode_data_url_to_png(
                c.pov_snapshot_data_url,
                fallback_label=f"Vista 3D POV — {c.name}",
                fallback_size=(960, 540),
            )
            img_p = self._doc.add_paragraph()
            img_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            img_p.add_run().add_picture(buf, width=Cm(16.0))

    def get_result(self) -> Tuple[bytes, str, str]:
        out = BytesIO()
        self._doc.save(out)
        return (
            out.getvalue(),
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "docx",
        )


class ReportBuilderFactory:
    """Factory Method creating the concrete report builder for the requested format."""

    @staticmethod
    def create(report_format: str) -> AbstractReportBuilder:
        fmt = report_format.strip().lower()
        if fmt == "pdf":
            return PdfReportBuilder()
        if fmt in ("docx", "word"):
            return DocxReportBuilder()
        raise ValueError(f"Formato de reporte no soportado: '{report_format}'. Use 'pdf' o 'docx'.")


class ReportDirector:
    """Director orchestrating the canonical build sequence across any AbstractReportBuilder."""

    def __init__(self, builder: AbstractReportBuilder) -> None:
        self._builder = builder

    def construct_full_engineering_report(
        self, payload: ProjectReportPayload
    ) -> Tuple[bytes, str, str]:
        self._builder.reset()
        self._builder.build_header_and_summary(payload)
        self._builder.build_dori_reference_legend()
        self._builder.build_general_2d_plan(payload)
        self._builder.build_camera_inventory_table(payload)
        self._builder.build_nvr_sizing_section(payload)
        self._builder.build_lpr_validation_section(payload)
        self._builder.build_camera_3d_pov_sheets(payload)
        return self._builder.get_result()
