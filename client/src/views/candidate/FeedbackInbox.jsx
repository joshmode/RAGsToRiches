import { useEffect, useRef, useState } from "react"
import api from "../../api/client"
import { getError } from "../../lib/errors"
import { capitalize, formatShortDate } from "../../lib/format"
import { groupFeedback } from "../../lib/feedback"
import { NotificationBadge } from "../../components/NotificationBadge"
import { DocumentDiff } from "../../components/DocumentDiff"
import { AnnotationThread } from "../../components/AnnotationThread"

const label=f=>[f.section,({comment:"Comment",section_edit:"Section edit",edit:f.section==="Cover Letter"?"Suggested edit":"Bullet edit"})[f.feedback_type]].filter(Boolean).join(" · ")

export function FeedbackInbox({analysisId,attemptType,unreadByType={},onStatus,showTitle=true,blocked}) {
    const [items,setItems]=useState(null)
    const [error,setError]=useState("")
    const [busy,setBusy]=useState(false)
    const [tab,setTab]=useState(attemptType==="cover_letter_only"?"cover_letter":"resume")
    const [selected,select]=useState(null)
    const origin=useRef(null)
    const heading=useRef(null)
    async function load() {
        setError("")
        try { setItems((await api.get("/mentor/feedback/inbox")).data) }
        catch(err) { setError(getError(err)) }
    }
    useEffect(()=>{load()},[])
    const active=analysisId || items?.find(f=>f.analysis_id)?.analysis_id
    const groups=groupFeedback(items || [],active,tab)
    const rows=groups.flatMap(g=>g.items)
    const f=rows.find(x=>x.id===selected) || rows[0]
    const edit=f && f.feedback_type!=="comment"
    const thread=f?.suggestion_key
    async function resolve(status) {
        if (busy || blocked) return
        setBusy(true)
        setError("")
        try {
            const send=()=>api.post("/mentor/feedback/"+f.id+"/status",{status})
            const res=onStatus ? await onStatus(f,status,send) : await send()
            if(res) setItems(list=>list.map(item=>item.id===f.id?{...item,status}:item))
        } catch(err) {setError(getError(err))}
        finally {setBusy(false)}
    }
    return <section>
        {showTitle && <h2 className="view-title">Mentor feedback</h2>}
        <div className="history-type-toggle">
            {["resume","cover_letter"].map(key=><button key={key} aria-pressed={tab===key} className={tab===key?"active":""}
                disabled={busy} onClick={()=>{setTab(key);select(null)}}>
                {key==="resume"?"Résumé":"Cover letters"}<NotificationBadge count={unreadByType[key==="resume"?"resume_analysis":"cover_letter_only"]}/>
            </button>)}
        </div>
        {error && <p role="alert">{error} <button className="btn-ghost" onClick={load}>Reload feedback</button></p>}
        {!items && !error && <p role="status">Loading feedback…</p>}
        {items && !f && <p className="card">No feedback here yet. Join a mentor’s session with their code.</p>}
        {f && <div className={"inbox-desk"+(selected!==null?" reading":"")}>
            <nav aria-label="Mentor feedback">{groups.map(({label:title,items:list})=>list.length>0 && <section key={title}>
                <h3 className="section-label">{title} ({list.length})</h3>
                {list.map(row=><button key={row.id} disabled={busy} aria-current={row.id===f.id}
                    onClick={e=>{origin.current=e.currentTarget; select(row.id);requestAnimationFrame(()=>heading.current?.focus())}}>
                    <strong>{label(row)}</strong>
                    <span>{row.comment || row.suggested_text}</span>
                    <small>{row.mentor_name} · {formatShortDate(row.created_at)} {row.attempt_number && " · Attempt "+row.attempt_number}</small>
                </button>)}
            </section>)}</nav>
            <article className="card" key={f.id}>
                <button className="btn-ghost inbox-back" onClick={()=>{select(null);requestAnimationFrame(()=>{
                    const button=origin.current?.isConnected?origin.current:document.querySelector(".inbox-desk [aria-current=true]")
                    button?.focus()
                })}}>← All feedback</button>
                <p className="muted">{f.mentor_name} · {formatShortDate(f.created_at)} · {capitalize(f.status)}</p>
                <h3 tabIndex={-1} ref={heading}>{label(f)}</h3>
                {f.attempt_number && <p>Attempt {f.attempt_number}</p>}
                {f.comment && <p className="feedback-comment">{f.comment}</p>}
                {edit && <DocumentDiff before={f.original_text} after={f.suggested_text} labelBefore="Original" labelAfter="Mentor’s suggestion"/>}
                {f.superseded ? <p>The accepted section takes precedence over this edit.</p> :
                    f.status==="open" && (analysisId && f.analysis_id && analysisId!==f.analysis_id ?
                        <p>Open this attempt in History to respond.</p> : <>
                        {edit && <p>Accepting this {f.feedback_type==="section_edit"?"section replaces all bullet choices in it":"edit gives the mentor’s wording priority"}.</p>}
                        <div className="composer-actions">
                            <button className="btn-primary" disabled={busy || blocked} onClick={()=>resolve("accepted")}>{edit?"Accept edit":"Acknowledge"}</button>
                            <button className="btn-ghost" disabled={busy || blocked} onClick={()=>resolve("dismissed")}>Dismiss</button>
                        </div></>)}
                {f.analysis_id && thread && !/^(preview|section_edit):/.test(thread) &&
                    <AnnotationThread analysisId={f.analysis_id} suggestionKey={thread.startsWith("cover_letter:")?"cover_letter_feedback:"+f.id:thread} section={f.section} viewerRole="candidate"/>}
            </article>
        </div>}
    </section>
}
