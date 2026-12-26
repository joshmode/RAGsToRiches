import { useState } from "react"
import { setupState } from "../../lib/setupState"
import { Swift } from "../../components/Swift"
import { ArrowRight, CheckCircle2, File as FileIcon, RotateCw, Trash2 } from "lucide-react"
import { useDropzone } from "react-dropzone"
import { formatFileSize } from "../../lib/format"

export function ResumeSetup({ file, setFile, jobDescription, setJobDescription, onAnalyse, onQuickCoverLetter, busy, quickBusy, preview, settings, upload, guest, needsKey }) {
    // analysis.js accepts .doc but this didn't
    const [rejectionError, setRejectionError] = useState("")
    const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
        multiple: false, disabled: busy || quickBusy,
        noClick: !!file,
        noKeyboard: !!file,
        accept: {
            "application/pdf": [".pdf"],
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
            "application/vnd.oasis.opendocument.text": [".odt"],
            "text/plain": [".txt", ".md"],
            "application/zip": [".zip"],
        },
        onDrop: (accepted, rejections) => {
            setRejectionError(rejections.length ? "That file type isn't supported. Please upload a PDF, DOCX, ODT, TXT, MD, or ZIP file. Legacy .doc files must be saved as .docx first." : "")
            if (accepted.length) setFile(accepted[0])
        },
    })

    const {disabled,mode} = setupState({file,needsKey,busy,quickBusy,uploading:upload?.status === "uploading"})
    return <section className="setup-desk">
        <div>
            <h1 className="paper-title">Start a <span className="ink-line">review.</span></h1>
            <p>Bring a résumé. Add a job ad if you want to tailor it.</p>
            <Swift sheet/>
        </div>
        <fieldset disabled={busy || quickBusy}>
            <h2>Your résumé</h2>
            <p className="muted">Selecting a file uploads it for parsing. {guest && "Guests can’t sign back in. Guest data is deleted within 24 hours."}</p>
            <p className="formats">PDF, DOCX, ODT, TXT, MD or LinkedIn ZIP</p>
            <div {...getRootProps(file ? {} : {role:"button", "aria-label":"Choose a résumé"})} className={`dropzone ${isDragActive ? "active" : ""} ${file ? "has-file" : ""}`}>
                <input {...getInputProps()} />
                {file ? (
                    <div className="upload-card">
                        <span className="upload-card-icon"><FileIcon size={20} /></span>
                        <div className="upload-card-info">
                            <span className="upload-card-name" title={file.name}>{file.name}</span>
                            <span className="upload-card-meta"><CheckCircle2 size={12} /> {formatFileSize(file.size)}</span>
                        </div>
                        <div className="upload-card-actions">
                            <button type="button" className="btn-ghost btn-small" onClick={open}><RotateCw size={13} /> Replace</button>
                            <button type="button" className="upload-card-remove" onClick={() => setFile(null)} title="Remove file" aria-label="Remove file"><Trash2 size={15} /></button>
                        </div>
                    </div>
                ) : "Drop your resume here, or click to upload"}
            </div>
            {rejectionError && <p role="alert" className="error-msg">{rejectionError}</p>}
            {file && preview}
            <label className="job-label" htmlFor="job">Job description <small>Optional</small></label>
            <textarea id="job" className="input-field" value={jobDescription} onChange={e => setJobDescription(e.target.value)} placeholder="Paste a job ad here"/>
            {settings}
            <div className="proof-actions">
                <button className="btn-primary" disabled={disabled} onClick={onAnalyse}>
                    {mode === "analysing" ? "Analysing…" : mode === "reading" ? "Reading…" : "Review my résumé"} <ArrowRight size={18}/>
                </button>
                <button className="btn-ghost" disabled={disabled} onClick={onQuickCoverLetter}>{quickBusy ? "Writing…" : "Cover letter only"}</button>
            </div>
            <small>Cover letter only skips scoring and rewrite suggestions.</small>
        </fieldset>
    </section>
}
