import {keywordGroups} from "../../lib/keywords"

export function KeywordGap({result,groups=keywordGroups(result),choices={},overridden=new Set()}) {
    if (!result.jd_keywords?.length) return null
    return <div className="term-list">
        <h2>On your résumé · {groups.present.length}</h2>
        <ul>{groups.present.map(term=><li key={term}>{term} <small>{result.keyword_frequencies?.[term]!=null && "×"+result.keyword_frequencies[term]}</small></li>)}</ul>
        {!!groups.gained.length && <>
            <h2>In accepted edits · {groups.gained.length}</h2>
            {groups.gained.map(term=><details key={term}>
                <summary>{term} <small>View evidence</small></summary>
                {Object.values(result.rewrites || {}).flat().filter(x=>choices[x.id] && !overridden.has(x.id) && x.keywords_added?.some(k=>k.keyword===term)).map(x=>
                    <blockquote key={x.id}>{x.original}<p>{x.rewritten}</p></blockquote>)}
            </details>)}
        </>}
        <h2>Still missing · {groups.missing.length}</h2>
        {groups.missing.map(term=><p key={term}>{term}</p>)}
        {!!groups.missing.length && <small>Only include skills you can demonstrate.</small>}
    </div>
}
