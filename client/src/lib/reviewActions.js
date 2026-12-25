import {isFlagged} from "./review.js"

export const acceptIntent = item => isFlagged(item) ? "confirm" : "accept"

export function nextOpen(ids,current,decisions) {
    const at=ids.indexOf(current)+1
    return [...ids.slice(at),...ids.slice(0,at)].find(key=>decisions[key]===undefined) ?? null
}

export function shortcutIntent(e,blocked) {
    const target=e.target
    if (blocked || e.repeat || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
        target?.isContentEditable || /^(input|select|textarea)$/i.test(target?.tagName) ||
        target?.closest?.("dialog,details[open], [role=menu]")) return null
    return ({a:"accept",d:"keep",arrowleft:"previous",arrowright:"next"})[e.key.toLowerCase()] ?? null
}
