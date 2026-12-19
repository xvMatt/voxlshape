import * as THREE from 'three';
import { EnvMapPreset } from '../types/voxel';

/**
 * Generates lightweight procedural HDR-like environment textures via PMREMGenerator
 * so metal, chrome, glass, and clearcoat voxels show crisp studio reflections with
 * zero external HDRI downloads and instant switching.
 */
export function buildProceduralEnvTexture(
  renderer: THREE.WebGLRenderer,
  preset: EnvMapPreset
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  const panels: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    size: [number, number];
    color: number;
    intensity: number;
  }> =
    preset === 'warm_sun'
      ? [
          { pos: [0, 12, 0], rot: [Math.PI / 2, 0, 0], size: [26, 26], color: 0xffe4b5, intensity: 2.2 },
          { pos: [14, 7, 10], rot: [0, -Math.PI * 0.75, 0], size: [12, 8], color: 0xffc87a, intensity: 4.5 },
          { pos: [-14, 4, -8], rot: [0, Math.PI * 0.3, 0], size: [16, 12], color: 0x9fc4ff, intensity: 1.5 },
          { pos: [0, -10, 0], rot: [-Math.PI / 2, 0, 0], size: [30, 30], color: 0x6b5642, intensity: 0.7 },
        ]
      : preset === 'cool_sky'
      ? [
          { pos: [0, 12, 0], rot: [Math.PI / 2, 0, 0], size: [28, 28], color: 0xaad4ff, intensity: 2.8 },
          { pos: [12, 9, 12], rot: [0, -Math.PI * 0.75, 0], size: [10, 10], color: 0xffffff, intensity: 3.4 },
          { pos: [-14, 5, 0], rot: [0, Math.PI / 2, 0], size: [16, 12], color: 0x72b6f5, intensity: 2.0 },
          { pos: [0, -10, 0], rot: [-Math.PI / 2, 0, 0], size: [30, 30], color: 0x3b4d63, intensity: 0.65 },
        ]
      : preset === 'neon_dark'
      ? [
          { pos: [0, 12, 0], rot: [Math.PI / 2, 0, 0], size: [20, 20], color: 0x1e293b, intensity: 1.1 },
          { pos: [12, 4, 8], rot: [0, -Math.PI * 0.6, 0], size: [10, 6], color: 0x38bdf8, intensity: 5.0 },
          { pos: [-12, 5, -6], rot: [0, Math.PI * 0.3, 0], size: [10, 6], color: 0xe879f9, intensity: 4.5 },
          { pos: [0, -10, 0], rot: [-Math.PI / 2, 0, 0], size: [28, 28], color: 0x0f172a, intensity: 0.35 },
        ]
      : // studio (default)
        [
          { pos: [0, 12, 0], rot: [Math.PI / 2, 0, 0], size: [22, 22], color: 0xffffff, intensity: 2.6 },
          { pos: [14, 6, 10], rot: [0, -Math.PI * 0.7, 0], size: [12, 10], color: 0xfff5e6, intensity: 3.2 },
          { pos: [-14, 6, -4], rot: [0, Math.PI * 0.45, 0], size: [14, 10], color: 0xcbe2ff, intensity: 2.2 },
          { pos: [0, -10, 0], rot: [-Math.PI / 2, 0, 0], size: [30, 30], color: 0x3e4656, intensity: 0.6 },
        ];

  const disposables: Array<{ dispose: () => void }> = [];
  for (const p of panels) {
    const geo = new THREE.PlaneGeometry(p.size[0], p.size[1]);
    const col = new THREE.Color(p.color).multiplyScalar(p.intensity);
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
    mesh.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
    envScene.add(mesh);
    disposables.push(geo, mat);
  }

  const target = pmrem.fromScene(envScene, 0.035);
  disposables.forEach((d) => d.dispose());
  pmrem.dispose();
  return target.texture;
}
