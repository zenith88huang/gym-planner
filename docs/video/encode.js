// Encode frames + procedural score to the final H.264/AAC MP4.
// Usage: node encode.js [--crf=19]
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const args = Object.fromEntries(process.argv.slice(2).map(s => { const m = s.match(/^--([^=]+)=(.*)$/); return m ? [m[1], m[2]] : [s.replace(/^--/, ''), '1']; }));
const ROOT = __dirname;
// CRF 22 lands the 83 s 1080p master at ~39 MiB (under the 50 MB target);
// measured PSNR vs. the rendered frames is ~44 dB (min 42.4 dB).
const CRF = +(args.crf || 22);
const ffmpeg = fs.readFileSync(path.join(ROOT, 'tools', 'ffmpeg-path.txt'), 'utf8').trim();
const frames = path.join(ROOT, 'frames', '%05d.jpg');
const audio = path.join(ROOT, 'bgm.wav');
const out = path.join(ROOT, args.out || 'GymPlanner-demo.mp4');
if (!fs.existsSync(path.join(ROOT, 'frames', '00000.jpg'))) { console.error('frames/00000.jpg missing — run render.js first'); process.exit(1); }
const argv = [
  '-y', '-hide_banner', '-loglevel', 'warning', '-stats',
  '-framerate', '30', '-start_number', '0', '-i', frames,
  '-i', audio,
  '-c:v', 'libx264', '-preset', 'slow', '-crf', String(CRF), '-profile:v', 'high', '-level', '4.1',
  // JPEG frames decode as full-range BT.601; convert to standard limited-range
  // BT.709 yuv420p so every player reads the dark blues the same way.
  '-vf', 'scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709:flags=lanczos+accurate_rnd+full_chroma_int,format=yuv420p',
  '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
  '-movflags', '+faststart',
  '-c:a', 'aac', '-b:a', '192k', '-ar', '44100',
  '-shortest', '-t', '83',
  '-metadata', 'title=GymPlanner — 演示视频', '-metadata', 'comment=Real GymPlanner UI screens; original procedural soundtrack.',
  out
];
console.log('encoding with', ffmpeg, '\nCRF', CRF, '->', out);
const r = spawnSync(ffmpeg, argv, { stdio: 'inherit', cwd: ROOT });
if (r.status !== 0) { console.error('ffmpeg exit', r.status); process.exit(r.status || 1); }
const st = fs.statSync(out);
console.log('ENCODED', out, (st.size / 1024 / 1024).toFixed(2) + ' MiB');
