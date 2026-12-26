import { isGraded } from "./score.js"
export function previousFull(history,id) {
    const rows=history.filter(x=>x.attempt_type!=="cover_letter_only")
    const index=rows.findIndex(x=>x.id===id)
    return index<0 ? null : rows[index+1] ?? null
}

export function compareSections(current={},previous={}) {
    return [...new Set([...Object.keys(current),...Object.keys(previous)])].map(name=>{
        const a=isGraded(previous[name]) ? previous[name].quality : null
        const b=isGraded(current[name]) ? current[name].quality : null
        return {name,previous:a,current:b,delta:a==null || b==null ? null : b-a}
    })
}
