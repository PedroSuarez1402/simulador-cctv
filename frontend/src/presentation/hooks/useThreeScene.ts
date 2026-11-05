/**
 * Capa de Presentación: Custom Hook useThreeScene
 * Inicializa y administra el ciclo de vida del renderizador Three.js WebGL,
 * la escena, cámaras POV y de órbita, OrbitControls y el bucle de animación.
 */
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export interface ThreeSceneContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  povCam: THREE.PerspectiveCamera;
  orbitCam: THREE.PerspectiveCamera;
  controls: OrbitControls;
  ambientLight: THREE.AmbientLight;
  dirLight: THREE.DirectionalLight;
  worldGroup: THREE.Group;
  cameraMeshesMap: Map<string, THREE.Object3D>;
}

export interface UseThreeSceneOptions {
  viewMode: "pov" | "orbit";
}

export function useThreeScene(options: UseThreeSceneOptions) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const threeCtxRef = useRef<ThreeSceneContext | null>(null);
  const [isReady, setIsReady] = useState(false);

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
    orbitCam.position.set(24, 22, 38);

    const controls = new OrbitControls(orbitCam, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(22, 0, 15);
    controls.update();

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
    threeScene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.25);
    dirLight.position.set(28, 45, 20);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 120;
    const d = 35;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    threeScene.add(dirLight);

    const worldGroup = new THREE.Group();
    threeScene.add(worldGroup);

    const cameraMeshesMap = new Map<string, THREE.Object3D>();

    const ctx: ThreeSceneContext = {
      renderer,
      scene: threeScene,
      povCam,
      orbitCam,
      controls,
      ambientLight,
      dirLight,
      worldGroup,
      cameraMeshesMap,
    };
    threeCtxRef.current = ctx;
    setIsReady(true);

    let animationFrameId: number;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      if (options.viewMode === "orbit") {
        controls.update();
        renderer.render(threeScene, orbitCam);
      } else {
        renderer.render(threeScene, povCam);
      }
    };
    animate();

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
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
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
  };
}

