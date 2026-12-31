const HOST = 'com.motionworkbench.youtube_clipper';
chrome.runtime.onConnect.addListener(client => {
  if (client.name !== 'clipper' || !client.sender.tab || !/^https:\/\/www\.youtube\.com\//.test(client.sender.url || '')) return;
  let native;
  const send = message => { try {client.postMessage(message);} catch {} };
  try {
    native = chrome.runtime.connectNative(HOST);
    native.onMessage.addListener(send);
    native.onDisconnect.addListener(() => {
      const reason = chrome.runtime.lastError?.message;
      send({type:'disconnected', error: reason ? '本地助手未连接。请先运行「安装本地助手.command」，然后点击重试。' : '本地助手已断开，请重试。'});
      native = null;
    });
    client.onMessage.addListener(message => {
      if (!['status', 'export', 'cancel', 'reveal'].includes(message.type)) return;
      if (native) native.postMessage(message);
      else send({type:'disconnected', error:'请安装本地助手后重试。'});
    });
    client.onDisconnect.addListener(() => {if (native) native.disconnect();});
  } catch { send({type:'disconnected', error:'无法连接本地助手。'}); }
});
chrome.action.onClicked.addListener(tab => {
  if (tab.id && tab.url?.startsWith('https://www.youtube.com/watch')) chrome.tabs.sendMessage(tab.id, {type:'toggle'}).catch(() => {});
  else chrome.tabs.create({url:chrome.runtime.getURL('welcome.html')});
});
chrome.runtime.onInstalled.addListener(({reason}) => { if (reason === 'install') chrome.tabs.create({url:chrome.runtime.getURL('welcome.html')}); });
