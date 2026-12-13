/* ============================================================
   Dustlight — the sky map

   Plate solving: which stars are these? The brightest detections are
   grouped in threes, each triangle's side lengths are looked up in a hash
   of catalogue triangles (built once, from the 260 brightest stars), and a
   match proposes a camera rotation. The proposal that predicts the most
   detections wins, and Gauss-Newton then refines rotation, focal length and
   a radial lens term against a few hundred matches.

   From the solved camera the rest follows: where the Milky Way, nebulae,
   missing stars (cloud) and the ground are, on a coarse grid the engine
   samples. Nothing here is fetched from anywhere but this folder: the
   catalogue (assets/sky.json) and the Milky Way map (assets/mw.png) come
   from d3-celestial, BSD licensed.
   ============================================================ */
var DL = DL || {};

DL.sky = (function () {
  "use strict";
  const { blur, lsq, cl } = DL.engine;
const RAD=Math.PI/180;
const vec=(ra,de)=>{ra*=RAD;de*=RAD;const c=Math.cos(de);return [c*Math.cos(ra),c*Math.sin(ra),Math.sin(de)]};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],nrm=a=>{const l=Math.hypot(a[0],a[1],a[2]);return [a[0]/l,a[1]/l,a[2]/l]};
const angd=(a,b)=>Math.acos(cl(dot(a,b),-1,1))/RAD;
const mv=(R,v)=>[R[0][0]*v[0]+R[0][1]*v[1]+R[0][2]*v[2],R[1][0]*v[0]+R[1][1]*v[1]+R[1][2]*v[2],R[2][0]*v[0]+R[2][1]*v[1]+R[2][2]*v[2]];
const mtv=(R,v)=>[R[0][0]*v[0]+R[1][0]*v[1]+R[2][0]*v[2],R[0][1]*v[0]+R[1][1]*v[1]+R[2][1]*v[2],R[0][2]*v[0]+R[1][2]*v[1]+R[2][2]*v[2]];
const mm=(A,B)=>A.map(r=>[0,1,2].map(j=>r[0]*B[0][j]+r[1]*B[1][j]+r[2]*B[2][j]));
const radec=v=>[((Math.atan2(v[1],v[0])/RAD)+360)%360,Math.asin(cl(v[2],-1,1))/RAD];
function triad(a,b){const t=nrm(cross(a,b));return [a,t,cross(a,t)]}
function rotFrom(s1,s2,c1,c2){const S=triad(s1,s2),C=triad(c1,c2),R=[[0,0,0],[0,0,0],[0,0,0]];for(let k=0;k<3;k++)for(let i=0;i<3;i++)for(let j=0;j<3;j++)R[i][j]+=C[k][i]*S[k][j];return R}
function rod(w){const t=Math.hypot(w[0],w[1],w[2]);if(t<1e-12)return [[1,0,0],[0,1,0],[0,0,1]];const[x,y,z]=w.map(a=>a/t),c=Math.cos(t),s=Math.sin(t),C=1-c;
 return [[c+x*x*C,x*y*C-z*s,x*z*C+y*s],[y*x*C+z*s,c+y*y*C,y*z*C-x*s],[z*x*C-y*s,z*y*C+x*s,c+z*z*C]]}
// camera: normalized coords u=(x-w/2)/L, v=(y-h/2)/L, L=max(w,h); gnomonic lens with radial term k
function proj(cam,s){const c=mv(cam.R,s);if(c[2]<.08)return null;const u=c[0]/c[2]*cam.F,v=c[1]/c[2]*cam.F,r2=u*u+v*v;if(cam.k<0&&r2>-.3/cam.k)return null;const d=1+cam.k*r2;return [u*d,v*d]}
function unproj(cam,u,v){let a=u,b=v;for(let i=0;i<4;i++){const d=1+cam.k*(a*a+b*b);a=u/d;b=v/d}return mtv(cam.R,nrm([a/cam.F,b/cam.F,1]))}


let CAT=null,MWM=null;
async function loadCatalog(){
 const [j,img]=await Promise.all([fetch('assets/sky.json').then(r=>r.json()),fetch('assets/mw.png').then(r=>r.blob()).then(b=>createImageBitmap(b))]);
 const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const g=c.getContext('2d');g.drawImage(img,0,0);
 const d=g.getImageData(0,0,c.width,c.height).data;MWM={w:c.width,h:c.height,a:new Float32Array(c.width*c.height)};for(let i=0;i<MWM.a.length;i++)MWM.a[i]=d[i*4]/255;
 CAT=j;CAT.V=j.stars.map(s=>vec(s[0],s[1]));CAT.NV=j.neb.map(n=>vec(n[1],n[2]));
 CAT.hash=new Map();j.stars.forEach((s,i)=>{if(s[2]>4.6)return;const k=hk(s[0],s[1]);(CAT.hash.get(k)||CAT.hash.set(k,[]).get(k)).push(i)});
}
const hk=(ra,de)=>Math.floor((de+90)/3)*1000+Math.floor(ra/3);
function nearCat(v,tolDeg){const[ra,de]=radec(v),ct=Math.cos(tolDeg*RAD),r=Math.floor((de+90)/3),span=Math.min(60,1+Math.ceil(1/Math.max(.05,Math.cos(de*RAD))));
 let best=-1,bd=ct;for(let dr=-1;dr<=1;dr++){const rr=r+dr;if(rr<0||rr>59)continue;const c0=Math.floor(ra/3);for(let dc=-span;dc<=span;dc++){const arr=CAT.hash.get(rr*1000+((c0+dc)%120+120)%120);if(!arr)continue;for(const i of arr){const q=dot(CAT.V[i],v);if(q>bd){bd=q;best=i}}}}return best}
function mwAt(v){const[ra,de]=radec(v),x=cl(ra*MWM.w/360-.5,0,MWM.w-1),y=cl((90-de)*MWM.h/180-.5,0,MWM.h-1.001),x0=Math.floor(x),y0=y|0,x1=(x0+1)%MWM.w,tx=x-x0,ty=y-y0,a=MWM.a,W=MWM.w;
 return (a[y0*W+x0]*(1-tx)+a[y0*W+x1]*tx)*(1-ty)+(a[(y0+1)*W+x0]*(1-tx)+a[(y0+1)*W+x1]*tx)*ty}
let TRI=null;const BIN=.8,NB=260,MAXS=62;
function buildTri(){TRI=new Map();const V=CAT.V,n=Math.min(NB,V.length),A=new Float32Array(n*n);
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)A[i*n+j]=A[j*n+i]=angd(V[i],V[j]);
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const c=A[i*n+j];if(c>MAXS||c<1.5)continue;for(let k=j+1;k<n;k++){const a=A[j*n+k],b=A[i*n+k];if(a>MAXS||b>MAXS||a<1.5||b<1.5)continue;
  const t=[[a,i],[b,j],[c,k]].sort((p,q)=>p[0]-q[0]),key=Math.floor(t[0][0]/BIN)*1e6+Math.floor(t[1][0]/BIN)*1e3+Math.floor(t[2][0]/BIN);
  (TRI.get(key)||TRI.set(key,[]).get(key)).push([t[0][1],t[1][1],t[2][1],t[0][0],t[1][0],t[2][0]])}}}

function matchAll(cam,P,ar,magLim,tol){ // catalog stars predicted in frame vs detections
 const hw=ar[0]/2,hh=ar[1]/2,vm=ar[2]??hh,cs=.02,H=new Map();P.forEach((p,i)=>{const k=Math.floor(p[0]/cs)*7919+Math.floor(p[1]/cs);(H.get(k)||H.set(k,[]).get(k)).push(i)});
 const out=[];let pred=0;
 for(let i=0;i<CAT.stars.length;i++){const s=CAT.stars[i];if(s[2]>magLim)break;const q=proj(cam,CAT.V[i]);if(!q||Math.abs(q[0])>hw||q[1]<-hh||q[1]>vm)continue;pred++;
  const gx=Math.floor(q[0]/cs),gy=Math.floor(q[1]/cs);let best=-1,bd=tol*tol;
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const arr=H.get((gx+a)*7919+gy+b);if(arr)for(const j of arr){const dx=P[j][0]-q[0],dy=P[j][1]-q[1],dd=dx*dx+dy*dy;if(dd<bd){bd=dd;best=j}}}
  if(best>=0)out.push({ci:i,di:best,q})}
 return {m:out,pred}}

async function solve(dets,w,h,trimFrac,alive){
 if(!TRI)buildTri();
 const L=Math.max(w,h),P=dets.map(d=>[(d.x-w/2)/L,(d.y-h/2)/L]),ar=[w/L,h/L*(1-trimFrac)],top=P.slice(0,Math.min(14,P.length));
 if(top.length<6)return null;
 // trim shifts the usable frame: keep the v range symmetric for prediction by testing against the real box
 const box=[w/L,h/L,(h*(1-trimFrac)-h/2)/L];
 let best=null;const Pv=P.slice(0,140),Pr=P.slice(0,500),tv=.008,pc=Pv.length*Math.PI*tv*tv/(box[0]*(box[2]+box[1]/2));
 const FS=[];for(let F=.25;F<4;F*=1.035)FS.push(F);FS.sort((a,b)=>Math.abs(Math.log(a/.7))-Math.abs(Math.log(b/.7)));
 for(const F of FS){
  if(!alive())return null;
  const V=top.map(p=>nrm([p[0]/F,p[1]/F,1])),n=V.length,tolQ=Math.max(.25,.012/F/RAD);
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const c=angd(V[i],V[j]);if(c>MAXS||c<2)continue;for(let k=j+1;k<n;k++){const a=angd(V[j],V[k]),b=angd(V[i],V[k]);if(a>MAXS||b>MAXS||a<2||b<2)continue;
   const t=[[a,i],[b,j],[c,k]].sort((p,q)=>p[0]-q[0]),tl=Math.max(.3,.03*t[2][0]),b0=Math.floor(t[0][0]/BIN),b1=Math.floor(t[1][0]/BIN),b2=Math.floor(t[2][0]/BIN);
   for(let d0=-1;d0<=1;d0++)for(let d1=-1;d1<=1;d1++)for(let d2=-1;d2<=1;d2++){const arr=TRI.get((b0+d0)*1e6+(b1+d1)*1e3+b2+d2);if(!arr)continue;
    for(const T of arr){if(Math.abs(T[3]-t[0][0])>tl||Math.abs(T[4]-t[1][0])>tl||Math.abs(T[5]-t[2][0])>tl)continue;
     const R=rotFrom(CAT.V[T[0]],CAT.V[T[1]],V[t[0][1]],V[t[1][1]]);
     let qn=0;for(let m=0;m<n;m++)if(nearCat(mtv(R,V[m]),tolQ)>=0)qn++;
     if(qn<Math.max(6,n*.45))continue;
     const cam={R,F,k:0},r=matchAll(cam,Pv,box,4.6,tv),ex=r.pred*pc,sg=(r.m.length-ex)/Math.sqrt(ex+1);
     if(!best||sg>best.sg)best={cam,n:r.m.length,sg}}}}}
  if(best&&best.sg>=14)break;
  await new Promise(r=>setTimeout(r,0));
 }
 if(!best||best.sg<7)return null;
 // refine rotation, focal length and distortion with Gauss-Newton
 let cam=best.cam,res=null;
 for(let it=0;it<8;it++){
  const tol=it<3?.009:.005,r=matchAll(cam,Pr,box,5.8,tol);res=r;if(r.m.length<8)break;
  const par=[0,0,0,cam.F,cam.k],f=pp=>{const c={R:mm(rod([pp[0],pp[1],pp[2]]),cam.R),F:pp[3],k:pp[4]},o=[];for(const m of r.m){const q=proj(c,CAT.V[m.ci])||[9,9];o.push(q[0]-Pr[m.di][0],q[1]-Pr[m.di][1])}return o};
  const r0=f(par),eps=[1e-5,1e-5,1e-5,1e-4,1e-3],J=r0.map(()=>[]);
  for(let k=0;k<5;k++){const pp=par.slice();pp[k]+=eps[k];const r1=f(pp);r1.forEach((v,i)=>J[i][k]=(v-r0[i])/eps[k])}
  const dlt=lsq(J,r0.map(v=>-v),5);
  cam={R:mm(rod([dlt[0],dlt[1],dlt[2]]),cam.R),F:cam.F+dlt[3],k:cl(cam.k+dlt[4],-.6,.6)};
 }
 res=matchAll(cam,Pr,box,6.5,.005);
 if(res.m.length<12)return null;
 return {cam,P:Pr,Pall:P,res,L,box,sg:best.sg}
}

function buildSky(sol,w,h,trimFrac){
 const{cam,P,box}=sol,gw=96,gh=Math.max(8,Math.round(96*h/w)),n=gw*gh,G={w:gw,h:gh,mw:new Float32Array(n),neb:new Float32Array(n),col:new Float32Array(n),cloud:new Float32Array(n),fg:new Float32Array(n)};
 const L=Math.max(w,h),cell=(gx,gy)=>[((gx+.5)/gw*w-w/2)/L,((gy+.5)/gh*h-h/2)/L];
 for(let gy=0;gy<gh;gy++)for(let gx=0;gx<gw;gx++){const[u,v]=cell(gx,gy),s=unproj(cam,u,v),i=gy*gw+gx;G.mw[i]=mwAt(s);
  let nb=0,cc=0;CAT.neb.forEach((nn,k)=>{const dd=angd(s,CAT.NV[k]),m=Math.exp(-.5*(dd/(.55*nn[3]))**2);if(m>.01){nb=Math.max(nb,m);cc+=m*(nn[4]==='e'?1:nn[4]==='r'?-1:0)}});
  G.neb[i]=nb;G.col[i]=cl(cc,-1,1)}
 // where are stars missing? predicted vs detected, by magnitude limit that is reached in clear sky
 const PA=sol.Pall;let lim=4;for(let m=6.5;m>=3.5;m-=.25){const r=matchAll(cam,PA,box,m,.006);if(r.pred>15&&r.m.length/r.pred>=.6){lim=m;break}}
 const r=matchAll(cam,PA,box,lim,.006),hit=new Set(r.m.map(m=>m.ci)),E=new Float32Array(n),Dt=new Float32Array(n),R=3,sg=2;
 for(let i=0;i<CAT.stars.length;i++){if(CAT.stars[i][2]>lim)break;const q=proj(cam,CAT.V[i]);if(!q||Math.abs(q[0])>box[0]/2||q[1]<-box[1]/2||q[1]>box[2])continue;
  const fx=(q[0]*L+w/2)/w*gw-.5,fy=(q[1]*L+h/2)/h*gh-.5,ok=hit.has(i);
  for(let a=-R*sg;a<=R*sg;a++)for(let b=-R*sg;b<=R*sg;b++){const X=Math.round(fx)+a,Y=Math.round(fy)+b;if(X<0||Y<0||X>=gw||Y>=gh)continue;const wt=Math.exp(-((X-fx)**2+(Y-fy)**2)/(2*(sg*R/1.5)**2));E[Y*gw+X]+=wt;if(ok)Dt[Y*gw+X]+=wt}}
 const tl=1-trimFrac;
 for(let i=0;i<n;i++){const gy=Math.floor(i/gw);if((gy+.5)/gh>tl){G.cloud[i]=0;continue}const ratio=Dt[i]/(E[i]+1e-6);G.cloud[i]=cl((.55-ratio)/.4,0,1)*cl((E[i]-1)/1.5,0,1);G.fg[i]=ratio<.12&&E[i]>1.5?1:0}
 // foreground: strongly obstructed cells connected to the bottom of the usable frame
 const seen=new Uint8Array(n),st=[],ybot=Math.min(gh-1,Math.floor(tl*gh)-1);
 const cand=G.fg.slice();G.fg.fill(0);for(let x=0;x<gw;x++){const i=ybot*gw+x;if(cand[i]){st.push(i);seen[i]=1}}
 while(st.length){const i=st.pop(),x=i%gw,y=(i-x)/gw;G.fg[i]=1;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=gw||Y>ybot)continue;const k=Y*gw+X;if(!seen[k]&&cand[k]){seen[k]=1;st.push(k)}}}
 for(let i=0;i<n;i++)if(G.fg[i])G.cloud[i]=0;
 const tmp=new Float32Array(n);blur(G.fg,tmp,gw,gh,1.2);G.fg.set(tmp);blur(G.cloud,tmp,gw,gh,1);G.cloud.set(tmp);
 // which constellations are in view
 const cons=CAT.labels.map(l=>{const q=proj(cam,vec(l[1],l[2]));return q&&Math.abs(q[0])<box[0]/2&&Math.abs(q[1])<box[1]/2?[l[0],Math.hypot(q[0],q[1])]:null}).filter(Boolean).sort((a,b)=>a[1]-b[1]).map(a=>a[0]);
 const fov=[2*Math.atan(box[0]/2/cam.F)/RAD,2*Math.atan(box[1]/2/cam.F)/RAD];
 const cloudy=G.cloud.reduce((a,b)=>a+b,0)/n,hasFg=G.fg.reduce((a,b)=>a+b,0)/n>.03;
 return {ok:true,id:Math.random(),cam,g:G,cons,fov,n:sol.res.m.length,matches:sol.res.m.map(m=>({ci:m.ci,u:sol.P[m.di][0],v:sol.P[m.di][1]})),cloudy,hasFg,lim}
}

// B-V colour index to an RGB triple, relative to a Sun-like star
function bvRGB(bv){const T=4600*(1/(.92*bv+1.7)+1/(.92*bv+.62)),t=T/100;
 const r=t<=66?255:329.7*(t-60)**-.1332,g=t<=66?99.47*Math.log(t)-161.12:288.12*(t-60)**-.0755,b=t>=66?255:t<=19?0:138.52*Math.log(t-10)-305.04;return [cl(r,1,255),cl(g,1,255),cl(b,1,255)]}
const SUN=bvRGB(.65);

// Constellation lines, names, nebulae and the mask colours, in frame pixels.
function drawOverlay(g,W,H,ew,eh,ui,o,sky){
 const L=Math.max(ew,eh),k=W/ew,cam=sky.cam,X=q=>(q[0]*L+ew/2)*k,Y=q=>(q[1]*L+eh/2)*k,inF=q=>q&&X(q)>-40*ui&&X(q)<W+40*ui&&Y(q)>-40*ui&&Y(q)<H+40*ui;
 g.save();g.lineCap='round';g.lineJoin='round';
 if(o.masks){const G=sky.g,c=document.createElement('canvas');c.width=G.w;c.height=G.h;const cg=c.getContext('2d'),id=cg.createImageData(G.w,G.h);
  for(let i=0;i<G.w*G.h;i++){const mw=Math.min(1,G.mw[i]*1.6),nb=G.neb[i],cd=G.cloud[i],fg=G.fg[i];let r=0,gg=0,b=0,a=0;
   const add=(R,Gc,B,A)=>{r+=R*A;gg+=Gc*A;b+=B*A;a+=A};add(255,122,168,mw*.4);add(255,176,70,nb*.55);add(110,170,255,cd*.55);add(20,22,30,fg*.8);
   const A=Math.min(.85,a);id.data[i*4]=r/(a||1);id.data[i*4+1]=gg/(a||1);id.data[i*4+2]=b/(a||1);id.data[i*4+3]=A*255}
  cg.putImageData(id,0,0);g.imageSmoothingEnabled=true;g.drawImage(c,0,0,ew*k,eh*k)}
 if(o.lines){g.strokeStyle='rgba(190,210,255,.42)';g.lineWidth=1.3*ui;g.beginPath();
  for(const ln of CAT.lines){let p=null;for(const pt of ln){const q=proj(cam,vec(pt[0],pt[1]));if(q&&p&&inF(q)||q&&p&&inF(p)){g.moveTo(X(p),Y(p));g.lineTo(X(q),Y(q))}p=q}}g.stroke()}
 g.textBaseline='middle';
 if(o.neb){g.setLineDash([4*ui,4*ui]);g.lineWidth=1.2*ui;g.font=`600 ${12*ui}px Inter,system-ui,sans-serif`;
  CAT.neb.forEach((n,i)=>{const q=proj(cam,CAT.NV[i]);if(!inF(q))return;const q2=proj(cam,vec(n[1],Math.min(89.9,n[2]+n[3]*.55)));const rr=q2?Math.max(8*ui,Math.hypot(X(q2)-X(q),Y(q2)-Y(q))):10*ui;
   const col=n[4]==='e'?'255,150,120':n[4]==='r'?'140,180,255':n[4]==='g'?'230,200,255':'200,200,200';g.strokeStyle=`rgba(${col},.75)`;g.beginPath();g.arc(X(q),Y(q),rr,0,7);g.stroke();
   g.fillStyle=`rgba(${col},.95)`;g.textAlign='center';g.fillText(n[0],X(q),Y(q)+rr+10*ui)});g.setLineDash([])}
 if(o.names){g.font=`600 ${12*ui}px Inter,system-ui,sans-serif`;g.textAlign='left';g.lineWidth=1.2*ui;g.strokeStyle='rgba(255,255,255,.7)';g.fillStyle='rgba(255,255,255,.92)';
  for(const i in CAT.names){const s=CAT.stars[i];if(s[2]>2.6)continue;const q=proj(cam,CAT.V[i]);if(!inF(q))continue;g.beginPath();g.arc(X(q),Y(q),7*ui,0,7);g.stroke();g.fillText(CAT.names[i],X(q)+11*ui,Y(q)-1*ui)}
  g.font=`italic 600 ${13*ui}px Inter,system-ui,sans-serif`;g.textAlign='center';g.fillStyle='rgba(255,140,185,.9)';
  for(const l of CAT.labels){const q=proj(cam,vec(l[1],l[2]));if(q&&X(q)>0&&X(q)<W&&Y(q)>0&&Y(q)<H)g.fillText(l[0],X(q),Y(q))}}
 g.restore()}

  return {
    load: loadCatalog,
    ready: function () { return !!CAT; },
    cat: function () { return CAT; },
    solve: solve,
    build: buildSky,
    draw: drawOverlay,
    bvRGB: bvRGB,
    SUN: SUN
  };
})();
