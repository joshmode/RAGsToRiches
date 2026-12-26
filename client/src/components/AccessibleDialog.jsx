import { useEffect, useId, useRef } from "react"
import { X } from "lucide-react"

export function AccessibleDialog({ title, onClose, children, wide = false }) {
    const id = useId()
    const ref = useRef(null)
    useEffect(() => {
        const dialog = ref.current
        const previous = document.activeElement
        dialog.showModal()
        const first = dialog.querySelector("[data-initial]")
        first?.focus()
        return () => { dialog.close(); previous?.focus({ preventScroll: true }) }
    }, [])
    return <dialog className={wide ? "proof-dialog wide" : "proof-dialog"} ref={ref}
        aria-labelledby={id} onCancel={e => { e.preventDefault(); onClose() }}>
        <header className="proof-row"><h2 id={id}>{title}</h2>
            <button className="btn-ghost" aria-label="Close" onClick={onClose}><X size={18} /></button>
        </header>
        {children}
    </dialog>
}
