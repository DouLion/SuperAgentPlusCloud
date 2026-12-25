// MiniMax H3 image-to-video -> frames (PNG batch) for GIF assembly.
// Usage: node i2v.cjs <inputImage> <outPrefix> <promptFile> <width> <height> <seconds> <seed>
const http = require('http');
const fs = require('fs');
const path = require('path');

const BASE = { host: '127.0.0.1', port: 8188 };
const INPUT_DIR = 'C:\\Users\\PC\\AppData\\Local\\Comfy-Desktop\\ComfyUI-Shared\\input';

function req(method, p, body) {
  return new Promise((resolve, reject) => {
    const data = body ? Buffer.from(JSON.stringify(body), 'utf8') : null;
    const r = http.request({ ...BASE, path: p, method, headers: data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {} }, res => {
      let b = ''; res.on('data', c => b += c);
      res.on('end', () => { let j = null; try { j = JSON.parse(b); } catch (e) { j = b; } resolve({ status: res.statusCode, body: j }); });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

function build(prompt, imgName, prefix, w, h, seconds, seed) {
  const length = Math.max(5, Math.round(seconds * 24)) + (5 - (Math.max(5, Math.round(seconds * 24)) % 17)) % 17;
  const wf = {
    1: { class_type: 'UNETLoader', inputs: { unet_name: 'minimax_h3_fl2va_pruned_int8_convrot.safetensors', weight_dtype: 'default' } },
    2: { class_type: 'LoraLoaderModelOnly', inputs: { model: ['1', 0], lora_name: 'minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors', strength_model: 1.0 } },
    3: { class_type: 'CLIPLoader', inputs: { clip_name: 'qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors', type: 'minimax' } },
    4: { class_type: 'VAELoader', inputs: { vae_name: 'minimax_h3_video_vae_int8_convrot.safetensors' } },
    10: { class_type: 'LoadImage', inputs: { image: imgName, upload: 'image' } },
    20: { class_type: 'MiniMaxH3ImageToVideo', inputs: { clip: ['3', 0], vae: ['4', 0], prompt, width: w, height: h, length, first_frame: ['10', 0] } },
    21: { class_type: 'BasicGuider', inputs: { model: ['2', 0], conditioning: ['20', 0] } },
    22: { class_type: 'KSamplerSelect', inputs: { sampler_name: 'res_multistep' } },
    23: { class_type: 'BasicScheduler', inputs: { model: ['2', 0], scheduler: 'simple', steps: 8, denoise: 1.0 } },
    24: { class_type: 'RandomNoise', inputs: { noise_seed: seed, control_after_generate: 'fixed' } },
    25: { class_type: 'SamplerCustomAdvanced', inputs: { noise: ['24', 0], guider: ['21', 0], sampler: ['22', 0], sigmas: ['23', 0], latent_image: ['20', 1] } },
    26: { class_type: 'VAEDecode', inputs: { samples: ['25', 0], vae: ['4', 0] } },
    30: { class_type: 'SaveImage', inputs: { images: ['26', 0], filename_prefix: prefix + '_frame' } },
  };
  return { wf, length };
}

async function run(label, prompt, imgName, prefix, w, h, seconds, seed) {
  const { wf, length } = build(prompt, imgName, prefix, w, h, seconds, seed);
  console.log(`[${label}] ${w}x${h} frames=${length}`);
  const res = await req('POST', '/prompt', { prompt: wf });
  if (res.status !== 200) {
    console.log(`[${label}] SUBMIT FAILED ${res.status} ${JSON.stringify(res.body).slice(0, 1500)}`);
    return null;
  }
  const pid = res.body.prompt_id;
  console.log(`[${label}] queued ${pid}`);
  for (let i = 0; i < 1800; i++) {
    await sleep(2000);
    const hres = await req('GET', `/history/${pid}`);
    const e = hres.body && hres.body[pid];
    if (e && e.status) {
      if (e.status.status_str === 'success') {
        const files = [];
        for (const o of Object.values(e.outputs || {})) for (const im of o.images || []) files.push(im.filename);
        console.log(`[${label}] DONE ${files.length} frames`);
        return files;
      }
      if (e.status.status_str === 'error') {
        console.log(`[${label}] ERROR ${JSON.stringify(e.status.messages).slice(0, 1500)}`);
        return null;
      }
    }
    if (i % 15 === 0) process.stdout.write('.');
  }
  console.log(`[${label}] TIMEOUT`);
  return null;
}

module.exports = { run };

if (require.main === module) {
  (async () => {
    const [img, prefix, promptFile, w, h, sec, seed] = process.argv.slice(2);
    const prompt = fs.readFileSync(promptFile, 'utf8');
    await run(prefix, prompt, img, prefix, Number(w), Number(h), Number(sec), Number(seed));
  })();
}