import { useDocumentDraft } from "./hooks/useDocumentDraft"
import { DraftComments } from "./components/AnnotationThread"
import { useReviewSession } from "./hooks/useReviewSession"
import { useEffect, useRef, useState } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { ArrowLeft, BarChart3, FileEdit, History, MessageSquareText } from "lucide-react"
import api from "./api/client"
import { pollJob } from "./api/jobs"
import { streamAnalysis } from "./api/stream"
import { useAuth } from "./context/AuthContext"
import { useNotifSummary } from "./hooks/useNotifSummary"
import { getError } from "./lib/errors"
import { RESUME_EXT_MIME } from "./lib/files"
import { kwFreqs } from "./lib/keywords"
import { isActionable, isFlagged } from "./lib/review"
import { attemptPath, readPath } from "./lib/routes"
import { ToastHost, toast } from "./components/Toast"
import { NotificationBadge } from "./components/NotificationBadge"
import { AnalysisRequiredGate } from "./components/AnalysisRequiredGate"
import { AppHeader, SubNav, TopNav } from "./components/AppChrome"
import { DeleteAccount } from "./components/DeleteAccount"
import { SessionJoin } from "./components/SessionJoin"
import { Landing } from "./views/Landing"
import { AnalysisSettings } from "./views/candidate/AnalysisSettings"
import { ResumeSetup } from "./views/candidate/ResumeSetup"
import { AnalysisProgress, advanceProgress } from "./views/candidate/AnalysisProgress"
import { ParsePreview } from "./views/candidate/ParsePreview"
import { AttemptBar } from "./components/AttemptBar"
import { AttemptHistory } from "./views/candidate/AttemptHistory"
import { RewriteReview } from "./views/candidate/RewriteReview"
import { ExtractedSections } from "./views/candidate/ExtractedSections"
import { DocumentGenerator } from "./views/candidate/DocumentGenerator"
import { Insights } from "./views/candidate/Insights"
import { FeedbackInbox } from "./views/candidate/FeedbackInbox"
import { JobFit } from "./views/candidate/JobFit"
import { MentorDashboard } from "./views/mentor/MentorDashboard"

// model is fixed per provider server-side now UI only picks the provider
const PROVIDER_OPTIONS = [
    { key: "default", label: "Default (Free)", byok: false },
    { key: "gemini", label: "Gemini (Own Key)", byok: true },
    { key: "claude", label: "Claude (Own Key)", byok: true },
    { key: "chatgpt", label: "ChatGPT (Own Key)", byok: true },
    { key: "local", label: "Local LLM", byok: false },
    { key: "demo", label: "Demo (offline sample answers)", byok: false },
]

// streamed so suggestions arrive batch by batch. /run and polling stay for a browser
// that can't read a response body as it arrives
async function runAnalysis(body, onEvent) {
    try {
        return await streamAnalysis(body, onEvent)
    } catch (err) {
        if (!String(err.message).includes("Streaming is not supported")) throw err
        const run = await api.post("/analysis/run", body)
        return await pollJob(run.data.job_id)
    }
}

// streamed rewrites arrive a batch at a time, in whatever order the batches finish.
// grouped back into resume order so a half-finished review still reads top to bottom
function groupRewrites(items, sections) {
    const grouped = {}
    for (const section of Object.keys(sections || {})) grouped[section] = []
    for (const item of items) (grouped[item.section] = grouped[item.section] || []).push(item)
    for (const list of Object.values(grouped)) list.sort((a, b) => (a.line_indices?.[0] ?? 0) - (b.line_indices?.[0] ?? 0))
    return grouped
}

function App() {
    const { user, loading, logout } = useAuth()
    const location = useLocation()
    const navigate = useNavigate()
    const route = readPath(location.pathname)
    const [provider, setProvider] = useState("default")
    const [useCritic, setUseCritic] = useState(false)
    const [localEndpoint, setLocalEndpoint] = useState("http://localhost:11434/api/chat")
    const [status, setStatus] = useState({})
    const [statusLoaded, setStatusLoaded] = useState(false)
    const [apiKey, setApiKey] = useState("")
    const [keyBusy, setKeyBusy] = useState(false)
    const [keyMessage, setKeyMessage] = useState("")
    const [file, setFile] = useState(null)
    // the file uploads and parses as soon as it's picked: { file, status, resumeId, parsed }
    const [upload, setUpload] = useState(null)
    const uploadRef = useRef(null)
    const [jobDescription, setJobDescription] = useState("")
    const [result, setResult] = useState(null)
    const [analysisId, setAnalysisId] = useState(null)
    const session = useReviewSession()
    const { decisions } = session
    const drafts=useDocumentDraft(user?.id,analysisId,location.pathname)
    const {docs,setDocs}=drafts
    const [loadingDocs,setLoadingDocs]=useState(false)
    const [docsError,setDocsError]=useState(false)
    async function loadDocuments(id) {
        setLoadingDocs(true)
        setDocsError(false)
        try {
            const {data}=await api.get("/generate/latest?analysis_id="+id)
            setDocs({cv:data.cv?.content || "",cover_letter:data.cover_letter?.content || ""})
            return data
        } catch { setDocsError(true) }
        finally { setLoadingDocs(false) }
    }
    const [busy, setBusy] = useState(false)
    // the stages the engine has reported, while an analysis runs
    const [progress, setProgress] = useState(null)
    // separate from the full analysis the two halves are very different requests
    const [quickBusy, setQuickBusy] = useState(false)
    const [error, setError] = useState("")
    const [history, setHistory] = useState([])
    // lifted out of JobMatching
    const [jobMatch, setJobMatch] = useState({ url: "", scraped: "", jobId: null, comparison: null, linkedinUrl: "", liProfile: null, company: "" })
    const [jmBusy, setJmBusy] = useState("")
    // openHistoryAttempt setFile()s the old resume just for the pdf
    const [restoring,setRestoring]=useState(false)
    const restoringRef = useRef(false)
    const [notifSummary, refreshNotifs] = useNotifSummary(!!user)
    const attemptId = analysisId || result?.analysis_id || null
    // fires on any attempt change, a no-op on a fresh one
    useEffect(() => {
        if (!analysisId) return
        api.post("/notifications/mark-read", { analysis_id: analysisId }).then(refreshNotifs).catch(() => {})
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [analysisId])
    // General mentor feedback has no analysis id, so it is only visible here.
    // Opening the Mentor tab acknowledges everything shown there.
    useEffect(() => {
        if (!user || route.screen !== "attempt" || route.tab !== "mentor" || !attemptId) return
        api.post("/notifications/mark-read", { all: true }).then(refreshNotifs).catch(() => {})
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user, route.screen, route.tab, attemptId])
    // Provider status arrives after the first paint. Showing a missing-key warning
    // before then points BYOK users at a form that may vanish a moment later.
    const providerMeta = PROVIDER_OPTIONS.find(p => p.key === provider)
    const visibleProviders = PROVIDER_OPTIONS.filter(p => (p.key !== "local" || status.localAllowed) && (p.key !== "demo" || status.demo))
    const needsKey = providerMeta?.byok && statusLoaded && status[provider] === false
    const fullName = result?.parsed_resume?.contact?.name || result?.contact?.name || ""
    const isCoverLetterOnlyAttempt = result?.attempt_type === "cover_letter_only"
    // suggestions are streaming in but nothing else exists yet
    const pending = !!result?.partial

    function refreshStatus() {
        return api.get("/settings/env-status").then(res => {
            setStatus(res.data)
            // no key for the free tier: start on the offline demo instead of a dead option
            if (res.data.default === false && res.data.demo) setProvider(p => (p === "default" ? "demo" : p))
        }).catch(() => setStatus({})).finally(() => setStatusLoaded(true))
    }

    useEffect(() => {
        if (!user) return
        refreshStatus()
        api.get("/analysis/history").then(res => setHistory(res.data)).catch(() => setHistory([]))
    }, [user])

    function changeSetup(change, value, { resetKey = false } = {}) {
        if (busy || quickBusy || restoringRef.current || !canLeave()) return
        session.begin()
        setResult(null)
        setAnalysisId(null)
        setDocs({cv:"",cover_letter:""})
        if (resetKey) {
            setKeyMessage("")
            setApiKey("")
        }
        change(value)
    }

    const mentorGuard=useRef(null)
    async function respondToMentor(item,status,send) {
        const replace=status==="accepted" && item.feedback_type!=="comment"
        if (replace && drafts.dirty() && !window.confirm("Save your draft and apply the mentor’s changes?")) return
        drafts.setGenerating(true)
        try {
            if (replace && !await drafts.flush()) throw new Error("Save your draft before applying this change.")
            const response=await send()
            const {document_type:type,content}=response.data
            if (replace && analysisId && item.analysis_id===analysisId && ["cv","cover_letter"].includes(type) && typeof content==="string")
                drafts.replace(type,content)
            await session.refreshFeedback()
            refreshNotifs()
            return response
        } finally { drafts.setGenerating(false) }
    }

    function canLeave() {
        if (mentorGuard.current && !mentorGuard.current()) return false
        if (restoringRef.current || busy || quickBusy || drafts.generating || loadingDocs || drafts.dirty()) {
            drafts.flush()
            toast("Finish saving your document before leaving this review.", "error")
            return false
        }
        return !session.blocked || window.confirm("Some decisions are still pending. Leave and discard unsaved changes?")
    }
    // A scraped job, comparison, LinkedIn preview, and its status are all for the
    // attempt on screen. Carrying them into a new attempt shows one job's fit
    // beside another job's resume.
    useEffect(() => {
        setJobMatch({ url: "", scraped: "", jobId: null, comparison: null, linkedinUrl: "", liProfile: null, company: "" })
        setJmBusy("")
    }, [analysisId])

    // one upload per file. the server keys it on the bytes, so the same file again
    // is a lookup, not a second parse
    function startUpload(picked) {
        const data = new FormData()
        data.append("file", picked)
        const entry = { file: picked, failed: false }
        entry.promise = api.post("/analysis/upload", data).then(res => {
            const done = { file: picked, status: "done", resumeId: res.data.resume_id, parsed: res.data.parsed }
            if (uploadRef.current === entry) setUpload(done)
            return done
        }, err => {
            entry.failed = true
            if (uploadRef.current === entry) setUpload({ file: picked, status: "failed", error: getError(err) })
            throw err
        })
        uploadRef.current = entry
        setUpload({ file: picked, status: "uploading" })
        return entry.promise
    }

    // the upload for a file, retried if it failed
    function uploaded(target = file) {
        const entry = uploadRef.current
        if (entry?.file === target && !entry.failed) return entry.promise
        return startUpload(target)
    }

    useEffect(() => {
        if (!file) { uploadRef.current = null; setUpload(null); return }
        if (uploadRef.current?.file !== file) startUpload(file).catch(() => {})
    }, [file])

    async function saveKey() {
        setKeyBusy(true)
        setKeyMessage("")
        try {
            await api.post("/settings/api-key", { provider, key: apiKey })
            setStatus({ ...status, [provider]: true })
            setApiKey("")
        } catch (err) { setKeyMessage(getError(err)) } finally { setKeyBusy(false) }
    }

    async function removeKey() {
        setKeyBusy(true)
        setKeyMessage("")
        try {
            await api.delete(`/settings/api-key/${provider}`)
            setStatus({ ...status, [provider]: false })
        } catch (err) { setKeyMessage(getError(err)) } finally { setKeyBusy(false) }
    }

    // jdOverride reruns against job matching's scraped jd. the review opens on the
    // first streamed batch, at /attempts/new/..., and the url gets the id once it's saved
    async function analyse(jdOverride, { landOn = { tab: "review" }, fileOverride, providerOverride } = {}) {
        const target = fileOverride || file
        if (!target || !canLeave()) return null
        const token = session.begin()
        setDocs({cv:"",cover_letter:""})
        const jd = jdOverride !== undefined ? jdOverride : jobDescription
        const chosen = providerOverride || provider
        setBusy(true)
        setError("")
        setResult(null)
        setAnalysisId(null)
        setProgress({ stage: "uploading", startedAt: Date.now(), withJd: Boolean(jd.trim()) })
        try {
            const { resumeId, parsed } = await uploaded(target)
            const base = { parsed_resume: parsed, job_description: jd, raw_text: parsed.raw_text }
            let opened=false
            const streamed = []
            const completed = await runAnalysis({
                resume_id: resumeId,
                job_description: jd,
                provider: chosen,
                use_critic: useCritic,
                local_endpoint: chosen === "local" ? localEndpoint : "",
            }, event => {
                setProgress(prev => advanceProgress(prev, event))
                if (event.stage !== "chunk" || !event.rewrites?.length) return
                streamed.push(...event.rewrites)
                // the review opens on the first batch and fills in as the rest land
                if (!session.isCurrent(token)) return
                const partial = { ...base, contact: parsed.contact, sections: parsed.sections, rewrites: groupRewrites(streamed, parsed.sections), partial: true }
                session.stage(partial)
                setResult(partial)
                if (landOn && !opened && session.snapshot().rows.length) {
                    opened=true
                    navigate(attemptPath(null, landOn.tab, landOn.sub))
                }
            })
            if (!session.isCurrent(token)) return null
            const newResult = { ...completed, ...base }
            setResult(newResult)
            setAnalysisId(completed.analysis_id)
            const hydrated = session.hydrate(newResult, completed.analysis_id, token)
            // the streamed attempt's url takes its id, on whichever tab is open now
            const here = readPath(window.location.pathname)
            if (here.screen === "attempt" && here.id === null) navigate(attemptPath(completed.analysis_id, here.tab, here.sub), { replace: true })
            else if (!opened && (landOn || here.screen==="attempt")) navigate(attemptPath(completed.analysis_id, landOn?.tab || "review", landOn?.sub))
            // only sync an override back
            if (jdOverride !== undefined) setJobDescription(jd)
            // restore docs already generated for this analysis so tabs don't wipe them
            const existing=await loadDocuments(completed.analysis_id)
            const ready = await hydrated
            api.get("/analysis/history").then(res=>setHistory(res.data)).catch(()=>{})
            return { analysisId: completed.analysis_id, result: newResult, ready:existing && ready, hasCV:!!existing?.cv?.content }
        } catch (err) { setError(getError(err)); return null } finally { setBusy(false); setProgress(null) }
    }

    // not analyse()'s path one synchronous llm call
    async function generateCoverLetterOnly() {
        if (!file || !canLeave()) return null
        setQuickBusy(true)
        setError("")
        try {
            const { resumeId, parsed } = await uploaded()
            const gen = await api.post("/analysis/quick-cover-letter", {
                resume_id: resumeId,
                resume_json: parsed,
                job_description: jobDescription,
                provider,
                local_endpoint: provider === "local" ? localEndpoint : "",
            })
            const newResult = {
                ...gen.data.results, parsed_resume: parsed, job_description: jobDescription, raw_text: parsed.raw_text,
            }
            setResult(newResult)
            setAnalysisId(gen.data.analysis_id)
            session.hydrate(newResult,gen.data.analysis_id,session.begin())
            setDocsError(false)
            setDocs({ cv: "", cover_letter: gen.data.cover_letter_text || "" })
            navigate(attemptPath(gen.data.analysis_id, "documents", "cover-letter"))
            const hist = await api.get("/analysis/history")
            setHistory(hist.data)
            return { analysisId: gen.data.analysis_id, result: newResult }
        } catch (err) { setError(getError(err)); return null } finally { setQuickBusy(false) }
    }

    // lands a past attempt like a fresh one incl the exact resume it came from.
    // stay: the url already names it, as after a refresh
    async function openHistoryAttempt(id, { stay = false } = {}) {
        setError("")
        if (restoringRef.current || busy || quickBusy || !canLeave()) {
            if (stay && result) navigate(attemptPath(attemptId),{replace:true})
            return
        }
        restoringRef.current = true
        setRestoring(true)
        try {
            const res = await api.get(`/analysis/${id}`)
            const resultsData = res.data.results || {}
            const newResult = {
                ...resultsData,
                attempt_type: res.data.attempt_type,
                analysis_id: res.data.id,
                resume_id: res.data.resume_id,
                raw_text: resultsData.raw_text || resultsData.parsed_resume?.raw_text || "",
            }
            // never persisted for these so need to derive
            if (!newResult.keyword_frequencies && newResult.strong_matches) {
                newResult.keyword_frequencies = kwFreqs(newResult.strong_matches, newResult.raw_text)
            }

            try {
                const resumesList = await api.get("/analysis/resumes")
                const meta = resumesList.data.find(r => r.id === res.data.resume_id)
                const filename = meta?.filename || "resume"
                const ext = filename.slice(filename.lastIndexOf(".") + 1).toLowerCase()
                const fileRes = await api.get(`/analysis/resumes/${res.data.resume_id}/file`, { responseType: "blob" })
                const restored = new File([fileRes.data], filename, { type: RESUME_EXT_MIME[ext] || "application/octet-stream" })
                // already on the server, so re-analysing it doesn't upload it again
                const done = { file: restored, status: "done", resumeId: res.data.resume_id, parsed: resultsData.parsed_resume }
                uploadRef.current = { file: restored, failed: false, promise: Promise.resolve(done) }
                setUpload(done)
                setFile(restored)
            } catch {
                uploadRef.current = null
                setFile(null)
                setUpload(null)
            }

            setResult(newResult)
            setAnalysisId(res.data.id)
            // Do not let DocumentGenerator autosave the previous attempt's text
            // while this attempt's saved documents are still loading.
            setDocs({ cv: "", cover_letter: "" })
            setJobDescription(newResult.job_description || "")
            await session.hydrate(newResult, id, session.begin())
            await loadDocuments(id)
            if (!stay) {
                const coverLetterOnly = res.data.attempt_type === "cover_letter_only"
                navigate(attemptPath(res.data.id, coverLetterOnly ? "documents" : "review", coverLetterOnly ? "cover-letter" : ""))
            }
        } catch (err) {
            setError(getError(err))
            if (stay) navigate("/", { replace: true })
        } finally { restoringRef.current = false;setRestoring(false) }
    }

    // jd-only, so nothing reruns
    async function refreshJobDescription(jdText, { company: companyOverride } = {}) {
        const id = analysisId || result?.analysis_id
        if (!id) return { ok: false, error: "No active attempt to update." }
        if (docs.cover_letter && !window.confirm("Replace the current cover letter and update job coverage?")) return {ok:false,error:"No changes made."}
        drafts.setGenerating(true)
        try {
            if (!await drafts.flush()) return {ok:false,error:"Save the current document first."}
            const payload = { job_description: jdText, provider, local_endpoint: localEndpoint }
            const companyToSend = companyOverride ?? (jdText===result.job_description ? result.company : "")
            if (companyToSend) payload.company = companyToSend
            const res = await api.post(`/analysis/${id}/refresh-jd`, payload)
            const updated = { ...result, ...res.data.results, company:res.data.results?.company || companyToSend }
            setResult(updated)
            drafts.replace("cover_letter",res.data.cover_letter_text || "")
            setJobDescription(jdText)
            return { ok: true }
        } catch (err) {
            return { ok: false, error: getError(err) }
        } finally { drafts.setGenerating(false) }
    }

    // the scraped jd goes active but nothing about the attempt is rerun
    async function generateCoverLetterFromJobMatch(jdText) {
        setJmBusy("cover-letter")
        try {
            const { ok, error } = await refreshJobDescription(jdText,{company:jobMatch.company})
            if (ok) {
                toast("Cover letter generated from Job Fit")
                navigate(attemptPath(attemptId, "documents", "cover-letter"))
            } else {
                toast(error, "error")
            }
        } finally {
            drafts.setGenerating(false)
            setJmBusy("")
        }
    }

    // the one place a job matching jd replaces the whole attempt
    async function generateCVFromJobMatch(jdText) {
        setJmBusy("cv")
        try {
            const landed = await analyse(jdText, { landOn: null })
            if (!landed) return // analyse() already surfaced the error
            // flagged rewrites claim what the original doesn't, so they stay out of a
            // cv nobody has reviewed yet
            const items = Object.values(landed.result.rewrites || {}).flat().filter(isActionable)
            const flagged = items.filter(item=>isFlagged(item) && !landed.ready?.decisions[item.id]).length
            if (!landed.ready || landed.ready.status !== "saved" || landed.ready.feedbackError || landed.ready.reopened.length) {
                navigate(attemptPath(landed.analysisId))
                toast("Review the new attempt before generating the CV.", "error")
                return
            }
            if (landed.hasCV && !window.confirm("Replace the CV already saved for this job?")) { navigate(attemptPath(landed.analysisId,"documents","cv"));return }
            drafts.setGenerating(true)
            if (!await session.bulk()) { navigate(attemptPath(landed.analysisId)); return }
            const acceptAll = session.snapshot().decisions
            const res = await api.post("/generate/cv", {
                resume_json: landed.result.parsed_resume,
                job_description: jdText,
                provider, local_endpoint: localEndpoint,
                analysis_id: landed.analysisId,
                rewrite_suggestions: landed.result.rewrites,
                rewrite_decisions: acceptAll,
                acc_map: {},
            })
            setDocs(prev=>({...prev,cv:res.data.cv_text}))
            toast(flagged
                ? `Tailored CV generated. ${flagged} flagged suggestion${flagged === 1 ? " was" : "s were"} left out, review ${flagged === 1 ? "it" : "them"} under Review`
                : "New attempt analysed and Tailored CV generated from Job Fit")
            navigate(attemptPath(landed.analysisId, "documents", "cv"))
        } catch (err) {
            toast(getError(err), "error")
        } finally {
            drafts.setGenerating(false)
            setJmBusy("")
        }
    }

    // the landing page's "try a sample": the bundled resume and job ad, on the
    // offline demo when it's switched on so it needs no key at all
    const sampleRef = useRef(false)
    async function trySample() {
        try {
            const [pdf, jd] = await Promise.all([
                fetch("/sample-resume.pdf").then(res => res.blob()),
                fetch("/sample-job.txt").then(res => res.text()),
            ])
            const sample = new File([pdf], "sample-resume.pdf", { type: "application/pdf" })
            const chosen = status.demo ? "demo" : provider
            setProvider(chosen)
            setJobDescription(jd)
            setFile(sample)
            navigate("/", { replace: true })
            await analyse(jd, { fileOverride: sample, providerOverride: chosen })
        } catch (err) {
            setError(getError(err))
        } finally {
            sampleRef.current = false
        }
    }

    // This hook must run before the early returns above, or signing in changes
    // the number of hooks between renders and React tears the tree down.
    const [deleting, setDeleting] = useState(false)
    const isCandidate = user?.role === "candidate"
    function accountDeleted() {
        setDeleting(false)
        navigate("/", { replace: true, state: { notice: user?.is_guest ? "Your guest session and everything in it have been deleted." : "Your account and everything in it have been deleted." } })
        logout()
    }
    const deleteDialog = deleting && <DeleteAccount user={user} onClose={() => setDeleting(false)} onDeleted={accountDeleted} />

    useEffect(() => {
        if (!isCandidate || route.screen !== "sample" || !statusLoaded || sampleRef.current) return
        sampleRef.current = true
        trySample()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isCandidate, route.screen, statusLoaded])

    // an attempt's url opens that attempt, after a refresh or from a link. not while
    // another one is opening, its url only changes once it has loaded
    const [opening, setOpening] = useState(null)
    useEffect(() => {
        if (!isCandidate || route.screen !== "attempt" || busy || restoringRef.current) return
        if (route.id === null) {
            // a streamed attempt that isn't in memory any more
            if (!result) { setError("This temporary review is no longer available. Start again or check Past attempts."); navigate("/", { replace: true }) }
            return
        }
        if (attemptId === route.id || opening === route.id) return
        setOpening(route.id)
        openHistoryAttempt(route.id, { stay: true }).finally(() => setOpening(null))
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isCandidate, route.screen, route.id, attemptId, busy])

    // until the server says whose cookie this is, so a signed-in user doesn't see the landing flash
    if (loading) return <div className="app-loading" aria-busy="true" />
    if (!user) return <Landing />

    // mentors land in their workspace
    if (!isCandidate) {
        return <>
            <ToastHost />
            <AppHeader user={user} onLogout={() => { if (canLeave()) logout() }} onDeleteAccount={() => setDeleting(true)} />
            <main id="content" tabIndex={-1} className="app-container"><MentorDashboard guard={mentorGuard} /></main>
            {deleteDialog}
        </>
    }

    const inAttempt = route.screen === "attempt" && !!result
    const gate = (icon, message, landOn) => <AnalysisRequiredGate icon={icon} busy={busy} message={message} onAnalyse={() => analyse(undefined, { landOn })} />

    function renderTab() {
        if (quickBusy || restoring) return <p role="status">{quickBusy?"Preparing your cover letter…":"Opening attempt…"}</p>
        if (route.tab === "review") {
            return <>
                {route.sub && <SubNav attemptId={attemptId} tab="review" current={route.sub} />}
                {route.sub === "sections"
                    ? <ExtractedSections result={result} />
                    : isCoverLetterOnlyAttempt
                        ? <><h2 className="view-title">Review Suggestions</h2>{gate(MessageSquareText, "This attempt only generated a Cover Letter - run a full analysis on the same resume to get rewrite suggestions.", { tab: "review" })}</>
                        : <RewriteReview onRetry={()=>analyse()} result={result} file={file} session={session} analysisId={pending ? null : analysisId} pending={pending} />}
            </>
        }
        if (pending) return <div className="card muted">This fills in when the analysis finishes. Suggestions are already arriving under Review.</div>
        if (route.tab === "job-fit") {
            return <JobFit result={result} session={session} jobMatching={{
                provider, localEndpoint, jobMatch, setJobMatch,
                onReanalyse: jd => analyse(jd),
                onGenerateCV: jd => generateCVFromJobMatch(jd),
                onGenerateCoverLetter: jd => generateCoverLetterFromJobMatch(jd),
                blocked: session.blocked || session.needsReview || !file || docsError || drafts.generating || loadingDocs, analysing: busy, busyAction: jmBusy,
            }} />
        }
        if (route.tab === "documents") {
            if (loadingDocs || busy) return <p role="status">Opening saved documents…</p>
            if (docsError) return <p role="alert">Couldn’t load your saved documents. <button className="btn-ghost" onClick={()=>loadDocuments(analysisId)}>Retry</button></p>
            if (isCoverLetterOnlyAttempt && route.sub!=="cover-letter") return <>
                <SubNav attemptId={attemptId} tab="documents" current={route.sub}/>
                {gate(FileEdit,"A tailored CV needs a full résumé analysis.",{tab:"documents",sub:"cv"})}
            </>
            return <DocumentGenerator blocked={session.blocked || session.needsReview || busy} type={route.sub} result={result} provider={provider}
                localEndpoint={localEndpoint} decisions={decisions} analysisId={analysisId} drafts={drafts} session={session}
                fullName={fullName} company={result.company}
                onChangeJobDescription={route.sub==="cover-letter" ? refreshJobDescription : undefined}/>
        }
        if (route.tab === "progress") {
            return <>
                {isCoverLetterOnlyAttempt
                    ? <><h2 className="view-title">Progress</h2>{gate(BarChart3, "Score trends, job fit and section-strength insights need a full resume analysis.", { tab: "progress" })}</>
                    : <Insights result={result} history={history} decisions={Object.fromEntries(Object.entries(decisions).filter(([id])=>!session.overridden.has(id)))} />}
                <AttemptHistory compact history={history} onOpenAttempt={openHistoryAttempt} unreadById={notifSummary.by_analysis_id} />
            </>
        }
        return <>
            <FeedbackInbox analysisId={attemptId} attemptType={result?.attempt_type} unreadByType={notifSummary.by_attempt_type} blocked={pending || loadingDocs || drafts.generating || busy || quickBusy || restoring} onStatus={respondToMentor} />
            <SessionJoin />
        </>
    }

    return <>
        <ToastHost />
        <AppHeader user={user} onLogout={() => { if (canLeave()) logout() }} onDeleteAccount={() => setDeleting(true)}>
            {inAttempt && <TopNav attemptId={attemptId} badges={{ mentor: notifSummary.unread_total }} />}
        </AppHeader>
        {deleteDialog}
        <main id="content" tabIndex={-1} className="app-container">
            {["cv","cover_letter"].map(type=>{
                const status=drafts.status(type)
                if (status!=="error" && status!=="empty") return null
                return <div className="save-report" role="alert" key={type}>
                    {type==="cv"?"CV":"Cover letter"} · {status==="empty"?"An empty draft cannot be saved. Add text to continue.":"Save failed. Your draft is still here."}
                    {status==="error" && <button className="btn-ghost" onClick={()=>drafts.retry(type)}>Retry save</button>}
                    <Link to={attemptPath(analysisId,"documents",type==="cv"?"cv":"cover-letter")}>Open draft</Link>
                </div>
            })}
            {error && <div className="warning-strip" role="alert">{error}
                {pending && !busy && <p>This partial review could not be saved. Retrying starts a new review. <button className="btn-ghost" onClick={()=>analyse()}>Retry analysis</button></p>}
            </div>}
            {inAttempt && session.needsReview && route.tab!=="review" && <p role="status"><Link to={attemptPath(attemptId)}>Check changed suggestions in Review</Link> before generating documents.</p>}
            {inAttempt && (session.feedbackError || ["unsaved","load-error"].includes(session.status)) && <div className="save-report" role="status">
                {session.status==="load-error" ? "Couldn’t load prior decisions. Changes are paused." : session.status==="unsaved" ? "Unsaved decisions" : ""}
                {["unsaved","load-error"].includes(session.status) && <button className="btn-ghost" onClick={session.retry}>Retry</button>}
                {session.feedbackError && <>Mentor feedback unavailable. <button className="btn-ghost" onClick={()=>session.refreshFeedback()}>Retry feedback</button></>}
            </div>}
            {progress && inAttempt && <AnalysisProgress progress={progress} />}

            {route.screen === "history" && (busy || quickBusy ? <p role="status">Finish the current analysis before opening another review.</p> : <AttemptHistory history={history} onOpenAttempt={id => openHistoryAttempt(id)} unreadById={notifSummary.by_analysis_id} />)}

            {inAttempt && <>
                <AttemptBar result={result} history={history} file={file} attemptId={attemptId} />
                <div className="workspace-main" key={route.tab + route.sub + (attemptId ?? "new")}>{renderTab()}</div>
            </>}

            {route.screen === "attempt" && !result && <p className="muted opening-attempt" role="status">Opening the attempt…</p>}

            {(route.screen === "setup" || route.screen === "sample") && <>
                <div className="setup-history"><Link to="/history"><History size={16}/> Past attempts <NotificationBadge count={notifSummary.unread_total}/></Link></div>
                {result && !busy && !quickBusy && <p className="setup-back"><Link to={attemptPath(attemptId, "review")}><ArrowLeft size={14} aria-hidden="true" /> Back to the open attempt</Link></p>}
                <ResumeSetup file={file} setFile={f=>changeSetup(setFile,f)} jobDescription={jobDescription} setJobDescription={setJobDescription}
                    onAnalyse={() => analyse()} onQuickCoverLetter={generateCoverLetterOnly} busy={busy} quickBusy={quickBusy}
                    needsKey={needsKey || !statusLoaded || keyBusy} upload={upload} guest={user.is_guest}
                    preview={<ParsePreview upload={upload} retry={() => startUpload(file).catch(() => {})}/>}
                    settings={<AnalysisSettings {...{ provider, setProvider:v=>changeSetup(setProvider,v,{resetKey:true}), visibleProviders, useCritic, setUseCritic:v=>changeSetup(setUseCritic,v), localEndpoint, setLocalEndpoint, providerMeta, status, keyBusy, removeKey, apiKey, setApiKey, saveKey, keyMessage, needsKey }} />} />
                {progress && <AnalysisProgress progress={progress} />}
                {!result && !busy && <details className="card"><summary>Mentor Feedback &amp; Review Sessions<NotificationBadge count={notifSummary.unread_total} /></summary><div className="prelim-panels"><SessionJoin /><FeedbackInbox showTitle={false} unreadByType={notifSummary.by_attempt_type} blocked={pending || loadingDocs || drafts.generating || busy || quickBusy || restoring} onStatus={respondToMentor} /></div></details>}
            </>}
        </main>
    </>
}

// everything in the workspace belongs to one user, so another sign-in starts it afresh
function AppForUser() {
    const { user } = useAuth()
    const [cache] = useState(()=>new WeakMap())
    if (!user) return <App key="signed-out" />
    if (!cache.has(user)) cache.set(user,new Map())
    return <DraftComments.Provider value={cache.get(user)}><App key={user.id}/></DraftComments.Provider>
}

export default AppForUser
