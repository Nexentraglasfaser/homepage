import {useLayoutEffect} from 'react';

// Keep the app chrome inside the visible area when a mobile keyboard changes its height or origin.
export function useInstallerViewport(){
 useLayoutEffect(()=>{
  const root=document.documentElement;
  const viewport=window.visualViewport;
  root.classList.add('installer-viewport');
  function fit(){
   if(!viewport)return;
   root.style.setProperty('--installer-height',viewport.height+'px');
   root.style.setProperty('--installer-top',viewport.offsetTop+'px');
  }
  function inPhoto(target:EventTarget|null){
   return target instanceof Element&&Boolean(target.closest('.original-viewport'));
  }
  function stopPagePinch(event:Event){
   if(event.cancelable&&!inPhoto(event.target))event.preventDefault();
  }
  function multiTouch(event:TouchEvent){
   if(event.touches.length>1)stopPagePinch(event);
  }
  fit();
  viewport?.addEventListener('resize',fit);
  viewport?.addEventListener('scroll',fit);
  // Safari also reports native pinch gestures. The original viewer owns its pointer gestures.
  document.addEventListener('gesturestart',stopPagePinch,{capture:true,passive:false});
  document.addEventListener('touchmove',multiTouch,{capture:true,passive:false});
  return ()=>{
   viewport?.removeEventListener('resize',fit);
   viewport?.removeEventListener('scroll',fit);
   document.removeEventListener('gesturestart',stopPagePinch,true);
   document.removeEventListener('touchmove',multiTouch,true);
   root.classList.remove('installer-viewport');
   root.style.removeProperty('--installer-height');
   root.style.removeProperty('--installer-top');
  };
 },[]);
}
