"""bake-body.py — the VRoid Project's CC0 sample people, taken apart and made ready for The Magic Blades.

  python3 tools/bake-body.py <sources> <meshoptimizer package folder>

<sources> holds the unzipped files of https://opengameart.org/content/vroid-studio-cc0-models, one folder a model
(base_male/Base_Male.vrm and so on). Writes assets/models/people.{json,bin,webp}. Needs numpy, Pillow, node, and the npm
package meshoptimizer for tools/bake-simplify.mjs, which this runs at the end.

What it does: puts two of the figures (a man and a woman) in one stance and on our bones, measures how far out each body is
all the way round and all the way along, and from that lets every garment fit the man, the woman and a plain child whom it
makes by evening the measurements out; keeps only heads, hands, hair and clothing (nothing here is undressed: a trunk is
always a quilted shirt and legs are always in trousers); greys whatever is to be dyed; and lays it all on one sheet."""
import sys,json,os,io,struct,tempfile,subprocess,numpy as np
from PIL import Image,ImageDraw,ImageFilter
SRC,MO=sys.argv[1],os.path.abspath(sys.argv[2]);HERE=os.path.dirname(os.path.abspath(__file__));OUT=tempfile.mkdtemp()
def load(p):
    b=open(p,'rb').read();n=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+n]);return j,b[20+n+8:]
P={'BF':'base_female/Base_Female','BM':'base_male/Base_Male','HM':'hairsample_male/HairSample_Male','HF':'hairsample_female/HairSample_Female','E':'avatarsample_e/AvatarSample_E','F':'avatarsample_f/AvatarSample_F','G':'avatarsample_g/AvatarSample_G','D':'avatarsample_d_0/AvatarSample_D','K':'avatarsample_d_darkness/AvatarSample_D_Darkness','S':'sendagaya_shino/Sendagaya Shino','Q':'sakurada_fumiriya/Sakurada Fumiriya'}
CT={5126:np.float32,5123:np.uint16,5121:np.uint8,5125:np.uint32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class Src:
    def __init__(s,k):
        s.j,s.b=load(SRC+'/'+P[k]+'.vrm');j=s.j;n=j['nodes'];s.par=[-1]*len(n)
        for i,q in enumerate(n):
            for c in q.get('children',[]): s.par[c]=i
        s.pos=np.zeros((len(n),3))
        def w(i): 
            t=np.array(n[i].get('translation',[0,0,0]),float); return t if s.par[i]<0 else w(s.par[i])+t
        for i in range(len(n)): s.pos[i]=w(i)
        s.name={q['name']:i for i,q in enumerate(n)};s.names=[q['name'] for q in n]
    def acc(s,i):
        a=s.j['accessors'][i];c=NC[a['type']];dt=CT[a['componentType']]
        if 'bufferView' not in a: r=np.zeros((a['count'],c),dt)
        else:
            v=s.j['bufferViews'][a['bufferView']];o=v.get('byteOffset',0)+a.get('byteOffset',0);st=v.get('byteStride') or c*dt().itemsize
            r=np.stack([np.frombuffer(s.b,dt,c,o+k*st) for k in range(a['count'])]) if st!=c*dt().itemsize else np.frombuffer(s.b,dt,a['count']*c,o).reshape(-1,c)
        return r
    def prims(s):
        for ni,n in enumerate(s.j['nodes']):
            if 'mesh' not in n: continue
            m=s.j['meshes'][n['mesh']];jo=np.array(s.j['skins'][n['skin']]['joints'])
            for p in m['primitives']:
                a=p['attributes'];yield dict(mesh=m['name'],mat=s.j['materials'][p['material']]['name'],tex=s.j['materials'][p['material']],P=s.acc(a['POSITION']).astype(float),N=s.acc(a['NORMAL']).astype(float),UV=s.acc(a['TEXCOORD_0']).astype(float),J=jo[s.acc(a['JOINTS_0'])],W=s.acc(a['WEIGHTS_0']).astype(float),I=s.acc(p['indices']).reshape(-1,3).astype(int),T=p.get('targets',[]))
TX={}
for k in P:
    j,b=load(SRC+'/'+P[k]+'.vrm')
    for im in j['images']:
        v=j['bufferViews'][im['bufferView']];o=v.get('byteOffset',0);TX[k+'_'+im['name']]=b[o:o+v['byteLength']]
BN=['hips','spine','chest','neck','head','armL','foreL','handL','armR','foreR','handR','legL','shinL','footL','legR','shinR','footR','cape1','cape2','cape3','tail1','tail2','fL1','fL2','tL','fR1','fR2','tR']
B={n:i for i,n in enumerate(BN)}
def bone(n):
    s='L' if '_L_' in n else 'R'
    q=n.split('_')[-1] if not n.endswith('_end') else n.split('_')[-2]
    if 'Sec' in n:
        if 'Skirt' in n: return [(B['hips'],.45 if q[-1]=='0' else .3),(B['leg'+s],.55 if q[-1]=='0' else .7)]
        if 'Bust' in n or 'Hood' in n or 'String' in n: return [(B['chest'],1)]
        if 'Sleeve' in n: return [(B['fore'+s],1)]
        for w,b in(('UpperArm','arm'),('LowerArm','fore'),('UpperLeg','leg'),('LowerLeg','shin')):
            if w in n: return [(B[b+s],1)]
        assert 'Hair' in n or 'Sec' in n and not ('_L_' in n or '_R_' in n),n # a helper bone nobody has placed must not land on the head
        return [(B['head'],1)]
    m={'Hips':'hips','Spine':'spine','Chest':'chest','UpperChest':'chest','Neck':'neck','Head':'head','Shoulder':'chest','UpperArm':'arm'+s,'LowerArm':'fore'+s,'Hand':'hand'+s,'UpperLeg':'leg'+s,'LowerLeg':'shin'+s,'Foot':'foot'+s,'ToeBase':'foot'+s}
    if q in m: return [(B[m[q]],1)]
    if q.startswith('Thumb'): return [(B['t'+s],1)]
    for f in('Index','Middle','Ring','Little'):
        if q.startswith(f): return [(B['f'+s+('1' if q[-1]=='1' else '2')],1)]
    return [(B['head'],1)]
def rot(ax,a):
    ax=np.array(ax,float);ax/=np.linalg.norm(ax);K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]);return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
class Body:
    """One of the two source bodies: where its joints are, in metres at our height, arms out."""
    def __init__(s,key):
        s.s=Src(key);o=s.s;P=lambda n:o.pos[o.name['J_Bip_'+n]].copy()
        s.crown={'HF':1.632,'HM':1.757,'E':1.421}[key]; s.lift={'HF':.034,'HM':0,'E':.034}[key]
        s.g=1.749/(s.crown-s.lift);s.off=np.array([0,-s.lift,0]);T=lambda v:(v+s.off)*s.g
        s.T=T;hip,nk=T(P('C_Hips')),T(P('C_Neck'));J=np.zeros((28,3));k=(nk[1]-hip[1])/(1.425-.95);al=lambda y:hip[1]+(y-.95)*k
        J[0]=hip;J[1]=[0,al(1.06),hip[2]];J[2]=[0,al(1.2),hip[2]];J[3]=nk;J[4]=T(P('C_Head'))
        for i,sd in((5,'L'),(8,'R')):
            J[i],J[i+1],J[i+2]=T(P(sd+'_UpperArm')),T(P(sd+'_LowerArm')),T(P(sd+'_Hand'))
            f=22 if sd=='L' else 25;a=np.mean([T(P(sd+'_'+q+'1')) for q in('Index','Middle','Ring','Little')],0);b=np.mean([T(P(sd+'_'+q+'2')) for q in('Index','Middle','Ring','Little')],0);J[f],J[f+1],J[f+2]=a,b,T(P(sd+'_Thumb1'))
        for i,sd in((11,'L'),(14,'R')): J[i],J[i+1],J[i+2]=T(P(sd+'_UpperLeg')),T(P(sd+'_LowerLeg')),T(P(sd+'_Foot'))
        s.J=J;sh=abs(J[5][0]);hp=.088
        R=np.zeros((22,3));R[0]=[0,.95,0];R[1]=[0,1.06,0];R[2]=[0,1.2,0];R[3]=[0,1.425,.005];R[4]=[0,1.49,0]
        for i,m in((5,-1),(8,1)): R[i]=[m*sh,1.375,.005];R[i+1]=[m*(sh+.02),1.115,.01];R[i+2]=[m*(sh+.03),.875,0]
        for i,m in((11,-1),(14,1)): R[i]=[m*hp,.92,0];R[i+1]=[m*(hp+.006),.505,-.004];R[i+2]=[m*(hp+.006),.085,.012]
        R[17:22]=[[0,1.39,.09],[0,1.0,.13],[0,.62,.15],[0,1.66,.1],[0,1.4,.17]];s.R=R
        # each bone's own turn and stretch from arms-out to arms-down
        s.S=np.ones((22,3));s.Q=np.array([np.eye(3)]*22)
        for a in(0,1,2): s.S[a,1]=1/k
        s.S[3,1]=(R[4][1]-R[3][1])/(J[4][1]-J[3][1])
        for i,m in((5,-1),(8,1)):
            q=rot([0,0,1],-m*np.pi/2)
            for a in(0,1,2): s.Q[i+a]=q
            for a in(0,1): s.S[i+a,1]=np.linalg.norm(R[i+a+1]-R[i+a])/np.linalg.norm(J[i+a+1]-J[i+a])
        for i in(11,14):
            for a in(0,1): s.S[i+a,1]=(R[i+a][1]-R[i+a+1][1])/(J[i+a][1]-J[i+a+1][1])
        # straighten each limb bone onto ours
        for i in(5,6,8,9,11,12,14,15):
            d=s.Q[i]@(J[i+1]-J[i]);e=R[i+1]-R[i];d/=np.linalg.norm(d);e/=np.linalg.norm(e);v=np.cross(d,e);n=np.linalg.norm(v)
            if n>1e-6: s.Q[i]=rot(v,np.arctan2(n,d@e))@s.Q[i]
        for i in(7,10): s.Q[i]=s.Q[i-1]
    def down(s,V,J,W):
        """Vertices let down into our rest pose (for measuring only; the game does this with its bones)."""
        o=np.zeros_like(V)
        for k in range(J.shape[1]):
            j=J[:,k].copy();j=np.where((j>=22)&(j<25),7,np.where(j>=25,10,j))
            q=np.einsum('nij,nj->ni',s.Q[j],V-s.J[j])*s.S[j]+s.R[j];o+=q*W[:,k:k+1]
        return o
def grab(body,sel,src=None,relax=True,use=None):
    """Triangles of a source whose material matches, in the body's own space and on our bones."""
    o=src or body.s;out=[]
    mp=[bone(n) for n in o.names]
    for p in o.prims():
        if not sel(p): continue
        I=p['I'];u,inv=np.unique(I,return_inverse=True);I=inv.reshape(-1,3);V=p['P'][u].copy();N=p['N'][u].copy();JJ=p['J'][u];WW=p['W'][u];WW=WW/WW.sum(1,keepdims=True)
        if relax:
            for sd in('L','R'):
                m=-1 if sd=='L' else 1
                for fi,f in enumerate(('Index','Middle','Ring','Little')):
                    for lv,an in((3,.22),(2,.34+fi*.03),(1,.2+fi*.05)):
                        n=o.pos[o.name[f'J_Bip_{sd}_{f}{lv}']];kids=[o.name[f'J_Bip_{sd}_{f}{q}'] for q in range(lv,4)]
                        w=sum((WW[:,c]*np.isin(JJ[:,c],kids) for c in range(4)))[:,None]
                        if w.max()==0: continue
                        q=rot([0,0,1],-m*an);V=V*(1-w)+((V-n)@q.T+n)*w;N=N*(1-w)+(N@q.T)*w
        M=np.zeros((len(u),28))
        for c in range(4):
            for jn in np.unique(JJ[:,c]):
                r=JJ[:,c]==jn
                for b,k in mp[jn]: M[r,b]+=WW[r,c]*k
        tg=[]
        if use:
            for t in use: tg.append(o.acc(p['T'][t]['POSITION']).astype(float)[u]*body.g)
        out.append(dict(P=(V+body.off)*body.g if src is None else V,N=N/np.maximum(1e-6,np.linalg.norm(N,axis=1,keepdims=True)),UV=p['UV'][u].copy(),M=M,I=I,mat=p['mat'],tg=tg))
    return join(out)
def join(ps):
    n=0;I=[]
    for p in ps: I.append(p['I']+n);n+=len(p['P'])
    r=dict(P=np.concatenate([p['P'] for p in ps]),N=np.concatenate([p['N'] for p in ps]),UV=np.concatenate([p['UV'] for p in ps]),M=np.concatenate([p['M'] for p in ps]),I=np.concatenate(I))
    r['tag']=np.concatenate([np.full(len(p['P']),i) for i,p in enumerate(ps)]);r['mats']=[p.get('mat','') for p in ps];r['tg']=[np.concatenate([p['tg'][t] for p in ps]) for t in range(len(ps[0].get('tg',[])))];return r
def cut(p,keep):
    I=p['I'][keep];u,inv=np.unique(I,return_inverse=True);q=dict(p);q['I']=inv.reshape(-1,3)
    for k in('P','N','UV','M','tag'): q[k]=p[k][u]
    q['tg']=[t[u] for t in p['tg']];return q
tri=lambda p,v:v[p['I']].mean(1)
def JW(M):
    J=np.argsort(-M,1)[:,:4];W=np.take_along_axis(M,J,1);W/=W.sum(1,keepdims=True);return J,W

# ---- how far out a body is, all the way round, all the way along ----
NA=40
LIMB={'trunk':[0,1,2,3],'legL':[11,12,13],'legR':[14,15,16],'armL':[5,6,7,22,23,24],'armR':[8,9,10,25,26,27]}
def frame(b,limb):
    J=b.J
    if limb=='trunk':
        ys=[J[11][1]-.16,J[11][1],J[0][1],J[1][1],J[2][1],J[5][1],J[3][1],J[4][1]];C=np.array([[0,y,z] for y,z in zip(ys,[J[0][2]]*4+[J[2][2],J[2][2]+.004,J[3][2],J[4][2]])]);return C,1,(0,2)
    i={'legL':11,'legR':14,'armL':5,'armR':8}[limb];a,m,e=J[i],J[i+1],J[i+2];C=np.array([a-(m-a)*.3,a,m,e,e+(e-m)*.4]);return (C,1,(0,2)) if 'leg' in limb else (C,0,(1,2))
def along(C,ax,V):
    s=np.sign(C[-1][ax]-C[0][ax]);x=C[:,ax]*s;t=np.interp(V[:,ax]*s,x,np.arange(len(C)));i=np.clip(t.astype(int),0,len(C)-2);f=(t-i)[:,None];return t,C[i]*(1-f)+C[i+1]*f
def table(p,b,limb,nt=36):
    C,ax,(u,v)=frame(b,limb);w=p['M'][:,LIMB[limb]].sum(1);t,c=along(C,ax,p['P']);d=p['P']-c;keep=(w[p['I']]>.45).all(1);T=np.full((nt,NA),np.nan);L=len(C)-1
    tv=t;I=p['I'][keep]
    for k in range(nt):
        tk=L*k/(nt-1);S=tv[I]-tk
        for a,bb in((0,1),(1,2),(2,0)):
            m=(S[:,a]*S[:,bb])<=0;m&=np.abs(S[:,a]-S[:,bb])>1e-9
            if not m.any(): continue
            f=(S[m,a]/(S[m,a]-S[m,bb]))[:,None];q=d[I[m,a]]*(1-f)+d[I[m,bb]]*f;r=np.hypot(q[:,u],q[:,v]);an=((np.arctan2(q[:,v],q[:,u])/(2*np.pi))%1*NA).astype(int)%NA
            for A,Rr in zip(an,r):
                if not T[k,A]>=Rr: T[k,A]=Rr
    for k in range(nt):
        g=~np.isnan(T[k])
        if g.sum()>5: x=np.arange(NA);T[k]=np.interp(x,np.concatenate([x[g]-NA,x[g],x[g]+NA]),np.tile(T[k][g],3))
        else: T[k]=np.nan
    ok=~np.isnan(T[:,0]);rows=np.arange(nt)
    for a in range(NA): T[:,a]=np.interp(rows,rows[ok],T[ok,a])
    T=(np.roll(T,1,1)+2*T+np.roll(T,-1,1))/4;return T
def look(T,L,t,an):
    nt=T.shape[0];x=np.clip(t/L*(nt-1),0,nt-1.001);i=x.astype(int);f=x-i;y=(an/(2*np.pi))%1*NA-.5;y%=NA;j=y.astype(int)%NA;g=y-np.floor(y);k=(j+1)%NA
    return (T[i,j]*(1-g)+T[i,k]*g)*(1-f)+(T[i+1,j]*(1-g)+T[i+1,k]*g)*f
def conform(p,a,Ta,b,Tb,pad=0,smooth=1):
    """A garment cut for body a, worn by body b: as far off the skin as it was, on somebody else's skin."""
    q=dict(p);o=np.zeros_like(p['P']);tw=np.zeros(len(o))
    for l,bs in LIMB.items():
        w=p['M'][:,bs].sum(1)
        if w.max()<=0: continue
        Ca,ax,(u,v)=frame(a,l);Cb,_,_=frame(b,l);t,c=along(Ca,ax,p['P']);d=p['P']-c;an=np.arctan2(d[:,v],d[:,u]);r=np.hypot(d[:,u],d[:,v]);L=len(Ca)-1;ra,rb=look(Ta[l],L,t,an),look(Tb[l],L,t,an)
        k=rb/np.maximum(ra,.01);nr=np.where(r>ra,r-ra+rb+pad,r*k);i=np.clip(t.astype(int),0,L-1);f=(t-i)[:,None];cc=Cb[i]*(1-f)+Cb[i+1]*f;e=np.zeros_like(d);e[:,ax]=p['P'][:,ax]-c[:,ax]
        # past either end of the limb, keep the overshoot
        e[:,u]=np.cos(an)*nr;e[:,v]=np.sin(an)*nr;o+=(cc+e)*w[:,None];tw+=w
    w=p['M'][:,B['head']];o+=(p['P']-a.J[4]+b.J[4])*w[:,None];tw+=w
    bad=np.isnan(o).any(1)|(tw<.2);o=o/np.maximum(tw,1e-3)[:,None];o[bad]=p['P'][bad]-a.J[2]+b.J[2];q['P']=o;return q

F,Mb=Body('HF'),Body('HM');E=Body('E')
skin=lambda p:'Body_00_SKIN' in p['mat'];cloth=lambda *w:(lambda p:any(x in p['mat'] for x in w))
bodyF,bodyM=grab(F,skin),grab(Mb,skin)
TF={l:table(bodyF,F,l) for l in LIMB};TM={l:table(bodyM,Mb,l) for l in LIMB}
# a child's trunk and limbs: the plain mean of the two, evened out so there is no waist, hip or chest to it
C=Body('HF');TC={}
for l in LIMB:
    if l=='trunk':
        n=TF[l].shape[0];t=np.linspace(0,7,n);rx=np.interp(t,[0,1,2,3,4,5,6,7],[.118,.121,.119,.113,.116,.108,.05,.045]);rz=np.interp(t,[0,1,2,3,4,5,6,7],[.094,.097,.095,.09,.092,.07,.048,.046]);an=(np.arange(NA)+.5)/NA*2*np.pi;K=1/np.sqrt((np.cos(an)[None]/rx[:,None])**2+(np.sin(an)[None]/rz[:,None])**2);m=np.interp(t,[0,4.4,5,7],[1,1,.35,0])[:,None];TC[l]=K*m+TF[l]*(1-m)
    else: TC[l]=TF[l]*.35+TF[l].mean(1,keepdims=True)*.65*np.interp(np.linspace(0,1,TF[l].shape[0]),[0,.3,1],[.86,.95,1])[:,None]
def belted(p,b,T):
    C_,ax,(u,v)=frame(b,'trunk');t,c=along(C_,ax,p['P']);d=p['P']-c;an=np.arctan2(d[:,v],d[:,u]);r=np.hypot(d[:,u],d[:,v]);R0=look(T['trunk'],len(C_)-1,t,an);k=b.J[0][1]+.07/b.S[0,1];y=p['P'][:,1];g=np.where(y<k,1,np.exp(-((y-k)/.05)**2))*(p['M'][:,[0,1,2,11,14]].sum(1)>.6);lim=R0+.009;nr=np.where(r>lim,r*(1-g)+lim*g,r);q=dict(p);q['P']=p['P'].copy();q['P'][:,0]=c[:,0]+np.cos(an)*nr;q['P'][:,2]=c[:,2]+np.sin(an)*nr;return q
bodyC=conform(bodyF,F,TF,C,TC)
parts={}
def add(name,p,dye,shine=0,lod=(1,.35),tile=None,**k): parts[name]=dict(p,dye=dye,shine=shine,lod=lod,tile=tile,**k)
def trunkcut(p,b):
    m=p['M'];arm=tri(p,m[:,[5,6,7,8,9,10]+list(range(22,28))].sum(1));hand=tri(p,m[:,[7,10]+list(range(22,28))].sum(1));neck=tri(p,m[:,[3,4]].sum(1));y=tri(p,p['P'][:,1]);x=tri(p,np.abs(p['P'][:,0]));z=tri(p,p['P'][:,2]);foot=tri(p,m[:,[13,16]].sum(1));return arm,hand,neck,y,x,z,foot
for nm,p,b in(('F',bodyF,F),('M',bodyM,Mb),('C',bodyC,C)):
    arm,hand,neck,y,x,z,foot=trunkcut(p,b);fx=b.J[5][0];wr=abs(b.J[7][0]);el=abs(b.J[6][0]);sk='skinM' if nm=='M' else 'skinF'
    add('hands'+nm,cut(p,x>wr-.035),1,tile=sk,lod=(1,.1));fo=cut(p,(x>el-.03)&(x<=wr-.03))
    ny=b.J[5][1]+.012;add('neck'+nm,cut(p,(y>ny-np.where(z<0,.055,.0)+x*.12)&(x<.105)),1,tile=sk,lod=(1,.22))
    s=cut(p,(x<=wr-.02)&(neck<.6)&(y<b.J[3][1]+.012)&(foot<.6));s['P']=s['P']+s['N']*.0035
    st=tri(s,s['M'][:,[5,6,8,9]].sum(1)) ;ly=tri(s,s['P'][:,1]);sx=tri(s,np.abs(s['P'][:,0]))>b.J[5][0]*np.sign(b.J[5][0])+.012;add('suit'+nm,cut(s,(ly>b.J[11][1]-.05)&~sx),6,tile='suit',lod=(1,.4));lg=cut(p,(foot<.6)&(x<=wr-.02)&(y<b.J[11][1]+.02));lg['P']=lg['P']+lg['N']*.004;add('suitLeg'+nm,lg,7,tile='suit',lod=(1,.18));add('suitArm'+nm,cut(s,sx),8,tile='suit',lod=(1,.4))
shirt=grab(Mb,cloth('Tops'));u=shirt['UV'][shirt['I']].mean(1)
def inbox(u,*bx): return np.any([(u[:,0]>a)&(u[:,0]<c)&(u[:,1]>b)&(u[:,1]<d) for a,b,c,d in bx],0)
shirt=cut(shirt,~inbox(u,(.235,0,.76,.425),(.305,.40,.3625,.64),(.6375,.40,.695,.64)))
blouse=grab(F,cloth('Tops'));ub=blouse['UV'][blouse['I']].mean(1)
dressE=grab(E,cloth('Onepice'));trou=grab(Mb,cloth('Bottoms'));boot=grab(E,cloth('Shoes'));yb=boot['P'][:,1];boot['P'][:,1]=np.where(yb<.012,.012+(yb-.012)*.25,yb)
# E is F made smaller: her dress only needs carrying over, bone by bone
dressF=dict(dressE);dressF['P']=sum((dressE['P']-E.J[i]+F.J[i])*dressE['M'][:,i:i+1] for i in range(28))
for nm,b,T in(('F',F,TF),('M',Mb,TM),('C',C,TC)):
    q=shirt if nm=='M' else conform(shirt,Mb,TM,b,T,pad=-.006);q=belted(q,b,T);us=q['UV'][q['I']].mean(1);sl=((us[:,0]<.305)|(us[:,0]>.695))&(us[:,1]<.5);add('shirt'+nm,cut(q,~sl),6,tile='shirt',lod=(1,.26));add('shirtArm'+nm,cut(q,sl),8,tile='shirt',lod=(1,.3))
    q=blouse if nm=='F' else conform(blouse,F,TF,b,T)
    sl=(ub[:,0]<.262)|(ub[:,0]>.738);add('blouse'+nm,cut(q,(ub[:,1]<.525)&~sl),6,tile='blouse',lod=(1,.5));add('blouseArm'+nm,cut(q,(ub[:,1]<.525)&sl&(tri(q,np.abs(q['P'][:,0]))>abs(b.J[5][0])-.006)),8,tile='blouse',lod=(1,.4))
    
    if nm!='M': add('frock'+nm,q,6,tile='blouse',lod=(1,.45));add('dress'+nm,dressF if nm=='F' else conform(dressF,F,TF,b,T),9,tile='dress',lod=(1,.36))
    add('trousers'+nm,trou if nm=='M' else conform(trou,Mb,TM,b,T,pad=.001),7,tile='trousers',lod=(1,.2))
# boots go by the ankle, not the leg
for nm,b in(('F',F),('M',Mb)):
    q=dict(boot);w=boot['M'][:,[14,15,16]].sum(1)[:,None];k=1.0 if nm=='F' else 1.06;q['P']=((boot['P']-E.J[13])*k+b.J[13])*(1-w)+((boot['P']-E.J[16])*k+b.J[16])*w;add('boots'+nm,q,10,tile='boots',lod=(1,.22))
# ---- heads ----
FT={'F':[13,2,37,4,1,5],'M':[11,1,28,2,3,5]}
for nm,b in(('F',F),('M',Mb)):
    fs=[]
    for key,dye,tile in(('Face_00_SKIN',1,'face'+nm),('EyeWhite',0,'white'),('EyeIris',3,'iris'),('EyeHighlight',0,'glint'),('Eyeline',4,'line'),('Eyelash',4,'lash'),('FaceBrow',5,'brow'),('FaceMouth',0,'mouth')):
        q=grab(b,cloth(key),use=FT[nm]);
        if key!='Face_00_SKIN': q['M'][:]=0;q['M'][:,B['head']]=1
        if key=='Face_00_SKIN':
            c=b.J[4]+np.array([0,.105,.005]);d=(q['P']-c)*[1,.8,1];d/=np.linalg.norm(d,axis=1,keepdims=True);fr=np.clip(-d[:,2]*1.4,0,1)[:,None];n=q['N']*(1-.72*fr)+d*.72*fr;n[:,1]*=1;n+=np.array([0,.06,-.12])*fr;q['N']=n/np.linalg.norm(n,axis=1,keepdims=True)
            yn=tri(q,q['P'][:,1]);
        elif key!='FaceMouth': q['N'][:]=[0,.12,-.99]
        fs.append((q,dye,tile))
    parts['face'+nm]=dict(multi=fs,lod=(1,.2))
HR={'Tousled':'HM','Spiky':'Q','Bob':'D','Long':'S','SideTail':'G','Short':'F','TwinTails':'HF'}
def hairof(k):
    o=Src(k);h=o.pos[o.name['J_Bip_C_Head']];ok=[]
    ps=list(o.prims());tx=lambda p:p['mat']
    if k=='HF': ps=[p for p in ps if not('HAIR' in p['mat'] and (lambda V:V[:,1].max()>.236 and abs(V[:,0].mean())>.08 and V[:,1].min()>.095)(p['P'][np.unique(p['I'])]-h))] # the twin tails came with a cat's ears
    for p in ps:
        if 'HAIR' not in p['mat'] or 'HairBack' in p['mat']: continue
        if k in('D','S','K') and '_02' in p['mat'] or k in('G','F','E') and '_03' in p['mat'] or k=='HF' and '_02' in p['mat']: continue
        u,inv=np.unique(p['I'],return_inverse=True);ok.append(dict(P=(p['P'][u]-h),N=p['N'][u],UV=p['UV'][u],M=np.zeros((len(u),28)),I=inv.reshape(-1,3),tg=[],mat=p['mat']))
    q=join(ok);q['UV']/=max(1,q['UV'].max())
    return q
for nm,k in HR.items():
    q=hairof(k);y=q['P'][:,1];t1=np.clip((-.02-y)/.12,0,1);t2=np.clip((-.17-y)/.18,0,1)
    if nm in('Long','SideTail','TwinTails'): q['M'][:,B['head']]=1-t1;q['M'][:,B['tail1']]=t1*(1-t2);q['M'][:,B['tail2']]=t1*t2
    else: q['M'][:,B['head']]=1
    n=len(q['I']);print(nm,n,'tris',q['P'].min(0).round(2),q['P'].max(0).round(2));q['P']*=1.05
    c=np.array([0,.1,.01]);d=(q['P']-c);d/=np.linalg.norm(d,axis=1,keepdims=True);nn=q['N']*.55+d*.6;q['N']=nn/np.linalg.norm(nn,axis=1,keepdims=True)
    add('hair'+nm,q,2,shine=.05,tile='strandA' if k in('HM','HF') else 'strandB',lod=(min(1,5200/n),min(1,650/n)),sloppy=True)
for nm,k,b in(('F','BF',F),('M','BM',Mb)):
    o=Src(k);h=o.pos[o.name['J_Bip_C_Head']]
    for p in o.prims():
        if 'HairBack' in p['mat']:
            u,inv=np.unique(p['I'],return_inverse=True);q=dict(P=(p['P'][u]-h)*1.04,N=p['N'][u],UV=p['UV'][u],M=np.zeros((len(u),28)),I=inv.reshape(-1,3),tg=[]);q['M'][:,4]=1;add('cap'+nm,q,2,shine=.05,tile='cap',lod=(1,.25))
# ---- the atlas ----
A=2048;TILES={'blouse':(0,0,768,768),'dress':(768,0,768,768),'trousers':(1536,0,512,512),'strandA':(1536,512,256,512),'strandB':(1792,512,256,512),'shirt':(0,768,512,512),'suit':(512,768,512,512),'faceF':(1024,1024,512,512),'faceM':(1536,1024,512,512),'skinF':(0,1280,512,512),'skinM':(512,1280,512,512),'cap':(1024,1536,256,256),'boots':(1280,1536,256,256),'iris':(1536,1536,256,128),'white':(1792,1536,256,128),'glint':(1536,1664,256,128),'mouth':(1792,1664,128,128),'line':(1024,1792,512,128),'lash':(1024,1920,512,128),'brow':(1536,1792,512,128),'dot':(1920,1664,128,128)}
at=np.zeros((A,A,4),np.float32);at[...,:3]=.8
lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4);enc=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,1e-9,None)**(1/2.4)-.055)
def img(f): return Image.open(io.BytesIO(TX[f])).convert('RGBA')
def bleed(I,n=24):
    a=np.asarray(I).astype(np.float32)/255;rgb=a[...,:3]*(a[...,3:]>.05);w=(a[...,3]>.05).astype(np.float32)
    for _ in range(n):
        s=sum(np.roll(rgb,d,(0,1)) for d in((1,0),(-1,0),(0,1),(0,-1)));k=sum(np.roll(w,d,(0,1)) for d in((1,0),(-1,0),(0,1),(0,-1)));m=(w<=0)&(k>0);rgb[m]=(s/np.maximum(k,1)[...,None])[m];w[m]=1
    return rgb,a[...,3]
def put(n,rgb,al=None):
    x,y,w,h=TILES[n]
    if rgb.shape[:2]!=(h,w):
        R=lambda c:np.asarray(Image.fromarray(c.astype(np.float32),'F').resize((w,h),Image.LANCZOS));rgb=np.stack([R(rgb[...,i]) for i in range(3)],-1);al=None if al is None else R(al)
    at[y:y+h,x:x+w,:3]=np.clip(rgb,0,1);at[y:y+h,x:x+w,3]=1 if al is None else np.clip(al,0,1)
lum=lambda c:c@np.array([.3,.59,.11],np.float32)
g3=lambda l:np.repeat(l[...,None],3,-1)
def grey(n,f,lo=.5,hi=1.0,p=(3,97),alpha=False,gam=1.,heal=(),size=1024):
    I=img(f);I=I.resize((min(size,I.width),min(size,I.height)),Image.LANCZOS);rgb,a=bleed(I,20);l=lum(rgb);m=a>.5;x0,x1=np.percentile(l[m],p);l=np.clip((l-x0)/(x1-x0),0,1)**gam*(hi-lo)+lo
    for bx in heal:
        h,w=l.shape;c=[int(bx[0]*w),int(bx[1]*h),int(bx[2]*w),int(bx[3]*h)];r=l[c[1]:c[3],c[0]:c[2]];L,Rr=r[:,:1],r[:,-1:];t=np.linspace(0,1,r.shape[1])[None];l[c[1]:c[3],c[0]:c[2]]=L*(1-t)+Rr*t
    put(n,g3(l),a if alpha else None)
grey('blouse','HF_F00_002_01_Tops_01',.42,1,(2,90),alpha=True);grey('shirt','HM_M00_006_01_Tops_01',.4,1,(8,92),heal=[(.33,.74,.42,.88),(.58,.74,.66,.88)])
grey('trousers','HM_M00_001_01_Bottoms_01',.42,1,(3,99.5),gam=.8);grey('strandB','D_F00_000_Hair_00_01',.66,1.0,(2,96));grey('strandA','HM_F00_000_Hair_00',.62,1.0,(2,99.5),gam=.8);grey('cap','BF_F00_000_HairBack_00',.35,.8,(2,98),alpha=True)
def colour(n,f,fn,size=1024,alpha=True):
    rgb,a=bleed(img(f).resize((size,size),Image.LANCZOS),24);put(n,fn(rgb),a if alpha else None)
def dress(c):
    mx,mn=c.max(-1),c.min(-1);gr=(c[...,1]>c[...,0]*1.04)&(c[...,1]>c[...,2]*1.12);k=np.asarray(Image.fromarray((gr*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8))).astype(np.float32)[...,None]/255
    l=np.clip(lum(c)*1.22,0,1);w=c*np.array([1,.965,.88]);return w*(1-k)+g3(l)*k
colour('dress','E_F00_002_Onepiece_01',dress,1536)
def bt(c): k=np.clip((c[...,0]-.68)/.1,0,1)[...,None];return c*k*.95+g3(np.clip(lum(c)*1.75,0,1))*(1-k)
colour('boots','E_F00_002_Shoes_01',bt,512)
def flesh(n,f,geo):
    I=img(f).resize((1024,1024),Image.LANCZOS);c=lin(np.asarray(I)[...,:3].astype(np.float32)/255);uv=geo['UV'];mk=Image.new('L',(1024,1024));d=ImageDraw.Draw(mk)
    for t in geo['I']: d.polygon([tuple(uv[i]*1024) for i in t],fill=255)
    m=np.asarray(mk.filter(ImageFilter.MaxFilter(9)))>0;base=np.median(c[np.asarray(mk)>0],0);r=np.clip(c/base*.93,0,1);r[~m]=.93;put(n,enc(r))
for nm in 'FM':
    flesh('skin'+nm,('HF_F00_002_02_Body_00','HM_M00_001_00_Body_00')[nm=='M'],join([parts['hands'+nm],parts['neck'+nm]]));flesh('face'+nm,('E_F00_000_Face_00','HM_M00_000_00_Face_00')[nm=='M'],parts['face'+nm]['multi'][0][0])
yy,xx=np.mgrid[0:512,0:512]/512.;q=np.abs((xx*34)%1-.5);suit=1-.2*np.exp(-(q*9)**2)-.1*(1-np.clip(q*2.4,0,1));rng=np.random.default_rng(3);suit=suit*(1-.05*rng.random(suit.shape));put('suit',g3(suit))
for n,f in(('white','BF_F00_000_00_EyeWhite_00'),('mouth','BF_F00_000_00_FaceMouth_00')):
    c,_=bleed(img(f),4);put(n,c if n=='mouth' else np.clip(c*1.0,0,1))
c,a=bleed(img('E_F00_000_EyeIris_00'),12);l=lum(c);l=np.clip(l/np.percentile(l[a>.5],96),0,1);put('iris',g3(l),a)
c,a=bleed(img([x for x in TX if x.startswith('BF_') and 'Highlight' in x][0]),12);put('glint',np.ones_like(c),a)
for n,f in(('line','BF_F00_000_00_FaceEyeline_00'),('lash','BF_F00_000_00_FaceEyelash_00'),('brow','BF_F00_000_00_FaceBrow_00')):
    c,a=bleed(img(f),12);put(n,g3(np.clip(lum(c)*(.6 if n!='brow' else 1),.12,1)),a)
at[1664:1792,1920:2048]=1
Image.fromarray((np.clip(at,0,1)*255+.5).astype(np.uint8)).save(OUT+'/people.webp',quality=86,method=6,alpha_quality=90,exact=True)
# ---- write it out for the simplifier ----
def finish(p,tile,dye,shine):
    x,y,w,h=TILES[tile];e=1.5;u=np.clip(p['UV'],0,1);uv=np.stack([(x+e+u[:,0]*(w-2*e))/A,(y+e+u[:,1]*(h-2*e))/A],1);J,W=JW(p['M']);n=len(u);return dict(P=p['P'],N=p['N'],UV=uv,J=J,W=W,D=np.full(n,dye),S=np.full(n,shine),I=p['I'],tg=p['tg'])
meta={};blob=bytearray()
def dump(name,q,lod,sl):
    m=dict(n=len(q['P']),t=len(q['I']),lod=lod,sloppy=sl,tg=len(q['tg']));o=len(blob)
    for a,dt in((q['P'],'f4'),(q['N'],'f4'),(q['UV'],'f4'),(q['J'],'u4'),(q['W'],'f4'),(q['D'],'f4'),(q['S'],'f4'),(q['I'],'u4'),*[(t,'f4') for t in q['tg']]): blob.extend(np.ascontiguousarray(a,dt).tobytes())
    m['o']=o;meta[name]=m
for nm,p in parts.items():
    if 'multi' in p:
        qs=[finish(a,t,d,0) for a,d,t in p['multi']];k=0;I=[]
        for q in qs: I.append(q['I']+k);k+=len(q['P'])
        q={a:np.concatenate([x[a] for x in qs]) for a in('P','N','UV','J','W','D','S')};q['I']=np.concatenate(I);q['tg']=[np.concatenate([x['tg'][t] for x in qs]) for t in range(6)];dump(nm,q,p['lod'],False);meta[nm]['skin']=len(qs[0]['I'])
    else: dump(nm,finish(p,p['tile'],p['dye'],p['shine']),p['lod'],p.get('sloppy',False))
# ---- the tailor's measures, in our rest pose ----
def girth(p,b,kind):
    J,W=JW(p['M']);V=b.down(p['P'],J,W);R=b.R;t=p['I'];M=p['M'];rows=[]
    if kind=='trunk': ys=np.arange(.82,1.4701,.0125);w=M[:,[0,1,2,3,11,14]].sum(1);cx=lambda y:0;th=.5
    elif kind=='leg': ys=np.arange(.08,.9201,.02);w=M[:,[14,15,16]].sum(1);cx=lambda y:np.interp(y,[R[16][1],R[15][1],R[14][1]],[R[16][0],R[15][0],R[14][0]]);th=.4
    else: ys=np.arange(.87,1.3801,.015);w=M[:,[8,9,10]].sum(1);cx=lambda y:np.interp(y,[R[10][1],R[9][1],R[8][1]],[R[10][0],R[9][0],R[8][0]]);th=.4
    t=t[(w[t]>th).all(1)];Z=[]
    for y in ys:
        S=V[t][:,:,1]-y;P2=[]
        for a,c in((0,1),(1,2),(2,0)):
            m=S[:,a]*S[:,c]<=0;m&=np.abs(S[:,a]-S[:,c])>1e-9;f=(S[m,a]/(S[m,a]-S[m,c]))[:,None];P2.append(V[t[m,a]]*(1-f)+V[t[m,c]]*f)
        q=np.concatenate(P2);r=np.full(32,np.nan);zc=(q[:,2].min()+q[:,2].max())/2 if len(q) else np.nan;Z.append(zc)
        if len(q):
            dx=q[:,0]-cx(y);dz=q[:,2]-zc;A_=((np.arctan2(dz,dx)/(2*np.pi))%1*32).astype(int)%32
            for a,rr in zip(A_,np.hypot(dx,dz)): r[a]=np.nanmax([r[a],rr])
        g=~np.isnan(r);x=np.arange(32);rows.append(np.interp(x,np.concatenate([x[g]-32,x[g],x[g]+32]),np.tile(r[g],3)) if g.sum()>5 else np.full(32,np.nan))
    T=np.array(rows);ok=~np.isnan(T[:,0]);x=np.arange(len(ys))
    for a in range(32): T[:,a]=np.interp(x,x[ok],T[ok,a])
    T=np.maximum(T,(np.roll(T,1,1)+2*T+np.roll(T,-1,1))/4);Z=np.array(Z);Z=np.interp(x,x[~np.isnan(Z)],Z[~np.isnan(Z)]);return dict(z=[int(round(v*2000)) for v in Z],y0=float(ys[0]),dy=float(ys[1]-ys[0]),r=[[int(round(v*2000)) for v in row] for row in T])
bod={}
for nm,b,p in(('F',F,bodyF),('M',Mb,bodyM),('C',C,bodyC)):
    bod[nm]=dict(g=round(b.g,5),J=np.round(b.J,5).tolist(),R=np.round(b.R,5).tolist(),S=np.round(b.S,5).tolist(),Q=np.round(b.Q.reshape(22,9),6).tolist(),trunk=girth(p,b,'trunk'),arm=girth(p,b,'arm'),leg=girth(p,b,'leg'),trouser=girth(parts['trousers'+nm],b,'leg'))
json.dump(dict(parts=meta,bodies=bod),open(OUT+'/raw.json','w'));open(OUT+'/raw.bin','wb').write(blob);subprocess.check_call(['node',HERE+'/bake-simplify.mjs',OUT,MO,HERE+'/../assets/models'])
