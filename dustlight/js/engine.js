/* ============================================================
   Dustlight — the image engine

   Everything here works on planar Float32 copies of the photo, one array
   per channel, and knows nothing about the page. That is deliberate: an
   Eng is built from plain pixels ({width, height, data}), so
   tools/validate.js can load this file into Node and run the real
   pipeline over a synthetic night sky.

   The pipeline is five stages, A to E, each cached on the parameters it
   reads. Moving a Tone slider reruns only E; moving Star size reruns
   B onwards. That is what keeps the sliders live on a phone.

     A  white balance and exposure        ev, temp, tint
     B  split stars from the sky          ssize
     C  foreground mask, gradient model   fit, trim, fgs, (sky map)
     D  subtract the model, dust layers   grad, scale, nr
     E  compose, tone, colour             everything else

   The foreground mask (stage C) is the one thing that is not in the
   original editor. A sky edit — gradient removal, sky level, dust boost —
   is wrong for a tree or a mountain, and without a sky map there was
   nothing to tell the two apart. Now there is: see fgMask().
   ============================================================ */
var DL = DL || {};

DL.engine = (function () {
  "use strict";

  /* ---------- image math ---------- */
  // Three box blurs whose sizes approximate a Gaussian of sigma s.
  function boxes(s){const n=3,wI=Math.sqrt(12*s*s/n+1);let wl=Math.floor(wI);if(wl%2==0)wl--;const wu=wl+2,m=Math.round((12*s*s-n*wl*wl-4*n*wl-3*n)/(-4*wl-4));return [0,1,2].map(i=>((i<m?wl:wu)-1)/2)}
  function boxLine(a,b,n,r){if(r<1){b.set(a.subarray(0,n));return}const k=1/(2*r+1),L=n-1;let acc=a[0]*(r+1);for(let i=1;i<=r;i++)acc+=a[Math.min(i,L)];for(let i=0;i<n;i++){b[i]=acc*k;acc+=a[Math.min(i+r+1,L)]-a[Math.max(i-r,0)]}}
  function blur(src,dst,w,h,s){
   const bx=boxes(Math.max(s,.3)).map(Math.round),m=Math.max(w,h),A=new Float32Array(m),B=new Float32Array(m);
   for(let y=0;y<h;y++){const o=y*w;let a=A,b=B;a.set(src.subarray(o,o+w));for(const r of bx){boxLine(a,b,w,r);[a,b]=[b,a]}dst.set(a.subarray(0,w),o)}
   for(let x=0;x<w;x++){let a=A,b=B;for(let y=0,i=x;y<h;y++,i+=w)a[y]=dst[i];for(const r of bx){boxLine(a,b,h,r);[a,b]=[b,a]}for(let y=0,i=x;y<h;y++,i+=w)dst[i]=a[y]}
  }
  // van Herk / Gil-Werman min or max filter: O(n) whatever the radius.
  function mmLine(a,b,n,r,mx,g,hh){
   const k=2*r+1,s=mx?1:-1;
   for(let i=0;i<n;i++){const v=a[i]*s;g[i]=(i%k&&g[i-1]>v)?g[i-1]:v}
   for(let i=n-1;i>=0;i--){const v=a[i]*s;hh[i]=(i<n-1&&(i+1)%k&&hh[i+1]>v)?hh[i+1]:v}
   for(let i=r;i<n-r;i++){const p=hh[i-r],q=g[i+r];b[i]=(p>q?p:q)*s}
   for(let i=0;i<n;i++){if(i>=r&&i<n-r){i=n-r-1;continue}let v=-Infinity;for(let j=Math.max(i-r,0);j<=Math.min(i+r,n-1);j++){const t=a[j]*s;if(t>v)v=t}b[i]=v*s}
  }
  function morph(src,dst,w,h,r,mx){
   const m=Math.max(w,h),A=new Float32Array(m),B=new Float32Array(m),G=new Float32Array(m),H=new Float32Array(m);
   for(let y=0;y<h;y++){const o=y*w;A.set(src.subarray(o,o+w));mmLine(A,B,w,r,mx,G,H);dst.set(B.subarray(0,w),o)}
   for(let x=0;x<w;x++){for(let y=0,i=x;y<h;y++,i+=w)A[y]=dst[i];mmLine(A,B,h,r,mx,G,H);for(let y=0,i=x;y<h;y++,i+=w)dst[i]=B[y]}
  }
  function basis(deg){const e=[];for(let t=0;t<=deg;t++)for(let a=t;a>=0;a--)e.push([a,t-a]);return e.map(([a,b])=>Object.assign((x,y)=>x**a*y**b,{a,b}))}
  // Least squares through the normal equations; m is at most ten here.
  function lsq(rows,vals,m){
   const A=Array.from({length:m},()=>new Float64Array(m+1));
   for(let r=0;r<rows.length;r++){const q=rows[r],v=vals[r];for(let i=0;i<m;i++){for(let j=0;j<m;j++)A[i][j]+=q[i]*q[j];A[i][m]+=q[i]*v}}
   for(let i=0;i<m;i++)A[i][i]+=1e-12+A[i][i]*1e-9;
   for(let c=0;c<m;c++){let p=c;for(let r=c+1;r<m;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;[A[c],A[p]]=[A[p],A[c]];for(let r=0;r<m;r++){if(r==c)continue;const f=A[r][c]/(A[c][c]||1e-30);for(let j=c;j<=m;j++)A[r][j]-=f*A[c][j]}}
   return A.map((r,i)=>r[m]/(r[i]||1e-30));
  }
  const med=a=>{const s=Float32Array.from(a).sort();return s[s.length>>1]??0};
  const cl=(v,a,b)=>v<a?a:v>b?b:v;
  // Bilinear sample of a coarse grid ({w, h}) at a fraction of the frame.
  function gs(G,a,fx,fy){const x=cl(fx*G.w-.5,0,G.w-1.001),y=cl(fy*G.h-.5,0,G.h-1.001),x0=x|0,y0=y|0,tx=x-x0,ty=y-y0,i=y0*G.w+x0;return (a[i]*(1-tx)+a[i+1]*tx)*(1-ty)+(a[i+G.w]*(1-tx)+a[i+G.w+1]*tx)*ty}

  function makeImage(w,h){return typeof ImageData!=="undefined"?new ImageData(w,h):{width:w,height:h,data:new Uint8ClampedArray(w*h*4)}}

  // The only part of the engine that needs a browser.
  function pixels(bmp,long){
   const sc=Math.min(1,long/Math.max(bmp.width,bmp.height));
   const w=Math.max(8,Math.round(bmp.width*sc)),h=Math.max(8,Math.round(bmp.height*sc));
   const c=document.createElement("canvas");c.width=w;c.height=h;const x=c.getContext("2d");x.drawImage(bmp,0,0,w,h);
   return x.getImageData(0,0,w,h);
  }

  class Eng{
   constructor(src){
    this.src=src;const w=this.w=src.width,h=this.h=src.height;
    const n=this.n=w*h,F=()=>[0,1,2].map(()=>new Float32Array(n));
    // Sizes in the sliders are in pixels of a 2352 px long side, the size the
    // defaults were tuned on; f converts them to this copy's scale.
    this.f=Math.max(w,h)/2352;this.im=F();this.st=F();this.dust=F();this.fine=F();this.tmp=new Float32Array(n);
    this.keys=[];this.sig=[0,0,0];this.sky=null;this.fg=null;
   }
   static fromBitmap(bmp,long){return new Eng(pixels(bmp,long))}
   run(p){
    const sk=this.sky&&this.sky.ok?this.sky.id:0;
    const k=[[p.ev,p.temp,p.tint],[p.ssize],[p.fit,p.trim,p.fgs,sk?p.mwp:0,sk],[p.grad,p.scale,p.nr,p.fgp]].map(String);
    let from=k.findIndex((v,i)=>v!==this.keys[i]);if(from<0)from=4;
    if(from<=0)this.A(p);if(from<=1)this.B(p);if(from<=2)this.C(p);if(from<=3)this.D(p);
    this.keys=k;return this.E(p);
   }
   A(p){const g=2**p.ev,t=p.temp/100,m=p.tint/100,k=[g*2**(.4*t)/255,g*2**(-.3*m)/255,g*2**(-.4*t)/255],s=this.src.data;
    for(let c=0;c<3;c++){const o=this.im[c],q=k[c];for(let i=0,j=c;i<this.n;i++,j+=4)o[i]=s[j]*q}}
   B(p){const{w,h,n,f,tmp}=this,r=Math.max(1,Math.round(p.ssize*f));
    for(let c=0;c<3;c++){const im=this.im[c],st=this.st[c];
     blur(im,tmp,w,h,Math.max(1,f));
     const d=new Float32Array(Math.min(20000,n));for(let i=0;i<d.length;i++){const j=Math.floor(i*n/d.length);d[i]=Math.abs(im[j]-tmp[j])}
     this.sig[c]=med(d)*1.4826*1.3;
     // Opening (min then max) wider than a star removes the stars and keeps the sky.
     morph(tmp,st,w,h,r,false);morph(st,tmp,w,h,r,true);blur(tmp,st,w,h,Math.max(1,r*.6))}}

   /* Where is the ground?

      Two things tell a foreground from a night sky without knowing anything
      about the stars: it is darker than the sky above it, and it has no
      stars in it. Each is unreliable alone — the sky by the horizon can be
      dark, and a lit field can be textured enough to look starry — so a
      cell has to be fairly sure on both together, and then it only counts
      if it is connected to the bottom of the frame. The ground does not
      float, so everything under a foreground cell in its column is
      foreground too; that fills in a lit tent or a bright rock that the
      darkness test would miss.

      With a sky map there is a third witness — catalogue stars that should
      be visible and are not — and the two masks are merged, with one guard
      (below) so that low cloud is not taken for ground. */
   fgMask(p){
    const{w,h,st,im,sig}=this,q=Math.max(1,Math.round(Math.max(w,h)/240)),gw=Math.ceil(w/q),gh=Math.ceil(h/q),n=gw*gh;
    const L=new Float32Array(n),S=new Float32Array(n),N=new Float32Array(n),thr=sig[0]+sig[1]+sig[2];
    for(let y=0;y<h;y++){const r=(y/q|0)*gw;for(let x=0,i=y*w;x<w;x++,i++){const c=r+(x/q|0);
     L[c]+=st[0][i]+st[1][i]+st[2][i];const s=im[0][i]+im[1][i]+im[2][i]-(st[0][i]+st[1][i]+st[2][i])-thr;if(s>0)S[c]+=s;N[c]++}}
    for(let i=0;i<n;i++){L[i]/=N[i]||1;S[i]/=N[i]||1}
    const D=new Float32Array(n);blur(S,D,gw,gh,2.5);
    const lim=Math.max(2,Math.min(gh,Math.round(gh*(1-p.trim/100)))),top=Math.max(1,Math.floor(lim*.3)),Ls=[],Ds=[];
    for(let i=0;i<top*gw;i++){Ls.push(L[i]);Ds.push(D[i])}
    const ls=med(Ls)+1e-6,ds=med(Ds)+1e-6,cut=.75-.4*cl(p.fgs/100,0,1);
    const cand=new Uint8Array(n);
    for(let i=0;i<lim*gw;i++){const dark=cl((ls-L[i])/(ls*.65),0,1),bare=cl(1-D[i]/ds,0,1);cand[i]=.5*dark+.5*bare>cut?1:0}
    const M=new Float32Array(n),seen=new Uint8Array(n),stk=[];
    for(let x=0;x<gw;x++){const i=(lim-1)*gw+x;if(cand[i]){seen[i]=1;stk.push(i)}}
    while(stk.length){const i=stk.pop(),x=i%gw,y=(i-x)/gw;M[i]=1;
     if(x>0&&!seen[i-1]&&cand[i-1]){seen[i-1]=1;stk.push(i-1)}if(x<gw-1&&!seen[i+1]&&cand[i+1]){seen[i+1]=1;stk.push(i+1)}
     if(y>0&&!seen[i-gw]&&cand[i-gw]){seen[i-gw]=1;stk.push(i-gw)}if(y<lim-1&&!seen[i+gw]&&cand[i+gw]){seen[i+gw]=1;stk.push(i+gw)}}
    // Rows under the trim line are cropped away; marking them would only feather a false edge into the bottom.
    for(let x=0;x<gw;x++){let on=0;for(let y=0;y<lim;y++){const i=y*gw+x;if(M[i])on=1;if(on)M[i]=1}}
    // Missing catalogue stars also mean low cloud. Cloud over a town is lit
    // from below and brighter than the open sky; ground at night is not, so
    // the sky map's word is taken only where the photo is not brighter.
    const sk=this.sky&&this.sky.ok?this.sky.g:null;
    if(sk)for(let y=0;y<lim;y++)for(let x=0;x<gw;x++){const i=y*gw+x;if(L[i]<=ls&&gs(sk,sk.fg,(x+.5)/gw,(y+.5)/gh)>.5)M[i]=1}
    const A=new Float32Array(n);blur(M,A,gw,gh,1.2);
    // A wider copy reaching a cell or two into the sky, for stage D.
    const B=new Float32Array(n);blur(M,B,gw,gh,2);for(let i=0;i<n;i++)B[i]=Math.min(1,B[i]*2.5);
    let s=0;for(let i=0;i<lim*gw;i++)s+=A[i];
    this.fg={w:gw,h:gh,a:A,b:B,frac:s/(lim*gw),from:sk?"both":"photo"};
   }
   // A robust, sky-aware polynomial model of glow and gradients.
   C(p){
    this.fgMask(p);
    const{w,h}=this,gw=64,gh=Math.max(8,Math.round(64*h/w)),cw=w/gw,ch=h/gh,lim=h*(1-p.trim/100),fn=basis(p.fit),sk=this.sky&&this.sky.ok?this.sky:null,pw=p.mwp/100,FG=this.fg;
    const cells=[];
    for(let gy=0;gy<gh;gy++)for(let gx=0;gx<gw;gx++){const y0=Math.floor(gy*ch),y1=Math.floor((gy+1)*ch),x0=Math.floor(gx*cw),x1=Math.floor((gx+1)*cw);if(y1>lim)continue;
     const v=[0,0,0];let cnt=0;for(let y=y0;y<y1;y+=2)for(let x=x0;x<x1;x+=2){const i=y*w+x;v[0]+=this.st[0][i];v[1]+=this.st[1][i];v[2]+=this.st[2][i];cnt++}
     if(!cnt)continue;const fx=(x0+x1)/2/w,fy=(y0+y1)/2/h,X=fx-.5,Y=fy-.5;
     let wt=1;if(sk){const G=sk.g;wt=Math.max(.03,1-pw*Math.min(1,gs(G,G.mw,fx,fy)*1.6+gs(G,G.neb,fx,fy))*(1-gs(G,G.fg,fx,fy)))}
     // The ground is not sky glow: fitting it would drag the model down at the horizon.
     wt*=Math.max(.02,1-gs(FG,FG.a,fx,fy));
     cells.push({q:fn.map(b=>b(X,Y)),v:v.map(a=>a/cnt),ok:1,wt:Math.sqrt(wt)})}
    if(cells.length<fn.length*2){this.cf=[0,1,2].map(c=>[med(cells.map(e=>e.v[c]))||0]);this.fn=basis(0);this.mean=this.cf.map(a=>a[0]);return}
    let cf;
    for(let it=0;it<4;it++){const u=cells.filter(e=>e.ok);cf=[0,1,2].map(c=>lsq(u.map(e=>e.q.map(q=>q*e.wt)),u.map(e=>e.v[c]*e.wt),fn.length));
     const res=cells.map(e=>{let s=0;for(let c=0;c<3;c++)s+=e.v[c]-e.q.reduce((a,b,i)=>a+b*cf[c][i],0);return s/3});
     const sd=med(res.map(Math.abs))*1.4826+1e-6;cells.forEach((e,i)=>e.ok=res[i]<2*sd&&res[i]>-3*sd)}
    this.cf=cf;this.fn=fn;this.mean=[0,1,2].map(c=>cells.reduce((a,e)=>a+e.q.reduce((s,b,i)=>s+b*cf[c][i],0),0)/cells.length)}
   /* The dust layers are wide blurs of what is left once the model is
      subtracted. Under the ground that residual is strongly negative, and
      blurred it would leak up as a dark halo over the horizon; protected
      ground is set to zero (plain sky) before the blur instead. The star
      split darkens the sky for a few pixels beside the ground as well, so
      in a band just outside the mask only negative values are cancelled:
      darkening goes, real dust near the horizon stays. */
   D(p){const{w,h,f,tmp,fn}=this,g=p.grad/100,X=new Float32Array(w),fp=p.fgp/100,F=this.fg;for(let x=0;x<w;x++)X[x]=x/w-.5;
    let kA=null,kB=null;if(fp>0&&F&&F.frac>0){kA=new Float32Array(this.n);kB=new Float32Array(this.n);for(let y=0,i=0;y<h;y++){const fy=(y+.5)/h;for(let x=0;x<w;x++,i++){const fx=(x+.5)/w;kA[i]=1-fp*gs(F,F.a,fx,fy);kB[i]=1-fp*gs(F,F.b,fx,fy)}}}
    for(let c=0;c<3;c++){const st=this.st[c],cf=this.cf[c],mn=this.mean[c],rc=new Float64Array(4);
     for(let y=0;y<h;y++){const Y=y/h-.5,o=y*w;rc.fill(0);for(let k=0;k<cf.length;k++)rc[fn[k].a]+=cf[k]*Y**fn[k].b;
      const c0=g*rc[0]+(1-g)*mn,c1=g*rc[1],c2=g*rc[2],c3=g*rc[3];
      for(let x=0;x<w;x++){const v=X[x];tmp[o+x]=st[o+x]-(c0+v*(c1+v*(c2+v*c3)))}}
     if(kA)for(let i=0;i<this.n;i++)tmp[i]*=tmp[i]<0?kB[i]:kA[i];
     blur(tmp,this.dust[c],w,h,p.scale*f);blur(tmp,this.fine[c],w,h,p.nr*f)}}
   E(p,out){
    const{w,h,im,st,dust,fine,sig}=this,ho=Math.max(4,Math.round(h*(1-p.trim/100)));
    out=out||makeImage(w,ho);const d=out.data,L=p.sky/100,t=p.tone/100,wm=p.warm/100;
    const base=[L*(1-.2*t),L*(1-.05*t),L*(1+.25*t)],dw=[p.dust*(1+.2*wm),p.dust,p.dust*(1-.25*wm)],fl=sig.map(s=>s*p.floor);
    const gam=2**(-p.bright/100),con=p.con/200,bp=p.black/100*.08,hi=p.hi/100,sc=p.scnr/100,sat=p.sat,vib=p.vib/100,scol=p.scol,sb=p.stars,det=p.detail;
    const lut=new Float32Array(4096);
    for(let i=0;i<4096;i++){let x=i/4095;x=(x-bp)/(1-bp);x=cl(x,0,1);x=x**gam;if(hi)x=x+hi*.6*x*x*(1-x)*2;x=x+con*2*x*(1-x)*(2*x-1);lut[i]=cl(x,0,1)}
    const sk=this.sky&&this.sky.ok?this.sky:null,G=sk&&sk.g,mwf=p.mwf/100,nb=p.nebb/100,cs=p.cld/100,fp=p.fgp/100,F=fp>0?this.fg:null;
    const v=[0,0,0],s=[0,0,0],T=(r)=>lut[cl(r*4095|0,0,4095)];
    for(let y=0;y<ho;y++){const fy=(y+.5)/h;
    for(let x=0,i=y*w,j=i*4;x<w;x++,i++,j+=4){
     let M=1,NB=0,NC=0,FG=0;const fx=(x+.5)/w;
     if(G){const mw=Math.min(1,gs(G,G.mw,fx,fy)*1.6);M=((1-mwf)+mwf*(.25+.95*mw))*(1-cs*gs(G,G.cloud,fx,fy));NB=nb*gs(G,G.neb,fx,fy);if(NB>.002)NC=gs(G,G.col,fx,fy)}
     if(F)FG=fp*gs(F,F.a,fx,fy);
     const bo=M*(1+NB*1.6),de=det*(1+NB);
     for(let c=0;c<3;c++){s[c]=Math.max(im[c][i]-st[c][i]-fl[c],0)*sb;v[c]=base[c]+dust[c][i]*dw[c]*bo+(fine[c][i]-dust[c][i])*de}
     if(NB>.002){if(NC>0)v[0]+=NB*NC*Math.max(dust[0][i],0)*dw[0]*1.2;else v[2]-=NB*NC*Math.max(dust[2][i],0)*dw[2]*1.2}
     if(scol!==1){const l=(s[0]+s[1]+s[2])/3;for(let c=0;c<3;c++)s[c]=l+(s[c]-l)*scol}
     let r=v[0]+s[0],g=v[1]+s[1],b=v[2]+s[2];
     if(sc){const m=(r+b)/2+.004;if(g>m)g+=(m-g)*sc}
     // Protected ground skips the sky work (gradient, sky level, dust, stars,
     // green removal) but still takes Light, Tone and Color like the rest.
     if(FG>.002){r+=(im[0][i]-r)*FG;g+=(im[1][i]-g)*FG;b+=(im[2][i]-b)*FG}
     r=T(r);g=T(g);b=T(b);
     const l=.3*r+.59*g+.11*b,cs2=Math.max(r,g,b)-Math.min(r,g,b),k=sat*(1+vib*(1-Math.min(1,cs2*3))),dz=(((i*7919)%97)/97-.5)/255;
     r=l+(r-l)*k+dz;g=l+(g-l)*k+dz;b=l+(b-l)*k+dz;
     d[j]=r*255+.5;d[j+1]=g*255+.5;d[j+2]=b*255+.5;d[j+3]=255}}
    return out}
   starLayer(){const{n,im,st}=this,S=new Float32Array(n);for(let i=0;i<n;i++)S[i]=(Math.max(im[0][i]-st[0][i],0)+Math.max(im[1][i]-st[1][i],0)+Math.max(im[2][i]-st[2][i],0))/3;return S}
   // Local maxima of the star layer, with centroid and flux, for the plate solver.
   detect(trim){
    const{w,h,sig}=this,S=this.starLayer(),T=5*(sig[0]+sig[1]+sig[2])/3,lim=h*(1-trim/100)-3,out=[];
    for(let y=3;y<lim;y++)for(let x=3;x<w-3;x++){const i=y*w+x,v=S[i];if(v<T)continue;let mx=true;
     for(let dy=-2;dy<=2&&mx;dy++)for(let dx=-2;dx<=2;dx++){const u=S[i+dy*w+dx];if(u>v||(u===v&&(dy*w+dx)<0)){mx=false;break}}
     if(!mx)continue;let sm=0,sx=0,sy=0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const u=S[i+dy*w+dx];sm+=u;sx+=u*(x+dx);sy+=u*(y+dy)}
     out.push({x:sx/sm,y:sy/sm,f:sm})}
    out.sort((a,b)=>b.f-a.f);return out.slice(0,900)}
   // For Auto: star colour, dust contrast and how bright the brightest stars are.
   stats(){
    const{n,im,st,dust,sig}=this,step=Math.max(1,Math.floor(n/60000)),m=[0,0,0];let cnt=0;const L=[],D=[];
    for(let i=0;i<n;i+=step){const s=[0,1,2].map(c=>im[c][i]-st[c][i]),l=(s[0]+s[1]+s[2])/3;
     if(l>8*(sig[0]+sig[1]+sig[2])/3){for(let c=0;c<3;c++)m[c]+=s[c];cnt++}L.push(Math.max(l,0));D.push((dust[0][i]+dust[1][i]+dust[2][i])/3)}
    const mu=D.reduce((a,b)=>a+b,0)/D.length,sd=Math.sqrt(D.reduce((a,b)=>a+(b-mu)**2,0)/D.length);
    L.sort((a,b)=>a-b);return {m:cnt>20?m:null,dsd:sd,p:L[Math.floor(L.length*.999)]||.1}}
  }

  return { Eng: Eng, blur: blur, lsq: lsq, med: med, cl: cl, gs: gs, makeImage: makeImage };
})();

if (typeof module !== "undefined") module.exports = DL.engine;
