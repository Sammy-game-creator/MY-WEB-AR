import * as THREE from 'three';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { createSceneContent } from './scene-content.js';

const WASM_BASE_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm';
const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const PALM_LANDMARK_INDICES = [0, 5, 9, 13, 17];
const TARGET_PLANE_DEPTH = 3;

let cachedLandmarker = null;

async function getHandLandmarker() {
  if (cachedLandmarker) return cachedLandmarker;

  const vision = await FilesetResolver.forVisionTasks(WASM_BASE_URL);
  const baseOptions = { modelAssetPath: HAND_MODEL_URL };

  try {
    cachedLandmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: { ...baseOptions, delegate: 'GPU' },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  } catch {
    cachedLandmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: { ...baseOptions, delegate: 'CPU' },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  }

  return cachedLandmarker;
}

function getCoverLayout(containerWidth, containerHeight, videoWidth, videoHeight) {
  const videoAspect = videoWidth / videoHeight;
  const containerAspect = containerWidth / containerHeight;

  let displayWidth;
  let displayHeight;
  if (videoAspect > containerAspect) {
    displayHeight = containerHeight;
    displayWidth = displayHeight * videoAspect;
  } else {
    displayWidth = containerWidth;
    displayHeight = displayWidth / videoAspect;
  }

  return {
    displayWidth,
    displayHeight,
    offsetX: (containerWidth - displayWidth) / 2,
    offsetY: (containerHeight - displayHeight) / 2,
  };
}

function toThreeVec(lm, mirrorX) {
  return new THREE.Vector3(mirrorX ? -lm.x : lm.x, -lm.y, -lm.z);
}

export async function startHandTracking({ container, facingMode = 'environment', onStatus }) {
  let currentFacing = facingMode;
  let stream = null;
  let rafId = null;
  let disposed = false;

  const video = document.createElement('video');
  video.setAttribute('autoplay', '');
  video.setAttribute('muted', '');
  video.setAttribute('playsinline', '');
  video.muted = true;
  video.style.position = 'absolute';
  video.style.zIndex = '-2';

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.style.position = 'absolute';
  renderer.domElement.style.left = '0px';
  renderer.domElement.style.top = '0px';

  container.replaceChildren(video, renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 0, 0);

  const anchorGroup = new THREE.Group();
  anchorGroup.visible = false;
  scene.add(anchorGroup);

  const cube = createSceneContent(anchorGroup, scene);

  const updateLayout = () => {
    const cw = container.clientWidth || window.innerWidth;
    const ch = container.clientHeight || window.innerHeight;
    camera.aspect = cw / ch;
    camera.updateProjectionMatrix();
    renderer.setSize(cw, ch);

    if (video.videoWidth && video.videoHeight) {
      const { displayWidth, displayHeight, offsetX, offsetY } = getCoverLayout(
        cw,
        ch,
        video.videoWidth,
        video.videoHeight
      );
      video.style.width = `${displayWidth}px`;
      video.style.height = `${displayHeight}px`;
      video.style.left = `${offsetX}px`;
      video.style.top = `${offsetY}px`;
    }
    video.style.transform = currentFacing === 'user' ? 'scaleX(-1)' : '';
  };

  window.addEventListener('resize', updateLayout);

  const openCamera = async (mode) => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      stream = null;
    }

    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: mode },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    });

    video.srcObject = stream;
    await new Promise((resolve) => {
      if (video.readyState >= 1 && video.videoWidth > 0) {
        resolve();
        return;
      }
      video.addEventListener('loadedmetadata', resolve, { once: true });
    });
    await video.play();
    updateLayout();
  };

  const stop = () => {
    disposed = true;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    window.removeEventListener('resize', updateLayout);
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      stream = null;
    }
    renderer.dispose();
    container.replaceChildren();
  };

  try {
    onStatus('Loading hand tracking model...');
    const [landmarker] = await Promise.all([getHandLandmarker(), openCamera(currentFacing)]);

    if (disposed) return { stop, switchCamera: () => {} };

    onStatus('Show your palm to the camera');

    const targetPos = new THREE.Vector3();
    const targetQuat = new THREE.Quaternion();
    const targetScale = new THREE.Vector3(1, 1, 1);
    const basisMatrix = new THREE.Matrix4();
    const upVec = new THREE.Vector3();
    const acrossVec = new THREE.Vector3();
    const normalVec = new THREE.Vector3();
    const rightVec = new THREE.Vector3();

    const clock = new THREE.Clock();
    let lastVideoTime = -1;
    let lastTimestampMs = 0;
    let wasTracking = false;

    const tick = () => {
      if (disposed) return;

      const delta = clock.getDelta();
      const cw = container.clientWidth || window.innerWidth;
      const ch = container.clientHeight || window.innerHeight;

      if (video.readyState >= 2 && video.videoWidth > 0 && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        const now = performance.now();
        const timestamp = now > lastTimestampMs ? now : lastTimestampMs + 1;
        lastTimestampMs = timestamp;

        const results = landmarker.detectForVideo(video, timestamp);
        const landmarks = results.landmarks?.[0];
        const worldLandmarks = results.worldLandmarks?.[0];

        if (landmarks && worldLandmarks) {
          const mirrorX = currentFacing === 'user';
          const { displayWidth, displayHeight, offsetX, offsetY } = getCoverLayout(
            cw,
            ch,
            video.videoWidth,
            video.videoHeight
          );

          let avgX = 0;
          let avgY = 0;
          for (const idx of PALM_LANDMARK_INDICES) {
            const lx = mirrorX ? 1 - landmarks[idx].x : landmarks[idx].x;
            avgX += lx;
            avgY += landmarks[idx].y;
          }
          avgX /= PALM_LANDMARK_INDICES.length;
          avgY /= PALM_LANDMARK_INDICES.length;

          const px = offsetX + avgX * displayWidth;
          const py = offsetY + avgY * displayHeight;
          const ndcX = (px / cw) * 2 - 1;
          const ndcY = -(py / ch) * 2 + 1;

          const halfH =
            TARGET_PLANE_DEPTH * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
          const halfW = halfH * camera.aspect;
          targetPos.set(ndcX * halfW, ndcY * halfH, -TARGET_PLANE_DEPTH);

          // Scale cube proportionally to apparent palm width/height on screen.
          const p0x = (mirrorX ? 1 - landmarks[0].x : landmarks[0].x) * displayWidth;
          const p0y = landmarks[0].y * displayHeight;
          const p9x = (mirrorX ? 1 - landmarks[9].x : landmarks[9].x) * displayWidth;
          const p9y = landmarks[9].y * displayHeight;
          const p5x = (mirrorX ? 1 - landmarks[5].x : landmarks[5].x) * displayWidth;
          const p5y = landmarks[5].y * displayHeight;
          const p17x = (mirrorX ? 1 - landmarks[17].x : landmarks[17].x) * displayWidth;
          const p17y = landmarks[17].y * displayHeight;

          const palmSpanPx = Math.max(
            Math.hypot(p9x - p0x, p9y - p0y),
            Math.hypot(p5x - p17x, p5y - p17y)
          );
          const worldScale = THREE.MathUtils.clamp(
            (palmSpanPx / ch) * halfH * 1.8,
            0.25,
            2.2
          );
          targetScale.setScalar(worldScale);

          // Derive 3D palm orientation from metric world landmarks.
          const wrist = toThreeVec(worldLandmarks[0], mirrorX);
          const indexMcp = toThreeVec(worldLandmarks[5], mirrorX);
          const middleMcp = toThreeVec(worldLandmarks[9], mirrorX);
          const pinkyMcp = toThreeVec(worldLandmarks[17], mirrorX);

          upVec.subVectors(middleMcp, wrist).normalize();
          acrossVec.subVectors(indexMcp, pinkyMcp).normalize();
          normalVec.crossVectors(acrossVec, upVec).normalize();
          if (normalVec.z < 0) {
            normalVec.negate();
          }
          rightVec.crossVectors(upVec, normalVec).normalize();
          basisMatrix.makeBasis(rightVec, upVec, normalVec);
          targetQuat.setFromRotationMatrix(basisMatrix);

          if (!wasTracking) {
            anchorGroup.position.copy(targetPos);
            anchorGroup.quaternion.copy(targetQuat);
            anchorGroup.scale.copy(targetScale);
            anchorGroup.visible = true;
            wasTracking = true;
            onStatus('Palm detected — tracking active');
          } else {
            const smooth = 1 - Math.exp(-delta * 16);
            anchorGroup.position.lerp(targetPos, smooth);
            anchorGroup.quaternion.slerp(targetQuat, smooth);
            anchorGroup.scale.lerp(targetScale, smooth);
          }
        } else if (wasTracking) {
          anchorGroup.visible = false;
          wasTracking = false;
          onStatus('Show your palm to the camera');
        }
      }

      cube.rotation.x += delta * 0.8;
      cube.rotation.y += delta * 1.1;
      renderer.render(scene, camera);

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return {
      stop,
      switchCamera: async () => {
        currentFacing = currentFacing === 'environment' ? 'user' : 'environment';
        onStatus('Switching camera...');
        await openCamera(currentFacing);
        onStatus(wasTracking ? 'Palm detected — tracking active' : 'Show your palm to the camera');
      },
    };
  } catch (error) {
    stop();
    throw error;
  }
}
