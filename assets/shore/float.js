import {connect} from './link.js';
import {localReply} from '../atlas/talk.cjs';
window.shoreReply=localReply;
// Floating hosts are transparent even when the home scene uses weather.
window.connectShore=options=>connect({...options,decorations:false});
const style=document.createElement('style');
style.textContent=`
 #stage,#wrap{isolation:isolate}
 #wrap #bubble,#stage #bubble{border-radius:17px 4px 17px 4px;border:1px solid #ffe6a787!important;color:#fff1c8;background:linear-gradient(110deg,#10243df5,#182f4bf2)}
 #wrap #bubble:not(.visible),#stage #bubble:not(.visible){color:transparent;transition:opacity .28s ease}
 #stage #hud,#stage .chat-capsule{border-radius:22px 6px;border-color:#aae6ffab}
 #stage .chat-panel{border-radius:23px 8px}
`;
document.head.append(style);
const stage=document.getElementById('wrap') || document.getElementById('stage');
document.addEventListener('visibilitychange',()=>{
  stage.classList.toggle('page-hidden',document.hidden);
  if(stage.id==='wrap')document.getElementById('pet').setSuspended(document.hidden);
});
