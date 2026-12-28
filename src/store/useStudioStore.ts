import { create } from 'zustand'
import { duration } from '../types/studio'

export type Vector = [number,number,number]
export type Mode = 'translate'|'rotate'|'scale'
export type Pose = Record<Mode,Vector>
export const initialPose: Pose = {translate:[0,0,0],rotate:[0,0,0],scale:[1,1,1]}
type Studio = {
  selected:boolean
  mode:Mode
  pose:Pose
  time:number
  playing:boolean
  altitude:number
  speed:number
  light:number
  reset:number
  update:(patch:Partial<Omit<Studio,'update'|'tick'>>) => void
  tick:(dt:number) => void
}
export const useStudio = create<Studio>((set,get)=>({
  selected:false, mode:"translate", pose:initialPose,
  time:0, playing:false, altitude:1.1, speed:1, light:3, reset:0,
  update:patch=>set(patch),
  tick:dt=>{
    const {time,playing,speed}=get()
    if(playing) set({time:Math.min(duration,time+dt*speed),playing:time+dt*speed<duration})
  }
}))
