import pycolmap,os,shutil
db='sfm/db.db'
mo=pycolmap.FeatureMatchingOptions(); mo.guided_matching=True; mo.sift.max_ratio=.85
mo.num_threads=1; mo.guided_matching=False; mo.use_gpu=False
pycolmap.match_exhaustive(db,matching_options=mo)
import sqlite3; d=sqlite3.connect(db); ids=dict(d.execute('select image_id,name from images')); print({ids[i][:4]:r for i,r in d.execute('select image_id,rows from keypoints')})
P=[(r,ids[(p-p%2147483647)//2147483647][:4],ids[p%2147483647][:4]) for p,r in d.execute('select pair_id,rows from two_view_geometries') if r]; print(sorted(P,reverse=True)[:60])
o=pycolmap.IncrementalPipelineOptions(); o.min_model_size=3; o.ba_refine_principal_point=False; o.mapper.abs_pose_min_num_inliers=18; o.mapper.init_min_num_inliers=60; o.multiple_models=True
shutil.rmtree('sfm/sparse',ignore_errors=True); os.makedirs('sfm/sparse')
for k,r in pycolmap.incremental_mapping(db,'sfm/images','sfm/sparse',options=o).items(): print(k,r.num_reg_images(),[i.name[:4] for i in r.images.values()],r.num_points3D(),round(r.compute_mean_reprojection_error(),2),[(c.width,c.params.round(3).tolist()) for c in r.cameras.values()])
