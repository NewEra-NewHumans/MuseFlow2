import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { MEDIA_DIR, ROOT_DIR } from './storage.ts';

const execFileAsync = promisify(execFile);

function resolveBinary(name: 'ffmpeg' | 'ffprobe'): string {
  const candidates = [
    process.env.MUSEFLOW_TOOLS_DIR ? path.join(process.env.MUSEFLOW_TOOLS_DIR, `${name}.exe`) : '',
    path.join(ROOT_DIR, 'tools', `${name}.exe`),
    `C:\\ffmpeg-7.1.1-essentials_build\\bin\\${name}.exe`,
    `C:\\Users\\DELL\\.gemini\\antigravity\\scratch\\MuseCanvasApp\\tools\\${name}.exe`,
    name,
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (candidate === name || fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return name;
}

export const FFMPEG_BIN = resolveBinary('ffmpeg');
export const FFPROBE_BIN = resolveBinary('ffprobe');

export async function checkFfmpegHealth(): Promise<{ available: boolean; ffmpegPath: string; version?: string }> {
  try {
    const { stdout } = await execFileAsync(FFMPEG_BIN, ['-version'], { timeout: 5000 });
    const firstLine = stdout.split(/\r?\n/)[0] ?? '';
    return { available: true, ffmpegPath: FFMPEG_BIN, version: firstLine };
  } catch {
    return { available: false, ffmpegPath: FFMPEG_BIN };
  }
}

export async function probeMedia(filePath: string): Promise<{ duration: number; width?: number; height?: number; hasAudio: boolean }> {
  try {
    const { stdout } = await execFileAsync(
      FFPROBE_BIN,
      ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', filePath],
      { timeout: 10000 }
    );
    const info = JSON.parse(stdout);
    const duration = Number(info?.format?.duration ?? 0);
    const videoStream = (info?.streams ?? []).find((s: { codec_type?: string }) => s.codec_type === 'video');
    const audioStream = (info?.streams ?? []).find((s: { codec_type?: string }) => s.codec_type === 'audio');
    return {
      duration: Number.isFinite(duration) ? duration : 0,
      width: videoStream?.width,
      height: videoStream?.height,
      hasAudio: Boolean(audioStream),
    };
  } catch {
    return { duration: 0, hasAudio: false };
  }
}

export async function generatePlaceholderVideo(
  outputFilename: string,
  durationSec = 4,
  color = '0x1e1b4b',
  aspectRatio = '16:9'
): Promise<string> {
  const outPath = path.join(MEDIA_DIR, outputFilename);
  const size = aspectRatio === '9:16' ? '720x1280' : aspectRatio === '1:1' ? '720x720' : '1280x720';
  const clampedDuration = Math.max(1, Math.min(30, Math.round(durationSec)));

  await execFileAsync(
    FFMPEG_BIN,
    [
      '-y',
      '-f', 'lavfi',
      '-i', `color=c=${color}:s=${size}:d=${clampedDuration}:r=24`,
      '-f', 'lavfi',
      '-i', `anullsrc=channel_layout=stereo:sample_rate=44100`,
      '-t', String(clampedDuration),
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-shortest',
      outPath,
    ],
    { timeout: 30000 }
  );
  return `/media/${outputFilename}`;
}

export async function generatePlaceholderImage(outputFilename: string, color = '0x312e81', aspectRatio = '16:9'): Promise<string> {
  const outPath = path.join(MEDIA_DIR, outputFilename);
  const size = aspectRatio === '9:16' ? '720x1280' : aspectRatio === '1:1' ? '720x720' : '1280x720';
  await execFileAsync(
    FFMPEG_BIN,
    [
      '-y',
      '-f', 'lavfi',
      '-i', `color=c=${color}:s=${size}:d=1`,
      '-frames:v', '1',
      outPath,
    ],
    { timeout: 15000 }
  );
  return `/media/${outputFilename}`;
}

export async function extractLastFrame(videoPath: string, outputFilename: string): Promise<string> {
  const outPath = path.join(MEDIA_DIR, outputFilename);
  await execFileAsync(
    FFMPEG_BIN,
    ['-y', '-sseof', '-0.2', '-i', videoPath, '-frames:v', '1', '-q:v', '2', outPath],
    { timeout: 20000 }
  );
  return `/media/${outputFilename}`;
}

export interface MergeClipInput {
  filePath: string;
  trimStart?: number;
  trimEnd?: number;
}

export async function mergeVideoClips(
  clips: MergeClipInput[],
  outputFilename: string,
  targetSize = '1280x720'
): Promise<string> {
  if (clips.length === 0) {
    throw new Error('至少需要选择一段视频进行合成');
  }

  const outPath = path.join(MEDIA_DIR, outputFilename);
  const [w, h] = targetSize.split('x').map(Number);
  const tempSegments: string[] = [];

  try {
    for (let i = 0; i < clips.length; i++) {
      const clip = clips[i];
      const segPath = path.join(MEDIA_DIR, `.tmp-seg-${Date.now()}-${i}.mp4`);
      const args: string[] = ['-y'];
      if (typeof clip.trimStart === 'number' && clip.trimStart > 0) {
        args.push('-ss', String(clip.trimStart));
      }
      args.push('-i', clip.filePath);
      if (typeof clip.trimEnd === 'number' && clip.trimEnd > 0) {
        const dur = Math.max(0.5, clip.trimEnd - (clip.trimStart ?? 0));
        args.push('-t', String(dur));
      }
      args.push(
        '-vf', `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,setsar=1`,
        '-r', '24',
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-ar', '44100',
        '-ac', '2',
        segPath
      );
      await execFileAsync(FFMPEG_BIN, args, { timeout: 60000 });
      tempSegments.push(segPath);
    }

    const listPath = path.join(MEDIA_DIR, `.tmp-concat-${Date.now()}.txt`);
    const listContent = tempSegments.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n');
    fs.writeFileSync(listPath, listContent, 'utf8');

    try {
      await execFileAsync(
        FFMPEG_BIN,
        ['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', outPath],
        { timeout: 60000 }
      );
    } finally {
      if (fs.existsSync(listPath)) fs.unlinkSync(listPath);
    }

    return `/media/${outputFilename}`;
  } finally {
    for (const seg of tempSegments) {
      if (fs.existsSync(seg)) fs.unlinkSync(seg);
    }
  }
}

export async function dubVideoAudio(
  videoPath: string,
  audioPath: string,
  outputFilename: string,
  keepAmbience = true
): Promise<string> {
  const outPath = path.join(MEDIA_DIR, outputFilename);
  const info = await probeMedia(videoPath);

  if (keepAmbience && info.hasAudio) {
    await execFileAsync(
      FFMPEG_BIN,
      [
        '-y',
        '-i', videoPath,
        '-i', audioPath,
        '-filter_complex', '[0:a]volume=0.25[bg];[1:a]volume=1.0[fg];[bg][fg]amix=inputs=2:duration=first:dropout_transition=2[aout]',
        '-map', '0:v',
        '-map', '[aout]',
        '-c:v', 'copy',
        '-c:a', 'aac',
        '-shortest',
        outPath,
      ],
      { timeout: 60000 }
    );
  } else {
    await execFileAsync(
      FFMPEG_BIN,
      [
        '-y',
        '-i', videoPath,
        '-i', audioPath,
        '-map', '0:v',
        '-map', '1:a',
        '-c:v', 'copy',
        '-c:a', 'aac',
        '-shortest',
        outPath,
      ],
      { timeout: 60000 }
    );
  }

  return `/media/${outputFilename}`;
}

export async function generateToneAudio(outputFilename: string, durationSec = 3): Promise<string> {
  const outPath = path.join(MEDIA_DIR, outputFilename);
  await execFileAsync(
    FFMPEG_BIN,
    [
      '-y',
      '-f', 'lavfi',
      '-i', `sine=frequency=440:duration=${Math.max(1, durationSec)}`,
      '-c:a', 'aac',
      outPath,
    ],
    { timeout: 15000 }
  );
  return `/media/${outputFilename}`;
}
