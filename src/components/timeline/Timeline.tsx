import { shots, duration, shotAt } from '../../types/studio'
import { useStudio } from '../../store/useStudioStore'
import { useLayout } from '../../store/useLayoutStore'

export default function Timeline(){
  const {time,playing,update}=useStudio()
  const collapsed=useLayout(s=>s.collapsed.timeline)
  return <footer id="panel-timeline" className="studio-timeline" inert={collapsed}>
    <div><button onClick={()=>update({time:0,playing:false})}>↤ Start</button>
    <button className="primary" onClick={()=>update({playing:!playing,time:time>=duration?0:time})}>
      {playing?'Ⅱ Pause':'▶ Play'}</button>
    <output>{time.toFixed(2)} / {duration}s</output></div>
    <input aria-label="Timeline" type="range" min="0" max={duration} step=".01" value={time}
      onChange={e=>update({time:e.target.valueAsNumber,playing:false})}/>
    <div>{shots.map((s,i)=><span className={shotAt(time)===i?'active':''} key={s.name}>{s.name}</span>)}</div>
  </footer>
}
