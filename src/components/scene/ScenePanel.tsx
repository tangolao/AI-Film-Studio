import { shots, seconds, shotAt } from '../../types/studio'
import { useStudio } from '../../store/useStudioStore'
import { useLayout } from '../../store/useLayoutStore'

export default function ScenePanel(){
  const selected=useStudio(s=>shotAt(s.time))
  const update=useStudio(s=>s.update)
  const collapsed=useLayout(s=>s.collapsed.scene)
  return <aside id="panel-scene" className="studio-scene" inert={collapsed}><h2>Sequence</h2>
    {shots.map((shot,i)=><button key={shot.name} className={selected===i?'active':''}
      onClick={()=>update({time:i*seconds,playing:false,reset:Date.now()})}>
      <small>0{i+1}　/　05s</small>{shot.name}</button>)}
    <p>เลือกช็อตเพื่อเปลี่ยนมุมกล้อง</p>
  </aside>
}
