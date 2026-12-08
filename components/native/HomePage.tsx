import Batch from './Batch';
import Extractor from './Extractor';
import {renderCopy} from './renderCopy';
import type {NativeRouteProps} from './registry';
import {uiStringsFor} from '../../lib/ui-strings';
import {SiteHeader,SiteFooter} from '../site/SiteChrome';
import {Body,Questions,Text} from './Copy';

export default function HomePage({config,content,route}:NativeRouteProps){
  const t=uiStringsFor(config.language);
  return <><SiteHeader {...{config,route}}/><main id="main" className="extract-home">
    <div className="home-intro"><h1>{content.h1}</h1><p className="lead">{renderCopy(content.heroText)}</p></div>
    <Extractor t={t}/>
    <div className="home-reading">
      {content.sections.map(s=><article className="home-guide" key={s.id} id={s.id==='tool'?'track-guide':s.id}>
        <h2>{s.title}</h2>
        {s.id==='tool'&&s.items ? <>
          <p><Text s={s.body}/></p>
          <ol className="home-steps">{s.items.map(item=><li key={item.title}><h3>{item.title}</h3><p><Text s={item.body}/></p></li>)}</ol>
        </> : s.id==='output-formats'&&s.items ? <>
          <p><Text s={s.body}/></p>
          <dl className="format-reference">{s.items.map(item=><div key={item.title}><dt>{item.title}</dt><dd><Text s={item.body}/></dd></div>)}</dl>
        </> : s.id==='recording-example'&&s.steps ? <>
          <p><Text s={s.body}/></p>
          <ol className="lesson-checks">{s.steps.map(item=><li key={item.title}><h3>{item.title}</h3><p><Text s={item.body}/></p></li>)}</ol>
        </> : s.id==='file-limits'&&s.items ? <>
          <p><Text s={s.body}/></p>
          <ul className="troubleshooting">{s.items.map(item=><li key={item.title}><h3>{item.title}</h3><p><Text s={item.body}/></p></li>)}</ul>
        </> : <Body s={s}/>}
        {s.id==='next-lesson'&&<Batch t={t}/>}
      </article>)}
      <div className="home-close"><Questions content={content}/><a className="return" href="#tool">{t.extract}</a></div>
    </div>
  </main><SiteFooter config={config}/></>;
}
