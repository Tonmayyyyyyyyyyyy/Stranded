# Builds the four desert sounds of Chapter 1 from scratch (numpy, scipy, ffmpeg).
# Run from the repo root: python3 scripts/make_desert_sounds.py
import numpy as np, os, subprocess, sys, wave, tempfile
from scipy.signal import butter, sosfilt, fftconvolve
sr = 44100; OUT = sys.argv[1] if len(sys.argv) > 1 else 'src/assets/sound'; os.makedirs(OUT, exist_ok=True)
def T(s): return np.arange(int(s*sr))/sr
def nz(n): return r.normal(size=n)
def bp(x,a,b,o=2): return sosfilt(butter(o,[a,b],'band',fs=sr,output='sos'),x)
def lp(x,a,o=2): return sosfilt(butter(o,a,fs=sr,output='sos'),x)
def hp(x,a,o=2): return sosfilt(butter(o,a,'high',fs=sr,output='sos'),x)
def slow(n,f):           # smooth random curve, about unit size
    k=max(4,int(n/sr*f*2)+4); g=r.normal(size=k)
    u=np.linspace(1,k-2.001,n); i=u.astype(int); m=(1-np.cos(np.pi*(u-i)))/2
    return g[i]*(1-m)+g[i+1]*m
def fade(x,a,b):
    e=np.ones(len(x)); na,nb=int(a*sr),int(b*sr)
    e[:na]=np.sin(np.linspace(0,np.pi/2,na))**2; e[-nb:]=np.cos(np.linspace(0,np.pi/2,nb))**2
    return x*(e if x.ndim==1 else e[:,None])
def env(t,pts): return np.interp(t,*zip(*pts))
def modal(fs,ds,amps,dur):
    t=T(dur); return sum(a*np.exp(-t/d)*np.sin(2*np.pi*f*t) for f,d,a in zip(fs,ds,amps))
def add(x,y,at,g=1):
    i=int(at*sr); m=min(len(y),len(x)-i)
    if m>0: x[i:i+m]+=g*y[:m]
def room(x,sec,f,mix): # small diffuse tail
    ir=lp(nz(int(sec*3*sr)),f)*np.exp(-T(sec*3)[:int(sec*3*sr)]/(sec/2)); ir/=np.sqrt((ir**2).sum())
    return x+mix*fftconvolve(x,ir)[:len(x)]
def sweep(n,c,w=.45): # noise whose band follows curve c (Hz)
    out=np.zeros(n)
    for f in np.geomspace(120,4000,16):
        out+=np.exp(-.5*(np.log2(c/f)/w)**2)*bp(nz(n),f*.84,f*1.19,1)/np.sqrt(f)*15
    return out
def save(name,x,pk=.8):
    x=x-x.mean(0); x=x/abs(x).max()*pk; st=x if x.ndim==2 else x[:,None]; tmp=tempfile.mktemp('.wav')
    with wave.open(tmp,'wb') as w:
        w.setnchannels(st.shape[1]);w.setsampwidth(2);w.setframerate(sr);w.writeframes((st*32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg','-v','error','-y','-i',tmp,'-q:a','5',f'{OUT}/{name}.mp3'],check=True); os.remove(tmp)
    print(name, round(len(x)/sr,1), 's', os.path.getsize(f'{OUT}/{name}.mp3')//1024, 'KB', 'rms', round(20*np.log10(st.std()),1), 'finite', np.isfinite(st).all())
for v in range(3):
    r=np.random.default_rng(100+v)
    # dune boom: a coherent hum, with harmonics so phone speakers still carry it
    D=[11,9,13][v]; t=T(D); n=len(t); f0=[84,96,73][v]
    if v<2:
        e=env(t,[(0,0),(D*.3,.75),(D*.45,1),(D*.65,.8),(D,0)])**1.6; ch=[]; hum=np.zeros((2,n))
        for k in range(7):
            ph=2*np.pi*np.cumsum(f0*(1+.012*r.normal()+.008*slow(n,.6)+.03*(e-.5)))/sr+r.random()*6
            s=sum(a*np.sin(h*ph+r.random()*6) for h,a in((1,1),(2,.6),(3,.42),(4,.28),(5,.16),(6,.08)))
            p=r.random(); hum+=np.array([np.sqrt(p),np.sqrt(1-p)])[:,None]*s*(1+.35*slow(n,1.5))
        for c in range(2): ch.append(np.tanh(hum[c]/4)*e+.10*hp(lp(nz(n),6500),1200)*e**.6*(1+.3*slow(n,4))+.25*bp(nz(n),40,160)*e)
        save(f'dune-boom-{v+1}',fade(np.stack(ch,1),.3,1.5))
    # one gust passing from left to right
    D=[4.5,5.5,3.8][v]; t=T(D); n=len(t); pk=D*[.42,.5,.35][v]
    e=np.where(t<pk,np.sin(np.pi/2*t/pk)**2.2,np.cos(np.pi/2*(t-pk)/(D-pk))**2); cf=180*2**(2.3*e+.2*slow(n,2)); pan=np.clip(t/D,0,1); ch=[]
    for c in range(2):
        w=sweep(n,cf); w/=w.std(); gr=(r.random(n)<1800*e**3/sr)*r.lognormal(0,.7,n); gr=bp(gr*r.choice([-1,1],n),3000,9000); gr/=gr.std(); hs=hp(lp(nz(n),9000),3000)
        ch.append((w*e+.22*hs*e**2.5+.10*np.clip(gr,-5,5)*e)*np.sqrt(.25+.75*(pan if c else 1-pan)))
    save(f'gust-{v+1}',fade(np.stack(ch,1),.1,.3))
    # cooling hull: ticks that slow down, and one stick-slip groan
    D=[7,8,6][v]; t=T(D); n=len(t); x=np.zeros(n); base=r.uniform(900,1500); at=.2; gap=.12
    while at<D-.6:
        m=base*np.array([1,1.73,2.41,3.62,4.9])*r.uniform(.93,1.07,5)
        add(x,modal(m,r.uniform(.012,.06,5),r.uniform(.2,1,5)/np.arange(1,6)**.5,.4),at,r.lognormal(-1,.5)); at+=r.exponential(gap)+.05; gap*=1.17
    gs=[2.2,3.4,1.2][v]; gl=[2.6,3.0,2.2][v]; tt=T(gl); k=len(tt)
    ff=env(tt,[(0,62),(gl*.4,r.uniform(95,120)),(gl,r.uniform(50,70))])*(1+.04*slow(k,7)); ph=np.cumsum(ff)/sr; saw=(ph%1)-.5+.25*nz(k)*(ph%1)
    body=sum(a*bp(saw,f*.97,f*1.03,1) for f,a in((187,1),(311,1),(498,.8),(842,.6),(1370,.4),(2100,.2)))
    body*=np.sin(np.pi*tt/gl)**1.5*(1+.35*slow(k,5)); add(x,body/abs(body).max(),gs,.55)
    save(f'hull-{v+1}',fade(room(x,.7,2500,.35),.01,.6),.7)
    # a loose panel rattling
    D=[3.2,4,2.6][v]; t=T(D); n=len(t); x=np.zeros(n); base=r.uniform(240,380); fs=base*np.array([1,1.47,2.09,2.83,3.9,5.3,7.7]); at=.1; rate=r.uniform(9,13)
    while at<D-.5:
        g=np.sin(np.pi*at/(D-.3))**1.2*r.uniform(.35,1); hit=modal(fs*r.uniform(.99,1.01,7),r.uniform(.02,.09,7),r.uniform(.2,1,7)/np.arange(1,8)**.6,.5)
        hit[:400]+=.5*nz(400)*np.exp(-np.arange(400)/60); add(x,hit,at,g)
        if r.random()<.45: add(x,hit,at+r.uniform(.018,.035),g*.5)
        at+=max(.03,r.normal(1/rate,.03))+(r.random()<.12)*r.uniform(.12,.35)
    save(f'rattle-{v+1}',fade(room(np.tanh(1.5*x/abs(x).max()),.35,3500,.25),.02,.3),.75)
