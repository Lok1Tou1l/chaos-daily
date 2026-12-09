import * as THREE from 'three';

export function setupApartmentLighting(scene: THREE.Scene): void {
  scene.background = new THREE.Color('#212533');
  scene.fog = new THREE.Fog('#212533', 20, 38);

  // Cool sky / warm floor bounce hemisphere fill
  const hemiLight = new THREE.HemisphereLight('#d6e6ff', '#5e4b3c', 0.85);
  hemiLight.position.set(0, 14, 0);
  scene.add(hemiLight);

  // Warm key sun light casting soft shadows across kitchen & dining nook
  const keyLight = new THREE.DirectionalLight('#fff2dc', 2.05);
  keyLight.position.set(7.5, 13.5, 8.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.width = 2048;
  keyLight.shadow.mapSize.height = 2048;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 32;
  const d = 11.5;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  keyLight.shadow.radius = 3;
  scene.add(keyLight);

  // Cool-tinted fill light from left window side (no shadow)
  const fillLight = new THREE.DirectionalLight('#bfd7ff', 0.65);
  fillLight.position.set(-9, 7, 4);
  scene.add(fillLight);

  // Subtle rim / backlight to pop character silhouettes
  const rimLight = new THREE.DirectionalLight('#ffe4c4', 0.55);
  rimLight.position.set(0, 8, -10);
  scene.add(rimLight);
}
