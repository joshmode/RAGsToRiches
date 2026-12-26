import { scoreBreakdown, isGraded, heatmapQuality } from "../lib/score"

export function ScoreCard({scoreData,pending}) {
    if (pending) return <p>Scoring finishes with the final batch.</p>
    const total = scoreData?.total ?? (typeof scoreData === "number" ? scoreData : null)
    if (total == null) return <p>Score unavailable for this upload.</p>
    return <section className="score-sheet">
        <p className="paper-title">{total}/100</p>
        <p>This score measures the uploaded résumé. Accepting edits leaves it unchanged.</p>
        {scoreBreakdown(scoreData).map(line => <p key={line}>{line}</p>)}
        {Object.entries(scoreData?.section_scores || {}).map(([name,data]) =>
            <p key={name}>{name} · {isGraded(data) ? data.quality + "% · " + heatmapQuality(data.quality).label : "Not graded"}</p>)}
    </section>
}
