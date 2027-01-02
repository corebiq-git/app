(() => {
 const ECG_PATH="M 0 75 L 70 75 L 86 58 L 102 75 L 128 75 L 144 94 L 164 20 L 184 122 L 204 75 L 232 75 L 252 54 L 272 75 L 340 75 L 420 75";
 const NS='http://www.w3.org/2000/svg';
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
 function svgEl(name,cls,attrs={}){
  const el=document.createElementNS(NS,name);
  el.setAttribute('class',cls);
  for(const [key,value] of Object.entries(attrs))el.setAttribute(key,String(value));
  return el;
 }
 function createWave(){
  const holder=document.createElement('div');holder.className='care-ecg-container';holder.setAttribute('aria-hidden','true');
  const svg=svgEl('svg','care-ecg',{viewBox:'0 0 420 140'});
  svg.append(svgEl('path','care-ecg-track',{d:ECG_PATH}),svgEl('path','care-ecg-line',{d:ECG_PATH}),svgEl('circle','care-ecg-halo',{r:9,cx:0,cy:75}),svgEl('circle','care-ecg-dot',{r:4.2,cx:0,cy:75}));
  holder.append(svg);return holder;
 }
 function animate(holder){
  if(!holder||holder.dataset.ecgRunning)return;
  const line=holder.querySelector('.care-ecg-line'),dot=holder.querySelector('.care-ecg-dot'),halo=holder.querySelector('.care-ecg-halo');
  if(!line||!dot||!halo)return;
  let length;try{length=line.getTotalLength();}catch{return;}
  if(!Number.isFinite(length)||length<=0)return;
  holder.dataset.ecgRunning='true';line.style.strokeDasharray=String(length);
  if(reduced){line.style.strokeDashoffset='0';dot.style.display='none';halo.style.display='none';return;}
  line.style.strokeDashoffset=String(length);
  let begun=null;const draw=1800,fade=450;
  function tick(now){
   if(!holder.isConnected||holder.closest('[hidden]')){delete holder.dataset.ecgRunning;return;}
   if(begun===null)begun=now;
   const elapsed=(now-begun)%(draw+fade);
   if(elapsed<=draw){
    const travelled=length*elapsed/draw;
    line.style.strokeDashoffset=String(length-travelled);line.style.opacity='1';
    const p=line.getPointAtLength(travelled);
    for(const node of [dot,halo]){node.setAttribute('cx',String(p.x));node.setAttribute('cy',String(p.y));node.style.opacity='1';}
   }else{
    const opacity=Math.max(0,1-(elapsed-draw)/fade);
    line.style.strokeDashoffset='0';line.style.opacity=String(opacity);dot.style.opacity=String(opacity);halo.style.opacity=String(opacity);
   }
   requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
 }
 window.createCareLoader=function(label='Loading',variant='module'){
  const root=document.createElement('div');root.className='care-loading';root.dataset.variant=variant;root.setAttribute('role','status');
  const wave=createWave(),caption=document.createElement('span');caption.className='care-loading-label';caption.textContent=label;
  root.append(wave,caption);requestAnimationFrame(()=>{if(root.isConnected)animate(wave);});return root;
 };
 document.querySelectorAll('.care-startup .care-ecg-container').forEach(animate);
 const startup=document.getElementById('care-startup');if(!startup)return;
 const timeout=window.setTimeout(()=>{startup.querySelectorAll('.care-loading').forEach(x=>{x.hidden=true});const retry=startup.querySelector('.care-startup-retry');if(retry)retry.hidden=false;},15000);
 window.finishCareStartup=()=>{window.clearTimeout(timeout);try{sessionStorage.setItem('care-startup-seen','1')}catch{}startup.remove();};
})();
