import { useState } from "react"
import api from "../api/client"
import { getError } from "../lib/errors"

export function SessionJoin() {
    const [code, setCode] = useState("")
    const [message, setMessage] = useState("")
    const [busy,setBusy]=useState(false)
    async function join(event) {
        event.preventDefault()
        if (busy || !code.trim()) return
        setBusy(true)
        try {
            await api.post("/mentor/session/join", { code:code.trim() })
            setMessage("Joined review session.")
        } catch (err) { setMessage(getError(err)) } finally {setBusy(false)}
    }
    return <form className="card" onSubmit={join}>
        <span className="section-label">Collaborative Review</span>
        <p className="session-join-hint muted">Ask your mentor for their session code to enable collaborative review of your resume.</p>
        <input className="input-field" aria-label="Mentor session code" value={code} onChange={e => setCode(e.target.value)} placeholder="Enter mentor session code" />
        <button className="btn-secondary btn-block-gap" disabled={busy || !code.trim()}>{busy?"Joining…":"Join session"}</button>
        {message && <p role="status">{message}</p>}
    </form>
}
