import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Archive, BrainEntity, EntityType } from '../types';
import { renderDescriptionToTransparentPng } from '../services/spriteGenerator';

interface ThreeKnowledgeSceneProps {
  archive: Archive;
  onInspectEntity?: (entity: BrainEntity) => void;
  onOpenFullDoc?: (fileName: string) => void;
}

const _vec3 = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

const TYPE_HEX: Record<EntityType, number> = {
  Framework: 0xd4af37,
  Product: 0x38bdf8,
  Build: 0x34d399,
  Plan: 0xa78bfa,
  Goal: 0xfbbf24,
  Theory: 0xe879f9,
  Tool: 0xfb923c,
  Insight: 0x94a3b8,
  'Business Idea': 0x4ade80,
  Organism: 0x10b981,
};

const createRadialShadowTexture = (): THREE.CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.65)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.25)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};

const createDialFloorTexture = (maxAnisotropy: number): THREE.CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#07090f';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(212, 175, 55, 0.22)';
  ctx.lineWidth = 1.5;
  for (let r = 40; r <= 240; r += 40) {
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let a = 0; a < 24; a++) {
    const rad = (a * Math.PI) / 12;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(rad) * 40, 256 + Math.sin(rad) * 40);
    ctx.lineTo(256 + Math.cos(rad) * 245, 256 + Math.sin(rad) * 245);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
};

export const ThreeKnowledgeScene: React.FC<ThreeKnowledgeSceneProps> = ({
  archive,
  onInspectEntity,
  onOpenFullDoc,
}) => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const entitiesRef = useRef<BrainEntity[]>(archive.entities || []);
  const onInspectRef = useRef(onInspectEntity);

  const [selectedEntity, setSelectedEntity] = useState<BrainEntity | null>(
    archive.entities?.[0] || null
  );
  const [explodedFactor, setExplodedFactor] = useState<number>(0);
  const [finishPreset, setFinishPreset] = useState<'brushed-gold' | 'obsidian-titanium' | 'astral-platinum'>('brushed-gold');
  const [cameraPreset, setCameraPreset] = useState<'orbit' | 'top' | 'sanctum'>('orbit');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);

  const explodedRef = useRef(0);
  const finishRef = useRef(finishPreset);
  const cameraPresetRef = useRef<'orbit' | 'top' | 'sanctum' | null>(null);

  useEffect(() => {
    entitiesRef.current = archive.entities || [];
    onInspectRef.current = onInspectEntity;
  }, [archive.entities, onInspectEntity]);

  useEffect(() => {
    explodedRef.current = explodedFactor;
  }, [explodedFactor]);

  useEffect(() => {
    finishRef.current = finishPreset;
  }, [finishPreset]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'h' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || 680;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090b10);

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 250);
    camera.position.set(0, 14, 24);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04
    ).texture;
    pmremGenerator.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 6;
    controls.maxDistance = 60;
    controls.target.set(0, 2, 0);

    controls.addEventListener('start', () => {
      cameraPresetRef.current = null;
    });

    // 3-Point Studio Lighting Rig + Cool Hemisphere Fill
    const hemiLight = new THREE.HemisphereLight(0x6084b8, 0x16120c, 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d0, 2.4);
    keyLight.position.set(16, 28, 18);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.camera.left = -26;
    keyLight.shadow.camera.right = 26;
    keyLight.shadow.camera.top = 26;
    keyLight.shadow.camera.bottom = -26;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
    rimLight.position.set(-18, 12, -16);
    scene.add(rimLight);

    // Ground Astrolabe Floor + PolygonOffset to prevent Z-fighting
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const floorTex = createDialFloorTexture(maxAniso);
    const floorGeo = new THREE.CircleGeometry(28, 64);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.75,
      metalness: 0.25,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.receiveShadow = true;
    floorMesh.position.y = 0;
    scene.add(floorMesh);

    const shadowTex = createRadialShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(3.2, 3.2);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    });

    // Shared Geometries for 7-Part Composite Procedural Monuments
    // Part 1: Bevelled Octagonal Plinth (ExtrudeGeometry)
    const octShape = new THREE.Shape();
    const rPlinth = 0.95;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const x = Math.cos(a) * rPlinth;
      const y = Math.sin(a) * rPlinth;
      if (i === 0) octShape.moveTo(x, y);
      else octShape.lineTo(x, y);
    }
    octShape.closePath();
    const plinthGeo = new THREE.ExtrudeGeometry(octShape, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.08,
      bevelSegments: 2,
    });
    plinthGeo.rotateX(-Math.PI / 2);
    plinthGeo.computeVertexNormals();

    // Part 2: Pedestal Column (LatheGeometry)
    const lathePoints = [
      new THREE.Vector2(0.55, 0),
      new THREE.Vector2(0.42, 0.2),
      new THREE.Vector2(0.32, 0.9),
      new THREE.Vector2(0.52, 1.25),
      new THREE.Vector2(0.25, 1.4),
    ];
    const columnGeo = new THREE.LatheGeometry(lathePoints, 24);

    // Part 3 & 4: Outer & Inner Astrolabe Gimbal Rings (TorusGeometry)
    const outerRingGeo = new THREE.TorusGeometry(0.95, 0.055, 16, 48);
    const innerRingGeo = new THREE.TorusGeometry(0.68, 0.04, 14, 36);

    // Part 5: Crystal Knowledge Core (OctahedronGeometry)
    const coreGeo = new THREE.OctahedronGeometry(0.42, 1);

    // Part 6: Crown Finial Spire (ConeGeometry)
    const crownGeo = new THREE.ConeGeometry(0.22, 0.65, 8);

    [columnGeo, outerRingGeo, crownGeo].forEach((geo) => {
      if (
        geo.index &&
        geo.attributes.position &&
        geo.attributes.normal &&
        geo.attributes.uv
      ) {
        geo.computeTangents();
      }
    });

    const clickableCores: THREE.Object3D[] = [];
    const monumentGroups: {
      group: THREE.Group;
      outerRing: THREE.Mesh;
      innerRing: THREE.Mesh;
      core: THREE.Mesh;
      crown: THREE.Mesh;
      column: THREE.Mesh;
      metalMat: THREE.MeshPhysicalMaterial;
    }[] = [];

    const entities = (archive.entities || []).slice(0, 24);
    const count = Math.max(entities.length, 1);

    entities.forEach((ent, index) => {
      const group = new THREE.Group();
      const ringIndex = index === 0 ? 0 : Math.ceil(index / 7);
      const posAngle = (index * Math.PI * 2) / Math.min(7, Math.max(1, count - 1));
      const radius = index === 0 ? 0 : ringIndex * 6.5;
      const x = Math.cos(posAngle + ringIndex * 0.4) * radius;
      const z = Math.sin(posAngle + ringIndex * 0.4) * radius;

      group.position.set(x, 0, z);

      // Ground contact shadow plane (offset Y >= 0.02)
      const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
      contactShadow.position.y = 0.02;
      group.add(contactShadow);

      const metalMat = new THREE.MeshPhysicalMaterial({
        color: 0xd4af37,
        metalness: 0.92,
        roughness: 0.18,
        anisotropy: 0.75,
        clearcoat: 0.4,
      });

      const darkStoneMat = new THREE.MeshStandardMaterial({
        color: 0x161922,
        metalness: 0.35,
        roughness: 0.65,
      });

      const coreColor = TYPE_HEX[ent.type] || 0xd4af37;
      const crystalMat = new THREE.MeshPhysicalMaterial({
        color: coreColor,
        metalness: 0.1,
        roughness: 0.12,
        transmission: isSoftwareGl ? 0 : 0.88,
        transparent: true,
        opacity: isSoftwareGl ? 0.75 : 1,
        ior: 1.65,
        thickness: 1.2,
        clearcoat: 1.0,
      });

      const plinth = new THREE.Mesh(plinthGeo, darkStoneMat);
      plinth.castShadow = !isSoftwareGl;
      plinth.receiveShadow = !isSoftwareGl;
      group.add(plinth);

      const column = new THREE.Mesh(columnGeo, metalMat);
      column.position.y = 0.36;
      column.castShadow = !isSoftwareGl;
      group.add(column);

      const outerRing = new THREE.Mesh(outerRingGeo, metalMat);
      outerRing.position.y = 2.55;
      outerRing.castShadow = !isSoftwareGl;
      group.add(outerRing);

      const innerRing = new THREE.Mesh(innerRingGeo, darkStoneMat);
      innerRing.position.y = 2.55;
      group.add(innerRing);

      const core = new THREE.Mesh(coreGeo, crystalMat);
      core.position.y = 2.55;
      core.userData = { entity: ent };
      core.layers.enable(1);
      clickableCores.push(core);
      group.add(core);

      const crown = new THREE.Mesh(crownGeo, metalMat);
      crown.position.y = 3.85;
      group.add(crown);

      scene.add(group);
      monumentGroups.push({
        group,
        outerRing,
        innerRing,
        core,
        crown,
        column,
        metalMat,
      });
    });

    // TubeGeometry Conduits for Entity Connections
    const entityPosMap = new Map<string, THREE.Vector3>();
    entities.forEach((ent, idx) => {
      if (monumentGroups[idx]) {
        entityPosMap.set(ent.id, monumentGroups[idx].group.position.clone());
      }
    });

    const conduitMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      metalness: 0.8,
      roughness: 0.25,
      transparent: true,
      opacity: 0.55,
    });

    (archive.connections || []).slice(0, 36).forEach((conn) => {
      const p1 = entityPosMap.get(conn.sourceId);
      const p2 = entityPosMap.get(conn.targetId);
      if (p1 && p2) {
        const mid = new THREE.Vector3()
          .addVectors(p1, p2)
          .multiplyScalar(0.5);
        mid.y = 2.5 + p1.distanceTo(p2) * 0.14;
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(p1.x, 1.8, p1.z),
          mid,
          new THREE.Vector3(p2.x, 1.8, p2.z)
        );
        const tubeGeo = new THREE.TubeGeometry(curve, 20, 0.03, 6, false);
        const tubeMesh = new THREE.Mesh(tubeGeo, conduitMat);
        scene.add(tubeMesh);
      }
    });

    // InstancedMesh for 64 Orbital Archive Shards (>20 repeated items)
    const shardCount = 64;
    const shardGeo = new THREE.OctahedronGeometry(0.12, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.85,
      roughness: 0.2,
    });
    const shardInstanced = new THREE.InstancedMesh(
      shardGeo,
      shardMat,
      shardCount
    );
    for (let i = 0; i < shardCount; i++) {
      const angle = (i / shardCount) * Math.PI * 2;
      const dist = 10 + (i % 5) * 3.2;
      const y = 1.2 + (i % 4) * 1.4;
      _vec3.set(Math.cos(angle) * dist, y, Math.sin(angle) * dist);
      _quat.setFromEuler(new THREE.Euler(i * 0.3, i * 0.5, 0));
      const s = 0.85 + (i % 3) * 0.15;
      _scale.set(s, s, s);
      _mat4.compose(_vec3, _quat, _scale);
      shardInstanced.setMatrixAt(i, _mat4);
      _color.setHex(i % 2 === 0 ? 0xd4af37 : 0x38bdf8);
      shardInstanced.setColorAt(i, _color);
    }
    shardInstanced.instanceMatrix.needsUpdate = true;
    if (shardInstanced.instanceColor) shardInstanced.instanceColor.needsUpdate = true;
    shardInstanced.computeBoundingSphere();
    scene.add(shardInstanced);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting on Layer 1 (Hover + Click Blueprint Inspection)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const mouse = new THREE.Vector2();

    const handlePointerDown = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects(clickableCores, false);
      if (hits.length > 0) {
        const hitEntity = hits[0].object.userData?.entity as BrainEntity | undefined;
        if (hitEntity) {
          setSelectedEntity(hitEntity);
        }
      }
    };

    const handlePointerMove = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects(clickableCores, false);
      if (hits.length > 0) {
        renderer.domElement.style.cursor = 'pointer';
        const hitEntity = hits[0].object.userData?.entity as BrainEntity | undefined;
        if (hitEntity) {
          setSelectedEntity(hitEntity);
        }
      } else {
        renderer.domElement.style.cursor = 'grab';
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || 680;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Paced Animation Loop (supports software WebGL fenceSync + exponential damping)
    const clock = new THREE.Clock();
    let frameId = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush?.();
      const poll = () => {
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
      const dt = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();
      const expTarget = explodedRef.current;

      const finishHex =
        finishRef.current === 'brushed-gold'
          ? 0xd4af37
          : finishRef.current === 'obsidian-titanium'
          ? 0x64748b
          : 0xe2e8f0;

      for (let i = 0; i < monumentGroups.length; i++) {
        const m = monumentGroups[i];
        m.outerRing.rotation.y = elapsed * 0.45 + i;
        m.outerRing.rotation.x = Math.sin(elapsed * 0.3 + i) * 0.35;
        m.innerRing.rotation.z = -elapsed * 0.65 + i;
        m.core.rotation.y = elapsed * 0.8;

        // Smooth exponential damping for exploded view vertical separation
        const targetCoreY = 2.55 + expTarget * 1.4;
        const targetCrownY = 3.85 + expTarget * 2.5;
        m.core.position.y = THREE.MathUtils.damp(
          m.core.position.y,
          targetCoreY,
          6,
          dt
        );
        m.outerRing.position.y = m.core.position.y;
        m.innerRing.position.y = m.core.position.y;
        m.crown.position.y = THREE.MathUtils.damp(
          m.crown.position.y,
          targetCrownY,
          6,
          dt
        );
        m.metalMat.color.setHex(finishHex);
      }

      if (cameraPresetRef.current) {
        if (cameraPresetRef.current === 'top') {
          _targetPos.set(0, 34, 4);
          _targetLook.set(0, 0, 0);
        } else if (cameraPresetRef.current === 'sanctum') {
          _targetPos.set(0, 5.5, 9.5);
          _targetLook.set(0, 2.5, 0);
        } else {
          _targetPos.set(0, 14, 24);
          _targetLook.set(0, 2, 0);
        }
        camera.position.lerp(_targetPos, 1 - Math.exp(-4.5 * dt));
        controls.target.lerp(_targetLook, 1 - Math.exp(-4.5 * dt));
        if (camera.position.distanceTo(_targetPos) < 0.15) {
          cameraPresetRef.current = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      controls.dispose();
      renderer.dispose();
    };
  }, [archive.entities, archive.connections]);

  return (
    <div className="relative w-full h-[74vh] min-h-[560px] bg-[#06080e] border border-white/10 rounded-sm overflow-hidden">
      {/* Dedicated WebGL Mount Ref (Zero React Sibling Re-render Interference) */}
      <div ref={canvasMountRef} className="w-full h-full" />

      {/* Top-Left Informational Blueprint Overlay on Hover / Click (Static Surface Over WebGL) */}
      <div className="absolute top-4 left-4 bg-[#090c14] border border-gold/30 px-4 py-3.5 rounded-sm max-w-md pointer-events-auto">
        <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-gold">
          3D Architectural Knowledge Sanctum • Interactive Monument Blueprints
        </div>
        {selectedEntity ? (
          <div className="mt-2">
            <div className="flex items-start gap-3">
              <img
                src={
                  selectedEntity.spritePngUrl ||
                  renderDescriptionToTransparentPng(selectedEntity)
                }
                alt={selectedEntity.name}
                referrerPolicy="no-referrer"
                className="w-14 h-14 object-contain shrink-0 drop-shadow-[0_4px_10px_rgba(0,0,0,0.9)]"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-display text-parchment truncate">
                    {selectedEntity.name}
                  </span>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 bg-gold/15 border border-gold/40 text-gold rounded-sm shrink-0">
                    {selectedEntity.type} • {selectedEntity.status}
                  </span>
                </div>
                <p className="text-xs font-mono text-slate-300 line-clamp-3 mt-1 leading-relaxed">
                  {selectedEntity.summary}
                </p>
              </div>
            </div>

            {selectedEntity.invariants && selectedEntity.invariants.length > 0 && (
              <div className="mt-2.5 pt-2 border-t border-white/10">
                <div className="text-[9px] font-mono uppercase tracking-widest text-gold/80 mb-1">
                  Conserved Invariants
                </div>
                <div className="space-y-1">
                  {selectedEntity.invariants.slice(0, 2).map((inv, idx) => (
                    <div key={idx} className="text-[10px] font-mono text-slate-300 truncate">
                      <span className="text-gold">{inv.name}:</span> {inv.rule}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedEntity.components && selectedEntity.components.length > 0 && (
              <div className="mt-2 pt-2 border-t border-white/10">
                <div className="text-[9px] font-mono uppercase tracking-widest text-emerald-400/90 mb-1">
                  What Would Be Built Here (Components)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedEntity.components.slice(0, 4).map((comp, idx) => (
                    <span
                      key={idx}
                      className="text-[9px] font-mono px-1.5 py-0.5 bg-[#121726] border border-white/10 text-parchment rounded-sm"
                    >
                      {comp.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              {onInspectEntity && (
                <button
                  onClick={() => onInspectEntity(selectedEntity)}
                  className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-widest bg-gold/20 border border-gold text-gold rounded-sm cursor-pointer"
                >
                  Open Full Blueprint
                </button>
              )}
              {onOpenFullDoc && selectedEntity.sourceFiles?.[0] && (
                <button
                  onClick={() => onOpenFullDoc(selectedEntity.sourceFiles[0])}
                  className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-widest bg-[#111624] border border-white/20 text-parchment hover:border-gold/50 rounded-sm cursor-pointer"
                >
                  View Full Document
                </button>
              )}
            </div>
          </div>
        ) : (
          <p className="text-xs font-mono text-slate-400 mt-1">
            Hover over or click any 3D monument crystal core to bring up its transparent .PNG representation and informational blueprint.
          </p>
        )}
      </div>

      {/* Unified Collapsible Bottom Control Dock (Zero Side-Panel Clutter, Solid Surface Over WebGL) */}
      <div
        className="absolute left-1/2 -translate-x-1/2 bottom-4 w-[94%] max-w-[900px] transition-transform duration-300"
        style={{
          transform: dockCollapsed
            ? 'translate(-50%, calc(100% - 28px))'
            : 'translate(-50%, 0)',
        }}
      >
        <div className="flex justify-center">
          <button
            onClick={() => setDockCollapsed(!dockCollapsed)}
            className="px-4 py-1 bg-[#0b0e17] border border-b-0 border-gold/40 text-[10px] font-mono uppercase tracking-widest text-gold rounded-t-sm cursor-pointer"
          >
            {dockCollapsed ? '▴ Show Controls (H)' : '▾ Hide Controls (H)'}
          </button>
        </div>

        <div className="bg-[#0b0e17] border border-gold/40 p-3.5 rounded-sm shadow-2xl flex flex-wrap items-center justify-between gap-4">
          {/* Exploded View Slider */}
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
              Explode Assembly
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={explodedFactor}
              onChange={(e) => setExplodedFactor(parseFloat(e.target.value))}
              className="w-28 accent-[#d4af37] cursor-pointer"
            />
          </div>

          {/* Finish Selector */}
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400 mr-1">
              Finish:
            </span>
            {(
              [
                { id: 'brushed-gold', label: 'Brushed Gold' },
                { id: 'obsidian-titanium', label: 'Titanium' },
                { id: 'astral-platinum', label: 'Platinum' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                onClick={() => setFinishPreset(f.id)}
                className={`px-2.5 py-1 text-[10px] font-mono uppercase rounded-sm border cursor-pointer ${
                  finishPreset === f.id
                    ? 'bg-gold/20 border-gold text-gold'
                    : 'bg-[#121726] border-white/10 text-slate-400 hover:text-parchment'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Camera Presets */}
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400 mr-1">
              Camera:
            </span>
            {(
              [
                { id: 'orbit', label: 'Overview' },
                { id: 'sanctum', label: 'Center Core' },
                { id: 'top', label: 'Astrolabe Plan' },
              ] as const
            ).map((cam) => (
              <button
                key={cam.id}
                onClick={() => {
                  setCameraPreset(cam.id);
                  cameraPresetRef.current = cam.id;
                }}
                className={`px-2.5 py-1 text-[10px] font-mono uppercase rounded-sm border cursor-pointer ${
                  cameraPreset === cam.id
                    ? 'bg-gold/20 border-gold text-gold'
                    : 'bg-[#121726] border-white/10 text-slate-400 hover:text-parchment'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
