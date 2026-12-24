#!/usr/bin/env python3
"""bake-moves.py — hand-made performances, moved onto our twenty-two bones: python3 tools/bake-moves.py lib1.glb lib2.glb

Sources: Quaternius, Universal Animation Library 1 and 2 (Standard), CC0 — assets/models/CREDITS-anim.md. The clips are
performed by a skeleton with other proportions and other bone axes, so what is carried over is how far each bone has
turned from its own rest, in the world; ours all rest unturned, and an arm of ours rests hanging where theirs is held out.
Writes assets/models/moves.bin: "TMBM", u32 length of a JSON index, the index, then int16s. Per frame: three of hip travel
(x 1/8000 m) and a quaternion for each of bones 0..16. js/moves.js reads it."""
import json, struct, sys
import numpy as np
FPS = 20
# ours: rest joints at the ordinary build (people.js joints())
SH, HP = 0.166, 0.092
J = np.array([[0,.95,0],[0,1.06,0],[0,1.2,0],[0,1.425,.005],[0,1.49,0],[-SH,1.375,.005],[-SH-.02,1.115,.01],[-SH-.03,.875,0],[SH,1.375,.005],[SH+.02,1.115,.01],[SH+.03,.875,0],[-HP,.92,0],[-HP-.006,.505,-.004],[-HP-.006,.085,.012],[HP,.92,0],[HP+.006,.505,-.004],[HP+.006,.085,.012]])
PAR = [-1,0,1,2,3,2,5,6,2,8,9,0,11,12,0,14,15]
KID = {5:6,6:7,8:9,9:10,11:12,12:13,14:15,15:16}
N1 = ["DEF-hips","DEF-spine.001","DEF-spine.003","DEF-neck","DEF-head","DEF-upper_arm.L","DEF-forearm.L","DEF-hand.L","DEF-upper_arm.R","DEF-forearm.R","DEF-hand.R","DEF-thigh.L","DEF-shin.L","DEF-foot.L","DEF-thigh.R","DEF-shin.R","DEF-foot.R"]
N2 = ["pelvis","spine_01","spine_03","neck_01","Head","upperarm_l","lowerarm_l","hand_l","upperarm_r","lowerarm_r","hand_r","thigh_l","calf_l","foot_l","thigh_r","calf_r","foot_r"]
# name: (library, clip, loops, options). "mark": bake where the right hand is fastest, for the instant a blow lands.
CLIPS = {
 "idle":(1,"Idle_Loop",1),"talk":(1,"Idle_Talking_Loop",1),"swordIdle":(1,"Sword_Idle",1),"walk":(1,"Walk_Loop",1),"stroll":(1,"Walk_Formal_Loop",1),"jog":(1,"Jog_Fwd_Loop",1),"sprint":(1,"Sprint_Loop",1),
 "crouch":(1,"Crouch_Idle_Loop",1),"sneak":(1,"Crouch_Fwd_Loop",1),"carry":(2,"Walk_Carry_Loop",1),"folded":(2,"Idle_FoldArms_Loop",1),"rail":(2,"Idle_Rail_Loop",1),"lantern":(2,"Idle_Lantern_Loop",1),
 "sit":(1,"Sitting_Idle_Loop",1),"sitTalk":(1,"Sitting_Talking_Loop",1),"swim":(1,"Swim_Fwd_Loop",1),"tread":(1,"Swim_Idle_Loop",1),"dance":(1,"Dance_Loop",1),"fix":(1,"Fixing_Kneeling",1),
 "hollowIdle":(2,"Zombie_Idle_Loop",1),"hollowWalk":(2,"Zombie_Walk_Fwd_Loop",1),"scratch":(2,"Zombie_Scratch",0),
 "air":(1,"Jump_Loop",1),"land":(1,"Jump_Land",0),"slide":(2,"Slide_Loop",1),"roll":(1,"Roll",0),
 "cutA":(2,"Sword_Regular_A",0),"cutArec":(2,"Sword_Regular_A_Rec",0),"cutB":(2,"Sword_Regular_B",0),"cutBrec":(2,"Sword_Regular_B_Rec",0),"cutC":(2,"Sword_Regular_C",0),"cutD":(1,"Sword_Attack",0),
 "jab":(1,"Punch_Jab",0),"cross":(1,"Punch_Cross",0),"hook":(2,"Melee_Hook",0),"shoot":(1,"Spell_Simple_Shoot",0),"spell":(1,"Spell_Simple_Idle_Loop",1),"throw":(2,"OverhandThrow",0),"block":(2,"Sword_Block",0),
 "hitChest":(1,"Hit_Chest",0),"hitHead":(1,"Hit_Head",0),"knock":(2,"Hit_Knockback",0),"death":(1,"Death01",0),"rise":(2,"LayToIdle",0),
 "drink":(2,"Consume",0),"touch":(1,"Interact",0),"yes":(2,"Yes",0),"no":(2,"Idle_No_Loop",0),"chop":(2,"TreeChopping_Loop",1),"plant":(2,"Farm_PlantSeed",1),
}
def load(p):
    d = open(p,'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20+n]); b = d[28+n:]
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; c = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]; t = {5126:'f4',5123:'u2',5121:'u1',5125:'u4',5122:'i2',5120:'i1'}[a['componentType']]
        x = np.frombuffer(b, '<'+t, a['count']*c, v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(a['count'], c).astype(float)
        return x / {'i2':32767,'i1':127,'u2':65535,'u1':255}[t] if a.get('normalized') else x
    return j, acc
def qm(a,b):
    x1,y1,z1,w1 = np.moveaxis(a,-1,0); x2,y2,z2,w2 = np.moveaxis(b,-1,0)
    return np.stack([w1*x2+x1*w2+y1*z2-z1*y2, w1*y2-x1*z2+y1*w2+z1*x2, w1*z2+x1*y2-y1*x2+z1*w2, w1*w2-x1*x2-y1*y2-z1*z2], -1)
conj = lambda q: q*np.array([-1,-1,-1,1.])
def rot(q,v): u = q[...,:3]; w = q[...,3:]; t = 2*np.cross(u,v); return v+w*t+np.cross(u,t)
def arc(a,b): a=a/np.linalg.norm(a); b=b/np.linalg.norm(b); q=np.append(np.cross(a,b),1+a@b); return q/np.linalg.norm(q)
def quat(m):
    w = np.sqrt(max(0,1+m[0,0]+m[1,1]+m[2,2]))/2; x=np.sqrt(max(0,1+m[0,0]-m[1,1]-m[2,2]))/2; y=np.sqrt(max(0,1-m[0,0]+m[1,1]-m[2,2]))/2; z=np.sqrt(max(0,1-m[0,0]-m[1,1]+m[2,2]))/2
    return np.array([np.copysign(x,m[2,1]-m[1,2]),np.copysign(y,m[0,2]-m[2,0]),np.copysign(z,m[1,0]-m[0,1]),w])
FLIP = np.array([-1.,1,-1])           # they look down +z, we look down -z: half a turn about y
def flipq(q): return q*np.array([-1.,1,-1,1])
class Lib:
    def __init__(s, path, names):
        s.j, acc = load(path); s.acc = acc; nd = s.j['nodes']; s.up = [-1]*len(nd)
        for i,n in enumerate(nd):
            for c in n.get('children',[]): s.up[c] = i
        sk = s.j['skins'][0]; ib = acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1); at = {nd[i]['name']:k for k,i in enumerate(sk['joints'])}
        s.ids = [next(i for i in sk['joints'] if nd[i]['name']==n) for n in names]; s.bq=[]; s.bp=[]
        for n in names: m = np.linalg.inv(ib[at[n]]); r = m[:3,:3]/np.linalg.norm(m[:3,:3],axis=0); s.bq.append(quat(r)); s.bp.append(m[:3,3])
        s.bp = np.array(s.bp); s.k = 0.835/(np.linalg.norm(s.bp[11]-s.bp[12])+np.linalg.norm(s.bp[12]-s.bp[13]))
    def clip(s, name):
        a = next(a for a in s.j['animations'] if a['name']==name); T = max(s.acc(q['input'])[-1,0] for q in a['samplers']); n = max(2, round(T*FPS)+1); t = np.linspace(0,T,n); nd = s.j['nodes']; L = {}
        for c in a['channels']:
            q = a['samplers'][c['sampler']]; ti = s.acc(q['input'])[:,0]; v = s.acc(q['output']); p = c['target']['path']
            if q.get('interpolation')=='CUBICSPLINE': v = v[1::3]
            if p=='rotation':
                v = v.copy()
                for i in range(1,len(v)):
                    if v[i]@v[i-1]<0: v[i]*=-1
            L[(c['target']['node'],p)] = np.stack([np.interp(t,ti,v[:,k]) for k in range(v.shape[1])],1)
        memo = {}
        def world(i):
            if i<0: return np.tile([0,0,0,1.],(n,1)), np.zeros((n,3)), np.ones((n,3))
            if i in memo: return memo[i]
            Q,P,S = world(s.up[i]); q = L.get((i,'rotation'), np.tile(nd[i].get('rotation',[0,0,0,1.]),(n,1))); q = q/np.linalg.norm(q,axis=1,keepdims=True); p = L.get((i,'translation'), np.tile(nd[i].get('translation',[0,0,0.]),(n,1))); k = np.tile(nd[i].get('scale',[1.,1,1]),(n,1))
            memo[i] = (qm(Q,q), P+rot(Q,p*S), S*k); return memo[i]
        W = [world(i) for i in s.ids]; return t, [flipq(qm(w[0], np.tile(conj(b),(n,1)))) for w,b in zip(W,s.bq)], np.stack([w[1]*FLIP for w in W],1)
libs = {1: Lib(sys.argv[1],N1), 2: Lib(sys.argv[2],N2)}; index = {}; blob = []; at = 0
for key,(l,name,loop) in CLIPS.items():
    L = libs[l]; t, D, pos = L.clip(name); n = len(t); G = []
    bp = L.bp*FLIP
    for b in range(17):
        c = np.array([0,0,0,1.])
        if b in KID: c = arc(J[KID[b]]-J[b], bp[KID[b]]-bp[b])
        elif b in (7,10): c = arc(np.array([0,-1.,0]), (bp[b]-bp[b-1]))
        G.append(qm(D[b], np.tile(c,(n,1))))
    loc = [G[0] if b==0 else qm(conj(G[PAR[b]]),G[b]) for b in range(17)]
    hip = (pos[:,0]-np.array([bp[0][0],0,bp[0][2]]))*L.k; hip[:,1] -= bp[0][1]*L.k
    # our own legs under it: lift or drop the hips until the lower ankle is where theirs was
    P = [None]*17; P[0] = J[0]+hip
    for b in range(1,17): P[b] = P[PAR[b]]+rot(G[PAR[b]], np.tile(J[b]-J[PAR[b]],(n,1)))
    ours = np.minimum(P[13][:,1],P[16][:,1])-0.085; theirs = np.minimum(pos[:,13,1]-bp[13][1],pos[:,16,1]-bp[16][1])*L.k; hip[:,1] += np.where(np.abs(ours-theirs)<0.2, theirs-ours, 0)
    if key[:3] in ("cut","jab","cro","hoo","thr","blo","lan","sho"):      # the game does the travelling: keep the body over its own feet
        m = ((pos[:,13]+pos[:,16])/2-(bp[13]+bp[16])/2)*L.k; m[:,1] = 0; w = np.ones(5)/5; m = np.stack([np.convolve(np.pad(m[:,c],2,mode='edge'),w,'valid') for c in range(3)],1); hip -= m
    if loop: hip -= np.array([hip[:,0].mean(),0,hip[:,2].mean()])
    Q = np.stack(loc,1)
    for b in range(17):
        for i in range(1,n):
            if Q[i,b]@Q[i-1,b]<0: Q[i,b]*=-1
    info = {"n":n,"at":at,"fps":(n-1)/t[-1],"loop":loop}
    v = np.linalg.norm(np.diff(pos[:,10]-pos[:,0],axis=0),axis=1); info["hit"] = round(float((np.argmax(v)+0.5)/(n-1)),3)
    if name in ("Walk_Loop","Walk_Formal_Loop","Jog_Fwd_Loop","Sprint_Loop","Crouch_Fwd_Loop","Walk_Carry_Loop","Zombie_Walk_Fwd_Loop"): info["left"] = round(float(np.argmin(pos[:-1,13,2]-pos[:-1,0,2])/(n-1)),3)      # left foot furthest ahead
    rec = np.concatenate([np.clip(hip*8000,-32767,32767)[:,None,:].reshape(n,3), (Q*32767).reshape(n,-1)],1).round().astype('<i2'); blob.append(rec.tobytes()); at += n*71; index[key] = info
    print(key, name, n, info.get("hit"), info.get("left"), hip[:,1].min().round(2), hip[:,1].max().round(2))
h = json.dumps(index,separators=(',',':')).encode(); h += b' '*((-len(h))%4)
open("assets/models/moves.bin","wb").write(b"TMBM"+struct.pack('<I',len(h))+h+b''.join(blob)); print("bytes", at*2+len(h)+8)
