import bpy, math
from mathutils import Vector
def reset(w,h,samples,transparent):
    bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene
    S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=samples; S.cycles.use_denoising=True
    S.render.film_transparent=transparent; S.render.resolution_x=w; S.render.resolution_y=h
    S.render.image_settings.file_format='PNG'; S.render.image_settings.color_mode='RGBA' if transparent else 'RGB'
    S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Medium High Contrast'; return S
def mat(name,col,metal=0,rough=.4,coat=0,emit=0,brush=None,bump=.06):
    m=bpy.data.materials.new(name); m.use_nodes=True; N=m.node_tree.nodes; L=m.node_tree.links
    b=next(n for n in N if n.type=='BSDF_PRINCIPLED'); I=b.inputs
    I['Base Color'].default_value=(*col,1); I['Metallic'].default_value=metal; I['Roughness'].default_value=rough
    I['Coat Weight'].default_value=coat; I['Emission Color'].default_value=(*col,1); I['Emission Strength'].default_value=emit
    if brush:  # stretched noise = brushed metal
        g=N.new('ShaderNodeNewGeometry'); mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=brush
        n=N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=1; n.inputs['Detail'].default_value=4
        r=N.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value=rough-.1; r.inputs['To Max'].default_value=rough+.14
        bp=N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=bump; bp.inputs['Distance'].default_value=.02
        L.new(g.outputs['Position'],mp.inputs[0]); L.new(mp.outputs[0],n.inputs['Vector'])
        L.new(n.outputs[0],r.inputs[0]); L.new(r.outputs[0],I['Roughness']); L.new(n.outputs[0],bp.inputs['Height']); L.new(bp.outputs[0],I['Normal'])
    return m
def box(x0,x1,y0,y1,z0,z1,m,bev=.03,parent=None,seg=3):
    v=[(x,y,z) for x in(x0,x1) for y in(y0,y1) for z in(z0,z1)]
    f=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
    me=bpy.data.meshes.new('box'); me.from_pydata(v,[],f); me.materials.append(m)
    o=bpy.data.objects.new('box',me); bpy.context.scene.collection.objects.link(o); o.parent=parent
    if bev:
        b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='NONE'
    for p in me.polygons: p.use_smooth=True
    e=o.modifiers.new('n','WEIGHTED_NORMAL'); return o
def cyl(loc,r,depth,axis,m,bev=.03,parent=None,n=48):
    bpy.ops.mesh.primitive_cylinder_add(vertices=n,radius=r,depth=depth,location=loc,rotation={'x':(0,math.pi/2,0),'y':(math.pi/2,0,0),'z':(0,0,0)}[axis])
    o=bpy.context.object; o.data.materials.append(m); o.parent=parent
    for p in o.data.polygons: p.use_smooth=True
    b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=3; o.modifiers.new('n','WEIGHTED_NORMAL'); return o
def light(loc,target,sx,sy,power,col=(1,1,1)):
    l=bpy.data.lights.new('L','AREA'); l.shape='RECTANGLE'; l.size=sx; l.size_y=sy; l.energy=power; l.color=col
    o=bpy.data.objects.new('L',l); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    bpy.context.scene.collection.objects.link(o); return o
def world(col,s):
    w=bpy.data.worlds.new('W'); bpy.context.scene.world=w; w.use_nodes=True
    b=w.node_tree.nodes['Background']; b.inputs[0].default_value=(*col,1); b.inputs[1].default_value=s
def camera(loc,target,ortho=None,lens=70):
    c=bpy.data.objects.new('Cam',bpy.data.cameras.new('Cam')); S=bpy.context.scene; S.collection.objects.link(c); S.camera=c
    c.location=loc; c.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    if ortho: c.data.type='ORTHO'; c.data.ortho_scale=ortho
    else: c.data.lens=lens
    return c
