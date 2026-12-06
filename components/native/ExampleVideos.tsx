'use client';

import {useEffect,useRef,useState} from 'react';
import type {UiStrings} from '../../lib/ui-strings';

export default function ExampleVideos({t,pair,disabled,onLoad}:{t:UiStrings;pair:boolean;disabled:boolean;onLoad:(files:File[])=>void}){
  const request=useRef<AbortController|null>(null);
  const [status,setStatus]=useState<'idle'|'loading'|'error'>('idle');
  useEffect(()=>()=>request.current?.abort(),[]);
  useEffect(()=>{if(disabled)request.current?.abort()},[disabled]);

  async function load(){
    if(request.current||disabled)return;
    const controller=new AbortController();
    request.current=controller;
    setStatus('loading');
    try{
      const clips=pair?['opening','closing']:['opening'];
      const files=await Promise.all(clips.map(async clip=>{
        const name=`sintel-${clip}.mp4`;
        const response=await fetch(`/examples/${name}`,{signal:controller.signal});
        if(!response.ok)throw Error('sample_unavailable');
        return new File([await response.blob()],name,{type:'video/mp4'});
      }));
      if(!controller.signal.aborted)onLoad(files);
      setStatus('idle');
    }catch{
      setStatus(controller.signal.aborted?'idle':'error');
    }finally{
      request.current=null;
    }
  }

  return <div>
    <button type="button" className="quiet" data-shipsite-example disabled={disabled||status==='loading'} onClick={load}>{pair?t.examplePair:t.exampleSingle}</button>{' '}
    <small data-shipsite-example-credit><a href="https://commons.wikimedia.org/wiki/File:Sintel_trailer-1080p.ogv">{t.exampleTitle}</a> · {t.exampleCreator} · <a href="https://creativecommons.org/licenses/by/3.0/">{t.exampleLicense}</a> · {t.exampleChanges}</small>
    {status!=='idle'&&<small role="status"> {status==='loading'?t.exampleLoading:t.exampleError}</small>}
  </div>;
}
