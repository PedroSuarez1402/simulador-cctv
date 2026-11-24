/**
 * Capa de Presentación - Espacio 3D: CameraMeshFactory3D
 * Responsabilidad Única (SRP): Construir geometrías 3D low-poly corporativas limpias en Three.js
 * para distinguir visualmente cada categoría física de cámara en el Entorno 3D Global:
 * `bullet | dome | turret | fisheye | ptz | multisensor | box`.
 *
 * Convención local:
 * - Para carcasas direccionales (`bullet`, `dome`, `turret`, `fisheye`, `multisensor`, `box`),
 *   el eje óptico de la lente apunta hacia `+Z` local.
 * - Para `ptz`, el soporte colgante se mantiene vertical y el cabezal inferior se orienta según Pan/Tilt.
 */
import * as THREE from "three";
import { CameraCategoryType } from "@/domain/types";

const BODY_WHITE_MAT = new THREE.MeshStandardMaterial({
  color: 0xf8fafc,
  metalness: 0.18,
  roughness: 0.38,
});

const ACCENT_SLATE_MAT = new THREE.MeshStandardMaterial({
  color: 0x1e293b,
  metalness: 0.45,
  roughness: 0.35,
});

const BRACKET_METAL_MAT = new THREE.MeshStandardMaterial({
  color: 0xcbd5e1,
  metalness: 0.42,
  roughness: 0.42,
});

const LENS_GLASS_MAT = new THREE.MeshStandardMaterial({
  color: 0x090d16,
  metalness: 0.85,
  roughness: 0.12,
});

const LENS_RING_BLUE_MAT = new THREE.MeshStandardMaterial({
  color: 0x005baa,
  metalness: 0.5,
  roughness: 0.3,
});

const SMOKED_DOME_MAT = new THREE.MeshPhysicalMaterial({
  color: 0x0f172a,
  metalness: 0.1,
  roughness: 0.12,
  transparent: true,
  opacity: 0.62,
});

function buildBulletMesh(): THREE.Group {
  const g = new THREE.Group();

  // Brazo trasero articulado
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.12, 12), BRACKET_METAL_MAT);
  stem.rotation.x = Math.PI / 2;
  stem.position.set(0, 0, -0.14);
  g.add(stem);

  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 16), BRACKET_METAL_MAT);
  basePlate.rotation.x = Math.PI / 2;
  basePlate.position.set(0, 0, -0.2);
  g.add(basePlate);

  // Cilindro principal alargado
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.28, 18), BODY_WHITE_MAT);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0, 0.01);
  body.castShadow = true;
  g.add(body);

  // Visera solar superior (sunshield)
  const visorGeo = new THREE.CylinderGeometry(
    0.078,
    0.078,
    0.31,
    16,
    1,
    true,
    -Math.PI * 0.42,
    Math.PI * 0.84
  );
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.35,
    roughness: 0.4,
    side: THREE.DoubleSide,
  });
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.rotation.z = Math.PI / 2;
  visor.rotation.y = Math.PI / 2;
  visor.position.set(0, 0.012, 0.03);
  g.add(visor);

  // Bisel frontal oscuro + lente + aro corporativo
  const frontFace = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.016, 18), ACCENT_SLATE_MAT);
  frontFace.rotation.x = Math.PI / 2;
  frontFace.position.set(0, 0, 0.152);
  g.add(frontFace);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.005, 10, 20), LENS_RING_BLUE_MAT);
  ring.position.set(0, 0, 0.162);
  g.add(ring);

  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 10), LENS_GLASS_MAT);
  lens.scale.set(1, 1, 0.45);
  lens.position.set(0, 0, 0.16);
  g.add(lens);

  return g;
}

function buildDomeMesh(): THREE.Group {
  const g = new THREE.Group();

  // Base circular blanca
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.12, 0.055, 22), BODY_WHITE_MAT);
  base.rotation.x = Math.PI / 2;
  base.position.set(0, 0, -0.025);
  base.castShadow = true;
  g.add(base);

  const trimRing = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.007, 10, 24), LENS_RING_BLUE_MAT);
  trimRing.position.set(0, 0, 0.004);
  g.add(trimRing);

  // Gimbal interno con lente
  const innerGimbal = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), ACCENT_SLATE_MAT);
  innerGimbal.position.set(0, 0, 0.025);
  g.add(innerGimbal);

  const innerLens = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.02, 14), LENS_GLASS_MAT);
  innerLens.rotation.x = Math.PI / 2;
  innerLens.position.set(0, 0, 0.075);
  g.add(innerLens);

  // Cúpula hemisférica ahumada hacia +Z
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
    SMOKED_DOME_MAT
  );
  bubble.rotation.x = Math.PI / 2;
  bubble.position.set(0, 0, 0.002);
  g.add(bubble);

  return g;
}

function buildTurretMesh(): THREE.Group {
  const g = new THREE.Group();

  // Collar circular base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.048, 20), BODY_WHITE_MAT);
  base.rotation.x = Math.PI / 2;
  base.position.set(0, 0, -0.045);
  base.castShadow = true;
  g.add(base);

  // Esfera eyeball truncada
  const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.085, 18, 16), BODY_WHITE_MAT);
  eyeball.position.set(0, 0, 0.02);
  eyeball.castShadow = true;
  g.add(eyeball);

  // Cara plana frontal oscura (lente + ventana IR separada)
  const facePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.022, 18), ACCENT_SLATE_MAT);
  facePlate.rotation.x = Math.PI / 2;
  facePlate.position.set(0, 0, 0.095);
  g.add(facePlate);

  const mainLens = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.012, 14), LENS_GLASS_MAT);
  mainLens.rotation.x = Math.PI / 2;
  mainLens.position.set(0, 0.012, 0.105);
  g.add(mainLens);

  const irWindow = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 12), LENS_RING_BLUE_MAT);
  irWindow.rotation.x = Math.PI / 2;
  irWindow.position.set(0, -0.026, 0.105);
  g.add(irWindow);

  return g;
}

function buildFisheyeMesh(): THREE.Group {
  const g = new THREE.Group();

  // Disco circular plano de perfil bajo
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.14, 0.036, 26), BODY_WHITE_MAT);
  disc.rotation.x = Math.PI / 2;
  disc.position.set(0, 0, -0.012);
  disc.castShadow = true;
  g.add(disc);

  // Bisel anodizado oscuro alrededor de la lente ojo de pez
  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.085, 0.018, 22), ACCENT_SLATE_MAT);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, 0, 0.012);
  g.add(bezel);

  const accentRing = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.005, 10, 24), LENS_RING_BLUE_MAT);
  accentRing.position.set(0, 0, 0.02);
  g.add(accentRing);

  // Lente hemisférica ojo de pez prominente
  const fisheyeGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.062, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
    LENS_GLASS_MAT
  );
  fisheyeGlass.rotation.x = Math.PI / 2;
  fisheyeGlass.position.set(0, 0, 0.016);
  g.add(fisheyeGlass);

  return g;
}

function buildMultisensorMesh(): THREE.Group {
  const g = new THREE.Group();

  // Carcasa panorámica ancha elíptica
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.075, 24), BODY_WHITE_MAT);
  pod.scale.set(1.35, 1, 0.85);
  pod.rotation.x = Math.PI / 2;
  pod.position.set(0, 0, -0.02);
  pod.castShadow = true;
  g.add(pod);

  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.162, 0.032, 24), ACCENT_SLATE_MAT);
  band.scale.set(1.36, 1, 0.86);
  band.rotation.x = Math.PI / 2;
  band.position.set(0, 0, 0.018);
  g.add(band);

  // 4 módulos ópticos distribuidos en arco panorámico frontal
  for (const angleDeg of [-54, -18, 18, 54]) {
    const rad = (angleDeg * Math.PI) / 180;
    const lx = Math.sin(rad) * 0.155;
    const lz = Math.cos(rad) * 0.095 + 0.015;
    const lensPod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.025, 12), LENS_GLASS_MAT);
    lensPod.rotation.x = Math.PI / 2;
    lensPod.rotation.z = -rad * 0.65;
    lensPod.position.set(lx, 0, lz);
    g.add(lensPod);
  }

  return g;
}

function buildBoxMesh(): THREE.Group {
  const g = new THREE.Group();

  // Pie de soporte inferior
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.09, 12), BRACKET_METAL_MAT);
  foot.position.set(0, -0.08, -0.03);
  g.add(foot);

  // Cuerpo prismático industrial (Box / LPR)
  const boxBody = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.105, 0.24), BODY_WHITE_MAT);
  boxBody.position.set(0, 0, -0.02);
  boxBody.castShadow = true;
  g.add(boxBody);

  const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.129, 0.024, 0.2), LENS_RING_BLUE_MAT);
  sideStripe.position.set(0, 0.015, -0.02);
  g.add(sideStripe);

  // Barril de lente CS-Mount negro sobresaliente
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.11, 18), ACCENT_SLATE_MAT);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0, 0.15);
  barrel.castShadow = true;
  g.add(barrel);

  const focusRing = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.004, 8, 18), BRACKET_METAL_MAT);
  focusRing.position.set(0, 0, 0.165);
  g.add(focusRing);

  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.01, 16), LENS_GLASS_MAT);
  glass.rotation.x = Math.PI / 2;
  glass.position.set(0, 0, 0.205);
  g.add(glass);

  return g;
}

export function buildPtzPendantMesh(panRad: number, tiltRad: number): THREE.Group {
  const root = new THREE.Group();

  // Brazo colgante tipo cuello de cisne / L-bracket
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.05, 18), BODY_WHITE_MAT);
  cap.position.set(0, 0.16, 0);
  root.add(cap);

  const pendantStem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.11, 14), BRACKET_METAL_MAT);
  pendantStem.position.set(0, 0.23, 0);
  root.add(pendantStem);

  // Cuerpo motorizado cilíndrico superior
  const headBody = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.16, 22), BODY_WHITE_MAT);
  headBody.position.set(0, 0.06, 0);
  headBody.castShadow = true;
  root.add(headBody);

  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.126, 0.007, 10, 24), LENS_RING_BLUE_MAT);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.set(0, 0.0, 0);
  root.add(collarRing);

  // Cúpula Speed-Dome inferior colgante
  const lowerDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.122, 20, 14, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52),
    SMOKED_DOME_MAT
  );
  lowerDome.position.set(0, 0.005, 0);
  root.add(lowerDome);

  // Cabezal óptico interno orientado hacia Pan/Tilt
  const gimbalPivot = new THREE.Group();
  gimbalPivot.position.set(0, -0.02, 0);
  gimbalPivot.rotation.y = -panRad + Math.PI / 2;
  gimbalPivot.rotation.x = tiltRad;

  const lensCore = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.09, 14), ACCENT_SLATE_MAT);
  lensCore.rotation.x = Math.PI / 2;
  lensCore.position.set(0, 0, 0.045);
  gimbalPivot.add(lensCore);

  const lensFront = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 14), LENS_GLASS_MAT);
  lensFront.rotation.x = Math.PI / 2;
  lensFront.position.set(0, 0, 0.092);
  gimbalPivot.add(lensFront);

  root.add(gimbalPivot);
  return root;
}

export class CameraMeshFactory3D {
  public static createDirectionalHousing(category: CameraCategoryType): THREE.Group {
    switch (category) {
      case "bullet":
        return buildBulletMesh();
      case "dome":
        return buildDomeMesh();
      case "turret":
        return buildTurretMesh();
      case "fisheye":
        return buildFisheyeMesh();
      case "multisensor":
        return buildMultisensorMesh();
      case "box":
        return buildBoxMesh();
      case "ptz":
        return buildPtzPendantMesh(0, 0.35);
    }
  }
}
