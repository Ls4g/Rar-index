"""Renders the gallery cabinets in public/galleries. Needs: pip install bpy shapely
OUT=renders python3 cabinet.py THEME(studio|walnut|museum|vault|lacquer|tokyo) LAYOUT(wide|phone|wideshelf|phoneshelf) PIXEL_WIDTH SAMPLES
Used: 1920 wide, 1080 phone, 24 samples (Vault and Lacquer top cabinets: 40), then post.py for tokyo, saved as WebP quality 84."""
import sys,json; from common import *
from shapely.geometry import Point,LineString,box as rect
from shapely.ops import unary_union
import os
FONT=os.environ.get('JPFONT','')  # Japanese font file, needed for tokyo only
OUT=os.path.abspath(os.environ.get('OUT','.'))
TH,LAY,PW,SPP=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4])
WIDE=LAY in('wide','wideshelf'); SH=LAY.endswith('shelf')   # *shelf = repeatable row that stacks under the main cabinet
if LAY=='wideshelf':
    X,Z0,Z1,D=8.3,-.66,4.16,26; N=[(-6.95,6.95,0,3.9)]; PL=[]
    PANELS=[(-8.6,8.6,-2,-.22),(-8.6,-7.12,-.17,4.1),(7.12,8.6,-.17,4.1)]; BOLTS=[(s*7.7,z,1) for s in(-1,1) for z in(2.95,.95)]; RIV=[]
elif LAY=='phoneshelf':
    X,Z0,Z1,D=4.6,-.62,4.26,20; N=[(-3.75,3.75,0,4.0)]; PL=[]
    PANELS=[(-5,5,-2,-.22),(-5,-3.92,-.17,4.2),(3.92,5,-.17,4.2)]; BOLTS=[(s*4.27,z,.62) for s in(-1,1) for z in(3.0,1.0)]; RIV=[]
elif WIDE:
    X,Z0,Z1,D=8.3,-3.6,4.55,26
    N=[(-6.95,-3.75,-2.0,3.45),(-3.15,3.15,-2.0,3.45),(3.75,6.95,-2.0,3.45)]
    PL=[(-5.35,-2.72,1.0),(0,-2.72,1.75),(5.35,-2.72,1.0)]
    PANELS=[(-8.6,8.6,3.62,5.2),(-8.6,8.6,-4.4,-2.17),(-8.6,-7.12,-2.12,3.57),(-3.58,-3.32,-2.12,3.57),(3.32,3.58,-2.12,3.57),(7.12,8.6,-2.12,3.57)]
    BOLTS=[(s*7.7,z,1) for s in(-1,1) for z in(2.6,.72,-1.16)]; RIV=[(s*7.7,z) for s in(-1,1) for z in(4.08,-2.85)]
else:
    X,Z0,Z1,D=4.6,-7.25,7.0,20
    N=[(-3.75,3.75,1.35,6.2),(-3.75,-.3,-5.45,-.45),(.3,3.75,-5.45,-.45)]
    PL=[(0,.45,2.3),(-2.02,-6.32,1.6),(2.02,-6.32,1.6)]
    PANELS=[(-5,5,6.37,7.6),(-5,5,-.28,1.18),(-5,5,-7.8,-5.62),(-5,-3.92,1.23,6.32),(3.92,5,1.23,6.32),(-5,-3.92,-5.57,-.33),(3.92,5,-5.57,-.33),(-.13,.13,-5.57,-.33)]
    BOLTS=[(s*4.27,z,.62) for s in(-1,1) for z in(5.0,2.6,-1.7,-4.2)]; RIV=[(s*4.2,z) for s in(-1,1) for z in(6.68,.45,-6.6)]
ZC=(Z0+Z1)/2; HH=4.075 if WIDE else 7.125; PH=round(PW*(Z1-Z0)/(2*X)); S=reset(PW,PH,SPP,False)
V=TH=='vault'
if V:
    face=mat('satin chrome',(.90,.92,.95),1,.13,brush=(.35,5,30),bump=.018); trim=mat('polished chrome',(.93,.94,.96),1,.06)
    gold=mat('brass',(.86,.56,.20),1,.2,brush=(.8,8,60)); dark=mat('gunmetal',(.10,.11,.13),1,.3)
    back=mat('lining',(.010,.016,.030),0,.8); floor=trim; ledc=(.86,.93,1)
elif TH=='lacquer':
    face=mat('red lacquer',(.36,.010,.008),0,.13,1); trim=mat('gold',(1,.60,.20),.72,.2); gold=mat('gold satin',(1,.62,.22),.72,.28,brush=(.8,8,50),emit=.13)
    dark=mat('black lacquer',(.006,.005,.005),0,.1,1); floor=dark; ledc=(1,.78,.5)
    back=mat('nashiji',(.008,.006,.006),0,.3,.6); T=back.node_tree; n,l=T.nodes,T.links   # sprinkled gold dust, denser low down
    b=next(q for q in n if q.type=='BSDF_PRINCIPLED'); g=n.new('ShaderNodeNewGeometry'); v=n.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value=17
    l.new(g.outputs['Position'],v.inputs['Vector']); sp=n.new('ShaderNodeSeparateColor'); l.new(v.outputs['Color'],sp.inputs[0])
    m1=n.new('ShaderNodeMath'); m1.operation='MULTIPLY'; m1.inputs[1].default_value=.26; l.new(sp.outputs[0],m1.inputs[0])
    m2=n.new('ShaderNodeMath'); m2.operation='LESS_THAN'; l.new(v.outputs['Distance'],m2.inputs[0]); l.new(m1.outputs[0],m2.inputs[1])
    m3=n.new('ShaderNodeMath'); m3.operation='GREATER_THAN'; m3.inputs[1].default_value=.62; l.new(sp.outputs[1],m3.inputs[0])
    m4=n.new('ShaderNodeMath'); m4.operation='MULTIPLY'; l.new(m2.outputs[0],m4.inputs[0]); l.new(m3.outputs[0],m4.inputs[1])
    mx=n.new('ShaderNodeMix'); mx.data_type='RGBA'; l.new(m4.outputs[0],mx.inputs[0]); mx.inputs[6].default_value=(.008,.006,.006,1); mx.inputs[7].default_value=(1,.55,.16,1)
    l.new(mx.outputs[2],b.inputs['Base Color']); l.new(m4.outputs[0],b.inputs['Metallic'])
elif TH=='studio':
    face=mat('charcoal',(.040,.042,.048),0,.42); trim=mat('black alu',(.16,.165,.18),1,.34); gold=mat('alu plate',(.62,.63,.66),1,.34,brush=(.8,8,60),emit=.24)
    dark=mat('graphite',(.03,.031,.035),0,.6); floor=dark; back=mat('grey',(.085,.088,.098),0,.85); ledc=(1,.95,.88)
elif TH=='walnut':
    # Real walnut reads sharp because of three things at different sizes: growth lines with one hard edge,
    # fine straight fibres, and short dark pores. The denoiser must not smooth them (guides left unfiltered).
    S.cycles.denoising_prefilter='NONE'
    def wood(name,a_,b_,rough,coat,upright=False,plain=False):  # plain: fine fibre only, for thin mouldings
        m=mat(name,a_,0,rough,coat); n,l=m.node_tree.nodes,m.node_tree.links; b=next(q for q in n if q.type=='BSDF_PRINCIPLED')
        g=n.new('ShaderNodeNewGeometry')
        def grain(scale,detail,dist=0,rgh=.5):
            p=n.new('ShaderNodeMapping'); p.inputs['Scale'].default_value=scale[::-1] if upright else scale; l.new(g.outputs['Position'],p.inputs[0])
            t=n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=1; t.inputs['Detail'].default_value=detail; t.inputs['Distortion'].default_value=dist; t.inputs['Roughness'].default_value=rgh; l.new(p.outputs[0],t.inputs['Vector']); return t.outputs[0]
        def op(kind,x,y):
            q=n.new('ShaderNodeMath'); q.operation=kind
            for i_,v_ in enumerate((x,y)):
                if isinstance(v_,(int,float)): q.inputs[i_].default_value=v_
                else: l.new(v_,q.inputs[i_])
            return q.outputs[0]
        def ramp(x,*stops):
            r=n.new('ShaderNodeValToRGB'); l.new(x,r.inputs[0]); e=r.color_ramp.elements
            while len(e)<len(stops): e.new(.5)
            for q,(p,v_) in zip(e,stops): q.position=p; q.color=(v_,v_,v_,1)
            return r.outputs[0]
        rings=op('FRACT',op('ADD',op('MULTIPLY',grain((.14,1.3,1.7),2,.4),12),op('MULTIPLY',grain((1.1,24,46),3),.22)),0)
        line=.8 if plain else ramp(rings,(0,.88),(.55,.74),(.84,.42),(.95,.22),(1,.88))
        fibre=ramp(grain((1.3,40,85),4,0,.62),(.30,.38),(.70,1))
        tone=grain((.35,2,3.2),2)
        t=op('ADD',op('MULTIPLY',op('MULTIPLY',line,fibre),1.25),op('MULTIPLY',op('SUBTRACT',tone,.5),.5))
        pore=ramp(grain((3.2,60,75),1),(.655,0),(.70,1))
        c=n.new('ShaderNodeMix'); c.data_type='RGBA'; l.new(t,c.inputs[0]); c.inputs[6].default_value=(*a_,1); c.inputs[7].default_value=(*b_,1)
        d=n.new('ShaderNodeMix'); d.data_type='RGBA'; l.new(op('MULTIPLY',pore,.65),d.inputs[0]); l.new(c.outputs[2],d.inputs[6]); d.inputs[7].default_value=(*[q*.30 for q in a_],1); l.new(d.outputs[2],b.inputs['Base Color'])
        bp=n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.16; bp.inputs['Distance'].default_value=.012; l.new(op('SUBTRACT',fibre,pore),bp.inputs['Height']); l.new(bp.outputs[0],b.inputs['Normal']); return m
    face=wood('walnut',(.060,.022,.009),(.25,.113,.049),.36,.25); face_v=wood('walnut upright',(.060,.022,.009),(.25,.113,.049),.36,.25,True); trim=wood('dark walnut',(.030,.011,.005),(.075,.031,.013),.3,.4,plain=True); dark=wood('inner walnut',(.03,.012,.006),(.10,.042,.018),.5,0,plain=True); floor=dark
    back=mat('felt',(.075,.048,.030),0,.9); gold=mat('brass',(.90,.60,.24),1,.26,brush=(.8,8,60),emit=.20); ledc=(1,.80,.55)
elif TH=='museum':
    face=mat('plaster',(.84,.82,.785),0,.9,brush=(2.2,2.2,2.2),bump=.10); trim=mat('pale oak',(.52,.36,.21),0,.45,brush=(1,12,12),bump=.05); gold=mat('caption card',(.97,.965,.94),0,.6,emit=.42)
    dark=mat('white inner',(.66,.65,.63),0,.85); floor=mat('oak floor',(.50,.35,.21),0,.4); back=mat('linen',(.42,.415,.40),0,.95); ledc=(1,.94,.86)
else:  # tokyo: wet tiled shopfront at night
    face=mat('wet tile',(.012,.030,.040),0,.16,1); n,l=face.node_tree.nodes,face.node_tree.links; b=next(q for q in n if q.type=='BSDF_PRINCIPLED')
    g=n.new('ShaderNodeNewGeometry'); sx=n.new('ShaderNodeSeparateXYZ'); l.new(g.outputs['Position'],sx.inputs[0]); cx_=n.new('ShaderNodeCombineXYZ'); l.new(sx.outputs[0],cx_.inputs[0]); l.new(sx.outputs[2],cx_.inputs[1])
    bk=n.new('ShaderNodeTexBrick'); l.new(cx_.outputs[0],bk.inputs['Vector']); bk.offset=.5
    for k_,v_ in {'Scale':1,'Mortar Size':.018,'Mortar Smooth':.3,'Brick Width':.62,'Row Height':.2}.items(): bk.inputs[k_].default_value=v_
    bk.inputs['Color1'].default_value=(.030,.085,.110,1); bk.inputs['Color2'].default_value=(.050,.120,.140,1); bk.inputs['Mortar'].default_value=(.010,.014,.018,1); l.new(bk.outputs['Color'],b.inputs['Base Color'])
    bp=n.new('ShaderNodeBump'); bp.invert=True; bp.inputs['Strength'].default_value=.5; bp.inputs['Distance'].default_value=.02; l.new(bk.outputs['Fac'],bp.inputs['Height']); l.new(bp.outputs[0],b.inputs['Normal'])
    trim=mat('shop timber',(.060,.026,.014),0,.22,.8); dark=mat('shop inner',(.07,.035,.018),0,.6); floor=mat('counter',(.16,.075,.032),0,.35,.3); back=dark; gold=mat('light box',(1,.74,.42),0,.5,emit=.95); ledc=(1,.70,.38)
led=mat('led',ledc,0,.5,emit=8)
for a,b,c,d in PANELS: box(a,b,0,2.6,c,d,face_v if TH=='walnut' and d-c>b-a else face,.07,seg=5)
box(-X-2,X+2,2.0,2.2,Z0-2,Z1+2,back,0)
for a,b,c,d in N:
    t=.17
    cu=bpy.data.curves.new('frame','CURVE'); cu.dimensions='2D'; cu.fill_mode='BOTH'; cu.extrude=.135; cu.bevel_depth=.06; cu.bevel_resolution=5; cu.materials.append(trim)
    for x0,x1,z0,z1 in((a-t+.06,b+t-.06,c-t+.06,d+t-.06),(a-.04,b+.04,c-.04,d+.04)):
        sp_=cu.splines.new('POLY'); sp_.points.add(3); sp_.use_cyclic_u=True
        for p_,(x,z) in zip(sp_.points,((x0,z0),(x1,z0),(x1,z1),(x0,z1))): p_.co=(x,z,0,1)
    fo=bpy.data.objects.new('frame',cu); fo.rotation_euler=(math.pi/2,0,0); fo.location=(0,.055,0); S.collection.objects.link(fo)
    side=dark
    box(a-.1,a+.01,.2,2,c,d,side,0); box(b-.01,b+.1,.2,2,c,d,side,0); box(a,b,.2,2,d-.01,d+.1,side,0); box(a,b,.12,2,c-.1,c+.09,floor,.03)
    box(a+.25,b-.25,.24,.31,d-.08,d-.03,led,.01)
    light(((a+b)/2,.45,d-.12),((a+b)/2,1.35,c),b-a-.5,.25,dict(vault=42,lacquer=40,studio=46,walnut=48,museum=30,tokyo=25 if SH else 33)[TH]*(b-a),ledc)
PHH=.29 if WIDE else .42
for cx,z,w in PL:
    box(cx-w,cx+w,-.1,.03,z-PHH,z+PHH,gold,.05)
    for s in(-1,1): TH in('museum','tokyo') or cyl((cx+s*(w-.14),-.11,z),.045,.05,'y',dark,.01)
if V:
    for x,z,k in BOLTS:
        box(x-.38*k,x+.38*k,-.17,.05,z-.54*k,z+.54*k,dark,.07); cyl((x,-.27,z),.28*k,.7*k,'x',trim,.05); cyl((x,-.27,z),.295*k,.13*k,'x',gold,.02)
    for x,z in RIV: cyl((x,-.03,z),.14 if WIDE else .11,.13,'y',trim,.05)
elif TH=='lacquer' and not SH:
    # seigaiha (traditional wave pattern) as raised gold line along the base
    R=.62 if WIDE else .5; top=(-2.42 if WIDE else -5.82); rows=[]; z=Z0-.62; j=0
    keep=unary_union([rect(-X-1,Z0-1,X+1,top)])
    plates=unary_union([rect(cx-w-.12,z_-.12-(.29 if WIDE else .42),cx+w+.12,z_+.12+(.29 if WIDE else .42)) for cx,z_,w in PL])
    while z<top: rows.append((z,[(-X-1.3+i*2*R+(R if j%2 else 0)) for i in range(int(2*X/(2*R))+4)])); z+=R*.5; j+=1
    segs=[]
    for i,(z,xs) in enumerate(rows):
        front=unary_union([Point(x,zz).buffer(R*1.0,64) for zz,xx in rows[max(0,i-3):i] for x in xx]) if i else None
        for x in xs:
            for rr in(1,.72,.44):
                L=LineString([(x+R*rr*math.cos(t*math.pi/48),z+R*rr*math.sin(t*math.pi/48)) for t in range(49)])
                L=L.intersection(keep).difference(plates)
                if front is not None: L=L.difference(front)
                segs+=[q for q in(getattr(L,'geoms',[L])) if q.geom_type=='LineString' and q.length>.03]
    cu=bpy.data.curves.new('waves','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.013; cu.bevel_resolution=2; cu.materials.append(trim)
    for q in segs:
        s=cu.splines.new('POLY'); p=list(q.coords); s.points.add(len(p)-1)
        for a,(x,zz) in zip(s.points,p): a.co=(x,-.006,zz,1)
    S.collection.objects.link(bpy.data.objects.new('waves',cu))
    # gold corner fittings
    k=1 if WIDE else .8; e=.16
    for sx in(-1,1):
        for sz,zz in((1,Z1-e),(-1,Z0+e)):
            if sz<0: continue
            x=sx*(X-e); A,B=sorted((x,x-sx*1.15*k)); C,Dd=sorted((zz,zz-.24)); box(A,B,-.05,.03,C,Dd,gold,.03)
            A,B=sorted((x,x-sx*.24)); C,Dd=sorted((zz,zz-.78*k)); box(A,B,-.052,.03,C,Dd,gold,.03)
            cyl((x-sx*.12,-.06,zz-.12),.055,.06,'y',trim,.02)
    zl=Z1-e-.12; box(-X+1.15*k+.35,X-1.15*k-.35,-.03,.03,zl-.02,zl+.02,trim,.01)
elif TH=='tokyo':
    import random; random.seed(7); JP=bpy.data.fonts.load(FONT)
    # plain vertical timber boards behind the display, so nothing competes with the covers
    boards=[mat('board%d'%i,c,0,.5,.15,brush=(9,3,.7),bump=.05) for i,c in enumerate([(.128,.066,.038),(.108,.055,.032),(.146,.077,.045)])]
    for a,b,c,d in N:
        n_=round((b-a)/.52); w_=(b-a)/n_
        for i in range(n_): box(a+i*w_,a+(i+1)*w_,1.86,2.05,c,d,boards[random.randrange(3)],.022)
    probe=bpy.data.curves.new('p','FONT'); probe.body='漫'; probe.font=JP; probe.size=1; po=bpy.data.objects.new('p',probe); S.collection.objects.link(po); bpy.context.view_layer.update(); GS=.92/max(po.dimensions.x,.01); bpy.data.objects.remove(po)
    def neon(txt,x,z,size,col,vert=False):
        nm=mat('neon '+txt,col,0,.3,emit=3.4); st=size*1.12
        for i,ch in enumerate(txt if vert else [txt]):
            cu=bpy.data.curves.new('t','FONT'); cu.body=ch; cu.font=JP; cu.size=size*GS; cu.align_x='CENTER'; cu.align_y='CENTER'; cu.fill_mode='BOTH'; cu.extrude=.012; cu.bevel_depth=.004; cu.materials.append(nm)
            o=bpy.data.objects.new('neon',cu); o.rotation_euler=(math.pi/2,0,0); zz=z+((len(txt)-1)/2-i)*st if vert else z; o.location=(x,-.17,zz); S.collection.objects.link(o)
            p=bpy.data.lights.new('spill','POINT'); p.color=col; p.energy=(55 if vert else 150)*size; p.shadow_soft_size=.3; q=bpy.data.objects.new('spill',p); q.location=(x,-.75,zz); q.visible_glossy=False; S.collection.objects.link(q)
    PK,CY,AM=(1,.06,.30),(.04,.72,1),(1,.36,.05)
    def tube(x0,x1,z,col):
        nm=mat('tube',col,0,.3,emit=3.4); cyl(((x0+x1)/2,-.12,z),.022,x1-x0,'x',nm,0,n=12)
        p=bpy.data.lights.new('spill','AREA'); p.shape='RECTANGLE'; p.size=x1-x0; p.size_y=.1; p.color=col; p.energy=14*(x1-x0); q=bpy.data.objects.new('spill',p); q.location=((x0+x1)/2,-.5,z); q.rotation_euler=(math.pi/2,0,0); q.visible_glossy=False; S.collection.objects.link(q)
    if SH:
        for q,col in((-1,CY),(1,AM if WIDE else PK)):
            x=q*(7.72 if WIDE else 4.28); cyl((x,-.12,1.96),.022,2.9,'z',mat('tube',col,0,.3,emit=3.4),0,n=12)
            p=bpy.data.lights.new('spill','AREA'); p.shape='RECTANGLE'; p.size=.1; p.size_y=2.9; p.color=col; p.energy=30; o=bpy.data.objects.new('spill',p); o.location=(x,-.5,1.96); o.rotation_euler=(math.pi/2,0,0); o.visible_glossy=False; S.collection.objects.link(o)
    elif WIDE:
        neon('古本・まんが',0,4.07,.66,PK); neon('漫画専門',-7.72,.75,.92,CY,True); neon('古書店',7.72,.75,.92,AM,True)
        for q in(-1,1): tube(*sorted((q*2.7,q*6.9)),4.2,CY if q<0 else AM); tube(*sorted((q*2.7,q*6.9)),3.98,PK)
    else:
        neon('古本・まんが',0,6.69,.5,PK); neon('漫画専門',-4.27,3.8,.56,CY,True); neon('古書店',4.27,3.8,.56,AM,True); neon('営業中',-4.27,-3,.56,PK,True); neon('新刊',4.27,-3,.56,CY,True)
        for q in(-1,1): tube(*sorted((q*1.75,q*4.3)),6.69,CY if q<0 else AM)
# studio wall behind the camera: soft diagonal bands are what flat chrome and lacquer reflect
me=bpy.data.meshes.new('studio'); q=60; me.from_pydata([(-q,-D-4,-q+ZC),(q,-D-4,-q+ZC),(q,-D-4,q+ZC),(-q,-D-4,q+ZC)],[],[(0,1,2,3)])
sm=bpy.data.materials.new('studio'); sm.use_nodes=True; n,l=sm.node_tree.nodes,sm.node_tree.links; n.clear()
g=n.new('ShaderNodeNewGeometry'); s=n.new('ShaderNodeSeparateXYZ'); l.new(g.outputs['Position'],s.inputs[0])
def M(op,a,b):
    m=n.new('ShaderNodeMath'); m.operation=op
    for i,v in enumerate((a,b)):
        if isinstance(v,(int,float)): m.inputs[i].default_value=v
        else: l.new(v,m.inputs[i])
    return m.outputs[0]
ext=2.2*max(X,HH)
u=M('ADD',M('MULTIPLY',M('ADD',M('MULTIPLY',s.outputs[0],1.0 if V else .55),M('MULTIPLY',M('SUBTRACT',s.outputs[2],ZC),.42 if V else 1.0)),(.5/(2.2*X+.42*2*HH)) if V else .5/ext/1.1),.5)
r=n.new('ShaderNodeValToRGB'); r.color_ramp.interpolation='EASE'; l.new(u,r.inputs[0]); E=r.color_ramp.elements
st=[(0,.12),(.12,.75),(.20,.10),(.27,.07),(.37,1.0),(.46,.60),(.53,.08),(.59,.10),(.68,1.0),(.75,.7),(.82,.08),(.93,.95),(1,.3)] if V else [(0,0),(.3,.05),(.45,.01),(.7,.10),(.85,.02),(1,.05)] if TH=='tokyo' else [(0,.05),(.30,.10),(.44,.30),(.54,.10),(.70,.12),(.84,.50),(.93,.18),(1,.08)]
while len(E)<len(st): E.new(.5)
for a,(p,c) in zip(E,st): a.position=p; a.color=(c*.97,c*.985,c,1) if V else ((c*.55,c*.75,c,1) if TH=='tokyo' else (c,c*.93,c*.85,1))
em=n.new('ShaderNodeEmission'); em.inputs[1].default_value=.92 if V else 1.0; o=n.new('ShaderNodeOutputMaterial'); l.new(r.outputs[0],em.inputs[0]); l.new(em.outputs[0],o.inputs[0])
me.materials.append(sm); S.collection.objects.link(bpy.data.objects.new('studio',me))
K1,K2,WS=dict(vault=(350,120,.12),lacquer=(1300,420,.08),studio=(1500,500,.25),walnut=(1500,450,.15),museum=(1500,650,.75),tokyo=(420,160,.10))[TH]
for q in(light((-X*.8,-9,ZC+HH+5),(0,0,ZC),8,3,K1,(.7,.8,1) if TH=='tokyo' else (1,.97,.93)),light((X,-8,ZC),(0,0,ZC),2,8,K2,(1,.92,.82))): q.visible_glossy=(TH=='lacquer' and q.location.x<0)
world((.6,.65,.75),WS)
cam=camera((0,-D,ZC),(0,0,ZC),lens=36*D/(2*X)); cam.data.sensor_fit='HORIZONTAL'
f=lambda x:round(50+x/(2*X)*100,2); h=lambda z:round((Z1-z)/(Z1-Z0)*100,2)
json.dump(dict(width=PW,height=PH,units='percent of image',text=dict(studio='#15171a',museum='#26231f',tokyo='#2a1206').get(TH,'#1c1003'),slots=[dict(left=f(a),right=f(b),top=h(d),shelf=round(h(c+.09)-.3,2)) for a,b,c,d in N],
  plaques=[dict(left=f(c-w),right=f(c+w),top=h(z+PHH),bottom=h(z-PHH)) for c,z,w in PL]),open(f'{OUT}/{TH}_{LAY}_slots.json','w'),indent=1)
if os.environ.get('CROP'):
    S.render.use_border=S.render.use_crop_to_border=True; S.render.border_min_x,S.render.border_max_x,S.render.border_min_y,S.render.border_max_y=map(float,os.environ['CROP'].split(','))
S.render.filepath=f'{OUT}/{TH}_{LAY}.png'; bpy.ops.render.render(write_still=True); bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/{TH}_{LAY}.blend')
