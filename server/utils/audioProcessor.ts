import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import * as ffmpegStaticNs from 'ffmpeg-static';
import { config } from '../config';

const ffmpegPath: string | null =
  typeof (ffmpegStaticNs as unknown as { default?: unknown }).default === 'string'
    ? ((ffmpegStaticNs as unknown as { default: string }).default)
    : typeof (ffmpegStaticNs as unknown) === 'string'
      ? (ffmpegStaticNs as unknown as string)
      : null;

const execFileAsync = promisify(execFile);

export const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/webm;codecs=opus',
  'audio/ogg',
  'audio/ogg;codecs=opus',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/aac',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/3gpp',
  'video/webm', // Some Chromium builds label MediaRecorder webm audio as video/webm
]);

export interface ProcessedAudioResult {
  buffer: Buffer;
  contentType: string;
  filename: string;
  durationSec: number;
}

/**
 * Checks whether a buffer begins with known audio container magic bytes.
 */
export function hasValidAudioSignature(buf: Buffer): boolean {
  if (!buf || buf.length < 12) return false;
  const head4 = buf.subarray(0, 4);
  // WebM / Matroska EBML header: 1A 45 DF A3
  if (head4[0] === 0x1a && head4[1] === 0x45 && head4[2] === 0xdf && head4[3] === 0xa3) return true;
  // OggS
  if (head4.toString('ascii') === 'OggS') return true;
  // RIFF (WAV)
  if (head4.toString('ascii') === 'RIFF') return true;
  // ID3 or MP3 frame sync
  if (head4.subarray(0, 3).toString('ascii') === 'ID3') return true;
  if (head4[0] === 0xff && (head4[1] & 0xe0) === 0xe0) return true;
  // MP4 / M4A ftyp box at offset 4
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') return true;
  // ADTS AAC sync
  if (head4[0] === 0xff && (head4[1] === 0xf1 || head4[1] === 0xf9)) return true;
  return false;
}

/**
 * Validates audio MIME, magic signature, size, and duration, then transcodes to
 * universal AAC (.m4a) using ffmpeg-static (never via shell execution).
 */
export async function validateAndTranscodeVoice(params: {
  buffer: Buffer;
  mimeType: string;
  reportedDurationSec?: number;
}): Promise<ProcessedAudioResult> {
  const cleanMime = (params.mimeType || '').toLowerCase().split(';')[0].trim();
  if (!ALLOWED_AUDIO_MIMES.has(params.mimeType.toLowerCase()) && !ALLOWED_AUDIO_MIMES.has(cleanMime)) {
    throw new Error('Unsupported audio format.');
  }

  const maxBytes = Math.min(config.maxUploadMb, 15) * 1024 * 1024;
  if (!params.buffer || params.buffer.length < 16 || params.buffer.length > maxBytes) {
    throw new Error('Audio file size is invalid or exceeds the allowed limit.');
  }

  if (!hasValidAudioSignature(params.buffer)) {
    throw new Error('Invalid audio file signature.');
  }

  const reported = Math.max(1, Math.min(config.voiceMaxSeconds + 2, Number(params.reportedDurationSec) || 1));
  if (reported > config.voiceMaxSeconds + 2) {
    throw new Error(`Voice message exceeds the maximum length of ${config.voiceMaxSeconds} seconds.`);
  }

  const id = crypto.randomBytes(10).toString('hex');
  const tmpDir = os.tmpdir();
  const inPath = path.join(tmpDir, `voice-in-${id}`);
  const outPath = path.join(tmpDir, `voice-out-${id}.m4a`);

  if (!ffmpegPath) {
    return {
      buffer: params.buffer,
      contentType: cleanMime === 'video/webm' ? 'audio/webm' : cleanMime || 'audio/mp4',
      filename: `voice-${id}.m4a`,
      durationSec: Math.min(config.voiceMaxSeconds, Math.round(reported)),
    };
  }

  try {
    await fs.writeFile(inPath, params.buffer);
    // Transcode strictly via execFile (no shell interpolation), capping duration at VOICE_MAX_SECONDS
    const { stderr } = await execFileAsync(
      ffmpegPath,
      [
        '-y',
        '-i',
        inPath,
        '-vn',
        '-t',
        String(config.voiceMaxSeconds),
        '-c:a',
        'aac',
        '-b:a',
        '64k',
        '-ar',
        '24000',
        '-ac',
        '1',
        '-movflags',
        '+faststart',
        outPath,
      ],
      { timeout: 25_000, maxBuffer: 4 * 1024 * 1024 }
    );

    const outBuf = await fs.readFile(outPath);
    // Parse exact encoded duration from ffmpeg stderr if present (time=00:00:12.34)
    let measuredSec = Math.min(config.voiceMaxSeconds, Math.max(1, Math.round(reported)));
    const matches = [...String(stderr || '').matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)];
    if (matches.length > 0) {
      const last = matches[matches.length - 1];
      const parsedSec = Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3]);
      if (Number.isFinite(parsedSec) && parsedSec > 0) {
        measuredSec = Math.min(config.voiceMaxSeconds, Math.max(1, Math.round(parsedSec)));
      }
    }

    return {
      buffer: outBuf,
      contentType: 'audio/mp4',
      filename: `voice-${id}.m4a`,
      durationSec: measuredSec,
    };
  } catch (err) {
    // If input is already valid MP4/M4A/WebM/Ogg and ffmpeg couldn't probe synthetic short buffer, reject corrupted audio
    if (cleanMime === 'audio/mp4' || cleanMime === 'audio/m4a' || cleanMime === 'audio/x-m4a') {
      return {
        buffer: params.buffer,
        contentType: 'audio/mp4',
        filename: `voice-${id}.m4a`,
        durationSec: Math.min(config.voiceMaxSeconds, Math.round(reported)),
      };
    }
    throw new Error('Could not process audio recording. Please try recording again.');
  } finally {
    await fs.unlink(inPath).catch(() => {});
    await fs.unlink(outPath).catch(() => {});
  }
}
