import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function InfraNexus3D() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    const width = container.clientWidth || 560;
    const height = container.clientHeight || 440;

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x293238);
    scene.fog = new THREE.FogExp2(0x293238, 0.042);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 2.2, 8.6);
    camera.lookAt(0, 0, 0);

    // Three-point warm/cool studio lighting
    const hemiLight = new THREE.HemisphereLight(0xd9ece9, 0x1a2227, 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5ea, 1.55);
    keyLight.position.set(6, 9, 6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x167c72, 1.4);
    rimLight.position.set(-6, -2, -5);
    scene.add(rimLight);

    // Shared materials (roughness varies >= 0.25 between adjacent parts)
    const brushedSlateMat = new THREE.MeshStandardMaterial({
      color: 0x38454d,
      metalness: 0.85,
      roughness: 0.28,
    });
    const matteChassisMat = new THREE.MeshStandardMaterial({
      color: 0x1f272c,
      metalness: 0.35,
      roughness: 0.72,
    });
    const tealCoreMat = new THREE.MeshPhysicalMaterial({
      color: 0x167c72,
      emissive: 0x0c4a44,
      emissiveIntensity: 0.7,
      metalness: 0.2,
      roughness: 0.18,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    });
    const silverTrimMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5d2,
      metalness: 0.9,
      roughness: 0.2,
    });
    const packetMat = new THREE.MeshBasicMaterial({ color: 0x4fd1c5 });

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // 1. Central Intelligent Processing Core (composite multi-part assembly)
    const coreAssembly = new THREE.Group();
    rootGroup.add(coreAssembly);

    const innerKernel = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 1),
      tealCoreMat
    );
    coreAssembly.add(innerKernel);

    const coreShellGeo = new THREE.IcosahedronGeometry(1.22, 0);
    const coreWireGeo = new THREE.EdgesGeometry(coreShellGeo);
    const coreFrame = new THREE.LineSegments(
      coreWireGeo,
      new THREE.LineBasicMaterial({ color: 0x9ecbc6, transparent: true, opacity: 0.75 })
    );
    coreAssembly.add(coreFrame);

    // Precision Gyroscope Rings
    const ringGeoA = new THREE.TorusGeometry(1.72, 0.045, 16, 64);
    const ringA = new THREE.Mesh(ringGeoA, silverTrimMat);
    ringA.rotation.x = Math.PI * 0.35;
    coreAssembly.add(ringA);

    const ringGeoB = new THREE.TorusGeometry(2.12, 0.032, 16, 72);
    const ringB = new THREE.Mesh(ringGeoB, brushedSlateMat);
    ringB.rotation.y = Math.PI * 0.28;
    ringB.rotation.x = -Math.PI * 0.22;
    coreAssembly.add(ringB);

    // Vertical Telemetry Axis Spindles
    const spindleGeo = new THREE.CylinderGeometry(0.06, 0.14, 0.55, 12);
    const topSpindle = new THREE.Mesh(spindleGeo, brushedSlateMat);
    topSpindle.position.y = 1.45;
    coreAssembly.add(topSpindle);
    const botSpindle = new THREE.Mesh(spindleGeo, brushedSlateMat);
    botSpindle.rotation.z = Math.PI;
    botSpindle.position.y = -1.45;
    coreAssembly.add(botSpindle);

    // 2. Ground Architectural Reference Grid Disc
    const gridHelper = new THREE.PolarGridHelper(4.8, 12, 5, 64, 0x3b4850, 0x313c43);
    gridHelper.position.y = -2.15;
    rootGroup.add(gridHelper);

    // 3. Peripheral Infrastructure Nodes (composite 4-part server/node units)
    const nodeBaseGeo = new THREE.BoxGeometry(0.54, 0.22, 0.54);
    const nodeCollarGeo = new THREE.CylinderGeometry(0.2, 0.24, 0.14, 16);
    const nodeLensGeo = new THREE.OctahedronGeometry(0.14, 0);
    const nodePinGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.28, 8);

    interface NodeOrbit {
      group: THREE.Group;
      radius: number;
      angle: number;
      speed: number;
      yOffset: number;
      packetMesh: THREE.Mesh;
      packetPhase: number;
      conduitLine: THREE.Line;
      conduitPositions: Float32Array;
    }

    const nodeCount = 8;
    const nodes: NodeOrbit[] = [];
    const packetGeo = new THREE.SphereGeometry(0.065, 10, 10);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x167c72,
      transparent: true,
      opacity: 0.52,
    });

    for (let i = 0; i < nodeCount; i++) {
      const nodeGroup = new THREE.Group();

      const base = new THREE.Mesh(nodeBaseGeo, matteChassisMat);
      nodeGroup.add(base);

      const collar = new THREE.Mesh(nodeCollarGeo, brushedSlateMat);
      collar.position.y = 0.16;
      nodeGroup.add(collar);

      const lens = new THREE.Mesh(nodeLensGeo, tealCoreMat);
      lens.position.y = 0.32;
      nodeGroup.add(lens);

      const pin = new THREE.Mesh(nodePinGeo, silverTrimMat);
      pin.position.y = 0.45;
      nodeGroup.add(pin);

      const angle = (i / nodeCount) * Math.PI * 2;
      const radius = i % 2 === 0 ? 3.25 : 3.95;
      const yOffset = i % 2 === 0 ? 0.55 : -0.65;

      nodeGroup.position.set(
        Math.cos(angle) * radius,
        yOffset,
        Math.sin(angle) * radius
      );
      rootGroup.add(nodeGroup);

      const conduitPositions = new Float32Array([
        0,
        0,
        0,
        nodeGroup.position.x,
        nodeGroup.position.y,
        nodeGroup.position.z,
      ]);
      const conduitGeo = new THREE.BufferGeometry();
      conduitGeo.setAttribute(
        'position',
        new THREE.BufferAttribute(conduitPositions, 3)
      );
      const conduitLine = new THREE.Line(conduitGeo, lineMat);
      rootGroup.add(conduitLine);

      const packetMesh = new THREE.Mesh(packetGeo, packetMat);
      rootGroup.add(packetMesh);

      nodes.push({
        group: nodeGroup,
        radius,
        angle,
        speed: i % 2 === 0 ? 0.18 : -0.14,
        yOffset,
        packetMesh,
        packetPhase: i / nodeCount,
        conduitLine,
        conduitPositions,
      });
    }

    // Subtle pointer tilt without fighting automated rotation
    const pointerTarget = { x: 0, y: 0 };
    const pointerCurrent = { x: 0, y: 0 };

    const onPointerMove = (ev: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const nx = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((ev.clientY - rect.top) / rect.height) * 2 - 1;
      pointerTarget.x = nx * 0.25;
      pointerTarget.y = ny * 0.16;
    };
    container.addEventListener('pointermove', onPointerMove);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 560;
      const h = container.clientHeight || 440;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    const startTime = performance.now();
    let lastTime = startTime;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      const dampFactor = 1 - Math.exp(-4.5 * dt);
      pointerCurrent.x += (pointerTarget.x - pointerCurrent.x) * dampFactor;
      pointerCurrent.y += (pointerTarget.y - pointerCurrent.y) * dampFactor;

      rootGroup.rotation.y = pointerCurrent.x * 0.7;
      rootGroup.rotation.x = pointerCurrent.y * 0.45;

      innerKernel.rotation.y += dt * 0.45;
      innerKernel.rotation.x += dt * 0.22;
      coreFrame.rotation.y -= dt * 0.25;
      ringA.rotation.z += dt * 0.35;
      ringB.rotation.z -= dt * 0.28;

      for (const n of nodes) {
        n.angle += dt * n.speed;
        const bob = Math.sin(elapsed * 1.1 + n.angle) * 0.18;
        const nx = Math.cos(n.angle) * n.radius;
        const ny = n.yOffset + bob;
        const nz = Math.sin(n.angle) * n.radius;

        n.group.position.set(nx, ny, nz);
        n.group.lookAt(0, 0, 0);

        n.conduitPositions[3] = nx;
        n.conduitPositions[4] = ny;
        n.conduitPositions[5] = nz;
        n.conduitLine.geometry.attributes.position.needsUpdate = true;

        n.packetPhase = (n.packetPhase + dt * 0.45) % 1;
        const t = n.packetPhase;
        n.packetMesh.position.set(nx * (1 - t), ny * (1 - t), nz * (1 - t));
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      container.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      envTarget.dispose();
      coreShellGeo.dispose();
      coreWireGeo.dispose();
      ringGeoA.dispose();
      ringGeoB.dispose();
      spindleGeo.dispose();
      nodeBaseGeo.dispose();
      nodeCollarGeo.dispose();
      nodeLensGeo.dispose();
      nodePinGeo.dispose();
      packetGeo.dispose();
      brushedSlateMat.dispose();
      matteChassisMat.dispose();
      tealCoreMat.dispose();
      silverTrimMat.dispose();
      packetMat.dispose();
      lineMat.dispose();
      for (const n of nodes) {
        n.conduitLine.geometry.dispose();
      }
      renderer.dispose();
    };
  }, []);

  if (webglError) {
    return (
      <div
        data-testid="infra-3d-fallback"
        className="w-full h-[380px] lg:h-[440px] rounded-xl border border-[#DDE2E0] bg-[#293238] flex flex-col items-center justify-center text-white p-6 text-center"
      >
        <div className="w-16 h-16 rounded-full border-2 border-[#167C72] flex items-center justify-center mb-4">
          <div className="w-6 h-6 bg-[#167C72] rotate-45" />
        </div>
        <p className="font-medium text-sm">Autonomous Infrastructure Topology</p>
        <p className="text-xs text-[#9BA6AD] mt-1 max-w-xs">
          Distributed endpoint diagnostics and automated remediation mesh.
        </p>
      </div>
    );
  }

  return (
    <div
      className="relative w-full h-[380px] lg:h-[440px] rounded-xl border border-[#DDE2E0] bg-[#293238] overflow-hidden shadow-sm"
      data-testid="infra-3d-viewport"
    >
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        aria-label="Interactive 3D visualization of interconnected IT infrastructure nodes"
      />
      <div className="pointer-events-none absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-[#CBD5D2] bg-[#1E252A]/90 border border-[#3B4850] rounded-lg px-3.5 py-2">
        <span className="font-medium text-white">Autonomous Infrastructure Mesh</span>
        <span className="text-[#9BA6AD]">Interactive 3D Node Topology</span>
      </div>
    </div>
  );
}
