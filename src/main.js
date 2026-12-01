import './style.css';
import { startHandTracking } from './hand-tracker.js';
import { startImageTracking } from './image-tracker.js';

const container = document.querySelector('#ar-container');
const statusEl = document.querySelector('#status');
const startBtn = document.querySelector('#start-btn');
const flipBtn = document.querySelector('#flip-btn');
const stopBtn = document.querySelector('#stop-btn');
const modeButtons = document.querySelectorAll('.mode-btn');

const TARGET_SRC = '/targets/targets.mind';

let currentMode = 'hand';
let activeSession = null;
let isBusy = false;

function setStatus(message) {
  statusEl.textContent = message;
}

function getReadyMessage(mode) {
  return mode === 'hand'
    ? 'Ready to start Palm Tracking'
    : 'Ready to start Image Target tracking';
}

function updateModeButtons() {
  modeButtons.forEach((btn) => {
    const isActive = btn.dataset.mode === currentMode;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
}

function setControlsDisabled(disabled) {
  startBtn.disabled = disabled;
  flipBtn.disabled = disabled;
  stopBtn.disabled = disabled;
  modeButtons.forEach((btn) => {
    btn.disabled = disabled;
  });
}

async function diagnoseCameraFailure() {
  if (!navigator.mediaDevices?.getUserMedia) {
    return 'Camera API unavailable. Open this HTTPS page (or localhost) in Chrome, Safari, or Edge.';
  }

  try {
    if (navigator.permissions?.query) {
      const perm = await navigator.permissions.query({ name: 'camera' });
      if (perm.state === 'denied') {
        return 'Camera permission is denied. Allow camera access in your browser site settings and reload.';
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

  return 'Could not connect to camera. Check browser camera permissions or close other apps using the webcam.';
}

async function startAR() {
  if (isBusy) return;
  isBusy = true;
  setControlsDisabled(true);

  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        'Camera API unavailable in this browser/context. Open this HTTPS page (or localhost) in Chrome, Safari, or Edge.'
      );
    }

    if (activeSession) {
      activeSession.stop();
      activeSession = null;
    }

    activeSession =
      currentMode === 'hand'
        ? await startHandTracking({ container, onStatus: setStatus })
        : await startImageTracking({
            container,
            targetSrc: TARGET_SRC,
            onStatus: setStatus,
          });

    startBtn.hidden = true;
    flipBtn.hidden = false;
    stopBtn.hidden = false;
  } catch (error) {
    console.error('Failed to start AR:', error);
    activeSession = null;
    const message = error?.message || (await diagnoseCameraFailure());
    setStatus(message);
    startBtn.hidden = false;
    flipBtn.hidden = true;
    stopBtn.hidden = true;
  } finally {
    isBusy = false;
    setControlsDisabled(false);
  }
}

function stopAR() {
  if (activeSession) {
    activeSession.stop();
    activeSession = null;
  }

  flipBtn.hidden = true;
  stopBtn.hidden = true;
  startBtn.hidden = false;
  setStatus('AR session stopped');
}

async function switchMode(nextMode) {
  if (isBusy || nextMode === currentMode) return;
  currentMode = nextMode;
  updateModeButtons();

  if (activeSession) {
    stopAR();
    await startAR();
  } else {
    setStatus(getReadyMessage(currentMode));
  }
}

async function flipCamera() {
  if (!activeSession || isBusy) return;
  isBusy = true;
  setControlsDisabled(true);
  try {
    await activeSession.switchCamera();
  } catch (error) {
    console.error('Failed to switch camera:', error);
    setStatus(error?.message || 'Could not switch camera');
  } finally {
    isBusy = false;
    setControlsDisabled(false);
  }
}

modeButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    switchMode(btn.dataset.mode);
  });
});

startBtn.addEventListener('click', startAR);
flipBtn.addEventListener('click', flipCamera);
stopBtn.addEventListener('click', stopAR);
