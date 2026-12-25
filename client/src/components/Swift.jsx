import { useId } from "react"

// Folded paper, flight path and a two-colour stipple printed in the accent ink.
export function Swift({sheet = false}) {
    const dots = useId()
    return <svg className="swift" viewBox="0 0 440 410" aria-hidden="true" fill="currentColor">
        <defs><pattern id={dots} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(22)">
            <circle cx="1" cy="1" r=".93"/>
        </pattern></defs>
        <path d="M23 345C321 482 446 204 150 161S184 18 290 72" fill="none" stroke="currentColor" strokeDasharray="1 7" strokeLinecap="round" strokeWidth="2"/>
        {sheet && <g>
            <path d="M13 371L180 374 328 110Z" opacity=".16"/>
            <path d="M13 371L100 191Q263 173 343 83Q222 303 13 371" fill="var(--c-bg)" stroke="currentColor"/>
            <path fill={'url(#'+dots+')'} d="M13 371Q191 324 238 231Q237 316 120 365L182 376Z"/>
            <path d="M13 371Q127 352 175 296Q124 361 13 371"/>
            <g transform="matrix(1,-.22,-.45,1,110,238)">
                <text fontSize="29" fontFamily="Georgia,serif" fontStyle="italic">Résumé</text>
                {[92,111,70,79,54].map((w,i) => <rect key={i} width={w} height={i ? 2 : 5} y={19+i*10}/>)}
            </g>
        </g>}
        <path d="M165 12L319 36 358 87 302 82Z"/>
        <path d="M165 12L294 52 244 52Z" fill="var(--c-bg)" opacity=".6"/>
        <path d="M95 189L354 57Q382 39 401 60L426 72 393 71Q353 123 281 133L132 217 259 120Z"/>
        <path d="M354 57L259 120 132 217 300 125Z" fill="var(--c-bg)" opacity=".35"/>
        <path d="M165 12L319 36 358 87 290 56Z" fill={'url(#'+dots+')'} stroke="var(--c-bg)" strokeWidth="1"/>
        <path d="M364 67L306 113 256 125Z" fill="var(--c-bg)" opacity=".65"/>
        <circle cx="387" cy="58" r="2.4" fill="var(--c-bg)"/>
    </svg>
}
