'use strict';

// A renderer may serve many different companions, but only one is visible.
// Keep a brief grace period for a quick A → B → A and for the lesson handoff.
(() => {
  const timers=new Map();
  let active=null;
  function use(next=null){
    if(active===next)return;
    if(active?.release){
      const old=active;
      timers.set(old,setTimeout(()=>{
        timers.delete(old);
        if(old.dispose)old.dispose();
        else old.release();
      },2600));
    }
    if(timers.has(next)){
      clearTimeout(timers.get(next));
      timers.delete(next);
    }
    active=next;
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)use()});
  window.CursorResources={use};
})();
