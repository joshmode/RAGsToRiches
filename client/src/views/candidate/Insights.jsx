import { compareSections, previousFull } from "../../lib/comparison"
import { scoreBreakdown } from "../../lib/score"
import { useEffect, useState } from "react"
import api from "../../api/client"
import { getError } from "../../lib/errors"
import { heatmapQuality, isGraded } from "../../lib/score"
import { formatDateTime, formatDuration } from "../../lib/format"

const SECTION_ORDER = [
    "EXPERIENCE", "PROJECTS", "EDUCATION", "SKILLS", "SUMMARY", "CERTIFICATIONS",
    "AWARDS", "PUBLICATIONS", "VOLUNTEER", "LANGUAGES", "INTERESTS", "REFERENCES",
]

export function Insights({ result, history, decisions }) {
    const timing = result.timing || {}
    const [consent, setConsent] = useState(false)
    const [confidence, setConfidence] = useState("")
    const [comment, setComment] = useState("")
    const [submitted, setSubmitted] = useState(false)
    const [error, setError] = useState("")
    const [overview, setOverview] = useState(null)
    const [formUrl, setFormUrl] = useState("")

    useEffect(() => {
        api.get("/analysis/insights/overview").then(res => setOverview(res.data.analyses || [])).catch(() => setOverview([]))
        api.get("/settings/feedback-form").then(res => setFormUrl(res.data.url || "")).catch(() => setFormUrl(""))
    }, [])

    async function submitFeedback() {
        setError("")
        try {
            await api.post("/feedback", { analysis_id: result.analysis_id, consent, confidence, comment })
            setSubmitted(true)
        } catch (err) {
            setError(getError(err))
        }
    }

    const sectionCols = overview ? (() => {
        const present = new Set(overview.flatMap(a => Object.keys(a.score?.section_scores || {})))
        return [...SECTION_ORDER.filter(s => present.has(s)), ...[...present].filter(s => !SECTION_ORDER.includes(s)).sort()]
    })() : []

    const jdKeywords = result.jd_keywords || []
    const missingKeywords = result.missing_keywords || []
    // the same number the job fit tab shows, not a second one
    const jobFit = result.match_pct ?? (jdKeywords.length ? Math.round(((jdKeywords.length - missingKeywords.length) / jdKeywords.length) * 100) : null)

    const selected=history.find(x=>x.id===result.analysis_id)
    const prior=previousFull(history,result.analysis_id)
    const total=result.score?.total ?? (typeof result.score==="number" ? result.score : null)
    const delta=total!=null && prior?.score!=null ? total-prior.score : null
    const rows=compareSections(result.score?.section_scores,overview?.find(x=>x.id===prior?.id)?.score?.section_scores)
    const changes=rows.filter(row=>row.delta!=null)
    const best=changes.sort((a,b)=>b.delta-a.delta)[0]
    const highlight=best?.delta>0 ? best : changes.at(-1)
    const percent=n=>n==null?"—":n+"%"
    const date=item=>item ? formatDateTime(item.created_at)+" · #"+item.id : ""
    const decisionValues = Object.values(decisions || {})
    const acceptedCount = decisionValues.filter(v => v === true).length
    const dismissedCount = decisionValues.filter(v => v === false).length
    const titleCase = s => s[0] + s.slice(1).toLowerCase()

    return <section>
        <div className="report-desk">
            <div>
                <h1 className="paper-title"><span className="ink-line">Progress</span></h1>
                <strong>Original score</strong>
                <p className="display-value">{total ?? "—"}<small>/100</small> {delta!=null && <em>{delta>0?"+":""}{delta}</em>}</p>
                <p>{delta!=null ? "Previous upload · "+prior.score+"/100" : "Upload a revised résumé to compare scores."}</p>
                <div className="rubric">{scoreBreakdown(result.score).map(line=><p key={line}>{line}</p>)}</div>
                <p>Accepting edits leaves this score unchanged.</p>
            </div>
            <div>
                <h2>Compare uploads</h2>
                <table className="compare-table"><thead><tr>
                    <th>Section strength</th><th>Previous<small>{date(prior)}</small></th><th>Current<small>{date(selected)}</small></th>
                </tr></thead><tbody>{rows.map(row=><tr key={row.name}><th scope="row">{titleCase(row.name)}</th><td>{percent(row.previous)}</td><td>{percent(row.current)}</td></tr>)}</tbody></table>
                <small>— No graded result for this section.</small>
                {highlight && <p className="gain-note">{titleCase(highlight.name)} {highlight.delta===0?"was unchanged":(highlight.delta>0?"rose ":"fell ")+Math.abs(highlight.delta)+" percentage points"}.</p>}
                <p>{acceptedCount} accepted · {dismissedCount} original kept{jobFit!=null && " · "+jobFit+"% job keyword coverage"}</p>
            </div>
        </div>
        <details><summary>All uploads</summary>
        <h3 className="doc-subhead">Resume Score History</h3>
        <div className="card history-list">{history.length ? history.map((item, index) => <div key={item.id || index}><b>Attempt {history.length - index}</b><span className="tabular-num">{item.attempt_type === "cover_letter_only" ? "Cover Letter" : `${item.score}/100`}</span><small>{formatDateTime(item.created_at)}</small></div>) : <p className="muted">Run more analyses to see score progression.</p>}</div>

        <h3 className="doc-subhead">Readability &amp; Quality Heatmap</h3>
        <p className="muted">How strong each section's writing has been across your attempts. Each row is one attempt, oldest first.</p>
        {overview && overview.length > 0 && sectionCols.length > 0 ? <div className="heatmap-table-wrap"><table className="heatmap-table"><thead><tr><th>Attempt</th>{sectionCols.map(sec => <th key={sec}>{titleCase(sec)}</th>)}</tr></thead><tbody>{overview.map((a, idx) => <tr key={a.id}><td className="heatmap-row-label"><b>#{idx + 1}</b><small>{String(a.created_at || "").slice(0, 10)}</small></td>{sectionCols.map(sec => {
            const cell = a.score?.section_scores?.[sec]
            if (!isGraded(cell)) return <td key={sec}><div className="heatmap-square empty" title={cell ? "Not graded: no bullets the rubric applies to" : undefined}>—</div></td>
            const hq = heatmapQuality(cell.quality)
            return <td key={sec}><div className="heatmap-square" style={{ background: hq.color }} title={`${hq.label} — ${cell.quality}%`}>
                <span className="heatmap-square-pct">{cell.quality}%</span>
                <span className="heatmap-square-label">{hq.label}</span>
            </div></td>
        })}</tr>)}</tbody></table></div> : <p className="muted">{overview ? "Run more analyses to build up the heatmap." : "Loading…"}</p>}

        </details>
        <details className="card technical-details">
            <summary>Technical Details</summary>
            <div className="three-col tech-metric-grid">{Object.entries(timing).map(([key, value]) => <div className="tech-metric" key={key}><div className="tech-metric-value">{formatDuration(value)}</div><div className="metric-label">{key.replace("_ms", "").replace("_", " ")}</div></div>)}</div>
        </details>

        <div className="card evaluation-card"><span className="section-label">Optional Evaluation</span><p className="muted">Rate these recommendations. Your rating is stored with your account, never with your resume content.</p>{submitted ? <p className="success-msg">Thanks for your feedback.</p> : <><label className="toggle-wrap"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />I consent to store this evaluation response.</label><label className="form-group">Confidence in these recommendations<span className="confidence-scale-hint">1 = Worst · 5 = Best</span><select className="input-field" value={confidence} onChange={e => setConfidence(e.target.value)}><option value="">Select a rating</option>{[1, 2, 3, 4, 5].map(value => <option value={value} key={value}>{value}</option>)}</select></label><textarea className="input-field" aria-label="Your feedback" value={comment} onChange={e => setComment(e.target.value)} placeholder="Optional qualitative feedback" />{error && <p className="error-msg">{error}</p>}<button className="btn-secondary btn-block-gap" disabled={!consent} onClick={submitFeedback}>Submit Feedback</button></>}{formUrl && <p className="muted evaluation-form-link">Want to say more? <a href={formUrl} target="_blank" rel="noreferrer">Share detailed feedback</a></p>}</div>
    </section>
}
