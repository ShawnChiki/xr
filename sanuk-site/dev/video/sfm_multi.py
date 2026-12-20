"""One 3D solve from several videos of the same site (each in its own folder: work/images/v1, v2, ...), one lens per video.
    python3 dev/video/sfm_multi.py work [step for cross-links, default 4] [frames to skip: e.g. 2 = every other frame; "v5" keeps all of v5] [dense:v1 …] [resume]
Close-up videos need 2 frames a second or they break into pieces (the Wonder letters: 1 a second gave five separate models).
Pairs: every frame with its next 8 in the same video, plus every `step`-th frame against every other `step`-th frame of ALL the videos
(that is what joins the videos to each other, and closes loops when he walks back).
Writes work/sparse/0 like sfm_video.py. Then align it (to a LiDAR scan: fit_scan.py; or align.py)."""
import pycolmap, sys, pathlib, shutil, time
d = pathlib.Path(sys.argv[1]); step = int(sys.argv[2]) if len(sys.argv) > 2 else 4; skip = int(sys.argv[3]) if len(sys.argv) > 3 else 1; keepall = sys.argv[4:]; DENSE = [a[6:] for a in sys.argv if a.startswith('dense:')]   # dense:v1 = twice the cross-links for that video (close-ups)
db = d/'db.db'; out = d/'sparse'
RESUME = 'resume' in sys.argv   # keep the database: only new frames and new pairs are computed
if db.exists() and not RESUME: db.unlink()
shutil.rmtree(out, ignore_errors=True); out.mkdir()
vids = {}
for v in sorted(p.name for p in (d/'images').iterdir() if p.is_dir()):
    fs = sorted(f.name for f in (d/'images'/v).glob('*.jpg')); vids[v] = [f'{v}/{f}' for f in (fs if v in keepall else fs[::skip])]
names = [n for v in vids.values() for n in v]; print({v: len(f) for v, f in vids.items()}, 'frames', len(names), flush=True)
ro = pycolmap.ImageReaderOptions(); ro.camera_model = 'SIMPLE_RADIAL'
eo = pycolmap.FeatureExtractionOptions(); eo.sift.max_num_features = 5000; eo.num_threads = 2
t0 = time.time(); pycolmap.extract_features(db, d/'images', image_names=names, camera_mode=pycolmap.CameraMode.PER_FOLDER, reader_options=ro, extraction_options=eo); print('features %.0f s' % (time.time() - t0), flush=True)
pairs = set()
for fs in vids.values():
    for i, a in enumerate(fs):
        for b in fs[i + 1:i + 9]: pairs.add((a, b))
key = [f for v, fs in vids.items() for f in (fs[::step] + (fs[step//2::step] if v in DENSE else []))]
for i, a in enumerate(key):
    for b in key[i + 1:]: pairs.add((a, b))
(d/'pairs.txt').write_text('\n'.join(f'{a} {b}' for a, b in sorted(pairs)) + '\n'); print('pairs', len(pairs), flush=True)
po = pycolmap.ImportedPairingOptions(); po.match_list_path = str(d/'pairs.txt'); t0 = time.time(); pycolmap.match_image_pairs(db, pairing_options=po); print('matching %.0f s' % (time.time() - t0), flush=True)
mo = pycolmap.IncrementalPipelineOptions(); mo.min_model_size = 10; mo.num_threads = 2; mo.ba_global_frames_ratio = 1.35; mo.ba_global_points_ratio = 1.35; mo.ba_refine_principal_point = False
t0 = time.time(); maps = pycolmap.incremental_mapping(db, d/'images', out, options=mo); print('mapping %.0f s' % (time.time() - t0), flush=True)
for k, r in maps.items():
    reg = {}
    for im in r.images.values():
        if im.has_pose: reg[im.name.split('/')[0]] = reg.get(im.name.split('/')[0], 0) + 1
    print('model', k, 'images', r.num_reg_images(), reg, 'points', r.num_points3D(), 'err', round(r.compute_mean_reprojection_error(), 2), {c.camera_id: (round(c.params[0]), round(c.params[3], 4)) for c in r.cameras.values()})
