// Registered before UI scripts so initialization failures remain inspectable.
globalThis.ClipDiagnostics={stage:'脚本已启动',error:''};
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
 if(message.type!=='inspect')return;
 const host=document.querySelector('youtube-clipper'), rect=host?.getBoundingClientRect();
 reply({version:chrome.runtime.getManifest().version,stage:ClipDiagnostics.stage,error:ClipDiagnostics.error,
  url:location.origin+location.pathname,videoCount:document.querySelectorAll('video').length,
  videos:[...document.querySelectorAll('video')].map(v=>({duration:Number.isFinite(v.duration)?v.duration:String(v.duration),readyState:v.readyState,width:v.getBoundingClientRect().width,height:v.getBoundingClientRect().height})),
  ad:!!document.querySelector('#movie_player.ad-showing'),live:!!document.querySelector('#movie_player.ytp-live'),
  panel:host?{width:rect.width,height:rect.height,hidden:host.hidden,parent:host.parentElement?.id}:null});
});
