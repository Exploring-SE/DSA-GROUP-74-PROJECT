import { checkInTicket, listEvents, me } from '../api.js';
import { createQrScanner } from '../qrScanner.js';
import { el } from '../ui.js';

const form = document.querySelector('#checkin-form');
const status = document.querySelector('#checkin-status');
const picker = document.querySelector('#event-picker');
const eventId = document.querySelector('#event-id');
const token = document.querySelector('#ticket-token');
const submit = document.querySelector('#checkin-submit');
const scanButton = document.querySelector('#scan-button');
const stopScanButton = document.querySelector('#stop-scan-button');
const cameraPreview = document.querySelector('#camera-preview');
const scannerStatus = document.querySelector('#scanner-status');
const result = document.querySelector('#checkin-result');
const resultMark = document.querySelector('#checkin-result-mark');
const resultLabel = document.querySelector('#checkin-result-label');
const resultTitle = document.querySelector('#checkin-result-title');
const resultDetail = document.querySelector('#checkin-result-detail');
const resultTime = document.querySelector('#checkin-result-time');
const nextButton = document.querySelector('#checkin-next');
const scannerCanvas = document.createElement('canvas');
const scannerContext = scannerCanvas.getContext('2d', { willReadFrequently: true });

picker.addEventListener('change', () => {
  eventId.value = picker.value;
  token.focus();
});
eventId.addEventListener('input', () => {
  const selected = [...picker.options].find((option) => option.value === eventId.value);
  picker.value = selected ? eventId.value : '';
});

function setPageStatus(message, isError = false) {
  status.textContent = message;
  status.className = `page-status${isError ? ' error' : ''}`;
}

function setScannerStatus(message, type = '') {
  scannerStatus.textContent = message;
  scannerStatus.className = `scanner-status${type ? ` ${type}` : ''}`;
}

function cameraErrorMessage(error) {
  if (error?.code === 'UNSUPPORTED') {
    return 'Camera access is unavailable in this browser. Enter the ticket code manually.';
  }
  if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError') {
    return 'Camera permission was denied. Allow camera access or enter the ticket code manually.';
  }
  if (error?.name === 'NotFoundError' || error?.name === 'DevicesNotFoundError') {
    return 'No camera was found. Enter the ticket code manually.';
  }
  if (error?.name === 'NotReadableError' || error?.name === 'TrackStartError') {
    return 'The camera is busy or unavailable. Close other camera apps or enter the ticket code manually.';
  }
  return 'Camera scanning could not start. Enter the ticket code manually.';
}

function decodeCameraFrame(video) {
  if (!scannerContext || !video.videoWidth || !video.videoHeight) return '';
  const maxDimension = 960;
  const scale = Math.min(1, maxDimension / Math.max(video.videoWidth, video.videoHeight));
  const width = Math.max(1, Math.round(video.videoWidth * scale));
  const height = Math.max(1, Math.round(video.videoHeight * scale));
  if (scannerCanvas.width !== width || scannerCanvas.height !== height) {
    scannerCanvas.width = width;
    scannerCanvas.height = height;
  }
  scannerContext.drawImage(video, 0, 0, width, height);
  const image = scannerContext.getImageData(0, 0, width, height);
  const decoded = globalThis.jsQR?.(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' });
  return typeof decoded?.data === 'string' ? decoded.data.trim() : '';
}

const scanner = createQrScanner({
  video: cameraPreview,
  decoder: decodeCameraFrame,
  onDetected: (value) => {
    token.value = value;
    setScannerStatus('QR code decoded. Review the event and ticket code, then confirm check-in.');
    token.focus();
    scanButton.disabled = false;
    stopScanButton.hidden = true;
  },
  onError: (error) => {
    setScannerStatus(cameraErrorMessage(error), 'error');
    scanButton.disabled = false;
    stopScanButton.hidden = true;
  },
});

function stopCamera(message = '') {
  scanner.stop();
  stopScanButton.hidden = true;
  scanButton.disabled = false;
  if (message) setScannerStatus(message);
}

async function startCamera() {
  if (scanner.running || scanner.starting) return;
  if (!scannerContext || typeof globalThis.jsQR !== 'function') {
    setScannerStatus('QR camera decoding is unavailable here. Enter the ticket code manually.', 'error');
    return;
  }
  scanButton.disabled = true;
  setScannerStatus('Preparing the camera...');
  const started = await scanner.start();
  if (started) {
    stopScanButton.hidden = false;
    setScannerStatus('Point the rear camera at the attendee QR code.');
  }
}

scanButton.addEventListener('click', startCamera);
stopScanButton.addEventListener('click', () => {
  stopCamera('Camera scan stopped. Enter the ticket code manually or scan again.');
});
window.addEventListener('pagehide', () => stopCamera());

function displayTime(value) {
  return value ? new Date(value).toLocaleString() : 'Time unavailable for this older booking';
}

function showResult({ tone, label, title, detail, time = '', keepForm = true }) {
  result.className = `checkin-result ${tone}`;
  resultMark.textContent = tone === 'success' ? '✓' : '!';
  resultLabel.textContent = label;
  resultTitle.textContent = title;
  resultDetail.textContent = detail;
  resultTime.textContent = time;
  result.hidden = false;
  form.hidden = !keepForm;
  result.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function clearResult() {
  result.hidden = true;
  result.className = 'checkin-result';
  resultDetail.textContent = '';
  resultTime.textContent = '';
}

nextButton.addEventListener('click', () => {
  stopCamera();
  clearResult();
  form.hidden = false;
  token.value = '';
  setPageStatus('Ready for the next attendee.');
  setScannerStatus('Use the camera, or enter the ticket code manually below.');
  token.focus();
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submit.disabled) return;
  if (scanner.running || scanner.starting) stopCamera();
  clearResult();
  submit.disabled = true;
  setPageStatus('Checking ticket...');
  try {
    const checkedIn = await checkInTicket({ eventId: eventId.value.trim(), token: token.value.trim() });
    const checkedInAt = displayTime(checkedIn.checkedInAt);
    setPageStatus(`Ticket admitted at ${checkedInAt}.`);
    showResult({
      tone: 'success',
      label: 'Check-in complete',
      title: 'Ticket admitted',
      detail: 'This attendee is cleared to enter.',
      time: `Checked in at ${checkedInAt}`,
      keepForm: false,
    });
  } catch (error) {
    if (error.code === 'DUPLICATE') {
      const original = displayTime(error.checkedInAt);
      setPageStatus(`Already checked in at ${original}.`, true);
      showResult({
        tone: 'warning',
        label: 'No new admission',
        title: 'Already checked in',
        detail: 'This ticket was already admitted and cannot be used again.',
        time: `Original check-in: ${original}`,
      });
    } else if (error.status === 401 || error.status === 403) {
      setPageStatus('Sign in with an authorized staff account.', true);
      showResult({
        tone: 'error',
        label: 'Staff access required',
        title: 'Check-in unavailable',
        detail: 'Sign in with an authorized staff account to continue.',
        keepForm: false,
      });
    } else if (error.status === 429) {
      const message = `Too many scans. Try again in ${error.retryAfter ?? 'a few'} seconds.`;
      setPageStatus(message, true);
      showResult({ tone: 'warning', label: 'Please wait', title: 'Scan limit reached', detail: message });
    } else {
      const message = error.status && error.status < 500
        ? error.message
        : 'Check-in could not be confirmed. Submit the same token to check whether it was used.';
      setPageStatus(message, true);
      showResult({ tone: 'error', label: 'Check-in not completed', title: 'Ticket not admitted', detail: message });
    }
  } finally {
    submit.disabled = false;
    token.select();
  }
});

async function initialize() {
  try {
    const user = await me();
    if (user.role !== 'staff') {
      setPageStatus('Check-in is available to staff only.', true);
      return;
    }
  } catch (error) {
    setPageStatus(error.status === 401
      ? 'Sign in with an authorized staff account.'
      : 'Could not verify your staff session. Reload to try again.', true);
    return;
  }
  form.hidden = false;
  try {
    for (const event of await listEvents()) {
      picker.append(el('option', { text: event.title, value: event.id }));
    }
    setPageStatus('Start with the event, then scan or enter the ticket code.');
  } catch {
    setPageStatus('Event list unavailable. Enter the event ID manually to continue.', true);
  }
}

initialize();
