import { useEffect, useState } from "react"
import { AccessibleDialog } from "../../components/AccessibleDialog"

export function MentorSource({children,title}) {
    const [compact,setCompact]=useState(()=>window.matchMedia("(max-width: 1099px)").matches)
    const [open,setOpen]=useState(false)
    useEffect(()=>{
        const media=window.matchMedia("(max-width: 1099px)")
        function resize(){setCompact(media.matches);setOpen(false)}
        media.addEventListener("change",resize)
        return ()=>media.removeEventListener("change",resize)
    },[])
    if(!compact) return children
    return <>
        <button className="btn-secondary" onClick={()=>setOpen(true)}>View source</button>
        {open && <AccessibleDialog wide title={title} onClose={()=>setOpen(false)}>{children}</AccessibleDialog>}
    </>
}
