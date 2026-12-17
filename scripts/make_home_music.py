# "Last Light": the home screen's night music. Original, built from scratch (numpy, scipy, ffmpeg).
# Run from the repo root: python3 scripts/make_home_music.py
# Everything is laid out on a circle of LOOP seconds, so tails wrap round and the loop has no join.
import numpy as np, subprocess, sys, wave, os, tempfile
from scipy.signal import butter, sosfilt
sr = 44100; BAR = 15.0; LOOP = 6*BAR; PAD = 4.0; N = int(LOOP*sr)
OUT = sys.argv[1] if len(sys.argv) > 1 else 'src/assets/sound/last-light.mp3'
r = np.random.default_rng(42); hz = lambda m: 440*2**((m-69)/12)
def wander(n, f):
    k=max(4,int(n/sr*f)+4); g=r.normal(size=k); u=np.linspace(1,k-2.001,n); i=u.astype(int); m=(1-np.cos(np.pi*(u-i)))/2
    return g[i]*(1-m)+g[i+1]*m
def put(bus, x, at, pan=0., g=1.):
    i=(int(at*sr)+np.arange(len(x)))%N; a=(pan+1)*np.pi/4
    bus[0][i]+=x*g*np.cos(a); bus[1][i]+=x*g*np.sin(a)
def table(f, bright):  # one cycle of a bowed-string-like wave, soft above `bright` Hz
    p=np.arange(4096)/4096; t=sum(np.sin(2*np.pi*h*p+h*h*.7)/h*np.exp(-(h*f/bright)**1.2) for h in range(1,40) if h*f<9000); return np.r_[t,t[0]]
def strings(bus, m, at, dur, g, bright=900., rise=4.5, fall=6., pan=0.):
    f=hz(m); tb=table(f,bright); n=int((dur+fall)*sr); t=np.arange(n)/sr
    e=np.sin(np.pi/2*np.clip(t/rise,0,1))**2*np.cos(np.pi/2*np.clip((t-dur)/fall,0,1))**2
    for v in range(6):  # six players, none of them quite together
        vib=.0022*np.sin(2*np.pi*(4.6+.5*r.random())*t+6*r.random())*np.clip((t-2)/4,0,1); ph=np.cumsum(f*(1+.0022*r.normal()+.0012*wander(n,.7)+vib))/sr+r.random()
        x=np.interp((ph%1)*4096,np.arange(4097),tb)*(1+.22*wander(n,.5)); put(bus,x*e,at+.35*r.random(),np.clip(pan+.85*(v/2.5-1),-1,1),g/6)
def keys(bus, m, at, v, pan=0.):  # a muffled piano, close and soft
    f=hz(m); n=int(7*sr); t=np.arange(n)/sr; x=np.zeros(n)
    for h in range(1,9):
        fh=f*h*np.sqrt(1+.0004*h*h)
        if fh>7000: break
        for d in(-.0006,.0007): x+=.5*np.sin(2*np.pi*fh*(1+d)*t+6*r.random())*np.exp(-t*(.42+.5*h*(f/400)**.4))*np.exp(-(h-1)*(1.0-.25*v))
    x*=1-np.exp(-t/.006); k=int(.05*sr); x[:k]+=.05*sosfilt(butter(2,700,fs=sr,output='sos'),r.normal(size=k))*np.hanning(k); put(bus,x*np.clip((7-t)/1.5,0,1),at,pan,v)
def star(bus, m, at, v, pan):     # a glassy point of light, far off
    f=hz(m); n=int(5*sr); t=np.arange(n)/sr; x=(np.sin(2*np.pi*f*t)+.35*np.sin(2*np.pi*2.003*f*t)+.12*np.sin(2*np.pi*3.01*f*t))*np.exp(-t/1.3)*(1-np.exp(-t/.03)); put(bus,x,at,pan,v)
new=lambda: [np.zeros(N),np.zeros(N)]
low,mid,high,pno,gls=(new() for _ in range(5))
# D, F#m/C#, Bm, G, Gm/D (the dark one), back to an open D.
CH=[(38,[50,57,62,64,69]),(37,[49,57,61,64,69]),(35,[47,54,59,62,66]),(43,[50,55,59,66,69]),(38,[50,55,58,62,67]),(38,[50,57,62,64,66])]
for b,(bass,notes) in enumerate(CH):
    at=b*BAR; strings(low,bass,at,BAR-1,.95,330.,3.5,6); strings(low,bass-12 if bass>40 else bass,at,BAR-1,.5,200.,3.5,6)
    for i,m in enumerate(notes): strings(mid,m,at+.4*i,BAR-1.5-.4*i,.42-.04*i,620.+120*i,4.5,6.5,(i-2)*.28)
# A slow high line over the middle of the piece, then it lets go.
for at,m,d in((17,81,6),(24,80,5),(31,78,9),(42,74,3.5),(46.5,78,5),(53,81,6),(61,79,8),(71,77,0) if False else (70.5,74,5),(77,76,8)): strings(high,m,at,d,.24,1500.,2.8,5,.15)
# Piano: few notes, long gaps.
for at,m,v in((3.2,69,.5),(6.4,74,.6),(7.5,76,.5),(12.2,66,.42),(19,73,.55),(22.4,69,.45),(27.5,64,.4),(33.2,66,.55),(34.3,71,.5),(38,74,.6),(43.6,69,.4),(48.4,71,.55),(49.5,74,.5),(53.6,79,.6),(58,78,.45),(63.4,70,.5),(66.8,74,.55),(68,67,.42),(74.6,66,.5),(78.2,69,.55),(79.4,76,.5),(84.6,74,.4)): keys(pno,m,at,v,-.15+.3*r.random())
for _ in range(26):
    at=r.uniform(0,LOOP); b=int(at//BAR); star(gls,r.choice(CH[b][1][2:])+24,at,r.uniform(.25,.8),r.uniform(-.9,.9))
# A large soft hall: the wet sound is convolved on the same circle.
ln=int(9*sr); t=np.arange(ln)/sr; F=np.fft.rfftfreq(N,1/sr); ir=[]
for _ in range(2):
    h=np.zeros(N)
    for lo,hi,d in((40,400,2.6),(400,1600,2.1),(1600,5000,1.2),(5000,10000,.5)): h[:ln]+=sosfilt(butter(2,[lo,hi],'band',fs=sr,output='sos'),r.normal(size=ln))*np.exp(-t/d)*(1-np.exp(-t/.03))
    ir.append(np.fft.rfft(h/np.sqrt((h**2).sum())))
out=np.zeros((2,N)); nm=lambda bus: np.sqrt(np.mean(np.array(bus)**2))
for bus,g,wet in((low,.62,.35),(mid,.72,.75),(high,.28,1.1),(pno,.42,.95),(gls,.085,1.5)):
    k=g/nm(bus)
    for c in range(2): out[c]+=k*(bus[c]+wet*np.fft.irfft(np.fft.rfft(bus[c])*ir[c],N))
X=np.fft.rfft(out,axis=1)*(1/(1+(30/np.maximum(F,1))**4))*(1/(1+(F/9500)**4)); out=np.fft.irfft(X,N); out/=np.abs(out).max(); out=np.tanh(1.25*out)/np.tanh(1.25)*.82
x=np.c_[out,out[:,:int(PAD*sr)]].T  # a few seconds past the loop point, so the player can jump inside the file
tmp=tempfile.mktemp('.wav')
with wave.open(tmp,'wb') as w: w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes((x*32767).astype('<i2').tobytes())
subprocess.run(['ffmpeg','-v','error','-y','-i',tmp,'-b:a','112k',OUT],check=True)
print('peak',abs(x).max(),'rms dB per 5s',np.round(20*np.log10([x[i:i+5*sr].std() for i in range(0,N,5*sr)]),1),os.path.getsize(OUT)//1024,'KB')
P=abs(np.fft.rfft(out.mean(0)))**2
for a,b in((30,120),(120,400),(400,1000),(1000,3000),(3000,9000)): print(a,b,round(10*np.log10(P[(F>=a)&(F<b)].sum()/P.sum()),1))
if len(sys.argv)>2: os.replace(tmp,sys.argv[2])
else: os.remove(tmp)
