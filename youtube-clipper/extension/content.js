(() => {
  const C = ClipCore;
  let mounted, floating=false, floatPosition=null;
  const diag=globalThis.ClipDiagnostics||{stage:'启动',error:''};
  const mediaReady=v=>Number.isFinite(v.duration)&&v.duration>=.1;
  function moveFloating(host,x,y){
    if(host.hidden)return;
    const r=host.getBoundingClientRect(),w=document.documentElement.clientWidth||innerWidth,h=innerHeight;
    floatPosition={x:C.clamp(x,8,Math.max(8,w-r.width-8)),y:C.clamp(y,8,Math.max(8,h-r.height-8))};
    host.style.setProperty('left',floatPosition.x+'px','important');host.style.setProperty('top',floatPosition.y+'px','important');
  }
  function placeFloating(host){
    if(host.parentElement!==document.body)document.body.append(host);
    for(const [key,value] of Object.entries({position:'fixed',bottom:'auto',right:'auto',margin:'0',width:'min(860px, calc(100vw - 24px))','max-height':'calc(100vh - 16px)','overflow-y':'auto','z-index':'2147483647',display:'block',visibility:'visible',opacity:'1'}))host.style.setProperty(key,value,'important');
    host.dataset.floating='true';
    const r=host.getBoundingClientRect();moveFloating(host,floatPosition?.x??innerWidth-r.width-20,floatPosition?.y??innerHeight-r.height-20);
  }

  function create(video, anchor, id) {
    const host = document.createElement('youtube-clipper');
    const root = host.attachShadow({mode:'open'});
    ClipUI.panel(root, chrome.runtime.getURL('panel.css'));
    if(floating||anchor===document.body)placeFloating(host);else if(anchor.id==='below')anchor.prepend(host);else anchor.insertAdjacentElement('afterend',host);
    host.style.setProperty('display','block','important');
    const $ = s => root.querySelector(s), btn = name => $(`[data-do="${name}"]`);
    let duration = mediaReady(video)?video.duration:60, start = C.clamp(video.currentTime, 0, Math.max(0,duration-.1)), end = Math.min(duration,start+5);
    let span = duration, view = 0, loop = false, scanning = false, busy = false, connected = false, port, raf, dead = false, scanToken = 0, resultPath, activeJob;
    const controller = new AbortController(), signal = controller.signal;
    const header=$('.top');header.title='按住标题栏拖动面板';$('.hint').textContent='按住这里拖动面板';
    let panelDrag=null;
    header.addEventListener('pointerdown',e=>{
      if(e.button!==0||e.target.closest('button,input,select,a'))return;
      e.preventDefault();e.stopPropagation();
      const old=host.getBoundingClientRect();floating=true;placeFloating(host);
      const r=host.getBoundingClientRect();
      moveFloating(host,e.clientX-Math.min(e.clientX-old.left,r.width-12),e.clientY-(e.clientY-old.top));
      panelDrag={id:e.pointerId,x:e.clientX,y:e.clientY,left:floatPosition.x,top:floatPosition.y};
      header.setPointerCapture(e.pointerId);host.dataset.dragging='true';
    },{signal});
    header.addEventListener('pointermove',e=>{
      if(!panelDrag||e.pointerId!==panelDrag.id)return;
      moveFloating(host,panelDrag.left+e.clientX-panelDrag.x,panelDrag.top+e.clientY-panelDrag.y);
    },{signal});
    const endPanelDrag=e=>{if(!panelDrag||e.pointerId!==panelDrag.id)return;panelDrag=null;delete host.dataset.dragging;};
    for(const event of ['pointerup','pointercancel','lostpointercapture'])header.addEventListener(event,endPanelDrag,{signal});
    const reclamp=()=>{if(host.dataset.floating==='true'&&!host.hidden&&floatPosition&&!panelDrag)moveFloating(host,floatPosition.x,floatPosition.y);};
    window.addEventListener('resize',reclamp,{signal});
    const panelSize=new ResizeObserver(reclamp);panelSize.observe(host);
    let desiredSeek=null, seekTimer=0, dragging=false, boundary='start';
    const navLabel=document.createElement('div');navLabel.className='nav-label';$('.overview').before(navLabel);
    const precision=document.createElement('div');precision.className='precision';
    for(const [name,label] of [['focus','放大选区'],['here','从当前画面选取'],['back','−0.01 秒'],['forward','＋0.01 秒']]){const b=document.createElement('button');b.className='quiet';b.dataset.do=name;b.textContent=label;precision.append(b);}
    const seekState=document.createElement('span');seekState.className='seek-state';precision.append(seekState);$('.tools').after(precision);
    $('.overview').setAttribute('aria-label','全片定位');$('.overview').step='0.01';
    let frameCache = new Map();
    const status = (text, cls='') => { $('.status').textContent=text; $('.status').className='status '+cls; };
    function connect() {
      if (port) port.disconnect();
      port = chrome.runtime.connect({name:'clipper'});
      port.onMessage.addListener(message => {
        if (dead) return;
        if (message.type==='status') { connected=message.ready; status(message.ready?'本地助手已就绪 · 保存到「下载 / YouTube Clips」':message.error, message.ready?'':'error'); btn('retry').classList.toggle('hidden',message.ready); }
        if (message.type==='progress' && message.id===activeJob) status(message.message);
        if (message.type==='done' && message.id===activeJob) { busy=false; resultPath=message.path; status(`已保存 · ${message.filename}`,'done'); btn('reveal').classList.remove('hidden'); }
        if (message.type==='error' && (!message.id || message.id===activeJob)) {busy=false; status(message.error,'error');}
        if (message.type==='cancelled' && message.id===activeJob) {busy=false;status('已取消，可以重新选择片段。');}
        if (message.type==='disconnected') {busy=false;connected=false;status(message.error,'error');btn('retry').classList.remove('hidden');}
        render();
      });
      port.onDisconnect.addListener(()=>{void chrome.runtime.lastError;connected=false;busy=false;if(!dead){status('连接已断开，请重试。','error');btn('retry').classList.remove('hidden');render();}});
      port.postMessage({type:'status'});
    }
    function rebuildFrames() {
      const box=$('.frames'); box.replaceChildren();
      for(let i=0;i<10;i++) {const f=document.createElement('div');f.className='frame'; const t=view+(i+.5)*span/10;f.dataset.time=t;const caption=document.createElement('span');caption.textContent=C.format(t);f.append(caption);const cached=frameCache.get(t.toFixed(2));if(cached) f.style.backgroundImage=`url("${cached}")`;box.append(f);}
    }
    function render() {
      const a=C.clamp((start-view)/span*100,0,100),b=C.clamp((end-view)/span*100,0,100);
      $('.selection').style.left=a+'%';$('.selection').style.width=(b-a)+'%';$('.selection').style.visibility=end<view||start>view+span?'hidden':'visible';
      $('.shade.left').style.width=a+'%';$('.shade.right').style.width=(100-b)+'%';
      $('.handle.start').style.visibility=start<view||start>view+span?'hidden':'visible';$('.handle.end').style.visibility=end<view||end>view+span?'hidden':'visible';
      for(const [selector,value] of [['.in',start],['.out',end]]) if(root.activeElement!==$(selector)) $(selector).value=C.format(value);
      for(const [selector,value] of [['.handle.start',start],['.handle.end',end]]) {$(selector).setAttribute('aria-valuenow',value.toFixed(3));$(selector).setAttribute('aria-valuemax',duration);$(selector).setAttribute('aria-valuetext',C.format(value));}
      $('.duration').textContent=(end-start).toFixed(3)+' 秒';
      $('.ruler-start').textContent=C.format(view);$('.ruler-mid').textContent=C.format(view+span/2);$('.ruler-end').textContent=C.format(view+span);
      $('.overview').max=duration;$('.overview').value=start;$('.overview').disabled=scanning||!mediaReady(video);navLabel.textContent='全片定位 · '+C.format(duration)+'　｜　当前视窗 '+C.format(view)+' – '+C.format(view+span);
      $('.panel').classList.toggle('busy',busy);btn('export').disabled=!mediaReady(video)||!connected||busy||scanning||!C.range(start,end,duration);btn('export').textContent=busy?'正在导出…':'下载片段 ↓';btn('cancel').classList.toggle('hidden',!busy);btn('play').disabled=scanning||!mediaReady(video);
      for (const name of ['frames','zoomout','zoomin','fit','markin','markout','focus','here','back','forward']) btn(name).disabled=scanning||!mediaReady(video);
      $('.track').style.pointerEvents=scanning||!mediaReady(video)?'none':'';$('.in').disabled=scanning||!mediaReady(video);$('.out').disabled=scanning||!mediaReady(video);if(!mediaReady(video))status('时间轴已就绪，等待视频时长。请先播放视频或等待广告结束。');
    }
    function stopLoop(){loop=false;ClipUI.icon(btn('play'));btn('play').setAttribute('aria-label','循环预览选区');}
    function flushSeek(){clearTimeout(seekTimer);seekTimer=0;if(dead||scanning||desiredSeek===null)return;const t=desiredSeek;desiredSeek=null;video.currentTime=t;}
    function seek(t,final=false){stopLoop();video.pause();desiredSeek=C.clamp(t,0,Math.max(0,duration-.001));seekState.textContent='正在定位 '+C.format(desiredSeek)+'…';if(final)flushSeek();else if(!seekTimer)seekTimer=setTimeout(flushSeek,90);}
    video.addEventListener('seeked',()=>{if(scanning)return;if(desiredSeek!==null){flushSeek();return;}seekState.textContent='画面 '+C.format(video.currentTime);},{signal});
    function follow(t){if(t<view||t>view+span){view=C.clamp(t-span/2,0,duration-span);rebuildFrames();}render();}
    function relocate(t){const len=Math.min(end-start,duration,600);start=C.clamp(t,0,duration-len);end=start+len;span=Math.min(duration,Math.max(15,len*3));view=C.clamp((start+end)/2-span/2,0,duration-span);rebuildFrames();render();seek(start);}

    function fitSelection(factor) {span=C.clamp(span*factor,Math.min(2,duration),duration);view=C.clamp((start+end)/2-span/2,0,duration-span);rebuildFrames();render();}
    function setBoundary(which,t){boundary=which;if(which==='start')start=C.clamp(t,Math.max(0,end-600),end-.1);else end=C.clamp(t,start+.1,Math.min(duration,start+600));render();}
    $('.track').addEventListener('pointerdown',e=>{
      if(e.button!==0)return; e.preventDefault();dragging=true;const track=$('.track'),which=e.target.closest('.start')?'start':e.target.closest('.end')?'end':null;
      track.setPointerCapture(e.pointerId); const initialX=e.clientX, initialT=which==='start'?start:end; const update=ev=>{const r=track.getBoundingClientRect(),t=which?initialT+(ev.clientX-initialX)/r.width*span:view+C.clamp((ev.clientX-r.left)/r.width,0,1)*span;if(which){setBoundary(which,t);seek(which==='start'?start:end);}else {relocate(t);}};update(e);
      const move=ev=>update(ev),done=()=>{dragging=false;flushSeek();track.removeEventListener('pointermove',move);track.removeEventListener('pointerup',done);track.removeEventListener('pointercancel',done);};track.addEventListener('pointermove',move);track.addEventListener('pointerup',done);track.addEventListener('pointercancel',done);
    },{signal});
    for(const which of ['start','end']) $('.handle.'+which).addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();e.stopPropagation();setBoundary(which,(which==='start'?start:end)+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?.1:.01));follow(which==='start'?start:end);seek(which==='start'?start:end,true);},{signal});
    for(const [selector,which] of [['.in','start'],['.out','end']]) $(selector).addEventListener('change',()=>{const t=C.parse($(selector).value);if(!Number.isFinite(t)||!C.range(which==='start'?t:start,which==='end'?t:end,duration)){status('请输入有效时间，选区需为 0.1–600 秒，且不能超出视频。','error');$(selector).value=C.format(which==='start'?start:end);return;}setBoundary(which,t);seek(t);if(t<view||t>view+span){view=C.clamp(t-span/2,0,duration-span);rebuildFrames();render();}},{signal});
    root.addEventListener('keydown',e=>e.stopPropagation(),{signal});
    $('.overview').addEventListener('input',()=>{relocate(Number($('.overview').value));},{signal});$('.overview').addEventListener('change',flushSeek,{signal});
    async function frames(){
      clearTimeout(seekTimer);desiredSeek=null;const token=++scanToken, previous=video.currentTime, wasPaused=video.paused;scanning=true;stopLoop();video.pause();render();status('正在读取时间轴画面…');
      try {const canvas=document.createElement('canvas');canvas.width=160;canvas.height=90;const ctx=canvas.getContext('2d');
        for(const f of $('.frames').children){if(dead||token!==scanToken)break;const t=Math.min(duration-.05,Number(f.dataset.time));await new Promise((resolve,reject)=>{
          if(Math.abs(video.currentTime-t)<.0005&&video.readyState>=2){resolve();return;}
          let sought=false,painted=!video.requestVideoFrameCallback,callback;
          const cleanup=()=>{clearTimeout(timer);video.removeEventListener('seeked',onSeek);if(callback!==undefined)video.cancelVideoFrameCallback?.(callback);};
          const finish=()=>{if(sought&&painted){cleanup();resolve();}};
          const onSeek=()=>{sought=true;finish();};
          const timer=setTimeout(()=>{cleanup();reject(new Error('画面加载超时，可稍后重试。'));},8000);
          video.addEventListener('seeked',onSeek,{once:true});
          if(video.requestVideoFrameCallback)callback=video.requestVideoFrameCallback(()=>{painted=true;finish();});
          video.currentTime=t;
        });if(dead||token!==scanToken)break;ctx.drawImage(video,0,0,160,90);const data=canvas.toDataURL('image/jpeg',.65);frameCache.set(Number(f.dataset.time).toFixed(2),data);f.style.backgroundImage=`url("${data}")`;}
        if(!dead)status('画面已载入 · 拖动黄色手柄微调');
      }catch(e){if(!dead)status(e.name==='SecurityError'?'该视频不允许读取画面，仍可选段和导出。':e.message,'error');}
      finally{scanning=false;if(!dead&&token===scanToken){video.currentTime=previous;if(!wasPaused)video.play().catch(()=>{});render();}}
    }
    root.addEventListener('click',async e=>{const action=e.target.closest('[data-do]')?.dataset.do;if(!action)return;
      if(action==='close'){stopLoop();video.pause();host.hidden=true;host.style.setProperty('display','none','important');}
      if(action==='retry')connect();
      if(action==='zoomin')fitSelection(.5);if(action==='zoomout')fitSelection(2);if(action==='fit'){span=duration;view=0;rebuildFrames();render();}
      if(action==='focus'){span=Math.min(duration,Math.max(2,(end-start)*1.5));view=C.clamp((start+end)/2-span/2,0,duration-span);rebuildFrames();render();}
      if(action==='here')relocate(video.currentTime);
      if(action==='back'||action==='forward'){setBoundary(boundary,(boundary==='start'?start:end)+(action==='back'?-.01:.01));follow(boundary==='start'?start:end);seek(boundary==='start'?start:end,true);}
      if(action==='markin'){const t=C.clamp(video.currentTime,0,duration-.1);if(t>=end){end=Math.min(duration,t+5);}setBoundary('start',t);follow(start);}
      if(action==='markout'){const t=C.clamp(video.currentTime,.1,duration);if(t<=start){start=Math.max(0,t-5);}setBoundary('end',t);follow(end);}
      if(action==='frames')await frames();
      if(action==='play'){clearTimeout(seekTimer);desiredSeek=null;if(loop){video.pause();stopLoop();}else{video.currentTime=start;loop=true;ClipUI.icon(btn('play'),true);btn('play').setAttribute('aria-label','停止预览');video.play().catch(()=>{stopLoop();status('请先点击视频播放，然后重试预览。','error');});}}
      if(action==='export'){busy=true;activeJob=crypto.randomUUID();btn('reveal').classList.add('hidden');status('正在获取视频并截取所选片段…');render();port.postMessage({type:'export',id:activeJob,url:'https://www.youtube.com/watch?v='+id,start,end,height:Number($('select').value),title:document.querySelector('h1.ytd-watch-metadata')?.textContent?.trim()||document.title.replace(/ - YouTube$/,'')});}
      if(action==='cancel')port.postMessage({type:'cancel',id:activeJob});
      if(action==='reveal')port.postMessage({type:'reveal',path:resultPath});
    },{signal});
    function tick(){if(dead)return; if(loop&&!scanning){if(video.currentTime>=end||video.currentTime<start-.15){video.currentTime=start;if(video.paused)video.play().catch(stopLoop);}else if(video.paused)stopLoop();}const pos=(video.currentTime-view)/span*100;$('.head').style.left=C.clamp(pos,0,100)+'%';$('.head').style.display=pos<0||pos>100?'none':'';raf=requestAnimationFrame(tick);}
    video.addEventListener('ended',()=>{if(loop){video.currentTime=start;video.play().catch(stopLoop);}},{signal});
    rebuildFrames();render();connect();tick();
    return {host,video,id,refresh(){if(scanning)return;const next=video.duration;if(Number.isFinite(next)&&next>=.1&&Math.abs(next-duration)>.1){duration=next;start=C.clamp(start,0,duration-.1);end=C.clamp(end,start+.1,Math.min(duration,start+600));span=duration;view=C.clamp(view,0,duration-span);frameCache.clear();rebuildFrames();render();}},destroy(){dead=true;++scanToken;cancelAnimationFrame(raf);clearTimeout(seekTimer);controller.abort();panelSize.disconnect();port?.disconnect();host.remove();frameCache.clear();}};
  }
  function visible(node){const r=node?.getBoundingClientRect();return !!r&&r.width>0&&r.height>0;}
  function mount(){
    try{
      const id=C.videoId(location.href);
      if(!id){mounted?.destroy();mounted=null;diag.stage='当前不是普通视频页';return;}
      const candidates=[...document.querySelectorAll('video')];
      candidates.sort((a,b)=>(Number(visible(b))*10+Number(mediaReady(b)))-(Number(visible(a))*10+Number(mediaReady(a))));
      const video=candidates[0];
      if(!video){diag.stage='等待播放器加载';return;}
      const scope=video.closest('ytd-watch-flexy')||document;
      const anchor=[scope.querySelector('#below'),scope.querySelector('#player-container-outer'),scope.querySelector('#player-container'),scope.querySelector('#player')].find(visible)||document.body;
      if(mounted&&(mounted.id!==id||mounted.video!==video||!mounted.host.isConnected)){mounted.destroy();mounted=null;}
      if(!mounted)mounted=create(video,anchor,id);else mounted.refresh();
      if(!mounted.host.hidden&&!visible(mounted.host))placeFloating(mounted.host);
      diag.stage=mediaReady(video)?'时间轴已创建':'等待视频元数据';diag.error='';
    }catch(e){diag.stage='界面初始化失败';diag.error=e.message;console.error('[YouTube Clipper]',e);}
  }
  chrome.runtime.onMessage.addListener((m,sender,reply)=>{
    if(m.type==='show'||m.type==='toggle'){
      floating=true;mount();if(mounted){mounted.host.hidden=false;placeFloating(mounted.host);}
      reply?.({ok:!!mounted,stage:diag.stage,error:diag.error});
    }
  });
  document.addEventListener('yt-navigate-finish',mount);document.addEventListener('loadedmetadata',mount,true);setInterval(mount,1200);mount();
})();
