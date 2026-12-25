export function latestRequest() {
    let sequence=0
    return ()=>{
        const id=++sequence
        return ()=>sequence===id
    }
}

export function groupFeedback(items,attempt,tab) {
    const groups=["Pending","General comments","Resolved","Other attempts"].map(label=>({label,items:[]}))
    const replaced=items.filter(f=>f.status==="accepted" && f.feedback_type==="section_edit")
    for (const f of items) {
        if ((f.attempt_type==="cover_letter_only"?"cover_letter":"resume")!==tab) continue
        const superseded=f.feedback_type==="edit" && !!f.section && replaced.some(x=>x.section===f.section && x.analysis_id===f.analysis_id)
        const index=f.analysis_id && f.analysis_id!==attempt ? 3 :
            superseded || f.status!=="open" ? 2 : f.feedback_type==="comment" ? 1 : 0
        groups[index].items.push({...f,superseded})
    }
    return groups
}
