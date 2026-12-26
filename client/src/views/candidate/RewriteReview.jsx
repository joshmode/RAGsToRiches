import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { ChevronLeft, ChevronRight, ChevronDown, Ellipsis } from "lucide-react"
import { attemptPath } from "../../lib/routes"
import { eligible } from "../../lib/reviewSession"
import { isFlagged } from "../../lib/review"
import { acceptIntent,nextOpen,shortcutIntent } from "../../lib/reviewActions"
import { AnnotationThread } from "../../components/AnnotationThread"
import { AccessibleDialog } from "../../components/AccessibleDialog"
import { CoachingNote, Claims } from "./CoachingNote"
import { SourcePane } from "./SourcePane"
import { SuggestionPicker } from "./SuggestionPicker"

function Summary({result,rows}) {
    return <p>{rows.filter(isFlagged).length} flagged · {result.claim_guard?.withheld || 0} withheld · {result.already_strong || 0} already strong · {result.rewrite_skipped || 0} skipped</p>
}

export function RewriteReview({result,file,session,analysisId,pending,onRetry}) {
    const [dialog,setDialog]=useState("")
    const [shortcuts,setShortcuts]=useState(true)
    const {rows,activeKey,decisions,overridden,status,previous}=session
    const index=rows.findIndex(r=>r.id===activeKey)
    const current=rows[index]
    const keys=rows.filter(r=>!overridden.has(r.id)).map(r=>r.id)
    const reviewed=keys.filter(key=>decisions[key]!==undefined).length
    const remaining=eligible(rows,decisions,overridden).filter(key=>!session.reopened.includes(key))
    const locked=session.loading || status==="load-error"
    const readOnly=locked || overridden.has(activeKey) || (pending && current?.legacy)
    const close=()=>setDialog("")
    const select=key=>{session.select(key);close()}
    const move=step=>select(rows[(index+step+rows.length)%rows.length].id)
    function decide(value,confirmed=false) {
        if (!current || readOnly) return
        if (value && !confirmed && acceptIntent(current)==="confirm") {setDialog("claim");return}
        session.decide(activeKey,value)
        const next=nextOpen(keys,activeKey,{...decisions,[activeKey]:value})
        select(next || activeKey)
    }
    useEffect(()=>{
        function handle(e) {
            if (!current || dialog || !shortcuts || document.querySelector("dialog[open],.account-dropdown,.proof-nav.is-open")) return
            const intent=shortcutIntent(e,false)
            if (!intent) return
            e.preventDefault()
            if (intent==="previous" || intent==="next") move(intent==="next"?1:-1)
            else decide(intent==="accept")
        }
        window.addEventListener("keydown",handle)
        return ()=>window.removeEventListener("keydown",handle)
    })
    const docs=<Link className="btn-secondary" to={attemptPath(analysisId,"documents","cv")}>Open documents</Link>
    if (!current) return <section className="empty-review">
        <h1 className="paper-title">{pending?"Still working…":result.rewrite_skipped?"Some lines could not be rewritten":result.already_strong?"Already strong":!result.raw_text && !Object.keys(result.sections||{}).length?"No text found":"No changes suggested"}</h1>
        {!pending && <><Summary result={result} rows={rows}/><div className="proof-actions">
            <Link to="/">Change résumé</Link>{file && <button className="btn-ghost" onClick={onRetry}>Retry analysis</button>}{docs}
        </div></>}
    </section>
    const flagged=isFlagged(current)
    const done=reviewed===keys.length && !session.needsReview
    const source=<SourcePane {...{result,file,current,rows,analysisId}}/>
    return <>
        <div className="desk-status proof-row">
            <div className="proof-actions">
                <strong>{reviewed} of {keys.length} reviewed{pending && " so far"}</strong>
                <progress value={reviewed} max={keys.length || 1} aria-label="Review progress"/>
                {!!overridden.size && <span>{overridden.size} resolved by mentor</span>}
                <span role="status">{({saved:"Saved",saving:"Saving…",waiting:"Waiting to save",loading:"Loading decisions…"})[status]}</span>
                {previous && <button className="btn-ghost" disabled={locked} onClick={session.undo}>Undo</button>}
            </div>
            <div className="proof-actions">
                <button className="btn-ghost show-source" onClick={()=>setDialog("source")}>View source</button>
                <button className="btn-ghost" aria-label="Review options" onClick={()=>setDialog("options")}><Ellipsis/></button>
            </div>
        </div>
        {!!session.reopened.length && <p role="status" className="warning-strip">{session.reopened.length} earlier choices changed or disappeared. Saved choices for the final wording are preserved.
            {session.reopened.filter(key=>keys.includes(key)).map(key=><button className="btn-ghost" key={key} onClick={()=>select(key)}>Changed during review · {rows.findIndex(r=>r.id===key)+1}</button>)}</p>}
        {done && !locked && <div className="proof-row finished" role="status">
            {pending?"Waiting for more suggestions…":<>Review complete · {keys.filter(k=>decisions[k]).length} accepted · {keys.filter(k=>decisions[k]===false).length} kept original {docs}</>}
        </div>}
        <div className="editor-desk">
            <div className="source-column">{source}</div>
            <div className="note-column">
                <div className="proof-row suggestion-nav">
                    <button className="btn-ghost" onClick={()=>setDialog("list")}>{index+1} / {rows.length} · {current.section} <ChevronDown size={15}/></button>
                    <div className="proof-actions">
                        <button className="btn-secondary" aria-label="Previous suggestion" onClick={()=>move(-1)}><ChevronLeft size={18}/></button>
                        <button className="btn-secondary" aria-label="Next suggestion" onClick={()=>move(1)}><ChevronRight size={18}/></button>
                    </div>
                </div>
                <CoachingNote current={current} session={session} key={`note-${current.id}`}>
                    {decisions[activeKey]!==undefined && !overridden.has(activeKey) && <p className="choice-state">{decisions[activeKey]?"Accepted":"Original kept"}</p>}
                    {!overridden.has(activeKey) && <div className="proof-decisions">
                        <button disabled={readOnly} className={flagged?"btn-primary":"btn-secondary"} onClick={()=>decide(false)}>Keep original {shortcuts && <kbd>D</kbd>}</button>
                        <button disabled={readOnly} className={flagged?"btn-secondary":"btn-primary"} onClick={()=>decide(true)}>{flagged?"Review claim":done?"Accept":"Accept & next"} {shortcuts && <kbd>A</kbd>}</button>
                    </div>}
                </CoachingNote>
                <details className="discussion" key={`discussion-${current.id}`}><summary>Mentor discussion</summary>
                    {analysisId?<AnnotationThread analysisId={analysisId} suggestionKey={current.id} section={current.section}/> : <p>Discussion opens when analysis finishes.</p>}
                </details>
            </div>
        </div>
        {dialog && <AccessibleDialog wide={dialog==="source"} title={({claim:"Verify this wording",source:"Source",options:"Review options",clear:"Clear decisions?",list:"Suggestions"})[dialog]} onClose={close}>
            {dialog==="list" && <SuggestionPicker {...{rows,activeKey,decisions,overridden}} onSelect={select}/>}
            {dialog==="source" && source}
            {dialog==="claim" && <><p>{current.original}</p><blockquote>{current.rewritten}</blockquote><Claims current={current}/>
                <p>Only accept if you can verify every claim.</p>
                <div className="proof-actions"><button data-initial="" className="btn-secondary" onClick={close}>Cancel</button>
                    <button className="btn-primary" disabled={readOnly} onClick={()=>decide(true,true)}>Accept this wording</button></div></>}
            {dialog==="options" && <>
                <Summary result={result} rows={rows}/>
                <label><input type="checkbox" checked={shortcuts} onChange={e=>setShortcuts(e.target.checked)}/> Keyboard shortcuts · A accept or verify, D keep, ← → browse</label>
                <div className="proof-actions">
                    <button className="btn-secondary" disabled={pending || locked || session.feedbackError || !remaining.length} onClick={()=>{
                        session.bulk()
                        select(keys.find(k=>decisions[k]===undefined && !remaining.includes(k)) || activeKey)
                    }}>Accept {remaining.length} unflagged</button>
                    <button className="btn-ghost" disabled={pending || locked || !Object.keys(decisions).length} onClick={()=>setDialog("clear")}>Clear decisions</button>
                </div>
            </>}
            {dialog==="clear" && <><p>Clear all {Object.keys(decisions).length} AI decisions for this review?</p>
                <button className="btn-secondary" onClick={close}>Cancel</button>
                <button className="btn-destructive" onClick={()=>{session.clear();close()}}>Clear decisions</button></>}
        </AccessibleDialog>}
    </>
}
