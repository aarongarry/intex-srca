# Prepares the downloaded sea turtle for the 3D home page (run with Blender 5.2, headless):
#
#   blender -b --python scripts/blender/prepare-turtle.py -- <scene.gltf> <out.glb> [triangles] [test-render-folder]
#
# Source model: "Sea turtle" by C.J..Goldman (https://sketchfab.com/3d-models/sea-turtle-442800e6cfe0447ba51327f863c45d7e),
# CC BY 4.0. The website credits it in the home page footer. What this script changes (the licence asks us to say so):
#   1. The 1.3-million-triangle sculpt is reduced to a web-sized mesh. Its painted (vertex) colours are kept.
#   2. A skeleton is added (body, neck, head, two-part front flippers, rear flippers, tail) and the mesh is
#      weighted to it by shape: everything under the shell stays rigid with the body, the flippers start
#      moving just outside the shell's edge, the head and neck from the shell's front edge.
#   3. The eyes are attached to the head bone, so the page can close them (by squashing them) when it sleeps.
# Coordinates below are Blender's (z up, the turtle faces +y), in the model's own units (it's about 54 long).
import bpy, mathutils, math, sys

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = argv[0], argv[1]
TARGET = int(argv[2]) if len(argv) > 2 else 180000
RENDERS = argv[3] if len(argv) > 3 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene
meshes = [o for o in scene.objects if o.type == 'MESH']

def select(objs, active=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]

# Flatten the importer's parent nodes into plain meshes in world space.
select(meshes)
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(scene.objects):
    if o.type == 'EMPTY': bpy.data.objects.remove(o)
by_mat = lambda name: [o for o in meshes if o.data.materials and o.data.materials[0].name == name]
body_parts, eye_parts, cornea_parts = by_mat('defaultMat'), by_mat('defaultMat_0'), by_mat('defaultMat_1')

# One body mesh: join the pieces, weld the seams the download split them at, then reduce it.
select(body_parts); bpy.ops.object.join(); body = bpy.context.view_layer.objects.active; body.name = 'TurtleBody'
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.00001)
bpy.ops.object.mode_set(mode='OBJECT')
ratio = min(1.0, TARGET / max(1, len(body.data.polygons)))
dec = body.modifiers.new('reduce', 'DECIMATE'); dec.ratio = ratio
bpy.ops.object.modifier_apply(modifier='reduce')
bpy.ops.object.shade_smooth()
print('BODY triangles', len(body.data.polygons))

# The eyes: much lighter versions are plenty at this size.
eyes = []
for group, name in ((eye_parts, 'TurtleEyes'), (cornea_parts, 'TurtleEyeShine')):
    if not group: continue
    select(group); bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name
    if len(o.data.polygons) > 8000:
        d = o.modifiers.new('reduce', 'DECIMATE'); d.ratio = 8000 / len(o.data.polygons); bpy.ops.object.modifier_apply(modifier='reduce')
    bpy.ops.object.shade_smooth()
    eyes.append(o)

# ---- the skeleton
V = mathutils.Vector
J = {
    'shoulderL': V((-10.5, 9.0, -2.0)), 'elbowL': V((-18.0, 6.5, -5.5)), 'tipL': V((-26.3, 3.0, -9.5)),
    'hipL': V((-7.5, -16.0, -2.5)), 'rearTipL': V((-11.8, -26.3, -6.1)),
    'neck': V((0, 12.5, -0.5)), 'headJ': V((0, 18.0, 0.5)), 'nose': V((0, 27.6, 3.1)),
    'tail': V((0, -20.0, -1.0)), 'tailTip': V((0, -23.2, -0.8)),
}
mirror = lambda v: V((-v.x, v.y, v.z))
arm_data = bpy.data.armatures.new('TurtleRig'); rig = bpy.data.objects.new('TurtleRig', arm_data)
scene.collection.objects.link(rig)
select([rig]); bpy.ops.object.mode_set(mode='EDIT')
def bone(name, head, tail, parent=None):
    b = arm_data.edit_bones.new(name); b.head, b.tail = head, tail
    if parent: b.parent = arm_data.edit_bones[parent]
    return b
bone('body', V((0, -3, 0)), V((0, 3, 0)))
bone('neck', J['neck'], J['headJ'], 'body'); bone('head', J['headJ'], J['nose'], 'neck')
bone('tail', J['tail'], J['tailTip'], 'body')
for s, m in (('L', lambda v: v), ('R', mirror)):
    bone(f'front_{s}_up', m(J['shoulderL']), m(J['elbowL']), 'body')
    bone(f'front_{s}_low', m(J['elbowL']), m(J['tipL']), f'front_{s}_up')
    bone(f'rear_{s}', m(J['hipL']), m(J['rearTipL']), 'body')
bpy.ops.object.mode_set(mode='OBJECT')

# ---- weights, by shape
def ss(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
A, B, CY, N = 14.7, 18.5, -3.5, 3.0        # the shell's outline seen from above (a rounded rectangle)
def shell_f(x, y): return (abs(x) / A) ** N + (abs(y - CY) / B) ** N   # < 1 inside the outline
names = [b.name for b in arm_data.bones]
groups = {n: body.vertex_groups.new(name=n) for n in names}
mw = body.matrix_world
per_bone = {n: [] for n in names}
for v in body.data.vertices:
    p = mw @ v.co
    x, y, z = p.x, p.y, p.z
    w = dict.fromkeys(names, 0.0)
    outside = ss(1.0, 1.32, shell_f(x, y))          # 0 under the shell, 1 clear of its edge
    if abs(x) < 8.5 and y > 10:                      # neck and head, in front of the shell
        h = ss(12.5, 15.8, y) * (1 - ss(6.5, 8.5, abs(x)))
        head = ss(17.0, 20.0, y)
        w['head'], w['neck'] = h * head, h * (1 - head)
    if abs(x) < 3.2 and y < -18.5:                   # tail
        w['tail'] = ss(-19.8, -21.8, y)
    side = 'L' if x < 0 else 'R'
    if y > -7 and abs(x) > 6:                        # front flippers
        fw = outside * (1 - w['head'] - w['neck'])
        sh = J['shoulderL'] if side == 'L' else mirror(J['shoulderL'])
        tip = J['tipL'] if side == 'L' else mirror(J['tipL'])
        axis = tip - sh; s = (p - sh).dot(axis) / axis.length_squared
        low = ss(0.42, 0.64, s)
        w[f'front_{side}_up'], w[f'front_{side}_low'] = fw * (1 - low), fw * low
    elif y <= -7 and abs(x) > 3.2:                   # rear flippers
        w[f'rear_{side}'] = outside * (1 - w['tail'])
    used = sum(w.values())
    w['body'] = max(0.0, 1.0 - used)
    total = sum(w.values())
    for n, val in w.items():
        if val > 1e-4: per_bone[n].append((v.index, val / total))
for n, items in per_bone.items():
    for idx, val in items: groups[n].add([idx], val, 'REPLACE')
mod = body.modifiers.new('rig', 'ARMATURE'); mod.object = rig
body.parent = rig

# Eyes ride on the head bone (so the page can squash them shut).
for o in eyes:
    select([o, rig], rig); arm_data.bones.active = arm_data.bones['head']
    bpy.ops.object.parent_set(type='BONE', keep_transform=True)

# ---- optional test renders of a pose (to check the weights by eye)
if RENDERS:
    import os; os.makedirs(RENDERS, exist_ok=True)
    pb = rig.pose.bones
    def rot(name, axis, deg):
        pb[name].rotation_mode = 'QUATERNION'
        pb[name].rotation_quaternion = mathutils.Quaternion(axis, math.radians(deg))
    # Bone-local x is across the bone: a flap for the flippers, a nod for the neck and head.
    rot('front_L_up', (1, 0, 0), 30); rot('front_L_low', (1, 0, 0), 20)
    rot('front_R_up', (1, 0, 0), -30); rot('rear_L', (1, 0, 0), 25); rot('neck', (1, 0, 0), 12); rot('head', (1, 0, 0), 15)
    bpy.context.view_layer.update()
    scene.render.engine = 'BLENDER_WORKBENCH'
    sh = scene.display.shading; sh.light = 'STUDIO'; sh.color_type = 'VERTEX'; sh.show_cavity = True
    scene.render.resolution_x, scene.render.resolution_y = 900, 700
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
    for name, d in {'pose-top': (0, 0, 1), 'pose-front': (0, 1, .15), 'pose-34': (.8, .7, .5)}.items():
        dv = V(d).normalized(); cam.location = dv * 100
        cam.rotation_euler = (-cam.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = f'{RENDERS}/{name}.png'; bpy.ops.render.render(write_still=True)
    for b in pb: b.rotation_quaternion = (1, 0, 0, 0)
    bpy.context.view_layer.update()

# ---- export: skin and the painted colours, no textures or UVs needed
select([rig, body] + eyes, rig)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_skins=True,
                          export_animations=False, export_texcoords=False, export_normals=True,
                          export_vertex_color='ACTIVE', export_yup=True)
print('EXPORTED', OUT)
