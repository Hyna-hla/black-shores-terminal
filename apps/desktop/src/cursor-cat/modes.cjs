'use strict';
const {pins,clips} = require('./pals-rig.js');
const choices = {
  ...pins,
  yaya:['fish','tea','dance'], lucille:['nap','dance'], phoebe:['sit','rainbow','shoo','wish'],
  maodie:['nap','knead','sit'], black:['nap','knead','sit'], orange:['nap','knead','sit'],
};
function validPins(v) {
  return !!v && typeof v==='object' && !Array.isArray(v) &&
    Object.entries(v).every(([key,val])=>Object.hasOwn(choices,key)&&(val===''||choices[key].includes(val)));
}
// Counts, never individual keys, are passed to the director. One scene per burst.
const theatreOptions={
  typingStyle:['mix','carry','toss','plane'],
  typingRate:['normal','calm','often'],
  typingPlace:['near','wide'],
};
const intervals={normal:24000,calm:60000,often:12000};
function createDirector(send,rate='normal'){
  let first=0,last=0,n=0,until=0;
  return now=>{
    if(now<until)return;
    if(!n||now-last>1350||now-first>5200){n=0;first=now}
    last=now;
    if(++n<9)return;
    n=0;
    // A cancelled drag, pin or focus session must not consume the next scene.
    until=now+(send()===false?1700:(intervals[rate]||intervals.normal));
  };
}
const validCoat = key => typeof key==='string' && Object.hasOwn(choices,key);
function validCoatFlags(v) {
  return !!v && typeof v==='object' && !Array.isArray(v) &&
    Object.entries(v).every(([key,val])=>validCoat(key)&&typeof val==='boolean');
}
// Phoebe's existing preference stays at its original key in old and new profiles.
const validQuiet = v => validCoatFlags(v) && !Object.hasOwn(v,'phoebe');
function quietFor(state) {
  return state.catCoat==='phoebe' ? !!state.phoebeQuiet : state.catQuiet?.[state.catCoat]===true;
}
const actions=Object.fromEntries(Object.entries(clips).map(([key,table])=>[key,Object.keys(table)]));
const none=[];
const palActions = coat => Object.hasOwn(actions,coat) ? actions[coat] : none;
const catClips=['stretch','pawBoth','roll','purr360'];
const manual={black:catClips,orange:catClips,maodie:[...catClips,'hiss']};
const manualActions=coat=>Object.hasOwn(manual,coat)?manual[coat]:palActions(coat);
module.exports={validCoat,validPins,validCoatFlags,validQuiet,quietFor,palActions,manualActions,createDirector,theatreOptions};

