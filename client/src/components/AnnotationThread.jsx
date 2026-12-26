import { createContext, useContext, useEffect, useState } from "react"
import api from "../api/client"
import { getError } from "../lib/errors"
import { formatDateTime } from "../lib/format"

export const DraftComments = createContext(null)

export function AnnotationThread(props) {
    const scope=JSON.stringify([props.viewerRole,props.analysisId,props.suggestionKey])
    return <Thread key={scope} scope={scope} {...props}/>
}

function Thread({ scope, analysisId, suggestionKey, section, viewerRole = "candidate" }) {
    const drafts=useContext(DraftComments)
    const [annotations,setAnnotations]=useState([])
    const [comment,setText]=useState(()=>drafts?.get(scope) || "")
    const [error,setError]=useState("")
    const [busy,setBusy]=useState(false)
    const [refresh,refetch]=useState(0)
    function setComment(text) {
        setText(text)
        if (text) drafts?.set(scope,text)
        else drafts?.delete(scope)
    }
    useEffect(()=>{
        if (!analysisId || !suggestionKey) return
        let live=true
        setError("")
        api.get("/annotations/"+analysisId).then(({data})=>{
            if (live) setAnnotations(data.filter(a=>a.key===suggestionKey))
        }).catch(()=>{if (live) setError("Couldn’t load discussion.")})
        return ()=>{ live=false }
    },[analysisId,suggestionKey,refresh])

    async function postComment() {
        if (!comment.trim() || !analysisId || !suggestionKey) return
        setBusy(true)
        setError("")
        try {
            await api.post("/annotations", { analysis_id: analysisId, suggestion_key: suggestionKey, comment, section: section || "" })
            if (!drafts || drafts.get(scope)===comment) setComment("")
            refetch(n=>n+1)
        } catch (err) { setError(`Couldn't post comment: ${getError(err)}`) } finally { setBusy(false) }
    }

    return <div className="annotation-thread">
        <span className="section-label">Discussion</span>
        {error && <p className="warning-strip">{error}</p>}
        {annotations.length === 0 && <p className="muted annotation-empty">No comments yet - {viewerRole === "mentor" ? "leave a note or ask the candidate a question about this suggestion." : "ask your mentor a question or leave a note about this suggestion."}</p>}
        {annotations.map(annotation => (
            <div className="annotation-card" key={annotation.id}>
                <span className={`ann-user ${annotation.role === "mentor" ? "ann-user-mentor" : ""}`}>{annotation.role === viewerRole ? "You" : annotation.role === "mentor" ? `${annotation.user} (Mentor)` : annotation.user}</span>
                <span className="ann-time">{formatDateTime(annotation.time)}</span>
                <div className="ann-body">{annotation.comment}</div>
            </div>
        ))}
        <div className="annotation-input">
            <input disabled={busy} className="input-field" aria-label="Add a comment" value={comment} onChange={e => setComment(e.target.value)} placeholder={viewerRole === "mentor" ? "Reply or leave a note for the candidate" : "Ask a question or leave a comment for your mentor"} />
            <button disabled={busy} className="btn-secondary" onClick={postComment}>Post Comment</button>
        </div>
    </div>
}
