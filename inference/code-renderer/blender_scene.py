"""Procedural RAINYVID scene generator for Blender background mode.

Input is a validated JSON scene description. The renderer deliberately uses
Cycles CPU only; it never enables CUDA/OptiX or other GPU devices.
"""
import argparse
import json
import math
import os
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector

def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--request", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--frames", required=True, type=int)
    parser.add_argument("--fps", default=24, type=int)
    parser.add_argument("--threads", default=4, type=int)
    return parser.parse_args(argv)

def material(name, color, roughness=0.8, metallic=0.0, emission=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1.0)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission:
        key = "Emission Color" if "Emission Color" in bsdf.inputs else "Emission"
        bsdf.inputs[key].default_value = (*color, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission
    return mat

def assign(obj, mat):
    obj.data.materials.append(mat)
    return obj

def cube(name, loc, scale, mat, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    assign(obj, mat)
    if bevel:
        mod = obj.modifiers.new("Soft machined edges", "BEVEL")
        mod.width = bevel
        mod.segments = 2
    return obj

def uv_sphere(name, loc, scale, mat, segments=24, rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    assign(obj, mat)
    bpy.ops.object.shade_smooth()
    return obj

def cone(name, loc, radius, depth, mat, vertices=8):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius, radius2=0.0, depth=depth, location=loc)
    obj = bpy.context.object
    obj.name = name
    assign(obj, mat)
    return obj

def look_at(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()

def terrain(name, kind, mat, seed, size=42, n=64):
    rng = random.Random(seed)
    verts, faces = [], []
    for j in range(n + 1):
        y = -size / 2 + size * j / n
        for i in range(n + 1):
            x = -size / 2 + size * i / n
            if kind == "mountains":
                ridge = 2.6 * math.exp(-((x + 5 * math.sin(y * .16)) ** 2) / 90)
                ridge += 3.2 * math.exp(-((x - 10 + 3 * math.sin(y * .11)) ** 2) / 45)
                z = ridge + .28 * math.sin(x * .48) * math.cos(y * .31) + rng.uniform(-.10, .10)
            elif kind == "desert":
                z = 1.25 * math.sin(x * .22 + math.sin(y * .12)) + .35 * math.sin(y * .34) + rng.uniform(-.035, .035)
            elif kind == "ocean":
                z = .18 * math.sin(x * .7 + y * .25) + .12 * math.cos(y * .9 - x * .18)
            elif kind == "forest":
                z = .55 * math.sin(x * .21) * math.cos(y * .18) + .25 * math.sin(y * .5) + rng.uniform(-.08, .08)
            else:
                z = 0.0
            verts.append((x, y, z))
    for j in range(n):
        for i in range(n):
            a = j * (n + 1) + i
            faces.append((a, a + 1, a + n + 2, a + n + 1))
    mesh = bpy.data.meshes.new(name + " mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for poly in mesh.polygons:
        poly.use_smooth = kind == "ocean"
    if kind == "ocean":
        sub = obj.modifiers.new("Ocean surface smoothing", "SUBSURF")
        sub.levels = 1
    return obj

def add_tree(x, y, z, trunk_mat, leaf_mat, scale=1.0, pine=True):
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=.12*scale, depth=1.4*scale, location=(x,y,z+.7*scale))
    trunk = bpy.context.object
    trunk.name = "Tree trunk"
    assign(trunk, trunk_mat)
    if pine:
        for k in range(3):
            cone("Pine crown", (x,y,z+(1.25+k*.55)*scale), .85*scale*(1-k*.22), 1.7*scale, leaf_mat, 9)
    else:
        uv_sphere("Canopy", (x,y,z+2.0*scale), (1.0*scale, .9*scale, 1.1*scale), leaf_mat, 12, 8)

def make_environment(kind, seed, atmosphere):
    rng = random.Random(seed)
    mats = {
        "ground": material("Ground", (.12,.16,.13)),
        "rock": material("Slate rock", (.20,.24,.27), .95),
        "snow": material("Snow caps", (.72,.79,.82), .8),
        "sand": material("Warm dune sand", (.58,.34,.16), .9),
        "water": material("Deep ocean", (.012,.10,.17), .22, .28),
        "trunk": material("Bark", (.12,.055,.025)),
        "leaf": material("Pine green", (.025,.12,.075)),
        "leaf2": material("Canopy green", (.045,.20,.09)),
        "building": material("Concrete", (.12,.17,.22), .65),
        "glass": material("Blue glass", (.025,.12,.19), .18, .65),
        "metal": material("Dark metal", (.035,.05,.08), .28, .8),
        "glow": material("Star glow", (.7,.82,1.0), .25, .0, 3.0),
    }
    if kind == "mountains":
        terrain("Mountain range", kind, mats["rock"], seed)
        for i in range(9):
            x = -19 + i*4.7
            z = 2.5 + rng.uniform(0,2)
            cone("Snow peak", (x, 5+rng.uniform(-2,5), z+2.0), rng.uniform(2,4), rng.uniform(5,9), mats["snow"], 5)
        cube("Valley floor", (0,0,-.8), (50,50,1), mats["ground"])
    elif kind == "forest":
        terrain("Forest rolling ground", kind, mats["ground"], seed)
        for i in range(150):
            x, y = rng.uniform(-20,20), rng.uniform(-17,19)
            z = .25*math.sin(x*.21)*math.cos(y*.18)
            add_tree(x,y,z,mats["trunk"],mats["leaf"],rng.uniform(.65,1.45),True)
    elif kind == "desert":
        terrain("Sculpted dunes", kind, mats["sand"], seed)
        for i in range(32):
            x,y=rng.uniform(-20,20),rng.uniform(-18,18)
            cactus= cube("Distant desert rock", (x,y,.5), (rng.uniform(.2,.7),rng.uniform(.2,.8),rng.uniform(.5,1.8)), mats["rock"])
            cactus.rotation_euler[1]=rng.uniform(-.2,.2)
    elif kind == "ocean":
        terrain("Animated ocean base", kind, mats["water"], seed, size=55, n=80)
        for i in range(16):
            x,y=rng.uniform(-23,23),rng.uniform(-20,20)
            foam=uv_sphere("Wave crest", (x,y,.28), (rng.uniform(.5,1.8),.12,.06), mats["glow"],12,6)
            foam.keyframe_insert(data_path="location", frame=1)
            foam.location.z += .18
            foam.keyframe_insert(data_path="location", frame=48)
    elif kind == "city":
        cube("City ground", (0,0,-.55), (52,52,1), mats["metal"])
        for i in range(58):
            x,y=rng.uniform(-21,21),rng.uniform(-19,21)
            w,d,h=rng.uniform(1.1,3.2),rng.uniform(1.2,3.5),rng.uniform(2,15)
            b=cube("City tower", (x,y,h/2), (w,d,h), mats["glass"] if i%4==0 else mats["building"], .06)
            if i%5==0:
                roof=uv_sphere("Rooftop beacon", (x,y,h+.15), (.12,.12,.12), mats["glow"],12,6)
    elif kind == "space":
        cube("Space platform", (0,0,-2), (60,60,.3), mats["metal"])
        planet=uv_sphere("Distant planet", (7,9,7), (4.2,4.2,4.2), material("Planet",(.16,.23,.48),.75),48,24)
        for i in range(420):
            x,y,z=rng.uniform(-28,28),rng.uniform(-24,28),rng.uniform(1,25)
            uv_sphere("Star", (x,y,z), (.025,.025,.025), mats["glow"],8,4)
        bpy.ops.mesh.primitive_torus_add(major_radius=5.8, minor_radius=.08, major_segments=64, minor_segments=8, location=(7,9,7), rotation=(.35,.2,.25))
        assign(bpy.context.object, mats["snow"])
    return mats

def setup_world(kind, time_of_day, atmosphere):
    world=bpy.data.worlds.new("RAINYVID cinematic world") if not bpy.data.worlds else bpy.data.worlds[0]
    bpy.context.scene.world=world
    world.use_nodes=True
    bg=world.node_tree.nodes.get("Background")
    colors={
        "mountains":(.10,.17,.26,1),
        "forest":(.025,.09,.07,1),
        "desert":(.32,.16,.075,1),
        "ocean":(.018,.09,.16,1),
        "city":(.018,.03,.065,1),
        "space":(.001,.002,.012,1)
    }
    col=colors.get(kind,colors["city"])
    if time_of_day=="dawn": col=(.30,.14,.10,1)
    elif time_of_day=="day": col=(.22,.34,.48,1)
    elif time_of_day=="night": col=(.004,.008,.025,1)
    bg.inputs["Color"].default_value=col
    bg.inputs["Strength"].default_value=.35 if kind=="space" else .55
    sun_data=bpy.data.lights.new("Cinematic sun","SUN")
    sun_data.energy=2.2 if time_of_day=="day" else 1.1
    sun=bpy.data.objects.new("Cinematic sun",sun_data)
    bpy.context.collection.objects.link(sun)
    sun.rotation_euler=(math.radians(28),math.radians(-22),math.radians(-28))
    key_data=bpy.data.lights.new("Large soft key","AREA")
    key_data.energy=1700
    key_data.shape="DISK"
    key_data.size=12
    key=bpy.data.objects.new("Large soft key",key_data)
    bpy.context.collection.objects.link(key)
    key.location=(-8,-10,13)
    look_at(key,(0,0,0))
    if atmosphere in ("mist","fog"):
        # Subtle world haze through a low-strength atmospheric volume.
        vol=bpy.data.materials.new("Atmospheric haze")
        vol.use_nodes=True
        nodes=vol.node_tree.nodes
        nodes.clear()
        out=nodes.new("ShaderNodeOutputMaterial")
        principled=nodes.new("ShaderNodeVolumePrincipled")
        principled.inputs["Density"].default_value=.008 if atmosphere=="mist" else .014
        vol.node_tree.links.new(principled.outputs["Volume"],out.inputs["Volume"])
        cube_obj=cube("Atmosphere volume",(0,0,10),(65,65,35),material("Temporary volume shell",(.1,.1,.1)))
        cube_obj.data.materials.clear()
        cube_obj.data.materials.append(vol)

def setup_camera(frames, motion):
    data=bpy.data.cameras.new("RAINYVID cinema camera")
    cam=bpy.data.objects.new("RAINYVID cinema camera",data)
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera=cam
    data.lens=38
    data.dof.use_dof=True
    data.dof.focus_distance=18
    data.dof.aperture_fstop=5.6
    poses={
        "dolly":((-1,-22,8),(1,-15,7)),
        "orbit":((-16,-18,8),(12,-18,9)),
        "pan":((-13,-20,7),(13,-20,7)),
        "crane":((-2,-22,4),(0,-19,13)),
        "static":((-1,-22,8),(-1,-22,8))
    }
    start,end=poses.get(motion,poses["dolly"])
    target=(0,0,2)
    for frame,loc in ((1,start),(frames,end)):
        cam.location=loc
        look_at(cam,target)
        cam.keyframe_insert(data_path="location",frame=frame)
        cam.keyframe_insert(data_path="rotation_euler",frame=frame)
    return cam

def main():
    args=parse_args()
    request=json.loads(Path(args.request).read_text(encoding="utf-8"))
    scene_data=request.get("scene") or {}
    kind=scene_data.get("environment","city")
    if kind not in {"mountains","forest","desert","ocean","city","space"}:
        raise ValueError("Unsupported environment: "+str(kind))
    seed=int(scene_data.get("seed",42))
    random.seed(seed)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    mats=make_environment(kind,seed,scene_data.get("atmosphere","clear"))
    setup_world(kind,scene_data.get("time_of_day","sunset"),scene_data.get("atmosphere","clear"))
    setup_camera(args.frames,scene_data.get("camera_motion","dolly"))
    scene=bpy.context.scene
    scene.render.engine="CYCLES"
    scene.cycles.device="CPU"
    scene.cycles.samples=int(request.get("render_samples", os.getenv("BLENDER_SAMPLES","16")) )
    # Portable CPU builds may omit OpenImageDenoise; disable denoising so rendering works across them.
    scene.cycles.use_denoising=False
    scene.render.threads_mode="FIXED"
    scene.render.threads=max(1,min(64,args.threads))
    scene.render.resolution_x=int(request.get("width",1280))
    scene.render.resolution_y=int(request.get("height",720))
    scene.render.resolution_percentage=100
    scene.render.fps=args.fps
    scene.frame_start=1
    scene.frame_end=args.frames
    scene.render.image_settings.file_format="PNG"
    scene.render.image_settings.color_mode="RGBA"
    scene.render.filepath=str(Path(args.output)/"frame_")
    scene.render.film_transparent=False
    try:
        scene.view_settings.view_transform="AgX"
        scene.view_settings.look="AgX - Medium High Contrast"
    except (TypeError, ValueError):
        scene.view_settings.view_transform="Filmic"
        try:
            scene.view_settings.look="Medium High Contrast"
        except (TypeError, ValueError):
            pass
    scene.view_settings.exposure=0
    scene.view_settings.gamma=1
    scene.render.image_settings.color_depth="8"
    scene.render.use_file_extension=True
    scene.render.resolution_percentage=100
    scene.render.use_overwrite=True
    scene.render.use_compositing=True
    # Gentle vignette and glow are handled in a simple compositor graph.
    scene.use_nodes=True
    tree=scene.node_tree
    tree.nodes.clear()
    layers=tree.nodes.new("CompositorNodeRLayers")
    glare=tree.nodes.new("CompositorNodeGlare")
    glare.glare_type="FOG_GLOW"
    glare.quality="LOW"
    glare.threshold=1.4
    output=tree.nodes.new("CompositorNodeComposite")
    tree.links.new(layers.outputs["Image"],glare.inputs["Image"])
    tree.links.new(glare.outputs["Image"],output.inputs["Image"])
    scene.render.image_settings.color_mode="RGB"
    scene.frame_set(1)
    Path(args.output).mkdir(parents=True,exist_ok=True)
    bpy.ops.render.render(animation=True)

if __name__=="__main__":
    main()
