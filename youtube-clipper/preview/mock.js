// Preview only: this adapter is never included in the extension package.
history.replaceState({},'', '/watch?v=aqz-KE-bpKQ');
window.clipTestMessages=[];
window.chrome={runtime:{getURL:path=>'/extension/'+path,onMessage:{addListener(fn){window.clipTestMessages.push(fn)}},connect(){let listener;return {onMessage:{addListener(fn){listener=fn}},onDisconnect:{addListener(){}},disconnect(){},postMessage(m){if(m.type==='status')setTimeout(()=>listener({type:'status',ready:true}),30);if(m.type==='export')setTimeout(()=>listener({type:'error',id:m.id,error:'这是交互预览。请在 YouTube 页面使用已安装的扩展导出。'}),500);}}}}};
