const state=document.querySelector('#state'),details=document.querySelector('#details');
document.querySelector('#version').textContent='v'+chrome.runtime.getManifest().version;
let tab;
async function inspect(){
 [tab]=await chrome.tabs.query({active:true,currentWindow:true});
 try{const d=await chrome.tabs.sendMessage(tab.id,{type:'inspect'});details.textContent=JSON.stringify(d,null,2);state.textContent=d.error?'界面初始化失败：'+d.error:d.panel?.height>0?'时间轴已创建，点击下方按钮定位。':d.stage+'。点击「显示时间轴」以浮动方式打开。';}
 catch(e){state.textContent='当前页面尚未加载插件脚本。请确认是普通 YouTube 视频页，再点击「刷新视频页」。';details.textContent=e.message;}
}
document.querySelector('#show').onclick=async()=>{try{await chrome.tabs.sendMessage(tab.id,{type:'show'});await inspect();}catch(e){state.textContent='页面脚本未响应，请刷新视频页。';}};
document.querySelector('#reload').onclick=()=>chrome.tabs.reload(tab.id);
inspect();
