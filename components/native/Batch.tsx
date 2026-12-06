'use client';
import {useState,useRef,useEffect} from 'react';
import {zipSync} from 'fflate';
import {formatMessage,type UiStrings} from '../../lib/ui-strings';

type Row={file:File; result?:{blob:Blob;url:string;name:string}; note?:string};
const archiveName='extracted-audio.zip';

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
  const [rows,R]=useState<Row[]>([]),[format,F]=useState('mp3'),[state,S]=useState('empty'),[msg,M]=useState(''),[progress,P]=useState(0),[archive,A]=useState('');
  const input=useRef<HTMLInputElement>(null),cancel=useRef(false),abort=useRef<()=>void>(()=>{}),urls=useRef<string[]>([]),archiveRef=useRef(''),busy=useRef(false);
  useEffect(()=>()=>{
    cancel.current=true;
    abort.current();
    urls.current.forEach(URL.revokeObjectURL);
    if(archiveRef.current) URL.revokeObjectURL(archiveRef.current);
  },[]);

  function changeArchive(url:string){
    if(archiveRef.current) URL.revokeObjectURL(archiveRef.current);
    archiveRef.current=url;
    A(url);
  }
  function change(format:string){if(busy.current)return;F(format);choose(rows.map(r=>r.file))}
  function choose(files:File[]){
    if(busy.current)return;
    urls.current.forEach(URL.revokeObjectURL);
    urls.current=[];
    changeArchive('');
    R(files.map(file=>({file})));
    M('');
    P(0);
    S(files.length?'ready':'empty');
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
    if(!rows.length){input.current?.click();return}
    if(rows.length<2||rows.length>20){M(t.batchCount);return}
    const names=outputNames(rows,format);
    const results=rows.map(r=>r.result);
    const pending=rows.flatMap((r,i)=>r.result?[]:[i]);
    busy.current=true;
    cancel.current=false;
    S('working');
    P(0);
    const summary=(text:string)=>formatMessage(text,{completed:results.filter(Boolean).length,total:rows.length});
    const stopped=()=>{M(summary(t.batchStopped));S('ready')};
    try{
      for(let j=0;j<pending.length&&!cancel.current;j++){
        const i=pending[j],file=rows[i].file;
        M(t.reading+' '+file.name);
        try{
          const blob=await convert(file,value=>P(Math.round((j+value/100)*100/pending.length)));
          if(cancel.current) break;
          const result={blob,url:URL.createObjectURL(blob),name:names[i]};
          urls.current.push(result.url);
          results[i]=result;
          R(old=>old.map((x,k)=>k===i?{...x,result,note:''}:x));
        }catch(e){
          const reason=(e as Error).message;
          R(old=>old.map((x,k)=>k===i?{...x,note:reason==='aac'?t.aac:reason==='silent'?t.noTrack:reason==='cancel'?t.stopped:t.batchUnreadable}:x));
        }finally{abort.current=()=>{}}
        P(Math.round((j+1)*100/pending.length));
      }
      if(cancel.current){stopped();return}
      const successful=results.filter(result=>result!==undefined);
      if(!successful.length){M(t.batchNone);S('error');return}
      M(t.batchPacking);
      P(100);
      const entries:Record<string,Uint8Array>=Object.create(null);
      for(const {name,blob} of successful){
        entries[name]=new Uint8Array(await blob.arrayBuffer());
        if(cancel.current){stopped();return}
      }
      // Store already-encoded files without a costly second compression pass.
      const zip=zipSync(entries,{level:0});
      const url=URL.createObjectURL(new Blob([zip],{type:'application/zip'}));
      changeArchive(url);
      S('success');
      M(summary(successful.length===rows.length?t.batchFinished:t.batchPartial));
      // One download avoids browser limits on multiple automatic saves. Keep the
      // URL live for the visible link, which works with a fresh user gesture.
      const download=document.createElement('a');
      download.href=url;
      download.download=archiveName;
      document.body.append(download);
      try{download.click()}finally{download.remove()}
    }catch{
      if(cancel.current){stopped();return}
      M(summary(t.batchPackFailed));
      S('error');
    }finally{busy.current=false}
  }

  const allPacked=state==='success'&&rows.every(r=>r.result);
  return <div className="batch-panel"><h3>{t.batchTitle}</h3><section data-tool-id="batch" data-capability="batch" data-operation="batch" data-state={state}>
    <p>{t.batchPrice}</p>
    <label className="pick fileLabel">{t.chooseMany}<input className="fileHit" accept="video/*,.mkv,.avi,.mov" ref={input} type="file" multiple data-tool-input="videos" disabled={state==='working'} onClick={e=>{e.currentTarget.value=''}} onChange={e=>choose(Array.from(e.currentTarget.files||[]))}/></label>
    <label>{t.format}<select data-tool-input="format" disabled={state==='working'} value={format} onChange={e=>change(e.target.value)}>{['mp3','wav','m4a'].map(f=><option value={f} key={f}>{f.toUpperCase()}</option>)}</select></label>
    <p> {allPacked
      ? <a className="primary" data-tool-primary data-jtbd-action data-batch-download download={archiveName} href={archive}>{t.batchDownload}</a>
      : <button className="primary" data-tool-primary data-jtbd-action aria-disabled={!rows.length} onClick={start}>{state==='working'?t.cancel:rows.length?t.batchTitle:t.chooseMany}</button>}
    </p>
    <p role="status">{msg}</p>
    {state==='working'&&<progress max="100" value={progress} aria-label={t.batchProgress}/>}
    {archive&&!allPacked&&<p><a data-batch-download download={archiveName} href={archive}>{t.batchDownload}</a></p>}
    <ul data-tool-result>{rows.map((r,i)=><li key={i}>{r.file.name} {r.note}{r.result&&<><audio controls src={r.result.url}/><a download={r.result.name} href={r.result.url}>{r.result.name}</a></>}</li>)}</ul>
  </section></div>
}
