import { useEffect } from 'react'
import { useStudio, initialPose, type Mode, type Vector } from '../../store/useStudioStore'
import { useLayout } from '../../store/useLayoutStore'
const sliders = [
  ['altitude','Altitude',0.6,2],
  ['speed','Playback',0.2,2],
  ['light','Sunlight',0,6]
] as const

const modes = [['translate','Move','W'],['rotate','Rotate','E'],['scale','Scale','R']] as const

function select(mode:Mode){
  useStudio.getState().update({mode,selected:true,playing:false})
}

export default function Inspector(){
  useEffect(()=>{
    function keys(event:KeyboardEvent){
      if(event.metaKey || event.ctrlKey || event.altKey || event.target instanceof HTMLInputElement) return
      const item=modes.find(m=>m[2]===event.key.toUpperCase())
      if(item) select(item[0])
      if(event.key==='Escape') useStudio.getState().update({selected:false})
    }
    window.addEventListener('keydown',keys)
    return ()=>window.removeEventListener('keydown',keys)
  },[])
  const state=useStudio()
  // Keep this component mounted when collapsed because it owns the W/E/R shortcuts.
  const collapsed=useLayout(s=>s.collapsed.inspector)
  const {mode,pose,selected,playing,update}=state
  const factor=mode==='rotate'?180/Math.PI:1
  const limit=mode==='translate'?5:mode==='rotate'?180:5
  return <aside id="panel-inspector" className="inspector studio-inspector" inert={collapsed}><h2>Inspector</h2>
    <div className="tools">
      {modes.map(([id,name,key])=><button key={id} onClick={()=>select(id)}
        aria-pressed={selected && mode===id} className={selected && mode===id?'active':''}>
        {name}<kbd>{key}</kbd></button>)}
    </div>
    {selected ? <div className="pose">
      <small>SKIMMER　/　{mode==='translate'?'OFFSET':mode==='rotate'?'DEGREES':'SCALE'}</small>
      {pose[mode].map((v,i)=><label key={i}>{'XYZ'[i]}
        <input type="range" min={mode==='scale'?.1:-limit} max={limit}
          step={mode==='rotate'?1:.01} value={v*factor} disabled={playing}
          onChange={event=>{
            const vector:Vector=[...pose[mode]]
            vector[i]=event.target.valueAsNumber/factor
            update({pose:{...pose,[mode]:vector}})
          }}/>
        <output>{(v*factor).toFixed(2)}</output>
      </label>)}
      <button onClick={()=>update({pose:initialPose})}>Reset object</button>
      <button onClick={()=>update({selected:false})}>Done</button>
    </div> : <p>คลิกยานหรือเลือกเครื่องมือเพื่อแก้ไข</p>}
    {sliders.map(([key,name,min,max])=><label key={key}>{name}
      <output>{state[key].toFixed(1)}</output>
      <input type="range" min={min} max={max} step={0.1} value={state[key]}
        onChange={e=>state.update({[key]:e.target.valueAsNumber})}/></label>)}
    <button onClick={()=>state.update({reset:Date.now()})}>↺ Reset camera</button>
    <p>ลากเพื่อหมุนกล้อง<br/>เลื่อนสองนิ้วเพื่อซูม<br/>คลิกขวาแล้วลากเพื่อแพน</p>
  </aside>
}
