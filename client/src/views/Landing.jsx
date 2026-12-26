import { useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { ArrowRight } from "lucide-react"
import { useAuth } from "../context/AuthContext"
import { getError } from "../lib/errors"
import { Brand } from "../components/AppChrome"
import { Swift } from "../components/Swift"
import { AuthCard } from "./AuthPage"

export function Landing() {
    const { continueAsGuest } = useAuth()
    const navigate = useNavigate()
    const notice = useLocation().state?.notice
    const [busy,setBusy] = useState("")
    const [error,setError] = useState("")
    const [register,setRegister] = useState(false)
    const [authKey,setAuthKey] = useState(0)
    function openAuth(register) {
        setRegister(register)
        setAuthKey(k => k + 1)
    }
    async function start(path) {
        setBusy(path)
        setError("")
        navigate(path)
        try { await continueAsGuest() }
        catch (err) { navigate("/"); setError(getError(err)); setBusy("") }
    }
    return <div className="landing">
        <header className="app-header">
            <Brand/>
            <a className="btn-ghost landing-signin" href="#sign-in" onClick={() => openAuth(false)}>Sign in</a>
            <a className="btn-secondary create-link" href="#sign-in" onClick={() => openAuth(true)}>Create account</a>
        </header>
        <main className="app-container">
            {notice && <p role="status">{notice}</p>}
            <section className="proof-intro">
                <div>
                    <h1>Make every line<br/><em className="ink-line">earn</em> its place.</h1>
                    <p>Get line-by-line résumé feedback. Check every change against what you actually did.</p>
                    <div className="proof-actions">
                        <button className="btn-primary" onClick={() => start("/")} disabled={!!busy}>{busy === "/" ? "Starting…" : "Review my résumé"} <ArrowRight size={18}/></button>
                        <button className="btn-ghost" onClick={() => start("/sample")} disabled={!!busy}>{busy === "/sample" ? "Starting…" : "Try a sample"}</button>
                    </div>
                    <small>Guests can’t sign back in. Guest data is deleted within 24 hours.</small>
                    {error && <p role="alert" className="error-msg">{error}</p>}
                </div>
                <figure className="proof-example">
                    <small>EXPERIENCE</small><h2>Product Design Intern</h2>
                    <p><del>Was responsible for testing</del> checkout with 12 customers.</p>
                    <p>Tested checkout with 12 customers.</p>
                    <figcaption>A direct verb keeps the work and the evidence in focus.</figcaption>
                    <Swift/>
                </figure>
            </section>
            <AuthCard key={authKey} id="sign-in" initialRegister={register}/>
        </main>
    </div>
}
