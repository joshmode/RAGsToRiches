import { lazy, Suspense, useMemo } from "react"
import { Link } from "react-router-dom"
import { attemptPath } from "../../lib/routes"
const PdfViewer=lazy(()=>import("../../components/PdfViewer"))

export function SourcePane({file,result,current,rows,analysisId}) {
    const highlights=useMemo(()=>rows.map(row=>({id:row.id,text:row.highlight_text || row.original,severity:row.severity})),[rows])
    const lines=result.sections?.[current.section] || []
    const fallback=<div className="text-source" key={current.id}>
        <h3>{current.section}</h3><blockquote>{current.original}</blockquote>
        {lines.map((line,i)=><p key={i}>{current.line_indices?.includes(i) ? <mark>{line}</mark> : line}</p>)}
    </div>
    return <section className="proof-source">
        <div className="proof-row"><strong>Original résumé</strong>
            <Link to={attemptPath(analysisId,"review","sections")}>Extracted sections</Link>
        </div>
        {file?.type==="application/pdf" ?
            <Suspense fallback={<p role="status">Loading the preview…</p>}>
                <PdfViewer file={file} highlights={highlights} activeId={current.id} fallback={fallback}/>
            </Suspense> : fallback}
    </section>
}
