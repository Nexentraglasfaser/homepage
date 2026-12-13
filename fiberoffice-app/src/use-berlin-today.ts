import {useEffect,useState} from 'react';
import {berlinToday} from './operations-model';

export function useBerlinToday(){
 const [today,setToday]=useState(berlinToday);
 useEffect(()=>{
  const update=()=>setToday(berlinToday());
  const timer=setInterval(update,30000);
  document.addEventListener('visibilitychange',update);
  window.addEventListener('focus',update);
  return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',update);window.removeEventListener('focus',update);};
 },[]);
 return today;
}
