import { useState } from "react"
import { Link } from "react-router-dom"
import { attemptPath } from "../../lib/routes"
import ReactMarkdown from "react-markdown"
import { CheckCircle2, FileEdit, FileOutput, FileText, Loader2, XCircle } from "lucide-react"
import api from "../../api/client"
import { getBlobError, getError } from "../../lib/errors"
import { downloadText } from "../../lib/files"
import { fileSafe } from "../../lib/format"
import { toast } from "../../components/Toast"
import { RevisionTimeline } from "../../components/RevisionTimeline"

function SavedIndicator({ state }) {
    if (state === "empty") return <span>Empty draft · unsaved</span>
    if (state === "idle") return null
    if (state === "error") return <span className="saved-indicator error"><XCircle size={12} /> Save failed</span>
    return <span className={`saved-indicator ${state}`}>{state === "saving" ? <><Loader2 size={12} className="spin-icon" /> Saving…</> : <><CheckCircle2 size={12} /> Saved</>}</span>
}

export function DocumentGenerator({ blocked, type, result, provider, localEndpoint, decisions, analysisId, drafts, session, fullName, company, onChangeJobDescription }) {
    const [busy, setBusy] = useState(false)
    const [exportBusy, setExportBusy] = useState(false)
    const [error, setError] = useState("")
    const [mobileTab, setMobileTab] = useState("edit")
    // bumped whenever a new version is recorded, so the revision history re-reads itself
    const historyKey=drafts.revision
    // never reruns the analysis, only the keyword gap and the letter
    const [jdEditorOpen, setJdEditorOpen] = useState(false)
    const [jdDraft, setJdDraft] = useState("")
    const [jdBusy, setJdBusy] = useState(false)
    const title = type === "cv" ? "Tailored CV" : "Cover Letter"
    const documentType = type === "cv" ? "cv" : "cover_letter"
    const text=drafts.docs[documentType]
    const saveState=drafts.status(documentType)
    const editing=!!text || saveState==="empty"
    const accepted=session.rows.filter(r=>decisions[r.id]===true && !session.overridden.has(r.id)).length
    const analysisRef = analysisId || result.analysis_id
    // FULL_NAME_RESUME for the cv, FULL_NAME_COMPANY_NAME for the letter
    const baseFilename = type === "cv"
        ? `${fileSafe(fullName)}_RESUME`
        : `${fileSafe(fullName)}_${company ? fileSafe(company) : "COVER_LETTER"}`

    async function generate() {
        if (editing && !window.confirm("Replace this draft with a newly generated version?")) return
        drafts.setGenerating(true)
        setBusy(true)
        setError("")
        try {
            if (!await drafts.flush()) {setError("Save the current draft before generating another.");return}
            const endpoint = type === "cv" ? "/generate/cv" : "/generate/cover-letter"
            const payload = {
                resume_json: result.parsed_resume,
                job_description: result.job_description || "",
                provider,
                local_endpoint: localEndpoint,
                analysis_id: analysisRef,
            }
            if (type === "cv") {
                payload.rewrite_suggestions = result.rewrites
                payload.rewrite_decisions = decisions
                payload.acc_map = {}
            } else if (company) {
                payload.company = company
            }
            const res = await api.post(endpoint, payload)
            drafts.replace(documentType,type === "cv" ? res.data.cv_text : res.data.cover_letter_text)
            setMobileTab("preview")
        } catch (err) {
            setError(getError(err))
        } finally {
            setBusy(false)
            drafts.setGenerating(false)
        }
    }

    async function saveJobDescription() {
        setJdBusy(true)
        setError("")
        try {
            const { ok, error: err } = await onChangeJobDescription(jdDraft)
            if (ok) setJdEditorOpen(false)
            else setError(err || "Couldn't regenerate against the new job description.")
        } finally { setJdBusy(false) }
    }

    async function downloadExport(kind) {
        setExportBusy(true)
        try {
            const res = await api.post(`/generate/${kind}`, { text, filename: `${baseFilename}.${kind}` }, { responseType: "blob" })
            const href = URL.createObjectURL(res.data)
            const link = document.createElement("a")
            link.href = href
            link.download = `${baseFilename}.${kind}`
            link.click()
            URL.revokeObjectURL(href)
            toast(`${kind.toUpperCase()} downloaded`)
        } catch (err) {
            setError(`Export failed: ${await getBlobError(err)}`)
        } finally {
            setExportBusy(false)
        }
    }

    const locked=blocked || drafts.generating || busy || jdBusy
    return <section className="doc-desk">
        <aside>
            <h1 className="paper-title">Your <span className="ink-line">documents.</span></h1>
            <nav aria-label="Documents">
                {[["cv","Tailored CV"],["cover-letter","Cover letter"]].map(([id,label])=>
                    <Link key={id} aria-current={type===id ? "page" : undefined} to={attemptPath(analysisRef,"documents",id)}>{label}</Link>)}
            </nav>
            {type==="cv" && <>
                <p>{accepted} rewrites accepted</p>
                <Link className="btn-ghost" to={attemptPath(analysisRef)}>Review decisions ↗</Link>
                {editing && <p className="muted">Regenerate to apply changes made after this draft was created.</p>}
            </>}
            {blocked && <p role="status">Waiting for the analysis and saved decisions.</p>}
            <button className={editing?"btn-secondary":"btn-primary"} disabled={locked || saveState==="empty"} onClick={generate}>
                {busy ? "Generating…" : (editing ? "Regenerate " : "Generate ")+title}
            </button>
            {onChangeJobDescription && <button className="btn-ghost" disabled={locked} onClick={()=>{setJdDraft(result.job_description || "");setJdEditorOpen(v=>!v)}}>Change job description</button>}
            {error && <p className="error-msg" role="alert">{error}</p>}
        </aside>
        <div>
            {jdEditorOpen && <section className="card">
                <h2>Change job description</h2><p>Regenerates this letter and updates keyword coverage.</p>
                <textarea className="input-field" aria-label="Job description" value={jdDraft} onChange={e=>setJdDraft(e.target.value)}/>
                <button className="btn-primary" disabled={locked} onClick={saveJobDescription}>Save &amp; regenerate</button>
                <button className="btn-ghost" disabled={jdBusy} onClick={()=>setJdEditorOpen(false)}>Cancel</button>
            </section>}
            {!editing ? <div className="empty-paper"><h2>{title}</h2><p>{type==="cv" ? "Generate a draft from your résumé, accepted edits and original wording." : "Generate a letter using your résumé and the available job details."}</p></div> : <>
                <div className="proof-row doc-controls">
                    <div className="proof-actions">{["edit","preview"].map(mode=><button key={mode} className="btn-ghost" aria-pressed={mode===mobileTab} onClick={()=>setMobileTab(mode)}>{mode==="edit"?"Edit":"Preview"}</button>)}</div>
                    <span role="status"><SavedIndicator state={saveState}/></span>
                    {text.trim() && <details className="export-menu">
                        <summary className="btn-primary">Export ↓</summary>
                        <div>
                            <button className="btn-ghost" disabled={exportBusy} onClick={()=>downloadExport("pdf")}><FileOutput size={16}/>PDF</button>
                            <button className="btn-ghost" disabled={exportBusy} onClick={()=>downloadExport("docx")}><FileEdit size={16}/>DOCX</button>
                            <button className="btn-ghost" disabled={exportBusy} onClick={()=>{downloadText(text,baseFilename+".md");toast("Markdown downloaded")}}><FileText size={16}/>Markdown</button>
                        </div>
                    </details>}
                </div>
                {mobileTab==="edit" ? <textarea className="input-field doc-editor" aria-label={"Edit "+title} disabled={drafts.generating} value={text}
                    onChange={e=>drafts.edit(documentType,e.target.value,company)}/> :
                    <article className="markdown-preview doc-preview"><ReactMarkdown>{text}</ReactMarkdown></article>}
                <small>Export uses the current text. Page breaks and formatting may vary.</small>
            </>}
            {analysisRef && <details className="versions"><summary>Version history</summary>
                <RevisionTimeline analysisId={analysisRef} documentType={documentType} viewerRole="candidate" refreshKey={historyKey}/>
            </details>}
        </div>
    </section>
}
