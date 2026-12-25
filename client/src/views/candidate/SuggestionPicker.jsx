import { useState } from "react"
import { isFlagged } from "../../lib/review"

export function SuggestionPicker({rows,activeKey,decisions,overridden,onSelect}) {
    const [filter,setFilter]=useState("All")
    const options=rows.filter(row=>filter==="All" || (filter==="Flagged" ? isFlagged(row) :
        !overridden.has(row.id) && decisions[row.id]===undefined))
    return <>
        <div className="proof-actions">{["All","Remaining","Flagged"].map(label=>
            <button key={label} aria-pressed={filter===label} className={filter===label?"btn-primary":"btn-ghost"} onClick={()=>setFilter(label)}>{label}</button>)}</div>
        {!options.length && <p>No matching suggestions.</p>}
        {options.map(row=><button className="proof-choice" key={row.id} aria-current={activeKey===row.id} onClick={()=>onSelect(row.id)}>
            <small>{row.section} · {overridden.has(row.id) ? "Mentor wording" : decisions[row.id]===undefined ? "Remaining" : decisions[row.id] ? "Accepted" : "Original kept"}{isFlagged(row) && " · Flagged"}</small>
            {row.original}
        </button>)}
    </>
}
