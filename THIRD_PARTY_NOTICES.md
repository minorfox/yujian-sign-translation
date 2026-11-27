# Third-Party Notices and Licenses

This repository integrates and builds upon several open-source projects. Model weights and datasets are **not** bundled in this repository and must be obtained directly from their respective upstream sources under their original terms.

## Upstream Projects & Included Code

1. **Uni-Sign** (`https://github.com/ZechengLi19/Uni-Sign`, weights at `https://huggingface.co/ZechengLi19/Uni-Sign`)
   - Used in `yujian-backend-workcopy/` (`models.py`, `datasets.py`, `stgcn_layers/`, `deformable_attention_2d.py`, `SLRT_metrics.py`, `utils.py`, etc.).
   - Pretrained weights (`csl_daily_pose_only_slt.pth`, `csl_stage1_weight.pth`) and `CSL-News_pose` are distributed under **CC-BY-NC-4.0 (Non-Commercial)** by upstream. Verify licensing before any commercial deployment.

2. **Yujian Backend / Gesture Mini Program Competition Base**
   - Backend base derived from `https://github.com/Kirawii/Yujian` (MIT).
   - WeChat Mini Program base derived from `https://github.com/HanaViolet/gesture`.

3. **RTMLib / OpenMMLab MMPose ONNX Models** (`https://github.com/Tau-J/rtmlib`)
   - Vendored helper code in `yujian-backend-workcopy/demo/rtmlib-main/` under **Apache-2.0** (see its bundled `LICENSE`).
   - ONNX detector/pose weights downloaded locally via `prepare_assets.py` from OpenMMLab.

4. **mT5-base Configuration & Tokenizer** (`https://huggingface.co/google/mt5-base`)
   - Downloaded locally via `prepare_assets.py` under **Apache-2.0**.

5. **Expo / React Native Template (`yujian-app/`)**
   - Derived from Expo template under **MIT** (see `yujian-app/LICENSE`).

6. **Three.js / `threejs-miniprogram`**
   - Vendored in `yujian-miniprogram/libs/three/three.js` under **MIT**.

7. **Referenced Evaluation Datasets (Not Included)**
   - `CSL-Clinic` (`https://huggingface.co/datasets/rzhao/CSL-Clinic`) — referenced in audit markdown notes only; no media files are distributed here.
   - `CSL-News_pose` (`https://huggingface.co/datasets/ZechengLi19/CSL-News_pose`) — CC-BY-NC-4.0; referenced in audit markdown notes only; no pose files are distributed here.
