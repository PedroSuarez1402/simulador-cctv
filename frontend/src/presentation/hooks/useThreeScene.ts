/**
 * Capa de Presentación: Custom Hook useThreeScene
 * Inicializa y administra el ciclo de vida del renderizador Three.js WebGL,
 * la escena, cámaras POV y de órbita, OrbitControls y el bucle de animación.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { disposeObject3D } from "@/infrastructure/three/ThreeDisposeHelper";

export interface SyncedGlbEntry {
  container: THREE.Group;
  geometryKey: string;
  castShadow: boolean;
}

export interface ThreeSceneContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  povCam: THREE.PerspectiveCamera;
  orbitCam: THREE.PerspectiveCamera;
  controls: OrbitControls;
  ambientLight: THREE.AmbientLight;
  dirLight: THREE.DirectionalLight;
  worldGroup: THREE.Group;
  environmentGroup: THREE.Group;
  camerasGroup: THREE.Group;
  objectsGroup: THREE.Group;
  cameraMeshesMap: Map<string, THREE.Object3D>;
  objectMeshesMap: Map<string, SyncedGlbEntry>;
}

export interface UseThreeSceneOptions {
  viewMode: "pov" | "orbit";
}

export function useThreeScene(options: UseThreeSceneOptions) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const threeCtxRef = useRef<ThreeSceneContext | null>(null);
  const viewModeRef = useRef<"pov" | "orbit">(options.viewMode);
  viewModeRef.current = options.viewMode;
  const [isReady, setIsReady] = useState(false);

  const resetOrbitView = useCallback((planWidthM = 30, planDepthM = 24) => {
    const ctx = threeCtxRef.current;
    if (!ctx) return;
    const span = Math.max(10, Math.hypot(planWidthM, planDepthM) * 0.62);
    ctx.controls.target.set(0, 0, 0);
    ctx.orbitCam.position.set(span * 0.55, span * 0.62, span * 0.78);
    ctx.controls.update();
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const threeScene = new THREE.Scene();
    threeScene.background = new THREE.Color(0x0b1220);
    threeScene.fog = new THREE.FogExp2(0x0b1220, 0.008);

    const w = container.clientWidth || 480;
    const h = container.clientHeight || 300;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const povCam = new THREE.PerspectiveCamera(55, w / Math.max(1, h), 0.12, 300);
    const orbitCam = new THREE.PerspectiveCamera(50, w / Math.max(1, h), 0.2, 400);
    orbitCam.position.set(20, 22, 28);

    const controls = new OrbitControls(orbitCam, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 0, 0);
    controls.update();

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
    threeScene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.25);
    dirLight.position.set(28, 48, 22);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 140;
    const d = 45;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    threeScene.add(dirLight);

    // Grilla global fija en el origen (0,0,0) de Three.js
    const globalGrid = new THREE.GridHelper(120, 60, 0x334155, 0x1e293b);
    globalGrid.position.set(0, -0.02, 0);
    threeScene.add(globalGrid);

    const worldGroup = new THREE.Group();
    const environmentGroup = new THREE.Group();
    const camerasGroup = new THREE.Group();
    const objectsGroup = new THREE.Group();
    worldGroup.add(environmentGroup);
    worldGroup.add(camerasGroup);
    worldGroup.add(objectsGroup);
    threeScene.add(worldGroup);

    const cameraMeshesMap = new Map<string, THREE.Object3D>();
    const objectMeshesMap = new Map<string, SyncedGlbEntry>();

    const ctx: ThreeSceneContext = {
      renderer,
      scene: threeScene,
      povCam,
      orbitCam,
      controls,
      ambientLight,
      dirLight,
      worldGroup,
      environmentGroup,
      camerasGroup,
      objectsGroup,
      cameraMeshesMap,
      objectMeshesMap,
    };
    threeCtxRef.current = ctx;
    setIsReady(true);

    const resizeObserver = new ResizeObserver(() => {
      if (!container || !renderer) return;
      const nw = container.clientWidth || 480;
      const nh = container.clientHeight || 300;
      renderer.setSize(nw, nh);
      const aspect = nw / Math.max(1, nh);
      povCam.aspect = aspect;
      povCam.updateProjectionMatrix();
      orbitCam.aspect = aspect;
      orbitCam.updateProjectionMatrix();
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      disposeObject3D(environmentGroup);
      disposeObject3D(camerasGroup);
      environmentGroup.clear();
      camerasGroup.clear();
      objectsGroup.clear();
      cameraMeshesMap.clear();
      objectMeshesMap.clear();
      controls.dispose();
      renderer.dispose();
      threeCtxRef.current = null;
      setIsReady(false);
      container.innerHTML = "";
    };
  }, []);

  return {
    mountRef,
    threeCtxRef,
    isReady,
    resetOrbitView,
  };
}

