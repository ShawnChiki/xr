import pycolmap, sys, pathlib, shutil, math
d = pathlib.Path(sys.argv[1]); f0 = float(sys.argv[2]) if len(sys.argv) > 2 else 1000
db = d/'db.db'; out = d/'sparse'
if db.exists(): db.unlink()
shutil.rmtree(out, ignore_errors=True); out.mkdir()
ro = pycolmap.ImageReaderOptions(); ro.camera_model = 'SIMPLE_RADIAL'; ro.camera_params = f'{f0},540,960,0'
pycolmap.extract_features(db, d/'images', camera_mode=pycolmap.CameraMode.SINGLE, reader_options=ro)
try:
    po = pycolmap.SequentialPairingOptions(); po.overlap = 8; pycolmap.match_sequential(db, pairing_options=po)
except Exception as e:
    print('seq opts', e); pycolmap.match_sequential(db)
mo = pycolmap.IncrementalPipelineOptions(); mo.min_model_size = 5
maps = pycolmap.incremental_mapping(db, d/'images', out, options=mo)
for k, r in maps.items():
    cam = list(r.cameras.values())[0]
    print('model', k, 'images', r.num_reg_images(), 'points', r.num_points3D(), 'f', round(cam.params[0]), 'k', round(cam.params[3], 4), 'err', round(r.compute_mean_reprojection_error(), 2))
