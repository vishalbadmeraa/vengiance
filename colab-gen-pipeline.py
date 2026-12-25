# ============================================================================
# VENGIANCE — COLAB GENERATION PIPELINE (3-PHASE)
# LTX-2.5 22B (open source, no content-policy walls) via WanGP Python API
# + dedicated TTS model for the dialogue script + ffmpeg merge pass.
#
# PHASES (run separately or together — each is resumable):
#   PHASE 1 VIDEO  -> silent 480p clips from clips.json
#   PHASE 2 AUDIO  -> dialogue/whisper WAVs from lines.json, character voices
#   PHASE 3 MERGE  -> mux audio onto video only after BOTH exist
#
# HOW TO USE IN GOOGLE COLAB:
#   1. File > Upload notebook > select this file (a .py opens as one cell —
#      runs top to bottom in order).
#   2. Runtime > Change runtime type > GPU.
#   3. Run once with defaults (PHASE=all). To split across sessions:
#      ! VENGIANCE_PHASE=video  python /content/Wan2GP/../colab-gen-pipeline.py
#      ! VENGIANCE_PHASE=audio  ...
#      ! VENGIANCE_PHASE=merge  ...
#   4. Download /content/vengiance_output.zip (clips/ audio/ finished/).
#
# ENV OVERRIDES:
#   VENGIANCE_PHASE   = all | video | audio | merge       (default all)
#   VENGIANCE_TTS     = wangp | edge                      (default wangp:
#                         WanGP's own TTS models = OmniVoice/IndexTTS2/AceStep;
#                         edge = hi-IN Edge voices, zero risk fallback)
#   VENGIANCE_AMBIENCE= 1    -> run MMAudio ambience bed on clips that have an
#                               "ambience" field in clips.json
# ============================================================================

import os, json, subprocess, shutil, sys, time, re, glob, zipfile

# ---------------------------------------------------------------- CONFIG ----
DURATION_SECONDS   = 10        # target clip length; auto-drops 10->8->6 on OOM
FORCE_FPS          = 24
RESOLUTION        = "832x480"
STEPS              = 8
STYLE_LOCK         = "Modern 2D Indian-shonen TV anime, hand-drawn cel-shaded, flat color fills, hard-edged cel shadows, two-tone shading, clean bold ink outlines, large expressive eyes with highlight glints, painted background, animated on twos, crisp clean in-betweening, 24fps anime timing, subtle film grain."
DEFAULT_NEGATIVES  = "no 3D render, no CGI, no volumetric lighting, no smooth gradient shading, no floating, no levitating, no narration, no voice-over, no spoken words, no subtitles, no text, no English signs, no blurry motion, no jitter"
MODEL_DIR          = "/content/models/ltx2.5"
CLIPS_JSON         = "/content/clips.json"
LINES_JSON         = "/content/lines.json"
OUT_DIR            = "/content/vengiance"

# CHARACTER VOICES (locked per character for the WHOLE series — never change):
# wangp engine: if /content/voices/<char>.wav exists the model uses it as the
# voice-clone reference (best consistency); otherwise the model's default voice.
# edge engine: hi-IN voices.
VOICES = {
    "kavi":   {"edge": "hi-IN-MadhurNeural", "clone": "/content/voices/kavi.wav"},
    "maa":    {"edge": "hi-IN-NeerjaNeural", "clone": "/content/voices/maa.wav"},
    "mausi":  {"edge": "hi-IN-NeerjaNeural", "clone": "/content/voices/mausi.wav"},
    "bhola":  {"edge": "hi-IN-MadhurNeural", "clone": "/content/voices/bhola.wav"},
    "singer": {"edge": "hi-IN-PrabhatNeural", "clone": "/content/voices/singer.wav"},
}
# style -> (rate, pitch) applied to the final WAV (works for both engines)
# whisper = slow + pitch down = hushed; old = low; sing = slightly gliding (rate only)
STYLES = {"normal": ("+0%", "+0Hz"), "slow": ("-20%", "+0Hz"),
          "whisper": ("-25%", "-15%"), "old": ("-10%", "-20%")}

PHASE     = os.environ.get("VENGIANCE_PHASE", "all")
TTS_ENGINE= os.environ.get("VENGIANCE_TTS", "wangp")
AMBIENCE  = os.environ.get("VENGIANCE_AMBIENCE", "0") == "1"

# ============================================================================
# 0. ENVIRONMENT
# ============================================================================
print(f"== 0. ENVIRONMENT (PHASE={PHASE}, TTS={TTS_ENGINE}) ==")

def run(cmd, silent=False):
    r = subprocess.run(cmd, shell=True, capture_output=True, text=True)
    if not silent and (r.stdout or r.stderr):
        print(r.stdout[-1200:] or r.stderr[-1200:])
    return r.returncode

out = subprocess.run("nvidia-smi --query-gpu=name,memory.total --format=csv,noheader",
                     shell=True, capture_output=True, text=True)
print("GPU:", out.stdout.strip() or "NONE — change runtime to GPU")

run("pip -q install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu121", silent=True)
run("apt-get -q -y install ffmpeg >/dev/null 2>&1", silent=True)
if not os.path.exists("/content/Wan2GP"):
    run("git clone --depth 1 https://github.com/deepbeepmeep/Wan2GP.git /content/Wan2GP")
run("pip -q install -r /content/Wan2GP/requirements.txt", silent=True)
run("pip -q install edge-tts", silent=True)
os.chdir("/content/Wan2GP")

# ============================================================================
# 1. MODEL DOWNLOAD (LTX-2.5 22B + Gemma4 encoder)
# ============================================================================
print("== 1. MODEL DOWNLOAD ==")
os.makedirs(MODEL_DIR, exist_ok=True)
HF_BASE = "https://huggingface.co/Lightricks/LTX-2-5-22B-distilled-NVFP4/resolve/main"
os.environ["HF_ENDPOINT"] = "https://hf-mirror.com"   # delete this line if it fails
MODELS = {
    "ltx-2.5-22b-distilled_diffusion_model_nvfp4.safetensors": f"{HF_BASE}/ltx-2.5-22b-distilled_diffusion_model_nvfp4.safetensors",
    "gemma4-12b-ltx-v1": "https://huggingface.co/Lightricks/gemma4-12b-ltx-v1/resolve/main/gemma4-12b-ltx-v1_int8_convrot.safetensors",
}
for name, url in MODELS.items():
    dest = os.path.join(MODEL_DIR, name)
    if os.path.exists(dest) and os.path.getsize(dest) > 1e9:
        print("present:", dest); continue
    print("downloading", name)
    run(f'wget -q -O "{dest}" "{url}" 2>/dev/null || curl -sL -o "{dest}" "{url}"')

# ============================================================================
# 2. WANGP SESSION + MODEL DISCOVERY
# ============================================================================
print("== 2. WANGP SESSION ==")
from shared.api import init

session = init(root=os.path.abspath("."), output_dir=OUT_DIR,
               cli_args=["--attention", "sdpa", "--profile", "4"])

# --- discover LTX-2.5 video model -----------------------------------------
ltx = [m for m in session.list_model_metadata()
       if m.get("family") == "ltx2" and m.get("finetune") is False]
picked = None
for m in ltx:
    n = str(m.get("name", ""))
if ("2.5" in n or "25" in str(m.get("base_model_type", ""))) and "distilled" in n.lower():
        picked = m
        break
if picked is None and ltx:
    picked = ltx[-1]
VIDEO_MODEL = picked["model_type"] if picked else "ltx2_22B_distilled"
print("VIDEO model:", VIDEO_MODEL)

# --- discover TTS model (wangp engine) -------------------------------------
TTS_MODEL = None
if TTS_ENGINE == "wangp":
    for m in session.list_model_metadata(main_output="audio"):
        n = str(m.get("name", "")).lower()
        if any(k in n for k in ("omni", "index", "ace", "chatter", "qwen3-tts")):
            if "index" in n or "omni" in n:   # prefer IndexTTS2 / OmniVoice
                TTS_MODEL = m["model_type"]; break
    if TTS_MODEL is None:
        print("No WanGP TTS model found — falling back to edge voices.")
        TTS_ENGINE = "edge"

# --- schema probing (keys drift between versions) --------------------------
schema = session.get_model_schema(VIDEO_MODEL) or {}
vsettings = session.get_default_settings(VIDEO_MODEL) or {}
def pick(settings, keys):
    for k in keys:
        if k in settings: return k
    return None
ckpt_key = pick(vsettings, ["main_checkpoint", "checkpoint", "model_checkpoint"])
te_key   = pick(vsettings, ["text_encoder", "text_encoder_checkpoint", "text_embedder_checkpoint"])
neg_key  = pick(vsettings, ["negative_prompt", "neg_prompt", "negative_text"])
start_key= pick(vsettings, ["image_prompt", "image_start", "start_image", "image_prompt_source"])
if ckpt_key:
    vsettings[ckpt_key] = os.path.join(MODEL_DIR, "ltx-2.5-22b-distilled_diffusion_model_nvfp4.safetensors")
    if te_key:
        vsettings[te_key] = os.path.join(MODEL_DIR, "gemma4-12b-ltx-v1/gemma4-12b-ltx-v1_int8_convrot.safetensors")

tsettings, t_voice_key, t_text_key = {}, None, "prompt"
if TTS_ENGINE == "wangp":
    tsettings = session.get_default_settings(TTS_MODEL) or {}
    t_voice_key = pick(tsettings, ["voice_clone_audio", "voice_reference", "ref_audio",
                                   "voice_audio_sample", "voice_sample", "reference_audio", "voice"])
    t_text_key  = "prompt" if "prompt" in tsettings else ("text" if "text" in tsettings else "prompt")

# ============================================================================
# 3. MANIFESTS
# ============================================================================
print("== 3. MANIFESTS ==")
if not os.path.exists(CLIPS_JSON):
    json.dump([{"id": "E0-01", "duration": 10,
                "prompt": "A 17-year-old Indian boy, 170cm, lean lanky, teen proportions not child-sized, messy black hair, amber eyes, worn indigo kurta, saffron angavastra, brass amulet chain, SEATED on dawn river ghat stone steps, hips on stone, feet on the step below, elbows on knees, face to the sun. The river is gold in first light, low mist, pigeons, vendors setting up. He takes a long breath, closes his eyes, still. Golden dawn light, hard cel shadows. One static camera, slow push-in.",
                "negatives": DEFAULT_NEGATIVES, "start_image": None,
                "ambience": "river water lapping, distant ghat calls, pigeons"}],
              open(CLIPS_JSON, "w"), indent=2, ensure_ascii=False)
    print("wrote sample clips.json — replace with the real shoot list")
clips = json.load(open(CLIPS_JSON, encoding="utf-8"))
lines = json.load(open(LINES_JSON, encoding="utf-8")) if os.path.exists(LINES_JSON) else []
print(f"{len(clips)} clips, {len(lines)} dialogue lines.")

os.makedirs(f"{OUT_DIR}/clips", exist_ok=True)
os.makedirs(f"{OUT_DIR}/audio", exist_ok=True)
os.makedirs(f"{OUT_DIR}/finished", exist_ok=True)

# ============================================================================
# PHASE 1 — VIDEO GENERATION (silent clips, last-frame chaining)
# ============================================================================
def ph1_video():
    print("== PHASE 1: VIDEO ==")
    def gen_clip(clip, prev_last_frame=None):
        dur  = clip.get("duration", DURATION_SECONDS)
        task = dict(vsettings)
        task.update({"model_type": VIDEO_MODEL,
                     "prompt": STYLE_LOCK + " " + clip["prompt"],
                     "resolution": clip.get("resolution", RESOLUTION),
                     "num_inference_steps": clip.get("steps", STEPS),
                     "video_length": int(dur * FORCE_FPS),
                     "force_fps": FORCE_FPS, "duration_seconds": dur})
        if neg_key: task[neg_key] = clip.get("negatives", DEFAULT_NEGATIVES)
        start_img = clip.get("start_image") or prev_last_frame
        if start_key and start_img and os.path.exists(start_img):
            task[start_key] = start_img
        for retry_target in (dur, 8, 6):
            if retry_target != dur:
                print(f"   retry {clip['id']} at {retry_target}s")
                task["video_length"] = int(retry_target * FORCE_FPS)
                task["duration_seconds"] = retry_target
            try:
                res = session.submit_task(task).result(timeout=3600)
                if res.success and res.generated_files: return res.generated_files[-1]
                err = "; ".join(e.message for e in res.errors) or "unknown"
                if "memory" in err.lower() or "cuda" in err.lower() or "oom" in err.lower(): continue
                raise RuntimeError(err)
            except Exception as e:
                if "memory" in str(e).lower() or "cuda" in str(e).lower() or "oom" in str(e).lower(): continue
                raise
        raise RuntimeError(f"{clip['id']} FAILED (even at 6s)")

    prev_frame = None
    for i, clip in enumerate(clips, 1):
        cid = clip["id"]
        done = f"{OUT_DIR}/finished/{cid}.mp4"
        clip_f = f"{OUT_DIR}/clips/{cid}.mp4"
        if os.path.exists(clip_f):
            print(f"[{i}/{len(clips)}] {cid} already generated")
            prev_frame = clip_f; continue
        print(f"[{i}/{len(clips)}] {cid} (~{clip.get('duration',DURATION_SECONDS)}s)...")
        v = gen_clip(clip, prev_frame)
        shutil.copy(v, clip_f)
        prev_frame = clip_f     # next clip starts from THIS clip's last frame
        print("   saved", clip_f)

    # ambience beds (optional): MMAudio generates a soundtrack from the video
    if AMBIENCE:
        for clip in clips:
            cid, amb = clip["id"], clip.get("ambience", "")
            src = f"{OUT_DIR}/clips/{cid}.mp4"
            amb_src = f"{OUT_DIR}/clips/{cid}_amb.mp4"
            if not (cid and amb and os.path.exists(src)):
                continue
            if os.path.exists(amb_src):
                print(f"   ambience for {cid} already exists"); continue
            try:
                print(f"   ambience for {cid}: {amb}")
                j = session.submit_audio_remux(src, postprocess_audio="mmaudio",
                                               postprocess_audio_prompt=amb,
                                               return_media=False)
                res = j.result(timeout=3600)
                if res.success and res.generated_files:
                    shutil.copy(res.generated_files[-1], amb_src)
                    print("   saved", amb_src)
            except Exception as e:
                print(f"   ambience skipped ({e})")

# ============================================================================
# PHASE 2 — AUDIO (dialogue script via WanGP TTS or Edge, character voices)
# ============================================================================
def ph2_audio():
    print(f"== PHASE 2: AUDIO (engine={TTS_ENGINE}) ==")
    import asyncio
    wav_index = {}

    def post(wav, style):
        if style == "normal": return
        rate, pitch = STYLES[style]
        extra = ""
        if style == "whisper":
            extra = ",aecho=0.7:0.6:40:0.35"
        if TTS_ENGINE == "wangp":   # edge already applied rate/pitch at synthesis
            if pitch not in ("+0Hz", "0Hz"):
                hz = float(pitch.replace("Hz", "").replace("+", ""))
                mult = 1 + hz / 440.0 * 0.05  # semitone-ish approx
                extra += f",asetrate={int(44100*mult)},aresample=44100"
            if rate != "+0%":
                at = float(rate.replace("%", "").replace("+", "")) / 100.0
                extra += f",atempo={max(0.5, 1-at)}"
        if extra:
            run(f'ffmpeg -y -i "{wav}" -af "{extra.lstrip(",")}" "{wav}.t" >/dev/null 2>&1', silent=True)
            shutil.move(f"{wav}.t", wav)

    for ln in lines:
        cid, char = ln["clip"], ln.get("char", "kavi")
        text, at, style = ln["line"], float(ln.get("at", 0)), ln.get("style", "normal")
        wav = f"{OUT_DIR}/audio/{cid}_{str(at).replace('.','_')}s.wav"
        if os.path.exists(wav):
            print(f"  {wav} already exists"); wav_index[wav] = (cid, at); continue
        v = VOICES.get(char, VOICES["kavi"])
        if TTS_ENGINE == "wangp":
            task = dict(tsettings)
            task["model_type"] = TTS_MODEL
            task[t_text_key] = text
            clone = v.get("clone")
            if t_voice_key and clone and os.path.exists(clone):
                task[t_voice_key] = clone
            try:
                res = session.submit_task(task).result(timeout=900)
                if not res.success or not res.generated_files:
                    raise RuntimeError("; ".join(e.message for e in res.errors))
                shutil.copy(res.generated_files[-1], wav)
            except Exception as e:
                print(f"   wangp TTS failed ({e}) — falling back to edge")
                run(f'pip -q install edge-tts', silent=True)
                import edge_tts
                rate, pitch = STYLES[style]
                asyncio.run(edge_tts.Communicate(text, v["edge"], rate=rate, pitch=pitch).save(wav))
        else:
            rate, pitch = STYLES[style]
            asyncio.run(edge_tts.Communicate(text, v["edge"], rate=rate, pitch=pitch).save(wav))
        post(wav, style)
        wav_index[wav] = (cid, at)
        print(f"  {wav}  <-  [{char}/{style}] {text}")

# ============================================================================
# PHASE 3 — MERGE (runs only after BOTH phases completed their files)
# ============================================================================
def ph3_merge():
    print("== PHASE 3: MERGE ==")
    # collect wavs already on disk (survives restarts)
    paired = {}
    for wav in glob.glob(f"{OUT_DIR}/audio/*.wav"):
        base = os.path.basename(wav)
        m = re.match(r"(.+)_(\d+(?:[_.]\d+)?)s\.wav$", base)
        if m:
            at = float(m.group(2).replace("_", "."))
            paired.setdefault(m.group(1), []).append((at, wav))

    def mux(cid, video, delay_wavs):
        out = f"{OUT_DIR}/finished/{cid}.mp4"
        if not delay_wavs:
            shutil.copy(video, out); return out
        flt, ins = [], []
        for i, (t, w) in enumerate(delay_wavs):
            ins.append(f"-i {w}")
            flt.append(f"[{i}]adelay={int(t*1000)}|{int(t*1000)},apad[a{i}]")
        mix = "".join(f"[a{i}]" for i in range(len(flt))) + f"amix=inputs={len(flt)}:normalize=0[out]"
        run(f'ffmpeg -y -i "{video}" {" ".join(ins)} '
            f'-filter_complex "{";".join(flt)};{mix}" '
            f'-map 0:v -map "[out]" -c:v copy -shortest "{out}" >/dev/null 2>&1', silent=True)
        return out

    for clip in clips:
        cid = clip["id"]
        src = f"{OUT_DIR}/clips/{cid}.mp4"
        out = f"{OUT_DIR}/finished/{cid}.mp4"
        if not os.path.exists(src):
            print(f"  {cid}: video missing — run PHASE VIDEO first"); continue
        if os.path.exists(out) and os.path.getmtime(out) > os.path.getmtime(src):
            print(f"  {cid} already merged"); continue
        # if ambience was baked, the file we want is the remuxed one: check for one
        amb_src = f"{OUT_DIR}/clips/{cid}_amb.mp4"
        base = amb_src if os.path.exists(amb_src) else src
        mux(cid, base, sorted(paired.get(cid, [])))
        print(f"  merged {cid} ({len(paired.get(cid, []))} audio events)")

# ============================================================================
# RUN PHASES
# ============================================================================
if PHASE in ("all", "video"): ph1_video()
if PHASE in ("all", "audio"): ph2_audio()
if PHASE in ("all", "merge"): ph3_merge()

# ============================================================================
# ZIP OUTPUTS
# ============================================================================
print("== ZIP ==")
zpath = "/content/vengiance_output.zip"
with zipfile.ZipFile(zpath, "w") as z:
    for d in ("clips", "audio", "finished"):
        for f in glob.glob(f"{OUT_DIR}/{d}/*"):
            z.write(f, f"{d}/{os.path.basename(f)}")
    for j in (CLIPS_JSON, LINES_JSON):
        if os.path.exists(j): z.write(j, os.path.basename(j))
print("DONE ->", zpath, f"({os.path.getsize(zpath)/1e6:.1f} MB)")