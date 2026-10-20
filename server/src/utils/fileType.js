// Works out a file's real type from its first bytes ("magic numbers").
// The browser-supplied MIME type is only a claim; the bytes are what we trust.

const startsWith = (buffer, bytes, offset = 0) => bytes.every((byte, i) => buffer[offset + i] === byte);
const ascii = (buffer, start, end) => buffer.subarray(start, end).toString('latin1');

export function detectImageType(buffer) {
  if (buffer.length < 12) return null;
  if (startsWith(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(buffer, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (ascii(buffer, 0, 6) === 'GIF87a' || ascii(buffer, 0, 6) === 'GIF89a') return 'image/gif';
  if (ascii(buffer, 0, 4) === 'RIFF' && ascii(buffer, 8, 12) === 'WEBP') return 'image/webp';
  if (ascii(buffer, 4, 8) === 'ftyp') {
    const brand = ascii(buffer, 8, 12);
    if (['heic', 'heix', 'hevc', 'hevx'].includes(brand)) return 'image/heic';
    if (['mif1', 'msf1', 'heif'].includes(brand)) return 'image/heif';
  }
  return null;
}

export function detectAudioType(buffer) {
  if (buffer.length < 12) return null;
  if (startsWith(buffer, [0x1a, 0x45, 0xdf, 0xa3])) return 'audio/webm'; // Chrome, Firefox recordings
  if (ascii(buffer, 0, 4) === 'OggS') return 'audio/ogg';
  if (ascii(buffer, 0, 4) === 'RIFF' && ascii(buffer, 8, 12) === 'WAVE') return 'audio/wav';
  if (ascii(buffer, 0, 4) === 'FORM' && ascii(buffer, 8, 12) === 'AIFF') return 'audio/aiff';
  if (ascii(buffer, 4, 8) === 'ftyp') return 'audio/m4a'; // Safari recordings (MP4 audio)
  if (ascii(buffer, 0, 3) === 'ID3' || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)) return 'audio/mpeg';
  return null;
}

// Images every browser can show; HEIC/HEIF (iPhone photos) are fine for reading text but not for display.
export const DISPLAYABLE_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
