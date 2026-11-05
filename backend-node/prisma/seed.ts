import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DEFAULT_CATALOG = [
  {
    id: "cat-dome-2mp-28",
    brand: "OptiSec",
    model: "DomeHD-200F",
    category: "dome",
    megapixels: 2.0,
    lensSpec: "2.8",
    defaultFocalMm: 2.8,
    sensorFormatLabel: '1/2.8"',
    sensorWidthMm: 5.37,
    sensorHeightMm: 3.04,
    defaultReachM: 22.0,
  },
  {
    id: "cat-turret-4mp-28",
    brand: "OptiSec",
    model: "TurretPro-400W",
    category: "turret",
    megapixels: 4.0,
    lensSpec: "2.8 4.0 6.0",
    defaultFocalMm: 2.8,
    sensorFormatLabel: '1/2.7"',
    sensorWidthMm: 5.37,
    sensorHeightMm: 3.02,
    defaultReachM: 28.0,
  },
  {
    id: "cat-bullet-4mp-vari",
    brand: "OptiSec",
    model: "BulletVF-412Z",
    category: "bullet",
    megapixels: 4.0,
    lensSpec: "2.8-12",
    defaultFocalMm: 4.0,
    sensorFormatLabel: '1/2.8"',
    sensorWidthMm: 5.37,
    sensorHeightMm: 3.04,
    defaultReachM: 38.0,
  },
  {
    id: "cat-dome-5mp-starlight",
    brand: "VigiCore",
    model: "StarDome-500S",
    category: "dome",
    megapixels: 5.0,
    lensSpec: "2.8 3.6",
    defaultFocalMm: 2.8,
    sensorFormatLabel: '1/2.7"',
    sensorWidthMm: 5.37,
    sensorHeightMm: 3.02,
    defaultReachM: 30.0,
  },
  {
    id: "cat-turret-8mp-4k",
    brand: "VigiCore",
    model: "Ultra4K-800T",
    category: "turret",
    megapixels: 8.0,
    lensSpec: "2.8 4.0",
    defaultFocalMm: 2.8,
    sensorFormatLabel: '1/1.8"',
    sensorWidthMm: 7.18,
    sensorHeightMm: 4.04,
    defaultReachM: 36.0,
  },
  {
    id: "cat-bullet-8mp-lpr",
    brand: "VigiCore",
    model: "TeleLPR-832",
    category: "bullet",
    megapixels: 8.0,
    lensSpec: "8-32",
    defaultFocalMm: 12.0,
    sensorFormatLabel: '1/1.8"',
    sensorWidthMm: 7.18,
    sensorHeightMm: 4.04,
    defaultReachM: 65.0,
  },
  {
    id: "cat-ptz-8mp-25x",
    brand: "NovaVision",
    model: "AeroPTZ-825X",
    category: "ptz",
    megapixels: 8.0,
    lensSpec: "4.8-120",
    defaultFocalMm: 4.8,
    sensorFormatLabel: '1/1.8"',
    sensorWidthMm: 7.18,
    sensorHeightMm: 4.04,
    defaultReachM: 80.0,
  },
  {
    id: "cat-pano-12mp-wide",
    brand: "NovaVision",
    model: "WideMatrix-12M",
    category: "dome",
    megapixels: 12.0,
    lensSpec: "1.8 2.8",
    defaultFocalMm: 1.8,
    sensorFormatLabel: '1/1.2"',
    sensorWidthMm: 10.67,
    sensorHeightMm: 6.0,
    defaultReachM: 32.0,
  },
];

async function main() {
  console.log("🌱 Iniciando seeder del catálogo de cámaras CCTV...");

  for (const item of DEFAULT_CATALOG) {
    await prisma.cameraCatalog.upsert({
      where: { id: item.id },
      update: {
        brand: item.brand,
        model: item.model,
        category: item.category,
        megapixels: item.megapixels,
        lensSpec: item.lensSpec,
        defaultFocalMm: item.defaultFocalMm,
        sensorFormatLabel: item.sensorFormatLabel,
        sensorWidthMm: item.sensorWidthMm,
        sensorHeightMm: item.sensorHeightMm,
        defaultReachM: item.defaultReachM,
      },
      create: {
        id: item.id,
        brand: item.brand,
        model: item.model,
        category: item.category,
        megapixels: item.megapixels,
        lensSpec: item.lensSpec,
        defaultFocalMm: item.defaultFocalMm,
        sensorFormatLabel: item.sensorFormatLabel,
        sensorWidthMm: item.sensorWidthMm,
        sensorHeightMm: item.sensorHeightMm,
        defaultReachM: item.defaultReachM,
      },
    });
  }

  console.log(`✅ Seeder completado con éxito: ${DEFAULT_CATALOG.length} modelos de cámaras registrados.`);
}

main()
  .catch((e) => {
    console.error("❌ Error ejecutando seeder:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
