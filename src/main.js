import './style.css';
import * as THREE from 'three';
import { MindARThree } from 'mind-ar/dist/mindar-image-three.prod.js';

const container = document.querySelector('#ar-container');
const statusEl = document.querySelector('#status');
const startBtn = document.querySelector('#start-btn');
const stopBtn = document.querySelector('#stop-btn');

const TARGET_SRC = '/targets/targets.mind';

let mindarThree = null;
let cube = null;

function setStatus(message) {
  statusEl.textContent = message;
}

function createSceneContent(anchorGroup, scene) {
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
  const directionalLight = new THREE.DirectionalLight(0xffffff, 1.2);
  directionalLight.position.set(1, 2, 1.5);
  scene.add(ambientLight, directionalLight);

  const geometry = new THREE.BoxGeometry(0.5, 0.5, 0.5);
  const material = new THREE.MeshStandardMaterial({
    color: 0x4f7cff,
    metalness: 0.25,
    roughness: 0.35,
  });
  cube = new THREE.Mesh(geometry, material);
  cube.position.set(0, 0, 0.25);

  anchorGroup.add(cube);
}

async function verifyTargetFile(url) {
  const response = await fetch(url);
  const contentType = response.headers.get('content-type') || '';
  if (!response.ok || contentType.includes('text/html')) {
    throw new Error(
      `Missing "${url}". Compile an image target to public/targets/targets.mind first.`
    );
  }
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength === 0) {
    throw new Error(`Target file "${url}" is empty.`);
  }
}

async function diagnoseCameraFailure() {
  if (!navigator.mediaDevices?.getUserMedia) {
    return 'Camera API unavailable. Open http://localhost:5173/ in Chrome/Edge (or HTTPS on mobile).';
  }

  try {
    if (navigator.permissions?.query) {
      const perm = await navigator.permissions.query({ name: 'camera' });
      if (perm.state === 'denied') {
        return 'Camera permission is denied. Allow camera access in your browser site settings (or open http://localhost:5173/ in Chrome/Edge).';
      }
    }
    const devices = await navigator.mediaDevices.enumerateDevices();
    const hasCamera = devices.some((d) => d.kind === 'videoinput');
    if (!hasCamera) {
      return 'No camera detected on this device.';
    }
  } catch {
    // Fall through to generic camera failure message.
  }

  return 'Could not connect to camera. Check camera permissions, close other apps using the webcam, or open http://localhost:5173/ in Chrome/Edge.';
}

function cleanupMindAR() {
  if (mindarThree) {
    try {
      mindarThree.renderer?.setAnimationLoop(null);
      if (mindarThree.controller && mindarThree.video?.srcObject) {
        mindarThree.stop();
      } else if (mindarThree.video?.srcObject) {
        mindarThree.video.srcObject.getTracks().forEach((track) => track.stop());
      }
    } catch {
      // Ignore cleanup errors if initialization failed partway.
    }
    mindarThree = null;
  }
  cube = null;
  container.replaceChildren();
  document.querySelectorAll('.mindar-ui-overlay').forEach((el) => el.remove());
}

async function startAR() {
  startBtn.disabled = true;
  setStatus('Checking target file and camera...');

  try {
    await verifyTargetFile(TARGET_SRC);

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        'Camera API unavailable in this browser/context. Open http://localhost:5173/ in Chrome/Edge (or HTTPS on mobile).'
      );
    }

    mindarThree = new MindARThree({
      container,
      imageTargetSrc: TARGET_SRC,
    });

    const { renderer, scene, camera } = mindarThree;
    const anchor = mindarThree.addAnchor(0);

    anchor.onTargetFound = () => setStatus('Target found — tracking active');
    anchor.onTargetLost = () => setStatus('Point camera at your image target');

    createSceneContent(anchor.group, scene);

    await mindarThree.start();

    startBtn.hidden = true;
    stopBtn.hidden = false;
    setStatus('Point camera at your image target');

    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      const delta = clock.getDelta();
      if (cube) {
        cube.rotation.x += delta * 0.8;
        cube.rotation.y += delta * 1.1;
      }
      renderer.render(scene, camera);
    });
  } catch (error) {
    console.error('Failed to start MindAR:', error);
    cleanupMindAR();
    const message = error?.message || (await diagnoseCameraFailure());
    setStatus(message);
    startBtn.disabled = false;
  }
}

function stopAR() {
  cleanupMindAR();

  stopBtn.hidden = true;
  startBtn.hidden = false;
  startBtn.disabled = false;
  setStatus('AR session stopped');
}

startBtn.addEventListener('click', startAR);
stopBtn.addEventListener('click', stopAR);
