import { useEffect, useRef, useState } from 'react';
import { Activity, Minus, Play, Plus, RotateCcw, Volume2, Mic, Square, Timer, Gauge } from 'lucide-react';

function detectPitch(samples, sampleRate) {
 const effectiveRate=sampleRate/2;
 const signal=new Float32Array(Math.floor(samples.length/2));
 let energy=0;
 for(let i=0;i<signal.length;i++){
  signal[i]=(samples[i*2]+samples[i*2+1])/2;
  energy+=signal[i]*signal[i];
 }
 if(Math.sqrt(energy/signal.length)<.01)return null;
 const minLag=Math.max(2,Math.floor(effectiveRate/1500));
 const maxLag=Math.min(Math.floor(effectiveRate/35),Math.floor(signal.length/2));
 const compareLength=signal.length-maxLag;
 const normalized=new Float64Array(maxLag+1);
 let cumulative=0;
 for(let lag=1;lag<=maxLag;lag++){
  let sum=0;
  for(let i=0;i<compareLength;i++){
   const delta=signal[i]-signal[i+lag];
   sum+=delta*delta;
  }
  cumulative+=sum;
  normalized[lag]=cumulative?sum*lag/cumulative:1;
 }
 let bestLag=0;
 for(let lag=minLag;lag<=maxLag;lag++){
  if(normalized[lag]<.15){
   bestLag=lag;
   while(bestLag<maxLag&&normalized[bestLag+1]<normalized[bestLag])bestLag++;
   break;
  }
 }
 if(!bestLag){
  let bestValue=Infinity;
  for(let lag=minLag;lag<=maxLag;lag++){
   if(normalized[lag]<bestValue){bestValue=normalized[lag];bestLag=lag}
  }
  if(bestValue>.25)return null;
 }
 const left=normalized[Math.max(1,bestLag-1)];
 const center=normalized[bestLag];
 const right=normalized[Math.min(maxLag,bestLag+1)];
 const denominator=left-2*center+right;
 const adjustment=denominator?0.5*(left-right)/denominator:0;
 const period=bestLag+Math.max(-1,Math.min(1,adjustment));
 return effectiveRate/period;
}

export default function ToolsPage() {
 const [bpm,setBpm]=useState(120);const [running,setRunning]=useState(false);const [beat,setBeat]=useState(0);const [meter,setMeter]=useState(4);const [tuner,setTuner]=useState({note:'--',frequency:0,cents:0});const [listening,setListening]=useState(false);const [reference,setReference]=useState(120);const audioRef=useRef(null);const timerRef=useRef(null);const streamRef=useRef(null);const analyserRef=useRef(null);const tunerContextRef=useRef(null);const rafRef=useRef(null);
 function sound(accent=false){try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;if(!audioRef.current)audioRef.current=new C();const ctx=audioRef.current;if(ctx.state==='suspended')ctx.resume();const osc=ctx.createOscillator();const gain=ctx.createGain();osc.type='sine';osc.frequency.value=accent?1250:850;gain.gain.setValueAtTime(.0001,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(accent ? 0.15 : 0.08,ctx.currentTime+.006);gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.055);osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.06)}catch(e){console.error(e)}}
 useEffect(()=>{if(!running)return;const tick=()=>setBeat(v=>{const n=(v+1)%meter;sound(n===0);return n});sound(true);timerRef.current=window.setInterval(tick,60000/bpm);return()=>window.clearInterval(timerRef.current)},[running,bpm,meter]);
 useEffect(()=>()=>{stopTuner();window.clearInterval(timerRef.current);audioRef.current?.close?.()},[]);
 function toggle(){if(!running)setBeat(0);setRunning(v=>!v)}
 function stopTuner(){
  if(rafRef.current!==null)cancelAnimationFrame(rafRef.current);
  streamRef.current?.getTracks().forEach(track=>track.stop());
  streamRef.current=null;
  analyserRef.current=null;
  if(tunerContextRef.current&&tunerContextRef.current.state!=='closed')tunerContextRef.current.close();
  tunerContextRef.current=null;
  setListening(false);
  setTuner({note:'--',frequency:0,cents:0});
 }
 async function startTuner(){
  try{
   const C=window.AudioContext||window.webkitAudioContext;
   if(!C)throw new Error('Audio no disponible');
   const ctx=new C();
   tunerContextRef.current=ctx;
   if(ctx.state==='suspended')await ctx.resume();
   const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
   streamRef.current=stream;
   const analyser=ctx.createAnalyser();
   analyser.fftSize=4096;
   ctx.createMediaStreamSource(stream).connect(analyser);
   analyserRef.current=analyser;
   setListening(true);
   const data=new Float32Array(analyser.fftSize);
   let lastDetection=0;
   const detect=()=>{
    analyser.getFloatTimeDomainData(data);
    const now=performance.now();
    if(now-lastDetection>=80){
     lastDetection=now;
     const frequency=detectPitch(data,ctx.sampleRate);
     if(frequency&&frequency>35&&frequency<1500){
      const midi=Math.round(69+12*Math.log2(frequency/440));
      const names=['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'];
      const target=440*Math.pow(2,(midi-69)/12);
      setTuner({note:`${names[(midi%12+12)%12]} ${Math.floor(midi/12)-1}`,frequency,cents:Math.round(1200*Math.log2(frequency/target))});
     }else{
      setTuner(current=>current.frequency?{note:'--',frequency:0,cents:0}:current);
     }
    }
    rafRef.current=requestAnimationFrame(detect);
   };
   detect();
  }catch(error){
   streamRef.current?.getTracks().forEach(track=>track.stop());
   streamRef.current=null;
   if(tunerContextRef.current&&tunerContextRef.current.state!=='closed')tunerContextRef.current.close();
   tunerContextRef.current=null;
   setListening(false);
   setTuner({note:'Sin permiso',frequency:0,cents:0});
  }
 }
 const referenceRows=[['Negra',1],['Blanca',2],['Redonda',4],['Corchea',.5],['Semicorchea',.25],['Fusa',.125]];
 return <div className="page-content tools-page"><div className="page-title-row"><div><span className="eyebrow">KIT DE PRÁCTICA</span><h1>Herramientas musicales</h1><p>Utilidades para estudiar, afinar y preparar los ensayos.</p></div><span className="tool-status">Kit de práctica</span></div><section className="tools-grid"><div className="panel metronome-card"><div className="metronome-heading"><div><span className="eyebrow">TEMPO</span><h2>Metrónomo</h2></div><Volume2 size={19}/></div><div className="tempo-display"><strong>{bpm}</strong><span>BPM</span></div><div className="tempo-slider-row"><button className="round-control" onClick={()=>setBpm(v=>Math.max(30,v-1))}><Minus size={17}/></button><input type="range" min="30" max="240" value={bpm} onChange={e=>setBpm(Number(e.target.value))}/><button className="round-control" onClick={()=>setBpm(v=>Math.min(240,v+1))}><Plus size={17}/></button></div><div className="tempo-presets">{[60,80,100,120,140,160].map(v=><button className={bpm===v?'selected':''} key={v} onClick={()=>setBpm(v)}>{v}</button>)}</div><div className="beat-row">{Array.from({length:meter},(_,i)=><span key={i} className={`beat-dot ${beat===i&&running?'beat-active':''} ${i===0?'beat-accent':''}`}/>)}</div><div className="meter-row"><span>COMPÁS</span><select value={meter} onChange={e=>{setMeter(Number(e.target.value));setBeat(0)}}>{[2,3,4,5,6,7].map(v=><option value={v} key={v}>{v}/4</option>)}</select></div><button className={`metronome-play ${running?'is-running':''}`} onClick={toggle}>{running?<><Square size={15}/> Detener</>:<><Play size={17} fill="currentColor"/> Iniciar metrónomo</>}</button><button className="reset-tempo" onClick={()=>{setRunning(false);setBpm(120);setMeter(4);setBeat(0)}}><RotateCcw size={13}/> Restablecer</button></div>
 <div className="panel tuner-card"><div className="metronome-heading"><div><span className="eyebrow">AFINACIÓN</span><h2> Afinador cromático</h2></div><Gauge size={20}/></div><div className="tuner-readout"><strong>{tuner.note}</strong><span>{tuner.frequency?tuner.frequency.toFixed(1)+' Hz':'Toca una nota cerca del micrófono'}</span><div className="tuner-meter"><i style={{left:`calc(50% + ${Math.max(-48,Math.min(48,tuner.cents))}%)`}}/></div><small>{tuner.frequency?(tuner.cents===0?'Afinado':tuner.cents<0?'Bajo':'Alto'):'-50 cents　　0　　+50 cents'}</small></div><button className="metronome-play" onClick={listening?stopTuner:startTuner}>{listening?<><Square size={15}/> Detener afinador</>:<><Mic size={16}/> Activar micrófono</>}</button><p className="mode-note">Requiere permiso de micrófono y conexión segura (HTTPS o localhost).</p></div>
 <div className="panel reference-card"><div className="metronome-heading"><div><span className="eyebrow">REFERENCIAS</span><h2>Tabla de figuras y tempo</h2></div><Timer size={20}/></div><label className="reference-bpm">Tempo de referencia (BPM)<input type="number" min="30" max="300" value={reference} onChange={e=>setReference(Math.max(30,Math.min(300,Number(e.target.value)||30)))}/></label><div className="reference-table">{referenceRows.map(([name,mult])=><div className="reference-row" key={name}><span>{name}</span><strong>{(60000/reference*mult).toFixed(0)} ms</strong><small>{mult===1?'1 pulso':`${mult} × negra`}</small></div>)}</div><p className="mode-note">Duraciones aproximadas en milisegundos para cada figura, tomando la negra como pulso.</p></div>
 <div className="panel tool-note-card"><div className="tool-note-art"><div className="tool-orbit orbit-a"/><div className="tool-orbit orbit-b"/><div className="tool-note-icon"><Activity size={39}/></div></div><span className="eyebrow">PARA PRACTICAR</span><h3>El tempo también se escucha.</h3><p>Empieza lento, mantén la precisión y aumenta la velocidad poco a poco. La estabilidad vale más que correr.</p><div className="practice-tip"><span>IDEA PARA EL ENSAYO</span><strong>Empieza lento y sube el tempo poco a poco.</strong></div></div></section></div>
}
