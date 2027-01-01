/* ===== LACAK: mengenali jam dari susunan 12 lubangnya, lalu mengikuti letak dan miringnya =====
   Ditulis sendiri buat Kronia, tanpa pustaka luar. Patokannya HANYA 12 lubang melingkar: warna cakram, warna titik, dan ukiran boleh beda di tiap desain.
   1. cari()    : mencocokkan pola 12 lubang dengan banyak dugaan letak, ukuran, putaran, miring. Lubang boleh lebih gelap atau lebih terang dari cakramnya.
   2. ikuti()   : menggeser dugaan sampai gambarnya pas (penyelarasan langsung, 6 derajat kebebasan). Titik yang tidak cocok (penunjuk waktu, jari, kilau) diabaikan.
   3. belajar() : sesudah terkunci, rupa jam itu sendiri (serat, ukiran, bayangan) dipelajari dari beberapa bingkai, jadi makin lengket. Hanya di memori HP.
   Satuan: jari-jari cakram = 1, u ke kanan, v ke bawah. */
(function(W){
const TAU=Math.PI*2,LUB=12;
/* ganti di sini kalau ukuran lubangnya berubah: r = jarak pusat lubang dari pusat cakram, j = jari-jari lubang */
const BENTUK={r:.74,j:.118};
function topeng(n,r0,r1){const m=new Uint8Array(n*n),idx=[],U=new Float32Array(n*n),Vv=new Float32Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=(x+.5)/n*2-1,v=(y+.5)/n*2-1,i=y*n+x,r=Math.hypot(u,v);U[i]=u;Vv[i]=v;if(r<r1&&r>=r0){m[i]=1;idx.push(i)}}
 const w=n+1,C=new Float64Array(w*w);for(let y=0;y<n;y++){let c=0;for(let x=0;x<n;x++){c+=m[y*n+x];C[(y+1)*w+x+1]=C[y*w+x+1]+c}}
 /* petak penilaian: satu per lubang, ditambah bagian tengah kalau dipakai */
 const sel=new Int8Array(n*n).fill(-1);for(const i of idx){const r=Math.hypot(U[i],Vv[i]);sel[i]=r>.5?(Math.round(Math.atan2(Vv[i],U[i])/TAU*LUB)+LUB)%LUB:r>.12?LUB+(Math.floor((Math.atan2(Vv[i],U[i])/TAU+1)*6)%6):LUB+6}
 return{n,m,idx:Int32Array.from(idx),U,Vv,C,S:new Float64Array(w*w),Q:new Float64Array(w*w),V:new Float32Array(n*n),sel,ns:r0?LUB:LUB+7,R:new Float32Array(n*n),W:new Float32Array(n*n),E:new Float32Array(idx.length)}}
const TC={},TF={};for(const n of[32,64,128]){TC[n]=topeng(n,.53,.94);TF[n]=topeng(n,0,.94)}
/* ratakan kontras: kurangi rata-rata sekitar, bagi simpangannya */
function normal(a,T,n,rad,out){const{m,idx}=T,w=n+1,S=T.S,Q=T.Q,C=T.C,V=T.V,r=rad;for(let y=0;y<n;y++){let s=0,q=0;const o=(y+1)*w,p=y*w;for(let x=0;x<n;x++){const i=y*n+x;if(m[i]){const v=a[i];s+=v;q+=v*v}S[o+x+1]=S[p+x+1]+s;Q[o+x+1]=Q[p+x+1]+q}}
 let tv=0;for(let k=0;k<idx.length;k++){const i=idx[k],y=i/n|0,x=i-y*n,x0=x<r?0:x-r,x1=x+r+1>n?n:x+r+1,y0=y<r?0:y-r,y1=y+r+1>n?n:y+r+1,A=y1*w+x1,B=y1*w+x0,D=y0*w+x1,E=y0*w+x0,c=C[A]-C[B]-C[D]+C[E],u=(S[A]-S[B]-S[D]+S[E])/c,v=(Q[A]-Q[B]-Q[D]+Q[E])/c-u*u;out[i]=a[i]-u;V[i]=v>0?v:0;tv+=V[i]}
 const e=tv/idx.length*.25+1.5;for(let k=0;k<idx.length;k++){const i=idx[k];out[i]/=Math.sqrt(V[i]+e)}}
const kecil=(a,w,h)=>{const W2=w>>1,H2=h>>1,o=new Float32Array(W2*H2);for(let y=0;y<H2;y++)for(let x=0;x<W2;x++){const i=y*2*w+x*2;o[y*W2+x]=(a[i]+a[i+1]+a[i+w]+a[i+w+1])*.25}return{a:o,w:W2,h:H2}};
/* acuan dari gambar mentah per ukuran */
const acuanDari=(M,T)=>{const o={T,t:{}};for(const n of[32,64,128]){o.t[n]=new Float32Array(n*n);normal(M[n],T[n],n,n>>3,o.t[n])}return o};
const lubangHalus=(u,v,h)=>{let c=0;for(let k=0;k<LUB;k++){const q=k/LUB*TAU;c=Math.max(c,Math.min(1,Math.max(0,(BENTUK.j-Math.hypot(u-BENTUK.r*Math.cos(q),v-BENTUK.r*Math.sin(q)))/h+.5)))}return c};
const POLA=[-1,1].map(s=>{const M={};for(const n of[32,64,128]){const a=M[n]=new Float32Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++)a[y*n+x]=100+s*60*lubangHalus((x+.5)/n*2-1,(y+.5)/n*2-1,2/n)}return acuanDari(M,TC)});
/* ---- pose: R 3x3 (baris demi baris) dan t ---- */
const kali=(A,B)=>{const o=Array(9);for(let i=0;i<3;i++)for(let j=0;j<3;j++)o[i*3+j]=A[i*3]*B[j]+A[i*3+1]*B[3+j]+A[i*3+2]*B[6+j];return o};
const ID=[1,0,0,0,1,0,0,0,1];
const putar=(R,w)=>{const a=Math.hypot(...w);if(a<1e-9)return R;const[x,y,z]=w.map(q=>q/a),c=Math.cos(a),s=Math.sin(a),k=1-c;return kali([c+x*x*k,x*y*k-z*s,x*z*k+y*s,y*x*k+z*s,c+y*y*k,y*z*k-x*s,z*x*k-y*s,z*y*k+x*s,c+z*z*k],R)};
const rapi=R=>{const n=v=>{const l=Math.hypot(...v);return v.map(x=>x/l)},a=n([R[0],R[3],R[6]]);let b=[R[1],R[4],R[7]];const d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2];b=n(b.map((x,i)=>x-d*a[i]));const c=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];return[a[0],b[0],c[0],a[1],b[1],c[1],a[2],b[2],c[2]]};
const putarLubang=(R,k)=>{const c=Math.cos(k/LUB*TAU),s=Math.sin(k/LUB*TAU);return kali(R,[c,-s,0,s,c,0,0,0,1])};
const A6=new Float64Array(42),J=new Float64Array(6);
function pecah(){const n=6,m=7,A=A6;for(let i=0;i<n;i++){let p=i;for(let j=i+1;j<n;j++)if(Math.abs(A[j*m+i])>Math.abs(A[p*m+i]))p=j;if(Math.abs(A[p*m+i])<1e-12)return null;if(p!=i)for(let k=0;k<m;k++){const t=A[i*m+k];A[i*m+k]=A[p*m+k];A[p*m+k]=t}for(let j=0;j<n;j++)if(j!=i){const f=A[j*m+i]/A[i*m+i];for(let k=i;k<m;k++)A[j*m+k]-=f*A[i*m+k]}}return[0,1,2,3,4,5].map(i=>A[i*m+6]/A[i*m+i])}

class Pelacak{
 constructor(){this.condong=.02;this.lupa()}
 lupa(){this.pose=null;this.lalu=null;this.skor=0;this.hilang=0;this.langkah=this.langkah||0;this.pola=POLA[0];this.rupa=null;this.kumpul=null;this.ragu=0;this.ke=0;this.lemah=0}
 /* gambar abu-abu (Float32Array), f = panjang fokus dalam piksel, cx,cy = titik tengah lensa di gambar ini */
 gambar(a,w,h,f,cx,cy){this.G=[{a,w,h}];let g=this.G[0];while(Math.min(g.w,g.h)>70){g=kecil(g.a,g.w,g.h);this.G.push(g)}this.f=f;this.cx=cx;this.cy=cy}
 tingkat(d,n){return Math.max(0,Math.min(this.G.length-1,Math.floor(Math.log2(Math.max(1,d/n))+.35)))}
 ambil(p,n,T,o=T.R){const{U,Vv,idx}=T,R=p.R,t=p.t,l=this.tingkat(2*this.f/t[2],n),{a,w,h}=this.G[l],k=1/(1<<l),f=this.f*k,cx=this.cx*k-.5,cy=this.cy*k-.5;let luar=0;for(let q=0;q<idx.length;q++){const i=idx[q],u=U[i],v=Vv[i],z=R[6]*u+R[7]*v+t[2];let x=f*(R[0]*u+R[1]*v+t[0])/z+cx,y=f*(R[3]*u+R[4]*v+t[1])/z+cy;if(!(x>=0&&y>=0&&x<w-1&&y<h-1&&z>0)){luar++;x=x>0?Math.min(x,w-1.01):0;y=y>0?Math.min(y,h-1.01):0}const X=x|0,Y=y|0,fx=x-X,fy=y-Y,j=Y*w+X;o[i]=(a[j]*(1-fx)+a[j+1]*fx)*(1-fy)+(a[j+w]*(1-fx)+a[j+w+1]*fx)*fy}return luar/idx.length}
 lihat(p,n,ac){const T=ac.T[n],l=this.ambil(p,n,T);normal(T.R,T,n,n>>3,T.W);return l}
 pas(p,n,maks,ac){const T=ac.T[n],{U,Vv,idx,W:g,E,m}=T,t0=ac.t[n],f=this.f,hn=n/2,H=A6;for(let it=0;it<maks;it++){if(this.lihat(p,n,ac)>.4)return null;const R=p.R,t=p.t;let c=0;for(let q=0;q<idx.length;q+=3)E[c++]=Math.abs(t0[idx[q]]-g[idx[q]]);const su=E.subarray(0,c).sort(),s=Math.max(.35,su[c>>1]*3.85),s2=1/(s*s);H.fill(0);
   for(let q=0;q<idx.length;q++){const i=idx[q];if(!m[i-1]||!m[i+1]||!m[i-n]||!m[i+n])continue;const e=t0[i]-g[i],r=e*e*s2;if(r>=1)continue;const wt=(1-r)*(1-r),gu=(t0[i+1]-t0[i-1]+g[i+1]-g[i-1])*.25*hn,gv=(t0[i+n]-t0[i-n]+g[i+n]-g[i-n])*.25*hn,u=U[i],v=Vv[i],X=R[0]*u+R[1]*v+t[0],Y=R[3]*u+R[4]*v+t[1],Z=R[6]*u+R[7]*v+t[2],iz=1/Z,k=f*iz*iz,xu=k*(R[0]*Z-X*R[6]),xv=k*(R[1]*Z-X*R[7]),yu=k*(R[3]*Z-Y*R[6]),yv=k*(R[4]*Z-Y*R[7]),dt=1/(xu*yv-xv*yu),Gx=(yv*gu-yu*gv)*dt,Gy=(xu*gv-xv*gu)*dt,a=Gx*f*iz,b=Gy*f*iz,cc=-(Gx*X+Gy*Y)*k;J[0]=Y*cc-Z*b;J[1]=Z*a-X*cc;J[2]=X*b-Y*a;J[3]=a;J[4]=b;J[5]=cc;
    for(let y=0;y<6;y++){const jw=J[y]*wt,o=y*7;for(let x=y;x<6;x++)H[o+x]+=jw*J[x];H[o+6]+=jw*e}}
   for(let y=0;y<6;y++)for(let x=0;x<y;x++)H[y*7+x]=H[x*7+y];for(let y=0;y<6;y++)H[y*8]*=1.002;
   const d=pecah();if(!d||d.some(x=>!isFinite(x)))return null;const w=[d[0],d[1],d[2]],sud=Math.hypot(...w);if(sud>.5)return null;const M=putar(ID,w),q=p.t;p={R:rapi(kali(M,p.R)),t:[M[0]*q[0]+M[1]*q[1]+M[2]*q[2]+d[3],M[3]*q[0]+M[4]*q[1]+M[5]*q[2]+d[4],M[6]*q[0]+M[7]*q[1]+M[8]*q[2]+d[5]]};if(!(p.t[2]>2)||p.R[8]<.17)return null;
   if(Math.hypot(d[3]+(w[1]*q[2]-w[2]*q[1]),d[4]+(w[2]*q[0]-w[0]*q[2]))<.002&&Math.abs(d[5])<.01*q[2]&&sud<.004)break}return p}
 /* kemiripan 0..1: nilai tengah dari petak-petaknya, jadi beberapa lubang yang isinya beda atau ketutup jari nggak ngerusak */
 cocok(p,n,ac){if(this.lihat(p,n,ac)>.35)return-1;const T=ac.T[n],g=T.W,t=ac.t[n],ns=T.ns,F=new Float64Array(ns*6);for(const i of T.idx){const s=T.sel[i]*6,a=t[i],b=g[i];F[s]+=a*b;F[s+1]+=a*a;F[s+2]+=b*b;F[s+3]+=a;F[s+4]+=b;F[s+5]++}const r=[];let tot=0;for(let s=0;s<ns;s++){const o=s*6,k=F[o+5],vt=F[o+1]-F[o+3]**2/k;r.push([(F[o]-F[o+3]*F[o+4]/k)/Math.sqrt(vt*(F[o+2]-F[o+4]**2/k)+1e-6),vt]);tot+=vt}r.sort((a,b)=>a[0]-b[0]);let s=0;for(const q of r){s+=q[1];if(s>=tot*.5)return q[0]}return 0}
 /* satu langkah pencarian. diam = garis tengah (piksel) yang dicoba bergantian (dua per langkah), pusat = [x,y], jangkau dalam garis tengah.
    Tiap dugaan dinilai dari 12 lubangnya: bedanya dengan kayu di kiri, kanan, dan dalamnya harus seragam. Empat lubang paling aneh dibuang. */
 cari(pusat,diam,jangkau=.3){const{f,cx,cy}=this,K=[],c=this.Cc??=new Float32Array(12);for(let du=0;du<2;du++){const g1=this.langkah++,d=diam[g1%diam.length]*(1+.07*Math.sin(g1*2.4)),sk=32/d,half=Math.ceil(32*(.52+jangkau))+2,n=half*2,l=this.tingkat(d,32),{a,w,h}=this.G[l],kk=1/(1<<l),M=new Float32Array(n*n),N=new Float32Array(n*n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const X=Math.max(0,Math.min(w-1.01,(pusat[0]+(x+.5-half)/sk)*kk-.5)),Y=Math.max(0,Math.min(h-1.01,(pusat[1]+(y+.5-half)/sk)*kk-.5)),q=X|0,r=Y|0,fx=X-q,fy=Y-r,j=r*w+q;M[y*n+x]=(a[j]*(1-fx)+a[j+1]*fx)*(1-fy)+(a[j+w]*(1-fx)+a[j+w+1]*fx)*fy}
  for(let y=1;y<n-1;y++)for(let x=1;x<n-1;x++){const i=y*n+x;N[i]=(M[i]*4+(M[i-1]+M[i+1]+M[i-n]+M[i+n])*2+M[i-n-1]+M[i-n+1]+M[i+n-1]+M[i+n+1])/16}
  const jg=Math.round(32*jangkau),of=new Int32Array(36);
  for(let ti=0;ti<13;ti++){const ct=ti?ti>6?.62:.82:1,ax=(ti-1)/6*Math.PI+(ti>6?Math.PI/12:0),ca=Math.cos(ax),sa=Math.sin(ax);for(let r=0;r<5;r++){const b=(r+g1*.38%1)/5*TAU/LUB;for(let q=0;q<36;q++){const k=q%12,g=q/12|0,t=b+(k+(g==1?.5:0))/LUB*TAU,rr=g==2?.46:BENTUK.r,x0=Math.cos(t)*rr,y0=Math.sin(t)*rr,e=(x0*ca+y0*sa)*ct,z=-x0*sa+y0*ca;of[q]=Math.round((e*ca-z*sa)*16-.5)+Math.round((e*sa+z*ca)*16-.5)*n}
    for(let dy=-jg;dy<=jg;dy++)for(let dx=-jg;dx<=jg;dx++){const o=(half+dy)*n+half+dx;let p=0;for(let q=0;q<12;q++){const v=N[o+of[q]]-(N[o+of[q+12]]+N[o+of[(q+11)%12+12]])*.3-N[o+of[q+24]]*.4;c[q]=v;p+=v}if(p>-18&&p<18)continue;/* buang empat yang paling jauh dari tengah */const s=Float32Array.from(c).sort(),t=(s[5]+s[6])/2;let i=0,j=11;while(j-i>7)Math.abs(s[i]-t)>Math.abs(s[j]-t)?i++:j--;let m=0,v=0;for(let q=i;q<=j;q++)m+=s[q]/8;for(let q=i;q<=j;q++)v+=(s[q]-m)**2/8;const sk2=Math.abs(m)/(Math.sqrt(v)+.15*Math.abs(m)+1);if(sk2>1.3)K.push([sk2,pusat[0]+(dx)/sk,pusat[1]+(dy)/sk,b,ti,ax,m<0?0:1,ct,d])}}}}
  K.sort((a,b)=>b[0]-a[0]);const beda=[];for(const k of K){if(beda.every(q=>Math.hypot(q[1]-k[1],q[2]-k[2])>k[8]*.07||q[6]!=k[6]||Math.abs(q[7]-k[7])>.1||Math.abs(q[8]-k[8])>1))beda.push(k);if(beda.length>=8)break}
  let b=null,bs=-1,bp=null;for(const[,x,y,rz,ti,ax,tanda,ct,d]of beda){const ac=POLA[tanda],Z=2*f/d,X=(x-cx)/f*Z,Y=(y-cy)/f*Z;let p={R:putar(ID,[0,0,rz]),t:[X,Y,Z]};if(ti){const g=Math.acos(ct);p.R=putar(p.R,[-Math.sin(ax)*g,Math.cos(ax)*g,0])}
    p=this.pas(p,32,10,ac);if(!p||this.cocok(p,32,ac)<.3)continue;p=this.pas(p,64,10,ac);if(!p)continue;const q=this.cocok(p,64,ac);if(q>bs){bs=q;b=p;bp=ac}if(bs>.7)break}
  this.calon=bs;if(bs<.55)return false;this.pola=bp;b=this.pilihMiring(b,bp)[0];
  if(this.rupa){/* jam yang sama ketemu lagi: samakan arah putarnya dengan yang sudah dipelajari */let m=-1,mr=b;for(let k=0;k<LUB;k++){const q={R:putarLubang(b.R,k),t:b.t},s=-this.biaya(q,64,this.rupa);if(k==0||s>m){m=s;mr=q}}b=mr}
  this.pose=b;this.skor=this.cocok(b,64,bp);this.lalu=null;this.hilang=0;this.ragu=this.ke=0;return true}
 /* Benda datar yang kecil selalu punya dua jawaban miring yang hampir sama di gambar (miring ke sana atau ke sini).
    balik() = jawaban satunya, biaya() = seberapa meleset gambarnya. Kalau seri, dipilih yang dilihat dari sisi pemakainya. */
 balik(p){const l=Math.hypot(...p.t),r=p.t.map(x=>x/l),q=Math.acos(Math.min(1,r[2])),h=Math.hypot(r[0],r[1])||1,Q=putar(ID,[r[1]/h*q,-r[0]/h*q,0]),a=kali(Q,p.R),b=[a[0],a[1],-a[2],a[3],a[4],-a[5],-a[6],-a[7],a[8]];return{R:kali([Q[0],Q[3],Q[6],Q[1],Q[4],Q[7],Q[2],Q[5],Q[8]],b),t:p.t.slice()}}
 biaya(p,n,ac){if(this.lihat(p,n,ac)>.35)return 9;const T=ac.T[n],g=T.W,t=ac.t[n];let s=0;for(const i of T.idx){const e=(t[i]-g[i])**2;s+=e<1.5?e:1.5}return s/T.idx.length}
 pilihMiring(p,ac){const n=2*this.f/p.t[2]>100?128:64;let a=this.pas(p,n,4,ac)||p,A=this.biaya(a,n,ac);
  /* dilihat hampir lurus, penyelarasan gampang nyangkut di "datar" (turunannya nol), jadi dicoba juga dari empat arah miring */
  if(a.R[8]>.97)for(let k=0;k<4;k++){const q=k*Math.PI/4;let c=this.pas({R:putar(a.R,[Math.cos(q)*.32,Math.sin(q)*.32,0]),t:a.t},64,7,ac);c=c&&(this.pas(c,n,4,ac)||c);if(!c||Math.hypot(c.t[0]/c.t[2]-p.t[0]/p.t[2],c.t[1]/c.t[2]-p.t[1]/p.t[2])*p.t[2]>.05)continue;const C=this.biaya(c,n,ac);if(C<A*.985){a=c;A=C}}
  let b=this.pas(this.balik(a),64,8,ac);b=b&&(this.pas(b,n,4,ac)||b);if(!b)return[a,0,0];const s=(this.biaya(b,n,ac)-A)/A+(b.R[5]-a.R[5])*this.condong;return s<0?[b,-s,1]:[a,s,0]}
 ikuti(){if(!this.pose)return false;const ac=this.rupa||this.pola,coba=[this.pose];if(this.lalu){const q=this.lalu,p=this.pose;coba.unshift({R:p.R,t:p.t.map((x,i)=>x+(x-q.t[i])*.9)})}let b=null,bs=-1;
  const maju=(c,ac)=>{let p=this.pas(c,32,5,ac);if(!p)return;p=this.pas(p,64,5,ac);if(!p)return;if(2*this.f/p.t[2]>110)p=this.pas(p,128,2,ac)||p;const s=this.cocok(p,64,ac);if(s>bs){bs=s;b=p}};
  for(const c of coba){maju(c,ac);if(bs>.6)break}if(bs<.42&&this.rupa)for(const c of coba)maju(c,this.pola);
  if(bs<.4){this.hilang++;this.lalu=null;if(this.hilang>5)this.pose=null;return false}
  this.lalu=this.pose;if(++this.ke%(this.rupa?6:3)==0){const[m,y,x]=this.pilihMiring(b,ac);if(!x&&b.R[8]-m.R[8]>.012){b=m;this.lalu=null}if(x){this.ragu+=y+.02;if(this.ragu>.12){b=m;this.lalu=null;this.ragu=0}}else this.ragu=Math.max(0,this.ragu-y-.02)}
  this.pose=b;this.skor=bs;this.hilang=0;this.belajar();
  /* kalau beberapa bingkai masih nggak meyakinkan, kemungkinan nyangkut di tempat yang salah: lepas, cari lagi */
  if(!this.rupa&&(bs<.55?++this.lemah:0)>6){this.pose=null;this.kumpul=null;this.lemah=0;return false}return true}
 /* kumpulkan rupa jamnya dari bingkai yang bagus, lalu pakai sebagai acuan */
 belajar(){if(this.rupa||this.skor<.55||this.pose.R[8]<.6)return;const k=this.kumpul??={n:0,M:{32:new Float32Array(1024),64:new Float32Array(4096),128:new Float32Array(16384)}};for(const n of[32,64,128]){const T=TF[n];if(this.ambil(this.pose,n,T)>.02)return;for(const i of T.idx)k.M[n][i]+=T.R[i]}if(++k.n<14)return;for(const n in k.M)for(let i=0;i<k.M[n].length;i++)k.M[n][i]/=k.n;this.rupa=acuanDari(k.M,TF)}
}
W.Lacak={Pelacak,BENTUK,putar,kali,rapi,putarLubang,LUB};if(typeof module!='undefined')module.exports=W.Lacak;
})(typeof window!='undefined'?window:globalThis);
