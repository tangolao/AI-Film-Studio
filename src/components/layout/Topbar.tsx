import { useStudio } from '../../store/useStudioStore'
import LayoutControls from './LayoutControls'

export default function Topbar(){
  async function snapshot(){
    useStudio.getState().update({selected:false,playing:false})
    await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))
    const canvas = document.querySelector('canvas')
    if(!canvas) return
    const link=document.createElement('a')
    link.href=canvas.toDataURL('image/png')
    link.download='RiverRun-'+Date.now()+'.png'
    link.click()
  }
  return <header className="studio-topbar"><strong>◩　AI FILM STUDIO</strong><span>River Run　 /　 Sequence 01</span>
    <div className="topbar-actions">
      <LayoutControls/>
      <button className="primary" onClick={snapshot}>↓ Export PNG</button>
    </div>
  </header>
}
