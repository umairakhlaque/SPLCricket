import type {PointerEvent} from "react"
import {timingCue} from "../../games/spl-t20-cricket/src/controls"
export function ShotClock({offset,assist,result}:{offset:number|null;assist:boolean;result:string}){
const cue=timingCue(offset??0)
const feedback=!!result
return <div role="region" className="shotclock" aria-label="Shot timing">
<div><span>{assist?"AUTO":"MANUAL"} · TIMING</span><b>{feedback?offset===null?"No shot":cue.label:"Watch the ball"}</b></div>
<div className="rail9">{offset!==null&&<span style={{left:cue.position+"%"}}/>}</div>
<div className="legend9"><span>Early</span><span>On time</span><span>Late</span></div>
{feedback&&<div className="outcome9" role="status"><span>{result}</span><b>{offset===null?"—":(cue.ms>0?"+":"")+cue.ms+" ms"}</b></div>}
</div>
}
export function Compass({angle,onAim}:{angle:number;onAim?:(angle:number)=>void}){
// Drag anywhere on the dial to aim. Up is straight back past the bowler.
const drag=(e:PointerEvent<SVGSVGElement>)=>{if(!onAim||(e.type==="pointermove"&&!e.buttons))return;const b=e.currentTarget.getBoundingClientRect(),x=e.clientX-b.left-b.width/2,y=e.clientY-b.top-b.height/2;if(Math.hypot(x,y)<b.width*.08)return;if(e.type==="pointerdown")try{e.currentTarget.setPointerCapture(e.pointerId)}catch{}onAim(Math.atan2(x,-y))}
return <svg className="wheel" onPointerDown={drag} onPointerMove={drag} viewBox="0 0 120 120" role="img" aria-label={"Shot direction "+Math.round(angle*180/Math.PI)+" degrees"}>
<defs><radialGradient id="dial9"><stop stopColor="#12506a"/><stop offset="1" stopColor="#08192f"/></radialGradient>
<linearGradient id="beam9" x2="0" y2="1"><stop stopColor="#4dffd5" stopOpacity=".58"/><stop offset="1" stopColor="#40ffcb" stopOpacity="0"/></linearGradient></defs>
<circle cx="60" cy="60" r="59" fill="url(#dial9)" stroke="#6590ad"/>
<circle cx="60" cy="60" r="35" fill="none" stroke="#578396" strokeDasharray="2 4"/>
{Array.from({length:48},(_,i)=><path key={i} transform={'rotate('+7.5*i+' 60 60)'} d={i%6?'M60 5v3':'M60 4v8'} stroke={i%6?'#51768a':'white'} strokeWidth={i%6?1:2}/>)}
<g transform={'rotate('+angle*180/Math.PI+' 60 60)'}>
<path d="M60 60 42 12Q60 4 78 12Z" fill="url(#beam9)"/>
<path d="M60 8 71 34 60 28 49 34Z" fill="#5effd8" stroke="#d7fff4" strokeWidth="1.5" strokeLinejoin="round"/>
<path d="M60 28V60" stroke="#aaffed" strokeWidth="3"/></g>
<circle cx="60" cy="60" r="6" fill="#fff" stroke="#0c3444" strokeWidth="2"/>
</svg>
}
