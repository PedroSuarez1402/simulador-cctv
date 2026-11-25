"""
Capa de Dominio - Constructores: Sección de Dimensionamiento NVR, Red y Energía PoE.
Responsabilidad Única (SRP): Renderizar la sección normativa de dimensionamiento de
almacenamiento (NVR), ancho de banda y presupuesto PoE tanto en ReportLab (PDF) como
en python-docx (Word), garantizando retrocompatibilidad si `nvr_sizing` es `None`.
"""
from dataclasses import dataclass, field
from typing import List

from reportlab.lib import colors
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, Spacer, Table, TableStyle

from docx.shared import Pt, RGBColor

from app.domain.builders.report_formatting import safe_paragraph_text


COMPLEXITY_LABELS_ES = {
    "low": "Baja",
    "medium": "Media",
    "high": "Alta",
}


@dataclass
class ReportNvrCameraEntry:
    camera_name: str
    display_name: str
    resolution_label: str
    bitrate_mbps: float
    storage_gb: float
    effective_power_watts: float


@dataclass
class ReportNvrSizingPayload:
    retention_days: int = 30
    codec: str = "H.265"
    fps: int = 15
    hours_per_day: int = 24
    scene_complexity: str = "medium"
    camera_count: int = 0
    total_bitrate_mbps: float = 0.0
    recommended_nvr_bandwidth_mbps: float = 0.0
    total_storage_gb: float = 0.0
    total_storage_tb: float = 0.0
    recommended_drives_label: str = "Sin almacenamiento"
    total_poe_watts: float = 0.0
    recommended_poe_budget_watts: float = 0.0
    recommended_switch_ports: int = 0
    cameras: List[ReportNvrCameraEntry] = field(default_factory=list)


def append_pdf_nvr_sizing_section(
    story: list,
    sizing: ReportNvrSizingPayload,
    section_style,
    body_style,
    header_style,
    cell_style,
    cell_bold_style,
) -> None:
    """Agrega la sección de Dimensionamiento NVR, Red y PoE al story de ReportLab."""
    story.append(Spacer(1, 0.25 * cm))
    story.append(
        Paragraph(
            "4. Dimensionamiento de Grabación (NVR), Red y Energía PoE",
            section_style,
        )
    )

    complexity_es = COMPLEXITY_LABELS_ES.get(sizing.scene_complexity, sizing.scene_complexity)
    params_text = (
        f"<b>Parámetros de cálculo aplicados:</b> Retención: <b>{sizing.retention_days} días</b> | "
        f"Códec: <b>{safe_paragraph_text(sizing.codec)}</b> | "
        f"Tasa de cuadros: <b>{sizing.fps} FPS</b> | "
        f"Grabación diaria: <b>{sizing.hours_per_day} h/día</b> | "
        f"Complejidad de escena: <b>{safe_paragraph_text(complexity_es)}</b> (+10% sobrecarga FS / +20% margen NVR y PoE)."
    )
    story.append(Paragraph(params_text, body_style))
    story.append(Spacer(1, 0.18 * cm))

    kpi_rows = [
        [
            Paragraph("Ancho de Banda Total", header_style),
            Paragraph("Capacidad Entrada NVR (+20%)", header_style),
            Paragraph("Almacenamiento Requerido", header_style),
            Paragraph("Discos Vigilancia Sugeridos", header_style),
            Paragraph("Presupuesto PoE (+20%)", header_style),
        ],
        [
            Paragraph(f"<b>{sizing.total_bitrate_mbps:.2f} Mbps</b>", cell_style),
            Paragraph(f"<b>&gt;= {sizing.recommended_nvr_bandwidth_mbps:.0f} Mbps</b>", cell_style),
            Paragraph(
                f"<b>{sizing.total_storage_tb:.2f} TB</b><br/>"
                f"<font color='#475569'>({sizing.total_storage_gb:.0f} GB)</font>",
                cell_style,
            ),
            Paragraph(f"<b>{safe_paragraph_text(sizing.recommended_drives_label)}</b>", cell_style),
            Paragraph(
                f"<b>{sizing.total_poe_watts:.1f} W</b> (Switch &gt;= {sizing.recommended_poe_budget_watts:.0f} W)<br/>"
                f"<font color='#475569'>Mín. {sizing.recommended_switch_ports} puertos PoE</font>",
                cell_style,
            ),
        ],
    ]
    kpi_table = Table(
        kpi_rows,
        colWidths=[3.1 * cm, 3.5 * cm, 3.3 * cm, 3.3 * cm, 4.3 * cm],
    )
    kpi_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#005BAA")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("BACKGROUND", (0, 1), (-1, 1), colors.HexColor("#f8fafc")),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(kpi_table)

    if sizing.cameras:
        story.append(Spacer(1, 0.2 * cm))
        cam_rows: list = [
            [
                Paragraph("Cámara", header_style),
                Paragraph("Marca / Modelo", header_style),
                Paragraph("Resolución / MP", header_style),
                Paragraph("Bitrate", header_style),
                Paragraph("Almacenamiento", header_style),
                Paragraph("Consumo PoE", header_style),
            ]
        ]
        for c in sizing.cameras:
            cam_rows.append(
                [
                    Paragraph(safe_paragraph_text(c.camera_name), cell_bold_style),
                    Paragraph(safe_paragraph_text(c.display_name), cell_style),
                    Paragraph(safe_paragraph_text(c.resolution_label), cell_style),
                    Paragraph(f"{c.bitrate_mbps:.2f} Mbps", cell_style),
                    Paragraph(f"{c.storage_gb:.1f} GB", cell_style),
                    Paragraph(f"{c.effective_power_watts:.1f} W", cell_style),
                ]
            )
        cam_table = Table(
            cam_rows,
            colWidths=[2.0 * cm, 5.6 * cm, 3.4 * cm, 2.2 * cm, 2.3 * cm, 2.0 * cm],
            repeatRows=1,
        )
        cam_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 4),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(cam_table)


def append_docx_nvr_sizing_section(
    doc,
    sizing: ReportNvrSizingPayload,
    shade_cell_fn,
) -> None:
    """Agrega la sección de Dimensionamiento NVR, Red y PoE al documento Word (.docx)."""
    doc.add_heading("4. Dimensionamiento de Grabación (NVR), Red y Energía PoE", level=1)
    complexity_es = COMPLEXITY_LABELS_ES.get(sizing.scene_complexity, sizing.scene_complexity)
    p = doc.add_paragraph(
        f"Parámetros aplicados: Retención {sizing.retention_days} días | Códec {sizing.codec} | "
        f"{sizing.fps} FPS | {sizing.hours_per_day} h/día | Actividad: {complexity_es} "
        f"(+10% sobrecarga FS / +20% margen NVR y PoE)."
    )
    for run in p.runs:
        run.font.size = Pt(9)

    headers = [
        "Ancho de Banda Total",
        "Entrada NVR (+20%)",
        "Almacenamiento Total",
        "Discos Sugeridos",
        "Presupuesto PoE (+20%)",
    ]
    vals = [
        f"{sizing.total_bitrate_mbps:.2f} Mbps",
        f">= {sizing.recommended_nvr_bandwidth_mbps:.0f} Mbps",
        f"{sizing.total_storage_tb:.2f} TB ({sizing.total_storage_gb:.0f} GB)",
        sizing.recommended_drives_label,
        f"{sizing.total_poe_watts:.1f} W (Switch >= {sizing.recommended_poe_budget_watts:.0f} W, {sizing.recommended_switch_ports} ptos)",
    ]
    tbl = doc.add_table(rows=2, cols=5)
    tbl.style = "Table Grid"
    for c_idx, h_text in enumerate(headers):
        cell = tbl.cell(0, c_idx)
        cell.text = h_text
        shade_cell_fn(cell, "005BAA")
        for run in cell.paragraphs[0].runs:
            run.bold = True
            run.font.size = Pt(8.5)
            run.font.color.rgb = RGBColor(255, 255, 255)
    for c_idx, val in enumerate(vals):
        cell = tbl.cell(1, c_idx)
        cell.text = val
        for run in cell.paragraphs[0].runs:
            run.font.size = Pt(8.5)
