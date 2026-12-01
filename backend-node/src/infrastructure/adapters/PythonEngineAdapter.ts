/**
 * Patrón Estructural: Adapter (refactoring.guru/design-patterns/adapter)
 * Adapta el modelo de dominio en camelCase de TypeScript (Node.js) al contrato REST en snake_case
 * del Motor Óptico y de Reportes en Python FastAPI (http://127.0.0.1:8001/api/v1).
 */
import { getResolutionPixelsFromMp } from "../../domain/entities/CameraCatalogItem";
import { PlacedCamera, PlacedSceneObject, PlacedWall } from "../../domain/entities/ProjectModel";

export interface PythonDoriBandDto {
  level: string;
  ppm_threshold: number;
  start_m: number;
  end_m: number;
  width_at_end_m: number;
  color_hex: string;
}

export interface PythonCameraAnalysisDto {
  camera_id: string;
  hfov_deg: number;
  vfov_deg: number;
  dead_zone_m: number;
  dead_zone_width_m: number;
  effective_reach_m: number;
  fov_width_at_reach_m: number;
  dori_bands: PythonDoriBandDto[];
  visibility_polygon_m: number[][];
  unoccluded_cone_m: number[][];
  occluded_area_ratio: number;
}

export interface ExportCameraSnapshotInput {
  camera: PlacedCamera;
  hfovDeg: number;
  vfovDeg: number;
  deadZoneM: number;
  identificationM: number;
  recognitionM: number;
  observationM: number;
  detectionM: number;
  occludedPct: number;
  povSnapshotDataUrl?: string | null;
}

export interface ExportNvrCameraItemInput {
  cameraName: string;
  displayName: string;
  resolutionLabel: string;
  bitrateMbps: number;
  storageGb: number;
  effectivePowerWatts: number;
}

export interface ExportNvrSizingInput {
  retentionDays: number;
  codec: string;
  fps: number;
  hoursPerDay: number;
  sceneComplexity?: string;
  cameraCount: number;
  totalBitrateMbps: number;
  recommendedNvrBandwidthMbps: number;
  totalStorageGb: number;
  totalStorageTb: number;
  recommendedDrivesLabel: string;
  totalPoeWatts: number;
  recommendedPoeBudgetWatts: number;
  recommendedSwitchPorts: number;
  cameras?: ExportNvrCameraItemInput[];
}

export interface ExportLprVehicleInput {
  vehicleId: string;
  vehicleLabel: string;
  distanceM: number;
  plateWidthPx: number;
  charHeightPx?: number;
  verticalAngleDeg: number;
  horizontalAngleDeg: number;
  plateSide: "front" | "rear";
  verdict: "APTO" | "MARGINAL" | "NO_APTO";
  reasons: string[];
  shortReason: string;
}

export interface ExportLprCameraValidationInput {
  cameraId: string;
  cameraName: string;
  standardLabel: string;
  plateDimensionsLabel: string;
  plateHeightM: number;
  resolutionWidthPx: number;
  hfovDeg: number;
  minDistM: number;
  maxDistM: number;
  hasValidWindow: boolean;
  warningMessage?: string | null;
  speedScenarioLabel?: string;
  designSpeedKmh?: number;
  lightingLabel?: string;
  capturedFrames?: number;
  transitTimeSec?: number;
  effectiveFps?: number;
  requiredShutterLabel?: string;
  blurDisplacementMm?: number;
  hardwareStatus?: string;
  hardwareWarnings?: string[];
  vehicles?: ExportLprVehicleInput[];
}

export interface ExportReportAdapterInput {
  format: "pdf" | "docx";
  projectName: string;
  author: string;
  organization: string;
  notes: string;
  scalePxPerMeter: number;
  totalWalls: number;
  totalObstacles: number;
  plan2dDataUrl?: string | null;
  cameras: ExportCameraSnapshotInput[];
  nvrSizing?: ExportNvrSizingInput | null;
  lprValidations?: ExportLprCameraValidationInput[];
}

export interface PythonDatasheetCandidateDto {
  brand: string;
  model: string;
  part_number?: string | null;
  category: "bullet" | "dome" | "turret" | "ptz" | "fisheye" | "multisensor" | "box";
  megapixels: number;
  resolution_width_px: number;
  resolution_height_px: number;
  sensor_format_label: string;
  sensor_width_mm: number;
  sensor_height_mm: number;
  lens_type: "fixed" | "varifocal_manual" | "motorized_zoom" | "fisheye";
  lens_spec: string;
  min_focal_mm: number;
  max_focal_mm: number;
  default_focal_mm: number;
  official_hfov_deg?: number | null;
  official_vfov_deg?: number | null;
  ir_range_m: number;
  default_reach_m: number;
  wdr_db?: number | null;
  ip_rating?: string | null;
  ik_rating?: string | null;
  power_spec?: string | null;
  detected_fields: string[];
  attention_fields: string[];
  notes: string[];
}

export type PythonParserStrategyType = "dahua" | "hikvision" | "axis" | "hanwha" | "generic";

export interface PythonParseDatasheetResponseDto {
  vendor_detected: string;
  base_model_detected: string;
  page_count: number;
  variant_mode: "fixed_variants" | "varifocal_single" | "single_fixed";
  is_supported_brand?: boolean;
  parser_strategy?: PythonParserStrategyType;
  candidates: PythonDatasheetCandidateDto[];
  warnings: string[];
}

export class PythonEngineAdapter {
  private readonly baseUrl: string;

  constructor(baseUrl?: string) {
    this.baseUrl = (baseUrl ?? process.env.PYTHON_ENGINE_URL ?? "http://127.0.0.1:8001/api/v1").replace(
      /\/+$/,
      ""
    );
  }

  public async checkHealth(): Promise<{ status: string; service: string }> {
    const res = await fetch(`${this.baseUrl}/health`);
    if (!res.ok) {
      throw new Error(`Python Engine health failed (${res.status})`);
    }
    return (await res.json()) as { status: string; service: string };
  }

  public async analyzeScene(
    cameras: PlacedCamera[],
    walls: PlacedWall[],
    objects: PlacedSceneObject[]
  ): Promise<PythonCameraAnalysisDto[]> {
    const body = {
      cameras: cameras.map((c) => {
        const px = getResolutionPixelsFromMp(
          c.megapixels,
          c.resolutionWidthPx,
          c.resolutionHeightPx
        );
        return {
          id: c.id,
          name: c.name,
          x_m: c.xMeters,
          y_m: c.yMeters,
          mount_height_m: c.mountHeightM,
          tilt_deg: c.tiltDeg,
          pan_deg: c.panDeg,
          focal_length_mm: c.focalLengthMm,
          sensor_width_mm: c.sensorWidthMm,
          sensor_height_mm: c.sensorHeightMm,
          resolution_mp: c.megapixels,
          horizontal_pixels: px.horizontalPixels,
          vertical_pixels: px.verticalPixels,
          official_hfov_deg: c.officialHfovDeg ?? null,
          official_vfov_deg: c.officialVfovDeg ?? null,
          ir_range_m: c.irRangeM ?? null,
          max_reach_m: c.maxReachM,
          target_height_m: 1.6,
        };
      }),
      walls: walls.map((w) => ({
        id: w.id,
        x1_m: w.x1Meters,
        y1_m: w.y1Meters,
        x2_m: w.x2Meters,
        y2_m: w.y2Meters,
        height_m: w.heightM,
        thickness_m: w.thicknessM ?? 0.2,
        wall_type: w.wallType,
        shape_type: w.shape_type ?? "line",
        geometry: w.geometry ?? null,
      })),
      obstacles: objects.map((o) => ({
        id: o.id,
        x_m: o.xMeters,
        y_m: o.yMeters,
        width_m: o.widthM,
        depth_m: o.depthM,
        height_m: o.heightM,
        rotation_deg: o.rotationDeg,
        blocks_vision: o.blocksVision,
      })),
    };

    const res = await fetch(`${this.baseUrl}/optics/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Python Engine analyze error (${res.status}): ${detail}`);
    }
    const data = (await res.json()) as { results: PythonCameraAnalysisDto[] };
    return data.results;
  }

  public async convertPdfToPng(
    pdfBase64: string,
    pageIndex = 0,
    scale = 2.0
  ): Promise<{ dataUrl: string; width: number; height: number; pageCount: number }> {
    const res = await fetch(`${this.baseUrl}/floorplan/pdf-to-png`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pdf_base64: pdfBase64,
        page_index: pageIndex,
        scale,
      }),
    });
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Python PDF raster error (${res.status}): ${detail}`);
    }
    const raw = (await res.json()) as {
      data_url: string;
      width: number;
      height: number;
      page_count: number;
    };
    return {
      dataUrl: raw.data_url,
      width: raw.width,
      height: raw.height,
      pageCount: raw.page_count,
    };
  }

  public async generateReport(
    input: ExportReportAdapterInput
  ): Promise<{ buffer: Buffer; contentType: string; contentDisposition: string }> {
    const body = {
      format: input.format,
      project_name: input.projectName,
      author: input.author,
      organization: input.organization,
      notes: input.notes,
      scale_px_per_meter: input.scalePxPerMeter,
      total_walls: input.totalWalls,
      total_obstacles: input.totalObstacles,
      plan_2d_data_url: input.plan2dDataUrl ?? null,
      nvr_sizing: input.nvrSizing
        ? {
            retention_days: input.nvrSizing.retentionDays,
            codec: input.nvrSizing.codec,
            fps: input.nvrSizing.fps,
            hours_per_day: input.nvrSizing.hoursPerDay,
            scene_complexity: input.nvrSizing.sceneComplexity ?? "medium",
            camera_count: input.nvrSizing.cameraCount,
            total_bitrate_mbps: input.nvrSizing.totalBitrateMbps,
            recommended_nvr_bandwidth_mbps: input.nvrSizing.recommendedNvrBandwidthMbps,
            total_storage_gb: input.nvrSizing.totalStorageGb,
            total_storage_tb: input.nvrSizing.totalStorageTb,
            recommended_drives_label: input.nvrSizing.recommendedDrivesLabel,
            total_poe_watts: input.nvrSizing.totalPoeWatts,
            recommended_poe_budget_watts: input.nvrSizing.recommendedPoeBudgetWatts,
            recommended_switch_ports: input.nvrSizing.recommendedSwitchPorts,
            cameras: (input.nvrSizing.cameras ?? []).map((c) => ({
              camera_name: c.cameraName,
              display_name: c.displayName,
              resolution_label: c.resolutionLabel,
              bitrate_mbps: c.bitrateMbps,
              storage_gb: c.storageGb,
              effective_power_watts: c.effectivePowerWatts,
            })),
          }
        : null,
      cameras: input.cameras.map((item) => ({
        id: item.camera.id,
        name: item.camera.name,
        brand: item.camera.brand,
        model: item.camera.model,
        x_m: item.camera.xMeters,
        y_m: item.camera.yMeters,
        mount_height_m: item.camera.mountHeightM,
        tilt_deg: item.camera.tiltDeg,
        pan_deg: item.camera.panDeg,
        focal_length_mm: item.camera.focalLengthMm,
        sensor_width_mm: item.camera.sensorWidthMm,
        sensor_height_mm: item.camera.sensorHeightMm,
        megapixels: item.camera.megapixels,
        hfov_deg: item.hfovDeg,
        vfov_deg: item.vfovDeg,
        dead_zone_m: item.deadZoneM,
        identification_m: item.identificationM,
        recognition_m: item.recognitionM,
        observation_m: item.observationM,
        detection_m: item.detectionM,
        occluded_pct: item.occludedPct,
        pov_snapshot_data_url: item.povSnapshotDataUrl ?? null,
      })),
      lpr_validations: (input.lprValidations ?? []).map((v) => ({
        camera_id: v.cameraId,
        camera_name: v.cameraName,
        standard_label: v.standardLabel,
        plate_dimensions_label: v.plateDimensionsLabel,
        plate_height_m: v.plateHeightM,
        resolution_width_px: v.resolutionWidthPx,
        hfov_deg: v.hfovDeg,
        min_dist_m: v.minDistM,
        max_dist_m: v.maxDistM,
        has_valid_window: v.hasValidWindow,
        warning_message: v.warningMessage ?? null,
        speed_scenario_label: v.speedScenarioLabel ?? "",
        design_speed_kmh: v.designSpeedKmh ?? 0,
        lighting_label: v.lightingLabel ?? "",
        captured_frames: v.capturedFrames ?? 0,
        transit_time_sec: v.transitTimeSec ?? 0,
        effective_fps: v.effectiveFps ?? 0,
        required_shutter_label: v.requiredShutterLabel ?? "",
        blur_displacement_mm: v.blurDisplacementMm ?? 0,
        hardware_status: v.hardwareStatus ?? "optimal",
        hardware_warnings: v.hardwareWarnings ?? [],
        vehicles: (v.vehicles ?? []).map((veh) => ({
          vehicle_id: veh.vehicleId,
          vehicle_label: veh.vehicleLabel,
          distance_m: veh.distanceM,
          plate_width_px: veh.plateWidthPx,
          char_height_px: veh.charHeightPx ?? 0,
          vertical_angle_deg: veh.verticalAngleDeg,
          horizontal_angle_deg: veh.horizontalAngleDeg,
          plate_side: veh.plateSide,
          verdict: veh.verdict,
          reasons: veh.reasons ?? [],
          short_reason: veh.shortReason,
        })),
      })),
    };

    const res = await fetch(`${this.baseUrl}/reports/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Python report export error (${res.status}): ${detail}`);
    }
    const arrayBuffer = await res.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      contentType: res.headers.get("content-type") ?? "application/octet-stream",
      contentDisposition:
        res.headers.get("content-disposition") ?? `attachment; filename="reporte.${input.format}"`,
    };
  }

  public async parseDatasheetPdf(params: {
    pdfBase64?: string;
    rawText?: string;
    filename?: string;
  }): Promise<PythonParseDatasheetResponseDto> {
    const res = await fetch(`${this.baseUrl}/optics/parse-datasheet`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pdf_base64: params.pdfBase64 ?? null,
        raw_text: params.rawText ?? null,
        filename: params.filename ?? "datasheet.pdf",
      }),
    });

    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Error procesando Datasheet PDF en motor Python (${res.status}): ${detail}`);
    }
    return (await res.json()) as PythonParseDatasheetResponseDto;
  }
}
