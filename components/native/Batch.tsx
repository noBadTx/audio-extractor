'use client';
import {useState,useRef,useEffect} from 'react';
import {formatMessage,type UiStrings} from '../../lib/ui-strings';

type AudioResult={url:string;name:string;blob:Blob};
type Row={file:File; result?:AudioResult; note?:string};

const samplePaths=['/examples/apollo-11-first-steps.mp4','/examples/apollo-11-restored-moonwalk.mp4'];

function outputNames(rows:Row[],format:string){
  const used=new Set<string>();
  return rows.map(({file})=>{
    let base=file.name.replace(/\.[^.]*$/,'').replace(/[\\/:*?"<>|]/g,'_').replace(/[. ]+$/,'')||'audio';
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(base)) base='_'+base;
    let name=base+'.'+format;
    for(let n=2;used.has(name.normalize('NFC').toLowerCase());n++) name=base+'-'+n+'.'+format;
    used.add(name.normalize('NFC').toLowerCase());
    return name;
  });
}

export default function Batch({t}:{t:UiStrings}){
  const [rows,R]=useState<Row[]>([]),[format,F]=useState('mp3'),[state,S]=useState('empty'),[msg,M]=useState(''),[progress,P]=useState(0);
  const [packaging,setPackaging]=useState(false),[archive,setArchive]=useState<{url:string;name:string}>();
  const [loadingSample,setLoadingSample]=useState(false);
  const sampleLoad=useRef<AbortController|null>(null);
  const sampleFiles=useRef(new WeakSet<File>());
  const archiveUrl=useRef(''),packagingRef=useRef(false);
  const input=useRef<HTMLInputElement>(null),cancel=useRef(false),abort=useRef<()=>void>(()=>{}),urls=useRef<string[]>([]),busy=useRef(false);
  useEffect(()=>()=>{
    cancel.current=true;
    sampleLoad.current?.abort();
    abort.current();
    if(archiveUrl.current) URL.revokeObjectURL(archiveUrl.current);
    urls.current.forEach(URL.revokeObjectURL);
  },[]);

  function clearArchive(){
    if(archiveUrl.current) URL.revokeObjectURL(archiveUrl.current);
    archiveUrl.current='';
    setArchive(undefined);
  }

  async function pack(results:AudioResult[]){
    packagingRef.current=true;
    setPackaging(true);
    try{
      const {BlobReader,BlobWriter,ZipWriter}=await import('@zip.js/zip.js');
      const writer=new ZipWriter(new BlobWriter('application/zip'),{level:0,useWebWorkers:false});
      for(const result of results) await writer.add(result.name,new BlobReader(result.blob));
      const blob=await writer.close();
      if(cancel.current)return;
      const url=URL.createObjectURL(blob);
      archiveUrl.current=url;
      setArchive({url,name:`extracted-audio-${format}.zip`});
    }catch{
      M(t.batchArchiveFailed);
    }finally{
      packagingRef.current=false;
      setPackaging(false);
    }
  }

  function change(format:string){if(busy.current||packagingRef.current)return;F(format);choose(rows.map(r=>r.file))}
  function choose(files:File[]){
    if(busy.current||packagingRef.current)return;
    clearArchive();
    urls.current.forEach(URL.revokeObjectURL);
    urls.current=[];
    R(files.map(file=>({file})));
    M('');
    P(0);
    S(files.length?'ready':'empty');
  }

  async function loadSample(){
    if(sampleLoad.current||busy.current||packagingRef.current)return;
    const controller=new AbortController();
    sampleLoad.current=controller;
    setLoadingSample(true);
    M(t.batchSampleLoading);
    try{
      const files=await Promise.all(samplePaths.map(async path=>{
        const response=await fetch(path,{signal:controller.signal});
        if(!response.ok||!response.headers.get('Content-Type')?.startsWith('video/mp4'))throw Error('sample');
        const blob=await response.blob();
        if(!blob.size)throw Error('sample');
        return new File([blob],path.split('/').pop()!,{type:'video/mp4'});
      }));
      if(controller.signal.aborted)return;
      files.forEach(file=>sampleFiles.current.add(file));
      if(input.current)input.current.value='';
      choose(files);
    }catch{
      if(!controller.signal.aborted)M(t.batchSampleFailed);
    }finally{
      sampleLoad.current=null;
      if(!controller.signal.aborted)setLoadingSample(false);
    }
  }

  function convert(file:File,report:(value:number)=>void){
    return new Promise<Blob>((resolve,reject)=>{
      const w=new Worker('/engine/process.js');
      const stop=(reason:string)=>{w.terminate();reject(Error(reason))};
      abort.current=()=>stop('cancel');
      w.onerror=()=>stop('engine');
      w.onmessage=({data:d})=>{
        if(d.type==='error')stop(d.reason);
        else if(d.type==='ready'){
          M(t.encoding+' '+file.name);
          w.postMessage({format,track:0});
        }else if(d.type==='progress')report(d.value);
        else if(d.type==='done'){
          if(!d.bytes?.byteLength){stop('empty');return}
          w.terminate();
          resolve(new Blob([d.bytes],{type:format==='wav'?'audio/wav':format==='mp3'?'audio/mpeg':'audio/mp4'}));
        }
      };
      w.postMessage({file});
    });
  }

  async function start(){
    if(busy.current){cancel.current=true;abort.current();return}
    if(packagingRef.current||sampleLoad.current)return;
    if(!rows.length){input.current?.click();return}
    if(rows.length<2||rows.length>20){M(t.batchCount);return}
    const names=outputNames(rows,format);
    const results=rows.map(r=>r.result);
    const pending=rows.flatMap((r,i)=>r.result?[]:[i]);
    if(!pending.length)return;
    clearArchive();
    busy.current=true;
    cancel.current=false;
    S('working');
    P(0);
    const summary=(text:string)=>formatMessage(text,{completed:results.filter(Boolean).length,total:rows.length});
    const stopped=()=>{M(summary(t.batchStopped));S('ready')};
    let permit:string|undefined;
    // The reservation API requires at least two slots, even when retrying one failed row.
    const count=Math.max(2,pending.length);
    const openSlots=new Set(Array.from({length:count},(_,i)=>i+1));
    const settle=async(slot:number,outcome:'success'|'released')=>{
      if(!permit)return;
      const response=await fetch('/api/batch/settle',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({permit,slot,outcome}),
      });
      if(!response.ok)throw Error('settlement');
      openSlots.delete(slot);
    };
    try{
      // The public example can only run with File objects loaded from the fixed site assets.
      // The visitor picker always creates different objects, even with matching names.
      if(!rows.every(({file})=>sampleFiles.current.has(file))){
        M(t.checkBatch);
        const reservation=await fetch('/api/batch/reserve',{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({key:crypto.randomUUID(),count}),
        });
        if(!reservation.ok){
          const {error}=await reservation.json();
          M(reservation.status===401||error==='not_entitled'?t.creatorNeeded:error==='insufficient_allowance'?t.batchAllowance:t.batchRetry);
          S('error');
          return;
        }
        ({permit}=await reservation.json());
        if(!permit)throw Error('reservation');
        if(count>pending.length)await settle(count,'released');
      }
      for(let j=0;j<pending.length&&!cancel.current;j++){
        const i=pending[j],file=rows[i].file;
        M(t.reading+' '+file.name);
        let blob:Blob|undefined;
        try{
          blob=await convert(file,value=>P(Math.round((j+value/100)*100/pending.length)));
        }catch(e){
          const reason=(e as Error).message;
          R(old=>old.map((x,k)=>k===i?{...x,note:reason==='aac'?t.aac:reason==='silent'?t.noTrack:reason==='cancel'?t.stopped:t.batchUnreadable}:x));
        }finally{abort.current=()=>{}}
        if(cancel.current)break;
        await settle(j+1,blob?'success':'released');
        if(blob){
          const result={url:URL.createObjectURL(blob),name:names[i],blob};
          urls.current.push(result.url);
          results[i]=result;
          R(old=>old.map((x,k)=>k===i?{...x,result,note:''}:x));
        }
        P(Math.round((j+1)*100/pending.length));
      }
      if(cancel.current){stopped();return}
      const successful=results.filter(result=>result!==undefined);
      if(!successful.length){M(t.batchNone);S('error');return}
      P(100);
      M(summary(successful.length===rows.length?t.batchFinished:t.batchPartial));
      if(successful.length>1) await pack(successful);
      S('success');
    }catch{
      M(t.batchRetry);
      S('ready');
    }finally{
      await Promise.allSettled([...openSlots].map(slot=>settle(slot,'released')));
      busy.current=false;
    }
  }

  const complete=state==='success'&&rows.every(r=>r.result);
  const successful=rows.flatMap(r=>r.result?[r.result]:[]);
  const locked=state==='working'||packaging||loadingSample;
  const retryArchive=()=>{if(!packagingRef.current)void pack(successful)};
  const archiveAction=archive?<a className={complete?'primary':'quiet'} data-batch-archive href={archive.url} download={archive.name}>{t.batchDownloadZip}</a>:null;
  return <div className="batch-panel"><h3>{t.batchTitle}</h3><section data-tool-id="batch" data-capability="batch" data-operation="batch" data-state={state}>
    <p>{t.batchPrice}</p>
    <label className="pick fileLabel">{t.chooseMany}<input className="fileHit" accept="video/*,.mkv,.avi,.mov" ref={input} type="file" multiple data-tool-input="videos" disabled={locked} onClick={e=>{e.currentTarget.value=''}} onChange={e=>choose(Array.from(e.currentTarget.files||[]))}/></label>
    <label className="format-field">{t.format}<span className="select-shell"><select data-tool-input="format" disabled={locked} value={format} onChange={e=>change(e.target.value)}>{['mp3','wav','m4a'].map(f=><option value={f} key={f}>{f.toUpperCase()}</option>)}</select></span></label>
    <button type="button" className="quiet" aria-describedby="batch-example-credit" data-shipsite-example data-batch-sample disabled={locked} onClick={()=>void loadSample()}>{t.batchSample}</button>
    <p id="batch-example-credit" data-shipsite-example-credit>{t.batchSampleCredit} <a href="https://commons.wikimedia.org/wiki/File:Apollo_11_Landing_-_first_steps_on_the_moon.ogv">First steps</a> and <a href="https://commons.wikimedia.org/wiki/File:Partially_Restored_Apollo_11_Video.ogv">Restored moonwalk</a>.</p>
    <p className="batch-actions">{complete&&archive?archiveAction:<button className="primary" data-tool-primary data-jtbd-action aria-disabled={!rows.length} disabled={packaging||loadingSample} onClick={complete?retryArchive:start}>{packaging?t.batchPackaging:state==='working'?t.cancel:complete?t.batchPrepareZip:rows.length?t.batchTitle:t.chooseMany}</button>}
    {!complete&&!locked&&successful.length>1&&(archiveAction||<button type="button" className="quiet" onClick={retryArchive}>{t.batchPrepareZip}</button>)}</p>
    <p role="status">{packaging?t.batchPackaging:msg}</p>
    {state==='working'&&!packaging&&<progress max="100" value={progress} aria-label={t.batchProgress}/>}
    <ul data-tool-result>{rows.map((r,i)=><li key={i}>{r.file.name} {r.note}{r.result&&<><audio controls src={r.result.url}/><a download={r.result.name} href={r.result.url}>{r.result.name}</a></>}</li>)}</ul>
  </section></div>
}
