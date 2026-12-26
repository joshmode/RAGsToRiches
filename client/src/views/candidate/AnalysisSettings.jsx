import { useEffect, useRef } from "react"
import { SlidersHorizontal, KeyRound } from "lucide-react"

export function AnalysisSettings({ provider, setProvider, visibleProviders, useCritic, setUseCritic, localEndpoint, setLocalEndpoint, providerMeta, status, keyBusy, removeKey, apiKey, setApiKey, saveKey, keyMessage, needsKey }) {
    const ref = useRef(null)
    useEffect(() => {
        if (needsKey || keyMessage) ref.current.open = true
    }, [needsKey, keyMessage])
    return <details ref={ref} className="proof-settings">
        <summary><SlidersHorizontal size={17}/> Analysis settings <span>{providerMeta?.label}</span></summary>
        <div className="model-bar">
            <label>AI Provider
                <select className="input-field" value={provider} onChange={e => setProvider(e.target.value)}>
                    {visibleProviders.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
                </select>
            </label>
            <label className="toggle-wrap"><button type="button" role="switch" aria-label="Double-check rewrites" aria-checked={useCritic} className={`toggle-track ${useCritic ? "active" : ""}`} onClick={() => setUseCritic(!useCritic)}><span className="toggle-thumb" /></button>Double-check rewrites</label>
            {provider === "local" && <div className="local-endpoint-field">
                <input className="input-field" aria-label="Local model endpoint" value={localEndpoint} onChange={e => setLocalEndpoint(e.target.value)} placeholder="Local API Endpoint" />
                <small className="muted">Must be reachable by the server, not just your browser. Defaults to your machine's Ollama if you're running this app locally — for a hosted deployment, expose your local model with a tunnel (e.g. ngrok, Tailscale Funnel, Cloudflare Tunnel) and paste that URL here.</small>
            </div>}
        </div>
        {providerMeta?.byok && <div className="card key-card">
            <span className="section-label"><KeyRound size={13} /> {providerMeta.label.replace(" (Own Key)", "")} API Key</span>
            {status[provider]
                ? <>
                    <p className="muted">A key is saved for your account and will be used for your requests only.</p>
                    <button className="btn-destructive" disabled={keyBusy} onClick={removeKey}>Remove key</button>
                </>
                : <>
                    <p className="muted">Add your own key to use {providerMeta.label.replace(" (Own Key)", "")} — it's encrypted and tied to your account, used only for your own requests, never shared with other users.</p>
                    <div className="two-col">
                        <input className="input-field" type="password" aria-label={`${providerMeta.label.replace(" (Own Key)", "")} API key`} value={apiKey} onChange={e => setApiKey(e.target.value)} placeholder={`Paste your ${providerMeta.label.replace(" (Own Key)", "")} API key`} />
                        <button className="btn-primary" disabled={keyBusy || !apiKey.trim()} onClick={saveKey}>Save Key</button>
                    </div>
                </>}
            {keyMessage && <p className="error-msg">{keyMessage}</p>}
        </div>}
        {needsKey && <p role="alert">Add a key for this provider or choose another provider.</p>}
    </details>
}
