import { AlertTriangle } from "lucide-react"
import { claimFlags,criticNote,keywordNote,SEVERITY_LABEL } from "../../lib/review"
import { DocumentDiff } from "../../components/DocumentDiff"

export function Claims({current}) {
    return claimFlags(current).map((flag,i)=><div key={i} role="note" className="proof-warning">
        <AlertTriangle size={20}/><div><strong>{flag.title}</strong><p>{flag.detail}</p></div>
    </div>)
}

export function CoachingNote({current,session,children}) {
    const flags=claimFlags(current)
    const mentor=session.feedback.find(f=>f.status==="accepted" && f.feedback_type==="section_edit" && f.section===current.section)
        || session.feedback.find(f=>f.status==="accepted" && f.suggestion_key===current.id && f.feedback_type==="edit")
    const advice={figure:"Check this number.",keyword:"Check this skill.",role:"Check your role.",scope:"Check your role.",credit:"Check your role."}
    const title=mentor ? "Mentor wording in use." : flags.length>1 ? "Check these claims." :
        advice[flags[0]?.kind] || (flags.length ? "Check this claim." : "Review this wording.")
    const idx=title.lastIndexOf(" ")+1
    const comparison=<DocumentDiff before={current.original} after={current.rewritten} labelBefore="Original" labelAfter="Suggested rewrite"/>
    return <article className={"proof-note"+(flags.length ? " has-risk" : "")}>
        <h1 className="paper-title">{title.slice(0,idx)}<span className="ink-line">{title.slice(idx)}</span></h1>
        {mentor ? <>
            <p>Accepted {mentor.feedback_type==="section_edit" ? "section" : "bullet"} edit by {mentor.mentor_name || "your mentor"}</p>
            <blockquote>{mentor.suggested_text}</blockquote>
            <details><summary>Superseded AI wording</summary>{comparison}</details>
        </> : comparison}
        <Claims current={current}/>
        {!mentor && current.reasoning && <div className="why"><strong>Why this works</strong><p>{current.reasoning}</p></div>}
        {session.reopened.includes(current.id) && <p role="status">Changed during review. Check this version again.</p>}
        {children}
        <details><summary>Writing guide and evidence</summary>
            <p>{SEVERITY_LABEL[current.severity] || "Suggestion"} · {current.framework_used}</p>
            {criticNote(current) && <p>{criticNote(current)}</p>}
            {keywordNote(current) && <p>{keywordNote(current)}</p>}
        </details>
    </article>
}
