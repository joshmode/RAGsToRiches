import {isActionable,isFlagged,claimFlags} from "./review.js"

export function reviewRows(result) {
    return Object.entries(result?.rewrites || {}).flatMap(([section,list]) =>
        list.map((item,index)=>({...item, section, id:item.id || section+"_"+index, legacy:!item.id}))
            .filter(isActionable))
}

export function pinKey(active,keys) {
    return keys.includes(active) ? active : keys[0] ?? null
}

function evidence(item) {
    return JSON.stringify([item.section,item.original,item.rewritten,claimFlags(item)])
}

export function reconcile(early,final,choices) {
    const decisions = {}, reopened = []
    for (const [key,value] of Object.entries(choices)) {
        const before = early.filter(x=>x.id===key), after = final.filter(x=>x.id===key)
        if (before.length===1 && after.length===1 && evidence(before[0])===evidence(after[0])) decisions[key] = value
        else reopened.push(key)
    }
    return {decisions,reopened}
}

export function eligible(items,choices,overridden) {
    return items.filter(x=>!isFlagged(x) && choices[x.id]===undefined && !overridden.has(x.id)).map(x=>x.id)
}

export function overriddenKeys(items,feedback,analysisId) {
    const active = feedback.filter(f=>f.analysis_id===analysisId && f.status==="accepted")
    return new Set(items.filter(x=>active.some(f=>f.feedback_type==="section_edit" ? f.section===x.section
        : f.feedback_type==="edit" && f.suggestion_key===x.id)).map(x=>x.id))
}

export function hydrateChoices(saved,early,final,local) {
    const checked=reconcile(early,final,local)
    return {
        decisions:{...saved,...checked.decisions},
        reopened:checked.reopened,
        ops:Object.entries(checked.decisions).map(([key,value])=>({key,value})),
    }
}
