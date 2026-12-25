export function setupState({file,needsKey,busy,quickBusy,uploading}) {
    const mode = busy ? "analysing" : quickBusy ? "letter" : uploading ? "reading"
        : !file || needsKey ? "blocked" : "ready"
    return {disabled: mode !== "ready", mode}
}
