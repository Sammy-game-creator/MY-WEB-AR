import * as THREE from 'three';
import { MindARThree } from 'mind-ar/dist/mindar-image-three.prod.js';
import { createSceneContent } from './scene-content.js';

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

export async function startImageTracking({ container, targetSrc, onStatus }) {
  onStatus('Checking target file and camera...');
  await verifyTargetFile(targetSrc);

  const mindarThree = new MindARThree({
    container,
    imageTargetSrc: targetSrc,
  });

  const cleanup = () => {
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
    container.replaceChildren();
    document.querySelectorAll('.mindar-ui-overlay').forEach((el) => el.remove());
  };

  try {
    const { renderer, scene, camera } = mindarThree;
    const anchor = mindarThree.addAnchor(0);

    // MindAR@1.2.5 replaces anchor.group.matrix with matrixAutoUpdate=false without
    // flagging matrixWorldNeedsUpdate, so Three.js r162+ skips updating matrixWorld.
    anchor.onTargetFound = () => {
      anchor.group.matrixWorldNeedsUpdate = true;
      onStatus('Target found — tracking active');
    };
    anchor.onTargetUpdate = () => {
      anchor.group.matrixWorldNeedsUpdate = true;
    };
    anchor.onTargetLost = () => onStatus('Point camera at your image target');

    const cube = createSceneContent(anchor.group, scene);

    await mindarThree.start();
    onStatus('Point camera at your image target');

    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      const delta = clock.getDelta();
      cube.rotation.x += delta * 0.8;
      cube.rotation.y += delta * 1.1;
      renderer.render(scene, camera);
    });

    return {
      stop: cleanup,
      switchCamera: () => {
        mindarThree.switchCamera();
      },
    };
  } catch (error) {
    cleanup();
    throw error;
  }
}
