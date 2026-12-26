import { useState } from "react"
import { Link } from "react-router-dom"
import { ChevronDown, FileText } from "lucide-react"
import { attemptPath } from "../lib/routes"
import { AccessibleDialog } from "./AccessibleDialog"
import { ResultsSidebar } from "../views/candidate/ResultsSidebar"

export function AttemptBar({file,result,history,attemptId,children}) {
    const [panel,setPanel] = useState("")
    const total = result.score?.total ?? (typeof result.score === "number" ? result.score : null)
    const close = () => setPanel("")
    return <div className="proof-bar">
        <button className="btn-ghost file-menu" onClick={() => setPanel("file")} aria-haspopup="dialog">
            <FileText size={18}/><span>{file?.name || "Current résumé"}</span><ChevronDown size={15}/>
        </button>
        {result.attempt_type !== "cover_letter_only" && <button className="btn-ghost score-link" onClick={() => setPanel("score")}>
            Original score <strong>{result.partial ? "Pending" : total == null ? "—" : total + "/100"}</strong>
        </button>}
        {children}
        {panel === "file" && <AccessibleDialog title="Résumé options" onClose={close}>
            <nav className="file-options" onClick={close}>
                <Link to="/">Change résumé, job or provider</Link>
                <Link to={attemptPath(attemptId,"review","sections")}>Extracted sections</Link>
                <Link to="/history">Past attempts</Link>
            </nav>
        </AccessibleDialog>}
        {panel === "score" && <AccessibleDialog title="Original score" onClose={close}>
            <ResultsSidebar result={result} history={history} attemptId={attemptId}/>
        </AccessibleDialog>}
    </div>
}
