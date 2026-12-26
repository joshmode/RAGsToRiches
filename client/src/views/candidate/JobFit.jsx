import { Link } from "react-router-dom"
import { keywordGroups } from "../../lib/keywords"
import { JobMatching } from "./JobMatching"
import { KeywordGap } from "./KeywordGap"

export function JobFit({result,session,jobMatching}) {
    const total=result.jd_keywords?.length || 0
    const choices=session.feedbackError ? {} : session.decisions
    const groups=keywordGroups(result,choices,session.overridden)
    const count=groups.present.length
    const pct=result.match_pct ?? (total ? Math.round(count*100/total) : null)
    const valid=total>0 && !result.keyword_extraction_failed
    return <div className="report-desk">
        <section>
            <h1 className="paper-title">Job <span className="ink-line">fit</span></h1>
            <p>{result.company}</p>
            {valid ? <>
                <p className="display-value">{pct}%</p>
                <progress value={count} max={total} aria-label="Job keyword coverage"/>
                <p className="report-caption">{count} of {total} job keywords appear in your uploaded résumé.</p>
                {groups.gained.length>0 && <p className="gain-note">{groups.gained.length} more in accepted edits</p>}
                <p>Reanalyse a revised résumé to update coverage.</p>
            </> : <p role="status">{result.keyword_extraction_failed ? "The job ad couldn’t be read. Retry analysis or check another ad." : result.job_description ? "No keywords were found in this ad." : "Add a job ad to see keyword coverage."}</p>}
            <Link to="/" className="btn-ghost">Change résumé or job ad →</Link>
        </section>
        <section>
            {valid && <KeywordGap result={result} groups={groups} choices={choices} overridden={session.overridden}/>}
            {!!result.tailoring_tips?.length && <details><summary>Tailoring tips</summary>{result.tailoring_tips.map((tip,i)=><p key={i}>{tip}</p>)}</details>}
            <details open={!valid}><summary>Check another job</summary><JobMatching result={result} {...jobMatching}/></details>
        </section>
    </div>
}
