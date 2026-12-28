export type Shot = { name: string; eye: [number,number,number] }
export const shots: Shot[] = [
  {name:'Departure', eye:[5,3,7]},
  {name:'Flyby', eye:[7,1.6,0]},
  {name:'Horizon', eye:[-3,4,-7]},
]
export const seconds = 5
export const duration = shots.length * seconds
export const shotAt = (t:number) => Math.min(shots.length-1,Math.floor(t/seconds))
