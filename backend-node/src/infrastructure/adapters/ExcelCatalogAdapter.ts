/**
 * Patrón Estructural: Adapter (refactoring.guru/design-patterns/adapter)
 * Capa de Infraestructura: Generador y Lector OpenXML (.xlsx) para el Catálogo Global de Cámaras.
 * - Genera plantillas .xlsx nativas con estilos corporativos (azul #005BAA para campos obligatorios,
 *   gris pizarra #475569 para opcionales), fila de ejemplo Dahua DH-IPC-HDBW3649E-S-IL y
 *   listas desplegables (<dataValidations>) para category y lens_type.
 * - Decodifica archivos .xlsx subidos por el ingeniero sin depender de binarios externos.
 */
import zlib from "zlib";

export interface ExcelColumnSpec {
  key: string;
  header: string;
  required: boolean;
  width: number;
}

export const CAMERA_EXCEL_COLUMNS: ExcelColumnSpec[] = [
  { key: "brand", header: "brand *", required: true, width: 16 },
  { key: "model", header: "model *", required: true, width: 28 },
  { key: "part_number", header: "part_number", required: false, width: 28 },
  { key: "category", header: "category *", required: true, width: 15 },
  { key: "megapixels", header: "megapixels *", required: true, width: 14 },
  { key: "resolution_width_px", header: "resolution_width_px", required: false, width: 20 },
  { key: "resolution_height_px", header: "resolution_height_px", required: false, width: 20 },
  { key: "sensor_format_label", header: "sensor_format_label *", required: true, width: 20 },
  { key: "sensor_width_mm", header: "sensor_width_mm", required: false, width: 17 },
  { key: "sensor_height_mm", header: "sensor_height_mm", required: false, width: 17 },
  { key: "lens_type", header: "lens_type *", required: true, width: 18 },
  { key: "lens_spec", header: "lens_spec *", required: true, width: 15 },
  { key: "default_focal_mm", header: "default_focal_mm *", required: true, width: 18 },
  { key: "min_focal_mm", header: "min_focal_mm", required: false, width: 15 },
  { key: "max_focal_mm", header: "max_focal_mm", required: false, width: 15 },
  { key: "official_hfov_deg", header: "official_hfov_deg", required: false, width: 18 },
  { key: "official_vfov_deg", header: "official_vfov_deg", required: false, width: 18 },
  { key: "ir_range_m", header: "ir_range_m", required: false, width: 14 },
  { key: "default_reach_m", header: "default_reach_m", required: false, width: 16 },
  { key: "wdr_db", header: "wdr_db", required: false, width: 12 },
  { key: "ip_rating", header: "ip_rating", required: false, width: 12 },
  { key: "ik_rating", header: "ik_rating", required: false, width: 12 },
  { key: "power_spec", header: "power_spec", required: false, width: 24 },
];

export type RawExcelRow = Record<string, string>;

function colIdxToLetter(idx0: number): string {
  let n = idx0 + 1;
  let s = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function escapeXml(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function unescapeXml(val: string): string {
  return val
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipArchive(files: Array<{ name: string; data: Buffer }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, "utf8");
    const rawData = file.data;
    const compressed = zlib.deflateRawSync(rawData);
    const crc = crc32(rawData);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8); // Deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function extractZipEntries(zipBuf: Buffer): Map<string, string> {
  const entries = new Map<string, string>();
  let pos = 0;

  while (pos + 30 <= zipBuf.length) {
    const sig = zipBuf.readUInt32LE(pos);
    if (sig !== 0x04034b50) break;

    const flags = zipBuf.readUInt16LE(pos + 6);
    const method = zipBuf.readUInt16LE(pos + 8);
    const compSize = zipBuf.readUInt32LE(pos + 18);
    const nameLen = zipBuf.readUInt16LE(pos + 26);
    const extraLen = zipBuf.readUInt16LE(pos + 28);

    const name = zipBuf.subarray(pos + 30, pos + 30 + nameLen).toString("utf8");
    const dataStart = pos + 30 + nameLen + extraLen;

    // Si el tamaño viene en el Central Directory (bit 3 flag), usamos el Central Directory
    if ((flags & 0x08) !== 0 && compSize === 0) {
      break;
    }

    const compData = zipBuf.subarray(dataStart, dataStart + compSize);
    if (name.endsWith(".xml") || name.endsWith(".rels")) {
      try {
        const raw =
          method === 0
            ? compData
            : method === 8
              ? zlib.inflateRawSync(compData)
              : null;
        if (raw) {
          entries.set(name, raw.toString("utf8"));
        }
      } catch {
        // Ignorar entrada dañada
      }
    }
    pos = dataStart + compSize;
  }

  // Respaldo vía Central Directory si el archivo .xlsx usó Data Descriptors (streaming)
  if (!entries.has("xl/worksheets/sheet1.xml")) {
    let eocdPos = zipBuf.length - 22;
    while (eocdPos >= 0 && zipBuf.readUInt32LE(eocdPos) !== 0x06054b50) {
      eocdPos--;
    }
    if (eocdPos >= 0) {
      const totalEntries = zipBuf.readUInt16LE(eocdPos + 10);
      let cdPos = zipBuf.readUInt32LE(eocdPos + 16);
      for (let i = 0; i < totalEntries && cdPos + 46 <= zipBuf.length; i++) {
        if (zipBuf.readUInt32LE(cdPos) !== 0x02014b50) break;
        const method = zipBuf.readUInt16LE(cdPos + 10);
        const compSize = zipBuf.readUInt32LE(cdPos + 20);
        const nameLen = zipBuf.readUInt16LE(cdPos + 28);
        const extraLen = zipBuf.readUInt16LE(cdPos + 30);
        const commentLen = zipBuf.readUInt16LE(cdPos + 32);
        const localOffset = zipBuf.readUInt32LE(cdPos + 42);
        const name = zipBuf.subarray(cdPos + 46, cdPos + 46 + nameLen).toString("utf8");

        if ((name.endsWith(".xml") || name.endsWith(".rels")) && localOffset + 30 <= zipBuf.length) {
          const lNameLen = zipBuf.readUInt16LE(localOffset + 26);
          const lExtraLen = zipBuf.readUInt16LE(localOffset + 28);
          const lDataStart = localOffset + 30 + lNameLen + lExtraLen;
          const compData = zipBuf.subarray(lDataStart, lDataStart + compSize);
          try {
            const raw = method === 0 ? compData : method === 8 ? zlib.inflateRawSync(compData) : null;
            if (raw) entries.set(name, raw.toString("utf8"));
          } catch {
            // Ignorar
          }
        }
        cdPos += 46 + nameLen + extraLen + commentLen;
      }
    }
  }

  return entries;
}

export class ExcelCatalogAdapter {
  /**
   * Genera la plantilla .xlsx oficial de cámaras CCTV con diferenciación visual de campos
   * obligatorios vs opcionales, fila de ejemplo Dahua DH-IPC-HDBW3649E-S-IL y DataValidations.
   */
  public static generateCameraCatalogTemplateXlsx(): Buffer {
    const sampleRows: Array<Record<string, string | number>> = [
      {
        brand: "Dahua",
        model: "DH-IPC-HDBW3649E-S-IL (2.8mm)",
        part_number: "DH-IPC-HDBW3649E-S-IL-0280B",
        category: "dome",
        megapixels: 6,
        resolution_width_px: 3288,
        resolution_height_px: 1850,
        sensor_format_label: '1/2.7"',
        sensor_width_mm: 5.37,
        sensor_height_mm: 3.02,
        lens_type: "fixed",
        lens_spec: "2.8",
        default_focal_mm: 2.8,
        min_focal_mm: 2.8,
        max_focal_mm: 2.8,
        official_hfov_deg: 110,
        official_vfov_deg: 58,
        ir_range_m: 30,
        default_reach_m: 30,
        wdr_db: 120,
        ip_rating: "IP67",
        ik_rating: "IK10",
        power_spec: "12VDC / PoE (802.3af)",
      },
      {
        brand: "Dahua",
        model: "DH-IPC-HDBW3649E-S-IL (3.6mm)",
        part_number: "DH-IPC-HDBW3649E-S-IL-0360B",
        category: "dome",
        megapixels: 6,
        resolution_width_px: 3288,
        resolution_height_px: 1850,
        sensor_format_label: '1/2.7"',
        sensor_width_mm: 5.37,
        sensor_height_mm: 3.02,
        lens_type: "fixed",
        lens_spec: "3.6",
        default_focal_mm: 3.6,
        min_focal_mm: 3.6,
        max_focal_mm: 3.6,
        official_hfov_deg: 86,
        official_vfov_deg: 49,
        ir_range_m: 40,
        default_reach_m: 40,
        wdr_db: 120,
        ip_rating: "IP67",
        ik_rating: "IK10",
        power_spec: "12VDC / PoE (802.3af)",
      },
    ];

    const colsXml = CAMERA_EXCEL_COLUMNS.map(
      (col, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${col.width}" customWidth="1"/>`
    ).join("");

    // Fila 1: Cabeceras (s="1" azul #005BAA para obligatorios, s="2" gris #475569 para opcionales)
    const headerCellsXml = CAMERA_EXCEL_COLUMNS.map((col, idx) => {
      const ref = `${colIdxToLetter(idx)}1`;
      const styleId = col.required ? 1 : 2;
      return `<c r="${ref}" s="${styleId}" t="inlineStr"><is><t>${escapeXml(col.header)}</t></is></c>`;
    }).join("");

    const dataRowsXml = sampleRows
      .map((row, rIdx) => {
        const rowNum = rIdx + 2;
        const cells = CAMERA_EXCEL_COLUMNS.map((col, cIdx) => {
          const ref = `${colIdxToLetter(cIdx)}${rowNum}`;
          const val = row[col.key];
          if (val === undefined || val === null || val === "") {
            return `<c r="${ref}" s="3"/>`;
          }
          if (typeof val === "number") {
            return `<c r="${ref}" s="3"><v>${val}</v></c>`;
          }
          return `<c r="${ref}" s="3" t="inlineStr"><is><t>${escapeXml(String(val))}</t></is></c>`;
        }).join("");
        return `<row r="${rowNum}" ht="20" customHeight="1">${cells}</row>`;
      })
      .join("");

    // Columna D = category (índice 3), Columna K = lens_type (índice 10)
    const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>${colsXml}</cols>
  <sheetData>
    <row r="1" ht="26" customHeight="1">${headerCellsXml}</row>
    ${dataRowsXml}
  </sheetData>
  <dataValidations count="2">
    <dataValidation type="list" allowBlank="0" showInputMessage="1" showErrorMessage="1" sqref="D2:D500" promptTitle="Categoría CCTV" prompt="Seleccione: dome, bullet, turret, ptz, fisheye, multisensor, box">
      <formula1>&quot;dome,bullet,turret,ptz,fisheye,multisensor,box&quot;</formula1>
    </dataValidation>
    <dataValidation type="list" allowBlank="0" showInputMessage="1" showErrorMessage="1" sqref="K2:K500" promptTitle="Tipo de Lente" prompt="Seleccione: fixed, varifocal_manual, motorized_zoom, fisheye">
      <formula1>&quot;fixed,varifocal_manual,motorized_zoom,fisheye&quot;</formula1>
    </dataValidation>
  </dataValidations>
</worksheet>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="3">
    <font><sz val="10"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF005BAA"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF475569"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="4">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;

    const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Plantilla_Camaras_CCTV" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

    const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

    return buildZipArchive([
      { name: "[Content_Types].xml", data: Buffer.from(contentTypesXml, "utf8") },
      { name: "_rels/.rels", data: Buffer.from(rootRelsXml, "utf8") },
      { name: "xl/workbook.xml", data: Buffer.from(workbookXml, "utf8") },
      { name: "xl/_rels/workbook.xml.rels", data: Buffer.from(workbookRelsXml, "utf8") },
      { name: "xl/styles.xml", data: Buffer.from(stylesXml, "utf8") },
      { name: "xl/worksheets/sheet1.xml", data: Buffer.from(sheetXml, "utf8") },
    ]);
  }

  /**
   * Lee un archivo .xlsx codificado en Base64 y devuelve las filas con número de fila real en Excel.
   */
  public static parseCameraCatalogXlsxBase64(
    xlsxBase64: string
  ): Array<{ rowNumber: number; values: RawExcelRow }> {
    const cleaned = xlsxBase64.includes(",") ? xlsxBase64.split(",", 2)[1] : xlsxBase64;
    const zipBuf = Buffer.from(cleaned.trim(), "base64");
    const entries = extractZipEntries(zipBuf);

    const sheetXml = entries.get("xl/worksheets/sheet1.xml");
    if (!sheetXml) {
      throw new Error(
        "El archivo no contiene una hoja de cálculo válida (xl/worksheets/sheet1.xml)."
      );
    }

    const sharedStrings: string[] = [];
    const ssXml = entries.get("xl/sharedStrings.xml");
    if (ssXml) {
      const siMatches = ssXml.match(/<si[\s>][\s\S]*?<\/si>/g) || [];
      for (const si of siMatches) {
        const tMatches = si.match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g) || [];
        const combined = tMatches
          .map((tTag) => unescapeXml(tTag.replace(/<\/?t(?:\s[^>]*)?>/g, "")))
          .join("");
        sharedStrings.push(combined);
      }
    }

    const rowBlocks = sheetXml.match(/<row\b[^>]*>[\s\S]*?<\/row>/g) || [];
    const headersByCol = new Map<string, string>();
    const results: Array<{ rowNumber: number; values: RawExcelRow }> = [];

    for (let rIdx = 0; rIdx < rowBlocks.length; rIdx++) {
      const rowBlock = rowBlocks[rIdx];
      const rAttrMatch = rowBlock.match(/\br="(\d+)"/);
      const rowNumber = rAttrMatch ? parseInt(rAttrMatch[1], 10) : rIdx + 1;

      const cellBlocks = rowBlock.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || [];
      const rowCells = new Map<string, string>();

      for (const cell of cellBlocks) {
        const refMatch = cell.match(/\br="([A-Z]+)\d+"/);
        if (!refMatch) continue;
        const colLetter = refMatch[1];
        const typeMatch = cell.match(/\bt="([^"]+)"/);
        const cellType = typeMatch ? typeMatch[1] : "n";

        let textVal = "";
        if (cellType === "inlineStr") {
          const tMatch = cell.match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/);
          textVal = tMatch ? unescapeXml(tMatch[1]) : "";
        } else {
          const vMatch = cell.match(/<v>([\s\S]*?)<\/v>/);
          const rawV = vMatch ? unescapeXml(vMatch[1]) : "";
          if (cellType === "s") {
            const ssIdx = parseInt(rawV, 10);
            textVal = sharedStrings[ssIdx] ?? "";
          } else {
            textVal = rawV;
          }
        }
        rowCells.set(colLetter, textVal.trim());
      }

      if (rowNumber === 1 || headersByCol.size === 0) {
        for (const [colLetter, rawHeader] of rowCells.entries()) {
          const normKey = rawHeader
            .replace(/\*/g, "")
            .trim()
            .toLowerCase()
            .replace(/\s+/g, "_");
          if (normKey) {
            headersByCol.set(colLetter, normKey);
          }
        }
        continue;
      }

      const values: RawExcelRow = {};
      let hasNonEmpty = false;
      for (const [colLetter, key] of headersByCol.entries()) {
        const val = rowCells.get(colLetter) ?? "";
        values[key] = val;
        if (val !== "") hasNonEmpty = true;
      }

      if (hasNonEmpty) {
        results.push({ rowNumber, values });
      }
    }

    return results;
  }
}
