'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const api = window.clipPinAPI;
  let scale = 1, opacity = 1, busy = false, hideTimer;
  function hint(text) {
    clearTimeout(hideTimer);
    $('hint').textContent = text;
    $('hint').hidden = !text;
    hideTimer = setTimeout(()=>{ $('hint').hidden = true; },3000);
  }
  async function run(op,data) {
    try {
      const r = await api.action(op,data);
      if (r?.error) hint(r.error);
      else return r;
    } catch { hint('钉图操作未完成'); }
  }
  api.onState(state=>{
    if (state.image) $('picture').src=state.image;
    $('picture').width=state.width;
    $('picture').height=state.height;
    scale=state.scale;
    opacity=state.opacity;
    $('zoom').textContent=Math.round(scale*100)+'%';
    $('opacity').title='透明度 '+Math.round(opacity*100)+'% · 点击切换';
  });
  window.addEventListener('wheel',event=>{
    if (!$('result').hidden) return;
    event.preventDefault();
    scale=Math.max(.15,Math.min(5,scale*(event.deltaY<0?1.12:1/1.12)));
    run('update-pin',{scale});
  },{passive:false});
  $('opacity').onclick=()=>run('update-pin',{opacity:opacity<=.36?1:Math.max(.35,opacity-.2)});
  $('remove').onclick=()=>run('delete-pin');
  $('copy').onclick=async()=>{if(await run('copy'))hint('图片已复制');};
  $('copyText').onclick=async()=>{if(await run('copy-text',{text:$('text').value}))hint('文字已复制');};
  $('back').onclick=()=>{ $('result').hidden=true; };
  $('send').onclick=async()=>{
    const text=$('text').value.trim();
    if (!text) return hint('没有可翻译的文字');
    if (confirm('将把当前文本发送给 Google 翻译，并在默认浏览器中打开。继续吗？'))
      await run('translate-confirm',{text,confirm:true});
  };
  async function extract(translate) {
    if (busy) return;
    if ($('result').hidden) {
      busy=true; hint('正在本机识别…');
      const r=await run('ocr');
      busy=false;
      if (!r) return;
      if (!r.text) return hint('没有识别到文字');
      hint('');
      $('text').value=r.text;
      $('result').hidden=false;
    }
    if (translate) $('send').click();
  }
  $('ocr').onclick=()=>extract(false);
  $('translate').onclick=()=>extract(true);
  document.addEventListener('keydown',e=>{if (e.key==='Escape') $('back').click();});
})();
