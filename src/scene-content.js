import * as THREE from 'three';

export function createSceneContent(anchorGroup, scene) {
  const ambientLight = new THREE.AmbientLight(0xffffff, 1.5);
  const directionalLight = new THREE.DirectionalLight(0xffffff, 2);
  directionalLight.position.set(1, 2, 1.5);
  scene.add(ambientLight, directionalLight);

  const geometry = new THREE.BoxGeometry(0.5, 0.5, 0.5);
  const material = new THREE.MeshStandardMaterial({
    color: 0x4f7cff,
    metalness: 0.25,
    roughness: 0.35,
  });
  const cube = new THREE.Mesh(geometry, material);
  cube.position.set(0, 0, 0.25);

  const edges = new THREE.EdgesGeometry(geometry);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 })
  );
  cube.add(line);

  anchorGroup.add(cube);
  return cube;
}
