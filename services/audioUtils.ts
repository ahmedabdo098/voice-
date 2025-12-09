
// Decodes a base64 string into a Uint8Array
export function decodeBase64(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

// Decodes raw PCM data into an AudioBuffer usable by the Web Audio API
export async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number = 24000,
  numChannels: number = 1
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

function writeString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

export function createWavBlob(samples: Int16Array, sampleRate: number = 24000): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, samples.length * 2, true);

  const pcmData = new Int16Array(buffer, 44);
  pcmData.set(samples);

  return new Blob([buffer], { type: 'audio/wav' });
}

function audioBufferToInt16(audioBuffer: AudioBuffer): Int16Array {
  const channelData = audioBuffer.getChannelData(0); 
  const samples = new Int16Array(channelData.length);
  for (let i = 0; i < channelData.length; i++) {
    const s = Math.max(-1, Math.min(1, channelData[i]));
    samples[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
  }
  return samples;
}

export function convertBufferToWavBlob(audioBuffer: AudioBuffer): Blob {
  const samples = audioBufferToInt16(audioBuffer);
  return createWavBlob(samples, audioBuffer.sampleRate);
}

// Renders audio with effects for download
export async function renderProcessedAudio(
  originalBuffer: AudioBuffer,
  settings: {
    playbackRate: number;
    echoEnabled: boolean;
    radioEnabled: boolean;
  }
): Promise<Blob> {
  // Approximate new duration
  const tailSeconds = settings.echoEnabled ? 2.0 : 0.1;
  const newDuration = (originalBuffer.duration / settings.playbackRate) + tailSeconds; 
  
  const sampleRate = originalBuffer.sampleRate;
  const length = Math.ceil(newDuration * sampleRate);
  
  const offlineCtx = new OfflineAudioContext(1, length, sampleRate);
  
  const source = offlineCtx.createBufferSource();
  source.buffer = originalBuffer;
  source.playbackRate.value = settings.playbackRate;

  let graphEnd: AudioNode = source;

  // 1. Radio Filter
  if (settings.radioEnabled) {
    const filter = offlineCtx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1000;
    filter.Q.value = 1.0;
    graphEnd.connect(filter);
    graphEnd = filter;
  }

  // 2. Echo
  if (settings.echoEnabled) {
    const mainGain = offlineCtx.createGain();
    const delay = offlineCtx.createDelay();
    delay.delayTime.value = 0.3;
    const feedback = offlineCtx.createGain();
    feedback.gain.value = 0.4;
    
    graphEnd.connect(mainGain); // Dry
    graphEnd.connect(delay); // Wet start
    delay.connect(feedback);
    feedback.connect(delay); // Loop
    delay.connect(mainGain); // Wet out

    graphEnd = mainGain;
  }

  graphEnd.connect(offlineCtx.destination);
  source.start(0);

  const renderedBuffer = await offlineCtx.startRendering();
  return convertBufferToWavBlob(renderedBuffer);
}
