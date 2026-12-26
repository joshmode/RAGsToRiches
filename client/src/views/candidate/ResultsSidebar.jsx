import { ScoreCard } from "../../components/ScoreCard"

export function ResultsSidebar({result,history,attemptId}) {
    const sections = Object.entries(result.sections || {}).filter(([key]) => key !== "HEADER")
    return <>
        <ScoreCard scoreData={result.score} history={history} attemptId={attemptId} pending={result.partial}/>
        <h3>Extracted sections</h3>
        {sections.map(([name,lines]) => <p key={name}>{name} · {lines.length} lines</p>)}
        {!sections.length && <p>No sections found.</p>}
        {Object.keys(result.contact || {}).length > 0 && <details><summary>Contact details</summary>
            {Object.entries(result.contact).map(([key,value]) => <p key={key}><b>{key}</b> {String(value)}</p>)}
        </details>}
    </>
}
