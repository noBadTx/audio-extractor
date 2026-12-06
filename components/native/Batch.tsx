'use client';

import { useEffect, useRef, useState } from 'react';
import type { UiStrings } from '../../lib/ui-strings';

type Format = 'mp3' | 'wav' | 'm4a';
type Result = { blob: Blob; name: string; url: string };
type Row = { file: File; result?: Result; note?: string };
const mime = { mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4' };

function outputNames(files: File[], format: Format) {
  const used = new Set<string>();
  return files.map(file => {
    const base = file.name.replace(/\.[^.]*$/, '').replace(/[\\/]/g, '_') || 'audio';
    let name = `${base}.${format}`;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base}-${n}.${format}`;
    used.add(name.toLowerCase());
    return name;
  });
}

export default function Batch({ t }: { t: UiStrings }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [format, setFormat] = useState<Format>('mp3');
  const [state, setState] = useState('empty');
  const [message, setMessage] = useState('');
  const [progress, setProgress] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const cancelled = useRef(false);
  const abort = useRef<(() => void) | null>(null);
  const urls = useRef<string[]>([]);

  useEffect(() => () => {
    cancelled.current = true;
    abort.current?.();
    urls.current.forEach(URL.revokeObjectURL);
  }, []);

  function choose(files: File[]) {
    if (busy.current) return;
    urls.current.forEach(URL.revokeObjectURL);
    urls.current = [];
    setRows(files.map(file => ({ file })));
    setMessage('');
    setState(files.length ? 'ready' : 'empty');
  }

  function save({ url, name }: Result) {
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
  }

  async function start() {
    if (busy.current) {
      cancelled.current = true;
      abort.current?.();
      return;
    }
    if (!rows.length) { input.current?.click(); return; }
    if (rows.length < 2 || rows.length > 20) { setMessage(t.batchCount); return; }

    const pending = rows.map((row, i) => ({ row, i })).filter(({ row }) => !row.result);
    if (!pending.length) {
      if (rows[0]?.result) save(rows[0].result);
      return;
    }
    let saved = false;
    const names = outputNames(rows.map(row => row.file), format);
    busy.current = true;
    cancelled.current = false;
    setState('working');
    setProgress(0);
    try {
      for (const [j, { row, i }] of pending.entries()) {
        if (cancelled.current) break;
        setMessage(`${t.reading} ${row.file.name}`);
        try {
          const blob = await new Promise<Blob>((resolve, reject) => {
            const worker = new Worker('/engine/process.js');
            const stop = (reason: string) => { worker.terminate(); reject(Error(reason)); };
            abort.current = () => stop('cancel');
            worker.onerror = () => stop('engine');
            worker.onmessageerror = () => stop('engine');
            worker.onmessage = ({ data }) => {
              if (data.type === 'error') stop(data.reason);
              else if (data.type === 'ready') {
                setMessage(`${t.encoding} ${row.file.name}`);
                worker.postMessage({ format, track: 0 });
              } else if (data.type === 'progress') {
                setProgress(Math.round(95 * (j + data.value / 100) / pending.length));
              } else if (data.type === 'done') {
                worker.terminate();
                resolve(new Blob([data.bytes], { type: mime[format] }));
              }
            };
            worker.postMessage({ file: row.file });
          });
          if (cancelled.current) break;
          const url = URL.createObjectURL(blob);
          urls.current.push(url);
          const result = { blob, name: names[i], url };
          setRows(old => old.map((r, k) => k === i ? { ...r, result, note: '' } : r));
          // A browser may block multiple automatic downloads. Start one native
          // audio save; every completed output keeps its own explicit save link.
          if (!saved) { save(result); saved = true; }
        } catch (error) {
          const reason = (error as Error).message;
          const note = reason === 'aac' ? t.aac : reason === 'silent' ? t.noTrack : reason === 'cancel' ? t.stopped : t.batchUnreadable;
          setRows(old => old.map((r, k) => k === i ? { ...r, note } : r));
        } finally {
          abort.current = null;
        }
        setProgress(Math.round(95 * (j + 1) / pending.length));
      }
      if (cancelled.current) { setMessage(t.stopped); setState('ready'); return; }

      if (!saved && !rows.some(row => row.result)) {
        setMessage(t.batchUnreadable);
        setState('error');
        return;
      }
      setProgress(100);
      setMessage(saved ? t.batchFinished : t.batchUnreadable);
      setState('success');
    } finally {
      abort.current = null;
      busy.current = false;
    }
  }

  return <div className="batch-panel"><h3>{t.batchTitle}</h3>
    <section data-tool-id="batch" data-capability="batch" data-operation="batch" data-state={state}>
      <p>{t.batchPrice}</p>
      <label className="pick fileLabel">{t.chooseMany}<input className="fileHit" accept="video/*,.mkv,.avi,.mov" ref={input} type="file" multiple data-tool-input="videos" disabled={state === 'working'} onChange={e => { choose(Array.from(e.target.files || [])); e.target.value = ''; }}/></label>
      <label>{t.format}<select data-tool-input="format" disabled={state === 'working'} value={format} onChange={e => { setFormat(e.target.value as Format); choose(rows.map(row => row.file)); }}>
        {Object.keys(mime).map(f => <option value={f} key={f}>{f.toUpperCase()}</option>)}
      </select></label>
      <button className="primary" data-tool-primary data-jtbd-action aria-disabled={!rows.length} onClick={start}>{state === 'working' ? t.cancel : rows.length ? t.batchTitle : t.chooseMany}</button>
      <p role="status">{message}</p>
      {state === 'working' && <progress aria-label={t.batchTitle} max="100" value={progress}/>}
      <ul data-tool-result>
        {rows.map((row, i) => <li key={i}>{row.file.name} {row.note}{row.result && <><audio controls src={row.result.url}/><a download={row.result.name} href={row.result.url}>{row.result.name}</a></>}</li>)}
      </ul>
    </section>
  </div>;
}
