export function createQrScanner({
  video,
  decoder,
  mediaDevices = globalThis.navigator?.mediaDevices,
  requestFrame = globalThis.requestAnimationFrame?.bind(globalThis) ?? ((callback) => setTimeout(callback, 0)),
  cancelFrame = globalThis.cancelAnimationFrame?.bind(globalThis) ?? clearTimeout,
  onDetected = () => {},
  onError = () => {},
} = {}) {
  let stream = null;
  let frameId = null;
  let generation = 0;
  let starting = false;
  let running = false;

  function stop() {
    generation += 1;
    running = false;
    starting = false;
    if (frameId !== null) cancelFrame(frameId);
    frameId = null;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
    }
    stream = null;
    if (video) {
      video.srcObject = null;
      video.hidden = true;
    }
  }

  async function scanFrame(scanGeneration) {
    if (!running || scanGeneration !== generation) return;
    try {
      const decoded = decoder(video);
      const value = typeof decoded === 'string' ? decoded.trim() : decoded?.data?.trim?.() ?? '';
      if (value) {
        stop();
        await onDetected(value);
        return;
      }
    } catch (error) {
      stop();
      onError(error);
      return;
    }
    if (running && scanGeneration === generation) {
      frameId = requestFrame(() => scanFrame(scanGeneration));
    }
  }

  async function start() {
    if (running || starting) return false;
    if (!mediaDevices?.getUserMedia) {
      const error = new Error('Camera access is unavailable in this browser.');
      error.code = 'UNSUPPORTED';
      onError(error);
      return false;
    }

    starting = true;
    const startGeneration = ++generation;
    let nextStream;
    try {
      nextStream = await mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      if (startGeneration !== generation) {
        for (const track of nextStream.getTracks()) track.stop();
        return false;
      }
      stream = nextStream;
      running = true;
      video.srcObject = stream;
      video.hidden = false;
      await video.play?.();
      frameId = requestFrame(() => scanFrame(startGeneration));
      return true;
    } catch (error) {
      if (nextStream) for (const track of nextStream.getTracks()) track.stop();
      if (startGeneration === generation) stop();
      onError(error);
      return false;
    } finally {
      starting = false;
    }
  }

  return {
    start,
    stop,
    get running() { return running; },
    get starting() { return starting; },
  };
}
