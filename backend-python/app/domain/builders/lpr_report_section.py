"""
Capa de Dominio - Constructores: Sección de Validación LPR / ANPR (Lectura de Placas).
Responsabilidad Única (SRP): Renderizar la tabla técnica de validación LPR/ANPR
(4 pilares: geometría, píxeles/carácter, velocidad/shutter y hardware datasheet)
tanto en ReportLab (PDF) como en python-docx (Word).
"""
from dataclasses import dataclass, field
from typing import List, Optional

from reportlab.lib import colors
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, Spacer, Table, TableStyle

from docx.shared import Pt, RGBColor

from app.domain.builders.report_formatting import safe_paragraph_text


VERDICT_LABELS = {
    "APTO": ("Apto", "#047857"),
    "MARGINAL": ("Marginal", "#b45309"),
    "NO_APTO": ("No Apto", "#be123c"),
}

HW_STATUS_LABELS = {
    "optimal": ("Hardware Óptimo", "#047857"),
    "warning": ("Obs. Datasheet", "#b45309"),
    "incompatible": ("HW Incompatible", "#be123c"),
}


@dataclass
class ReportLprVehicleEntry:
    vehicle_id: str
    vehicle_label: str
    distance_m: float
    plate_width_px: int
    vertical_angle_deg: float
    horizontal_angle_deg: float
    plate_side: str = "front"
    verdict: str = "NO_APTO"
    reasons: List[str] = field(default_factory=list)
    short_reason: str = ""
    char_height_px: int = 0


@dataclass
class ReportLprCameraEntry:
    camera_id: str
    camera_name: str
    standard_label: str
    plate_dimensions_label: str
    plate_height_m: float
    resolution_width_px: int
    hfov_deg: float
    min_dist_m: float
    max_dist_m: float
    has_valid_window: bool
    warning_message: Optional[str] = None
    speed_scenario_label: str = ""
    design_speed_kmh: float = 0.0
    lighting_label: str = ""
    captured_frames: int = 0
    transit_time_sec: float = 0.0
    effective_fps: int = 0
    required_shutter_label: str = ""
    blur_displacement_mm: float = 0.0
    hardware_status: str = "optimal"
    hardware_warnings: List[str] = field(default_factory=list)
    vehicles: List[ReportLprVehicleEntry] = field(default_factory=list)


def _format_verdict_html(verdict: str) -> str:
    label, hex_color = VERDICT_LABELS.get(verdict, ("No Apto", "#be123c"))
    return f"<b><font color='{hex_color}'>{label}</font></b>"


def _format_verdict_plain(verdict: str) -> str:
    label, _ = VERDICT_LABELS.get(verdict, ("No Apto", "#be123c"))
    return label


def _build_camera_pdf_cells(cam: ReportLprCameraEntry) -> tuple[str, str]:
    hw_label, hw_hex = HW_STATUS_LABELS.get(cam.hardware_status, ("Hardware Óptimo", "#047857"))
    speed_line = (
        f"<br/><font color='#475569'>{safe_paragraph_text(cam.speed_scenario_label or f'{cam.design_speed_kmh:.0f} km/h')}"
        f" · {safe_paragraph_text(cam.lighting_label or 'Día y Noche')}</font>"
        if (cam.speed_scenario_label or cam.design_speed_kmh > 0)
        else ""
    )
    std_text = (
        f"{safe_paragraph_text(cam.standard_label)}<br/>"
        f"<font color='#475569'>H placa: {cam.plate_height_m:.2f} m · {cam.resolution_width_px} px</font>"
        f"{speed_line}<br/><font color='{hw_hex}'><b>{hw_label}</b></font>"
    )
    if cam.hardware_warnings:
        std_text += f"<br/><font color='#64748b'>{safe_paragraph_text(cam.hardware_warnings[0])}</font>"

    win_base = f"{cam.min_dist_m:.1f}–{cam.max_dist_m:.1f} m" if cam.has_valid_window else "Sin ventana"
    motion_line = (
        f"<br/><font color='#475569'>{cam.captured_frames} cu. @ {cam.effective_fps} FPS<br/>"
        f"{safe_paragraph_text(cam.required_shutter_label)} ({cam.blur_displacement_mm:.1f} mm)</font>"
        if cam.effective_fps > 0
        else ""
    )
    return std_text, f"{win_base}{motion_line}"


def append_pdf_lpr_validation_section(
    story: list,
    lpr_validations: List[ReportLprCameraEntry],
    section_num: str,
    section_style,
    body_style,
    header_style,
    cell_style,
    cell_bold_style,
) -> None:
    """Agrega la sección de Validación LPR / ANPR al story de ReportLab."""
    if not lpr_validations:
        return

    story.append(Spacer(1, 0.25 * cm))
    story.append(Paragraph(f"{section_num}. Validación de Lectura de Placas (LPR / ANPR)", section_style))
    story.append(
        Paragraph(
            "<b>4 Pilares ANPR:</b> (1) Incidencia V/H <b>&lt;= 30°</b>, (2) <b>&gt;= 130 px</b> ancho y "
            "<b>&gt;= 18 px</b> altura carácter, (3) Tránsito <b>&gt;= 3 cuadros</b> sin motion blur (&lt;= 20 mm), "
            "y (4) Compatibilidad hardware/datasheet (lente, sensor, HLC, WDR, Smart IR).",
            body_style,
        )
    )
    story.append(Spacer(1, 0.18 * cm))

    rows: list = [
        [
            Paragraph("Cámara", header_style),
            Paragraph("Estándar / Velocidad / HW", header_style),
            Paragraph("Ventana / Shutter", header_style),
            Paragraph("Vehículo Evaluado", header_style),
            Paragraph("Px / Car. / V-H", header_style),
            Paragraph("Dictamen", header_style),
        ]
    ]

    for cam in lpr_validations:
        std_text, window_text = _build_camera_pdf_cells(cam)
        if not cam.vehicles:
            diag = safe_paragraph_text(cam.warning_message) if cam.warning_message else "Sin vehículos dentro del cono"
            verdict_html = _format_verdict_html("NO_APTO") if not cam.has_valid_window else "<font color='#475569'>En espera</font>"
            rows.append([
                Paragraph(safe_paragraph_text(cam.camera_name), cell_bold_style),
                Paragraph(std_text, cell_style),
                Paragraph(window_text, cell_style),
                Paragraph("Sin vehículos en escena", cell_style),
                Paragraph(diag, cell_style),
                Paragraph(verdict_html, cell_style),
            ])
            continue

        for veh in cam.vehicles:
            side_es = "Frontal" if veh.plate_side == "front" else "Trasera"
            char_info = f" · {veh.char_height_px} px car." if veh.char_height_px > 0 else ""
            metrics_text = (
                f"<b>{veh.plate_width_px} px</b>{char_info} ({side_es})<br/>"
                f"V: {veh.vertical_angle_deg:.1f}° · H: {veh.horizontal_angle_deg:.1f}°"
            )
            diag_extra = (
                f"<br/><font color='#64748b'>{safe_paragraph_text(veh.short_reason)}</font>"
                if veh.verdict != "APTO" and veh.short_reason
                else ""
            )
            rows.append([
                Paragraph(safe_paragraph_text(cam.camera_name), cell_bold_style),
                Paragraph(std_text, cell_style),
                Paragraph(window_text, cell_style),
                Paragraph(f"{safe_paragraph_text(veh.vehicle_label)}<br/><font color='#475569'>{veh.distance_m:.2f} m</font>", cell_style),
                Paragraph(metrics_text, cell_style),
                Paragraph(f"{_format_verdict_html(veh.verdict)}{diag_extra}", cell_style),
            ])

    lpr_table = Table(rows, colWidths=[1.9 * cm, 4.3 * cm, 2.5 * cm, 3.0 * cm, 2.9 * cm, 2.9 * cm], repeatRows=1)
    lpr_table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0e7490")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("LEFTPADDING", (0, 0), (-1, -1), 4),
            ("RIGHTPADDING", (0, 0), (-1, -1), 4),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ])
    )
    story.append(lpr_table)


def append_docx_lpr_validation_section(
    doc,
    lpr_validations: List[ReportLprCameraEntry],
    section_num: str,
    shade_cell_fn,
) -> None:
    """Agrega la sección de Validación LPR / ANPR al documento Word (.docx)."""
    if not lpr_validations:
        return

    doc.add_heading(f"{section_num}. Validación de Lectura de Placas (LPR / ANPR)", level=1)
    p = doc.add_paragraph(
        "Criterios de 4 pilares: V/H <= 30°, >= 130 px ancho y >= 18 px carácter, "
        ">= 3 cuadros en ventana sin motion blur (<= 20 mm) y compatibilidad de datasheet hardware."
    )
    for run in p.runs:
        run.font.size = Pt(9)

    flat_rows: List[List[str]] = []
    for cam in lpr_validations:
        hw_label, _ = HW_STATUS_LABELS.get(cam.hardware_status, ("Hardware Óptimo", "#047857"))
        win = f"{cam.min_dist_m:.1f}–{cam.max_dist_m:.1f} m" if cam.has_valid_window else "Sin ventana"
        if cam.effective_fps > 0:
            win = f"{win} | {cam.captured_frames} cu.@{cam.effective_fps}FPS | {cam.required_shutter_label}"
        std_desc = f"{cam.standard_label} | {hw_label}"
        if cam.speed_scenario_label:
            std_desc = f"{std_desc} | {cam.speed_scenario_label}"
        if cam.hardware_warnings:
            std_desc = f"{std_desc} ({cam.hardware_warnings[0]})"

        if not cam.vehicles:
            diag = cam.warning_message or "Sin vehículos dentro del cono"
            verdict = "No Apto" if not cam.has_valid_window else "En espera"
            flat_rows.append([cam.camera_name, std_desc, win, "Sin vehículos", diag, verdict])
            continue
        for veh in cam.vehicles:
            verdict_txt = _format_verdict_plain(veh.verdict)
            if veh.verdict != "APTO" and veh.short_reason:
                verdict_txt = f"{verdict_txt} ({veh.short_reason})"
            char_part = f"/{veh.char_height_px}px car." if veh.char_height_px > 0 else ""
            flat_rows.append([
                cam.camera_name,
                std_desc,
                win,
                f"{veh.vehicle_label} ({veh.distance_m:.2f} m)",
                f"{veh.plate_width_px}px{char_part} | V:{veh.vertical_angle_deg:.1f}° H:{veh.horizontal_angle_deg:.1f}°",
                verdict_txt,
            ])

    headers = ["Cámara", "Estándar / Velocidad / HW", "Ventana / Shutter", "Vehículo Evaluado", "Px / Car. / V-H", "Dictamen"]
    tbl = doc.add_table(rows=1 + len(flat_rows), cols=6)
    tbl.style = "Table Grid"
    for c_idx, h_text in enumerate(headers):
        cell = tbl.cell(0, c_idx)
        cell.text = h_text
        shade_cell_fn(cell, "0E7490")
        for run in cell.paragraphs[0].runs:
            run.bold = True
            run.font.size = Pt(8.5)
            run.font.color.rgb = RGBColor(255, 255, 255)

    for r_idx, row_vals in enumerate(flat_rows, start=1):
        for c_idx, val in enumerate(row_vals):
            cell = tbl.cell(r_idx, c_idx)
            cell.text = val
            for run in cell.paragraphs[0].runs:
                run.font.size = Pt(8.5)
