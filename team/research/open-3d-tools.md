# Free and open-source 3D asset and animation tools (zero budget)

Checked 2026-12-17. Target: stylised low-poly, fixed isometric camera, glTF out. Needs from `migration/asset-inventory.md`: about 72 characters on one shared rig, about 182 prop kinds, 22 room kits, about 130 animation clips (incl. sneak, crouch, takedown, drag body, hide), about 39 VFX. Companion to `asset-packs.md` (paid and CC0 packs).

Marks: **[V]** checked on the repo or official page. **[S]** from a search snippet or third-party page. **[U]** not verified, from memory.

## 0. This laptop

| Item | Found |
|---|---|
| Discrete GPU | **AMD Radeon, Navi 22** (RX 6800M / 6850M XT class, RDNA2, gfx1031), **12 GB VRAM** |
| iGPU | AMD Phoenix1 (1 GB carve-out) |
| NVIDIA | **None.** `nvidia-smi` fails, no NVIDIA device on the bus |
| ROCm | Not installed (`/opt/rocm` absent) |
| CPU / RAM | 16 threads, 30 GB RAM |

What this means: almost every AI 3D model below is written for **NVIDIA CUDA** (flash-attn, spconv, nvdiffrast, natten, custom CUDA kernels). None of them can be assumed to run here. RDNA2 laptop chips are not on AMD's ROCm support list; the common workaround (`HSA_OVERRIDE_GFX_VERSION=10.3.0`) is [U] for these tools. The one AMD-capable route found (AssetFurnace + Pixal3D C++/ggml) is tested on RDNA3 with 24 GB, not on this chip [V]. Blender, procedural tools and the CPU builds of Stable Fast 3D run fine here. For the heavy models the free options are the authors' Hugging Face demo Spaces and free Colab GPUs [U: quotas change, not checked].

## 1. Text or image to 3D mesh

| Tool | What it does | Licence | Hardware | Output | Low-poly stylised fit | Maturity | Verified |
|---|---|---|---|---|---|---|---|
| **TRELLIS.2** (Microsoft) | Image to textured mesh, PBR | MIT (nvdiffrast has its own licence) | NVIDIA only, **24 GB+**, Linux, CUDA 12.4 | GLB (PBR) | Dense triangle soup, good shape, needs decimate + retopo; colour drift on flat illustrations (per AssetFurnace) | 13.8k stars, active | [V] |
| TRELLIS v1 | Older image/text to 3D | MIT | NVIDIA, about 16 GB | GLB | Same as above, lower detail | Superseded by v2 | [U] |
| **Pixal3D** (TencentARC) | Image to high-fidelity PBR mesh, multi-view input; main branch built on TRELLIS.2 | GitHub README says **MIT**; the HF model card says "other / pixal3d-license"; DINOv3 encoder under its own DINOv3 licence. **Conflicting: treat as unclear** | NVIDIA (natten for your CUDA arch), `--low_vram` mode; community C++/ggml port runs on AMD ROCm | GLB | High detail = high poly; cleanup needed | New (SIGGRAPH 2026, May 2026 code) | [V] repo, [S] licence conflict |
| **Hunyuan3D-2 / 2mini / 2.1** (Tencent) | Image to shape (6 GB) and texture (16 GB total; 2.1 paint about 21 GB) | **Tencent Hunyuan 3D Community License**: does not apply in the EU, UK and South Korea; **outputs may not be used or displayed outside the territory**; 1M MAU cap | NVIDIA CUDA | GLB / OBJ via trimesh | Clean-ish shapes, best of the bunch for props | Mature, many forks | [V] |
| **Stable Fast 3D** (Stability) | Single image to UV-unwrapped textured mesh in about 1 s | Stability AI Community License: free if annual revenue < $1M; no training other models on outputs | about 6 GB CUDA; **CPU backend works** (`SF3D_USE_CPU=1`) | GLB | Has built-in triangle/quad remesher with target vertex count: closest to game-ready of the set. Lower fidelity | Stable, few commits | [V] |
| **TripoSR** (VAST / Stability) | Single image to mesh, fast | MIT (code + weights) | about 6 GB CUDA; CPU path unclear | Mesh with vertex colours or baked texture | Blobby, marching-cubes topology | Old (2024), stable | [V] |
| InstantMesh (Tencent ARC) | Multi-view diffusion then mesh | Apache-2.0 code [U]; uses Zero123++ weights with their own licence [U] | NVIDIA, about 16 GB [U] | OBJ/GLB [U] | Marching-cubes topology | Older, superseded | [U] |
| **AssetFurnace** (ex "Image to 3D Lab") | Local studio wrapper: prompt or image → image (FLUX.2 klein) → mesh (Pixal3D / TRELLIS.2 / Hunyuan 2.1 / SF3D) → rig (SkinTokens) → 21 preset animations | Code Apache-2.0; each model keeps its own licence | Mac, NVIDIA 24 GB, or **AMD ROCm (Pixal3D only, RDNA3 tested)**; Blender 4.2+ | Animated GLB + provenance JSON | As good as the backend chosen | v0.7.0, 2026-12-03, 1.6k commits | [V] (via ai-tldr + repo) |

Plain verdict: these tools make good **shapes**, not good **low-poly game topology**. Every output needs decimation, retopology or a remesh pass, UV cleanup and a repaint into our flat palette. For hard-surface office props a scripted Blender build is cleaner and on-style. AI mesh is worth it only for organic or fiddly props (plants, bags, a hoover, a sandwich) and as a blockout reference.

## 2. Auto-rigging

| Tool | What it does | Licence | Hardware | Output | Fit | Verified |
|---|---|---|---|---|---|---|
| **Blender Rigify + automatic weights** | Metarig fitted to a body, generates a control rig; "With Automatic Weights" skins it | GPL (bundled with Blender); our files stay ours | CPU | .blend → glTF/FBX via Blender exporters | Best fit: one human-made humanoid skeleton reused for all 72 characters; an agent can script fitting and skinning with `bpy` | [U] (well known) |
| **UniRig** (VAST) | Predicts skeleton and skin weights for any mesh (humans, animals, objects) | MIT | CUDA, 8 GB+ for inference | FBX skeleton/skin → rigged GLB | Its own skeleton, not a fixed humanoid naming: needs bone renaming to our rig. Useful for odd props (drone, dog) | [V] |
| **SkinTokens / TokenRig** (VAST) | Newer unified rig + skin model, used by AssetFurnace | MIT weights per HF card | PyTorch; ONNX and MLX ports exist | Rig + weights | Same caveat as UniRig | [S] |
| RigNet | Older learned rigging (2020) | GPL-3 [U] | CUDA [U] | | Superseded by UniRig | [U] |
| **Mixamo** (Adobe) | Free web auto-rigger + clip library | Free, not open source; royalty-free in games; no raw-file redistribution | Browser | FBX | Proven for humanoids; locks you to the Mixamo skeleton (fine if that is the shared rig) | [S] (see `asset-packs.md`) |

Plain verdict: for us rigging is mostly solved by **one hand-checked humanoid rig** reused by every character. Learned riggers help with one-off non-humans only.

## 3. Text or video to motion, and retargeting

| Tool | What it does | Licence | Hardware | Output | Fit | Verified |
|---|---|---|---|---|---|---|
| **MoMask** | Text to motion | Code MIT; trained on HumanML3D / KIT-ML which "have their own licences"; SMPL body model licence separate | Web UI runs on CPU | NumPy joints, MP4, **BVH** (foot-IK variant); README shows Blender retarget to Mixamo via keemap | Generic walks, crouches; no paired takedowns | [V] code; **weights' commercial status unclear** |
| MDM, T2M-GPT, MotionGPT | Older text to motion | Code MIT [U]; same HumanML3D / AMASS / SMPL data issue [U] | CUDA, small | Joint positions, some BVH | Below MoMask | [U] |
| **HY-Motion 1.0** (Tencent, Dec 2025) | 1B-param text to motion, best quality open model | Tencent HY-Motion Community License, **excludes EU / UK / South Korea** per a repo issue [S] | **24 GB (Lite) / 26 GB VRAM**, NVIDIA | Skeleton animation, SMPL-family [V]; FBX only via a community tool | Good motion, wrong licence region and too big for this laptop | [V] repo, [S] licence |
| **FreeMoCap** | Markerless video mocap from webcams | **AGPL-3.0** (tool only; your recorded motion is yours) | CPU works, NVIDIA optional; Linux supported | Export formats not stated on README; Blender add-on exists [U] | Owner acts out takedown, drag body, hide with 1-3 webcams; output is noisy and needs cleanup | [V] |
| Cascadeur | Physics-assisted keyframe animation | Proprietary. Free plan is **non-commercial and exports only .casc**; Indie €8/month annual for FBX/glTF | Ubuntu 20.04+ | — | **Rejected:** zero budget and free tier cannot export | [V] |
| Retargeting in Blender | Map any clip to our one skeleton | Blender GPL; add-ons such as keemap (named in MoMask README), Rokoko plugin, Expy Kit [U] | CPU | glTF | Required step for every library or mocap clip; scriptable | [U] |

Licence warning for text-to-motion: nearly all open models are trained on HumanML3D, a re-annotation of **AMASS**, whose licence is research-only [U], and output on the **SMPL** body, whose licence is non-commercial unless you buy one [U]. The code being MIT does not clear this. Treat generated clips as **reference to re-key by hand**, not shipping data, unless a model with a clean commercial licence appears.

## 4. Code and procedural tools (what an agent drives directly)

| Tool | Use | Licence | Hardware | Verified |
|---|---|---|---|---|
| **Blender + Python (`bpy`)** | Agent writes scripts that model low-poly props and modular kits, UV to a palette atlas, fit Rigify, keyframe simple clips, retarget, export glTF in batch | GPL-3 (outputs ours) | CPU, any GPU for viewport; runs on this laptop | [U] (standard) |
| **MCP for Blender** | Lets Claude Code drive a live Blender session over MCP | MIT | Blender 3.0+, Python 3.10+, uv | [V] (ai-tldr) |
| Blender Geometry Nodes | Procedural kits: wall runs, shelving, cable trays, window grids | GPL (bundled) | CPU | [U] |
| **3D Asset Server** | Self-hosted search over 23 asset sites (Poly Haven, Kenney, Quaternius, Sketchfab...) with an MCP server, so agents can find CC0 parts | Apache-2.0 | Node 20 or Docker | [V] (ai-tldr) |
| three.js / glTF-Transform | Engine-side VFX (particles, light cones, noise rings, decals) and glTF compression | MIT [U] | Any | [U] |

## 5. Texture tools (short)

For a flat-shaded low-poly look we barely need textures: one small **palette atlas** (each face's UVs dropped on a colour swatch) is enough, and an agent can generate and apply it in Blender fully. Optional: **Material Maker** (MIT, node-based procedural textures) [U] and **ArmorPaint** (open source, binaries paid) [U] for a few hand-painted touches. AI texturing (Hunyuan Paint, TRELLIS PBR) adds realism we do not want and inherits the licence and VRAM issues above.

## 6. The ceiling: what an agent can make, per asset kind

Rough shares of **our** inventory at shipping quality for this stylised look. "Agent" = Claude scripting Blender, procedural tools and recolouring CC0 packs already in `packs/art3d`. "+AI" = what the free AI tools above add on top. "Human" = a person with an artist's eye (here, the owner or a volunteer) must do it or fix it.

| Asset kind (count) | Agent alone | +Free AI tools | Still needs a human | Why |
|---|---|---|---|---|
| **Props** (about 182) | 65-70% | +10% (organic props via image-to-3D, then decimate) | 20-25% | Hard-surface boxes, desks, racks, lockers, doors, cameras are easy to script. Soft or organic shapes and hero story props need an eye |
| **Room kits** (22) | 75-85% | +0-5% | 15-20% | Modular grid walls, floors, doors, trims are code-shaped. Humans judge readability from the iso camera and do set pieces |
| **Characters** (72) | 45-55% (mostly the 55 S variants: recolour, swap head, hair, accessory on CC0 base bodies) | +5-10% (accessories, a drone) | 35-45% | Base bodies (13 M) and hero characters (4 L) need clean deforming topology and an appealing face/silhouette. AI meshes fuse limbs and have no edge loops at joints |
| **Rig** (1 shared skeleton, skins for 72) | 70% (Rigify fit + auto weights by script) | +5-10% (UniRig for non-humans) | 20% | Weight fixes at shoulders, hips, hands; deciding the one skeleton |
| **Stealth animations** (about 130) | 15% (scripted simple clips: doors, levers, idle variants, head-look) plus 45-50% from CC0 / free libraries (Quaternius UAL 1-2, KayKit 161 clips, Mixamo) retargeted by script | +5-15% (webcam mocap via FreeMoCap; text-to-motion as reference only, licence) | 25-30% | Paired takedowns (attacker + victim in sync), drag body, hide in locker, climb, and the timing that sells "stealth" are the hard core. Mocap needs cleanup |
| **VFX** (about 39) | 80-90% | +0% | 10-20% | Stylised VFX are shaders and particles in code. Humans tune the feel |

**Whole inventory, weighted: about 60-70% reachable by agent + CC0 + free AI; about 30-40% needs human artist time.** That human share is roughly the 4 hero characters, the 13 base bodies, the paired stealth animation set, the shared rig's weights and a final style pass. The ceiling is not "agents can't make 3D": it is **topology that deforms well, appealing faces and silhouettes, and animation timing**. Those are judgement calls with no test an agent can run. For static, hard-surface, grid-based stuff the ceiling is high.

Note on the AI tools specifically: on this laptop (AMD, 12 GB, no CUDA) most of them do not run locally; they add their share only through free online demos or a borrowed NVIDIA GPU. Without them the totals drop by about 5-10 points, mostly in props and animation.

## 7. Best free pipeline (recommendation)

- **Props and kits:** Claude scripts Blender (`bpy`, optionally via MCP for Blender) → low-poly mesh + palette atlas → batch glTF export. CC0 packs (KayKit, Kenney, Quaternius) found via 3D Asset Server fill gaps. Organic props: Stable Fast 3D on CPU (built-in remesher) or a free online demo, then scripted decimate + repaint.
- **Characters:** one CC0 base body (male, female) → Rigify rig built once and checked by a human → agent builds the 55 variants by script (outfits, colours, heads, accessories). The 4 hero and 13 base characters: human-modelled, or CC0 base heavily edited.
- **Animation:** retarget Quaternius UAL 1-2 + KayKit clips + Mixamo onto the shared skeleton by script; record stealth-specific moves with FreeMoCap on webcams and clean them; hand-key the paired takedowns. Text-to-motion only as reference.
- **VFX:** in engine code.

## Learnings (candidate entries for `software-learnings`, not yet written there)

- **Adopt (candidate):** Blender + Python as the agent's 3D modelling tool for hard-surface low-poly props and modular kits; glTF export built in; runs on CPU. [U, not yet tried in this project]
- **Adopt (candidate):** one shared humanoid rig (Rigify or Mixamo skeleton) plus scripted retargeting of CC0 clip libraries; learned riggers (UniRig, SkinTokens, MIT) only for non-humans.
- **Adopt (candidate):** FreeMoCap (AGPL tool, outputs ours) for webcam mocap of stealth-specific moves.
- **Watch:** AssetFurnace (Apache-2.0 wrapper, v0.7.0) — the only all-in-one local text/image → rigged animated GLB tool with an AMD path; AMD path tested on RDNA3/24 GB only.
- **Reject:** Hunyuan3D-2 / 2.1 and HY-Motion for a game that may ship in the EU or UK — Tencent community licences exclude EU/UK/South Korea and bar using outputs outside the territory.
- **Reject (for shipping data):** HumanML3D/AMASS/SMPL-trained text-to-motion models (MoMask, MDM, T2M-GPT, MotionGPT): code MIT, data and body-model licences unclear for commercial use. Reference only.
- **Reject:** Cascadeur free plan — non-commercial and exports only .casc.
- **Tool limit:** TRELLIS.2 needs NVIDIA 24 GB+; Hunyuan3D shape 6 GB / texture 16-21 GB CUDA; most image-to-3D needs CUDA. This laptop has an AMD RX 6800M-class GPU (12 GB, RDNA2, no ROCm installed), so only CPU paths (Stable Fast 3D CPU, Blender) run locally.
- **Tool limit:** image-to-3D outputs are dense triangle meshes; none produce low-poly game topology. Stable Fast 3D's remesher (target vertex count) is the nearest.
- **Unclear licence:** Pixal3D — GitHub says MIT, HF model card says a custom licence; DINOv3 encoder has its own terms.

## Sources

- ai-tldr.dev 3D category: https://ai-tldr.dev/tools/?cat=multimodal&sub=three-d ; entries: https://ai-tldr.dev/tools/blender-mcp/ , https://ai-tldr.dev/tools/3d-asset-server/ , https://ai-tldr.dev/tools/assetfurnace/
- https://github.com/microsoft/TRELLIS.2
- https://github.com/TencentARC/Pixal3D , https://huggingface.co/TencentARC/Pixal3D
- https://github.com/Tencent-Hunyuan/Hunyuan3D-2 and its LICENSE
- https://github.com/Stability-AI/stable-fast-3d and LICENSE.md
- https://github.com/VAST-AI-Research/TripoSR
- https://github.com/Bingeljell/image-to-3dlab (AssetFurnace)
- https://github.com/VAST-AI-Research/UniRig ; https://huggingface.co/VAST-AI/SkinTokens
- https://github.com/EricGuo5513/momask-codes
- https://github.com/Tencent-Hunyuan/HY-Motion-1.0 ; licence issue: https://github.com/Tencent-Hunyuan/HY-Motion-1.0/issues/49
- https://github.com/freemocap/freemocap
- https://cascadeur.com/plans
