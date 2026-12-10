import * as THREE from 'three';

export function setupApartmentLighting(scene: THREE.Scene): void {
  // Deep twilight indigo-violet exterior matching kitchen level reference
  scene.background = new THREE.Color('#19162e');
  scene.fog = new THREE.Fog('#19162e', 24, 44);

  // Balanced twilight sky / warm interior floor fill
  const hemiLight = new THREE.HemisphereLight('#7d7bbd', '#44322d', 0.42);
  hemiLight.position.set(0, 14, 0);
  scene.add(hemiLight);

  // Normalized golden-hour key sunlight pouring diagonally through the left window
  const sunLight = new THREE.DirectionalLight('#ffc378', 1.32);
  sunLight.position.set(-10.5, 9.2, 2.2);
  sunLight.target.position.set(0.5, 0, 0);
  scene.add(sunLight.target);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 28;
  const d = 10.5;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.02;
  sunLight.shadow.radius = 2.8;
  scene.add(sunLight);

  // Soft warm hanging pendant light over dining / checkout center
  const pendantLight = new THREE.PointLight('#ffcf86', 1.15, 10, 2.0);
  pendantLight.position.set(1.0, 3.0, 0.7);
  scene.add(pendantLight);

  // Subtle warm under-cabinet accent along back wall
  const underCabinetLight = new THREE.PointLight('#ffb357', 0.85, 7, 2.0);
  underCabinetLight.position.set(-0.8, 1.95, -3.55);
  scene.add(underCabinetLight);

  // Gentle cool twilight rim light from back-right side
  const rimLight = new THREE.DirectionalLight('#7c7ae6', 0.34);
  rimLight.position.set(9, 7, -8);
  scene.add(rimLight);
}
