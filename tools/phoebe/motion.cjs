const {THREE:T}=require('./config.cjs'),{C,sides,V,suffix,bones,names,ease,sat}=require('./skin.cjs');
const P=name=>bones[names[name]].p,rad=Math.PI/180,Q=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x*rad,y*rad,z*rad,'YXZ')),turn=(a,b)=>new T.Quaternion().setFromUnitVectors(a.clone().normalize(),b.clone().normalize()),sub=(a,b)=>a.clone().sub(b);
const durations={Idle:4.8,Walk:.8,Rainbow:3.4,Sit:5.6,Shoo:3.2,Wish:3,Bubble:5.4,BubblePop:1.6,Peek:4.8,PeekFound:1.8};
function pose(clip,t,len,set){
 const r=(n,q)=>set(n,'rotation',q),pos=(n,p)=>set(n,'translation',p),scale=(n,x,y=x,z=x)=>set(n,'scale',[x,y,z].map(a=>Math.max(.00001,a)));
 const cos=Math.cos,sin=Math.sin,pi=Math.PI,ph=2*pi*t/len,v=sin(ph),w=cos(ph),step=(a,b)=>ease(a,b,t),env=(a,b,c,d)=>step(a,b)*(1-step(c,d));
 const is=name=>+(clip===name),walk=is('Walk'),idle=is('Idle'),shoo=is('Shoo'),sit=is('Sit'),rain=is('Rainbow');

 // Gather at the sternum, bend both knees, release, then follow the light
 // over the brim. Keep the palms together until the star leaves the hands.
 const wish=is('Wish'), cup=wish*env(.035,.50,.78,1.09);
 const pray=wish*env(.20,.58,.70,1.01);
 const rise=wish*env(.60,.91,.94,1.20);
 const reach=wish*env(.77,1.12,1.51,2.48);
 const look=wish*env(.74,1.14,1.90,2.82);
 const settle=wish*env(1.03,1.25,1.30,1.66);
 const curtsy=wish*env(2.07,2.38,2.41,2.90);
 const loft=wish*sat((t-.855)/.355),hop=4*loft*(1-loft);
 const orbit=wish*env(1.04,1.56,1.84,2.47);

 // The wand crosses to the bottle first. The chin leads the exhale, the
 // shoulder follows the floating bubble, and the empty reach ends in a wave.
 const bubble=is('Bubble'),pop=is('BubblePop'),peek=is('Peek'),found=is('PeekFound');
 const dip=bubble*env(.02,.31,.39,.76),blow=bubble*env(.36,.82,1.46,1.96);
 const puff=bubble*env(.69,1.03,1.18,1.60),float=bubble*env(1.45,2.03,4.57,5.33);
 const track=float*step(1.70,4.48),wave=bubble*env(3.59,4.22,4.58,5.23);
 const flick=wave*sin((t-4.04)*12),hold=bubble*env(.02,.36,4.68,5.32)+pop*(1-step(0,.25));
 const startle=pop*env(0,.118,.15,.34),throwUp=pop*env(.105,.31,.44,.78);
 const jumpTime=pop*sat((t-.138)/.386),jump=4*jumpTime*(1-jumpTime);
 const land=pop*env(.43,.565,.58,.76),laugh=pop*env(.43,.64,1.13,1.52);
 const chuckle=laugh*(.5+.5*cos((t-.62)*17));
 // Peek's central 1.2 s is a bidirectional pose strip. The controller
 // samples it by cursor side, always passing through the hidden pose.
 const lift=peek*env(.04,.48,4.17,4.75)+found*(1-step(1.24,1.76));
 const hide=peek*env(.46,1.04,3.65,4.12)+found*(1-step(.015,.28));
 const lean=peek*(env(2.4,3.0,3.0,3.6)-env(1.2,1.8,1.8,2.4));
 const peer=Math.abs(lean),read=peek*(env(.17,.44,.50,.84)+env(3.79,4.08,4.19,4.66));
 const snap=found*env(.035,.215,.235,.47),hug=found*env(.17,.42,1.14,1.65);
 const tiptoe=found*env(.25,.47,.59,.87),bow=found*env(.56,.91,1.00,1.45);
 const twistBook=found*env(.17,.45,.55,1.10),flourish=found*env(.33,.61,.80,1.18);

 // Sit: cushiony butt-plop settle + playful dangling feet + springy stand-up
 const sitDown=sit*env(.29,1.10,4.72,5.42),squat=sit*env(.12,.50,.52,1.08),seated=sit*env(.65,1.28,4.58,5.14),sitRise=sit*env(4.65,5.04,5.10,5.56);
 const plop=sit*env(.80,1.02,1.04,1.38);
 const seatedPhase=2*pi*(t-1.35)/3.22;

 // Shoo: snappy disgusted lean-back + brisk 4-beat wrist-flick fan
 const disgust=shoo*env(.08,.48,2.58,3.12),cover=shoo*env(.04,.40,2.68,3.16),fan=shoo*env(.32,.62,2.46,2.86);
 const beat=(t-.48)*2*pi/.56,rawFlap=.5-.5*cos(beat),flap=Math.pow(rawFlap,1.35);
 const flutter=shoo*fan*sin(beat-.42);

 // Rainbow: comic anticipation crouch -> explosive eruption + recoil -> vigorous retching firehose -> forward pinch-off + cute sigh recovery!
 const pre=rain*env(.04,.34,.44,.66);
 const blast=rain*env(.44,.68,2.48,3.04);
 const kick=rain*env(.46,.64,.64,1.00);
 const recover=rain*env(2.74,3.00,3.02,3.38);
 const streamIn=rain*env(.54,.82,2.76,2.86);
 const streamOut=rain*env(2.38,2.74,2.84,2.94);
 const activeJet=blast*(1-step(2.44,2.68));
 const heavePulse=activeJet*(.68*sin((t-.54)*11.2)+.32*sin((t-.54)*22.4));
 const shiver=activeJet*sin(t*32.0);
 const shake=heavePulse+.35*shiver;

 const breath=idle*sin(2*ph)+.58*seated*sin(2*pi*(t-1.35)/3.22)+.36*disgust*v;
 const rootYaw=-13*sitDown+23*blast+3.5*kick-9.5*disgust+2.2*idle*v-5*pray+9*orbit-5*curtsy+4*float+8*twistBook-6*bow;
 r('Root',Q(0,rootYaw,0));

 const drop=-.049*sitDown-.012*plop-.014*squat-.009*sitRise+.0035*breath-.024*pre+.016*kick+.0085*heavePulse+.0028*shiver-.008*recover+.019*walk*sin(ph)**2;
 const pp=P('Pelvis').clone().add(V(
   .011*walk*v+.005*idle*v-.014*disgust-.005*heavePulse+.032*lean+.012*wave-.021*startle-.026*tiptoe,
   drop-.024*pray+.042*hop-.017*settle-.012*curtsy-.014*dip+.009*blow-.032*startle+.074*jump-.027*land-.012*chuckle-.028*hide+.024*peer-.026*snap+.012*tiptoe-.022*bow,
   -.013*sitDown-.018*pre-.022*disgust+.005*kick-.004*heavePulse-.022*startle+.017*bow
 ));
 pos('Pelvis',sub(pp,P('Root')));
 r('Pelvis',Q(3*pre-2*kick+3*pray-2*hop,6*walk*v-2*disgust,2.2*walk*w+1.4*idle*v+2.5*orbit-2*curtsy));

 const spine=Q(
   7.5*squat+7.5*sitRise+3.5*plop+.9*breath+8*pre-3.5*blast-4*kick+2.6*heavePulse-4.5*disgust+3.5*recover+4*pray-4*rise+2.5*settle+4.4*curtsy,
   2.5*walk*v,
   3.2*walk*w-2.4*fan-1.6*flutter+1.8*heavePulse
 );
 const chest=Q(
   2.2*walk+6.5*pre-5.5*kick+1.8*seated+4.2*blast-2.4*heavePulse+2.5*recover,
   -8*walk*v+3.5*blast+2.8*flutter,
   -3.8*kick+1.4*breath+2.2*walk*w+1.6*shiver
 );
 const head=Q(
   -1.8*breath+15*pre-9.2*blast-6.2*kick+3.6*heavePulse+1.4*shiver+7.5*recover-5.8*disgust+2.4*seated+1.8*flutter+2.5*plop,
   3.8*idle*v+3*walk*v+5.5*blast+6.2*disgust-4.8*seated+1.4*sin(seatedPhase)*seated+8*orbit-3*curtsy,
   2.4*idle*v-6*pre+3.8*blast+2.6*heavePulse+8.5*disgust+2.6*flutter-2.6*seated+1.8*walk*w-4*pray+6*look-5*curtsy
 );
 head.multiply(Q(6*pray-10*look+3*settle+4*curtsy,0,0));
 if(bubble||pop||peek||found){
   spine.multiply(Q(5*dip+3*blow-3*float-7*startle-4*jump+7*land+3*chuckle+4*read-3*tiptoe+10*bow,3*float,-5*wave+7*startle+3*jump-15.5*lean+5*tiptoe));
   chest.multiply(Q(-3*puff+3*wave+4*startle+4*bow,-4*dip+4*blow+5*float+7*twistBook,-3*blow+4*startle-6*lean+4*bow));
   head.multiply(Q(8*dip-3*blow-7*track-4*wave+10*startle-7*throwUp+6*chuckle+10*read-4*peer+6*snap-6*tiptoe+4*bow,
     -8*dip+9*blow+8*float+4*track+10*startle-5*laugh+13*lean-9*twistBook,
     4*dip-4*blow+4*float+4*startle-9*throwUp+5*laugh+3*chuckle-4*lean-9*tiptoe-4*bow));
 }
 r('Spine',spine);r('Chest',chest);r('Head',head);
 r('Skirt',Q(-25*sitDown-4.5*plop-1.4*breath-4.5*walk-5*blast-3*kick-2.5*heavePulse,0,2.5*walk*w));
 r('Cape',Q(14*walk+3.8*breath-6*pre+18*blast+9.5*kick+6.5*heavePulse+3*shiver+5*plop+18*hop+9*settle+22*jump+11*land+6*hide+12*tiptoe+7*bow,6*fan+4*walk*v,7*walk*v+4*heavePulse+3*flutter-8*orbit-11*lean+8*twistBook));

 for(const s of sides){
    const u=suffix(s),drive=walk*s*v,sw=walk*Math.max(0,s*w);
    const drift=idle*sin(2*ph-.5+s*.42)+seated*sin(2*pi*(t-1.35)/3.22-.5+s*.35);
    const tipDrift=idle*sin(2*ph-1.18+s*.52)+seated*sin(2*pi*(t-1.35)/3.22-1.15+s*.45);
    const walkHop=walk*sin(2*ph-.55), walkTip=walk*sin(2*ph-1.25);
    const blastWave=activeJet*sin((t-.54)*11.2-.65+s*.45)+.45*activeJet*sin(t*24-.4+s*.3);
    const blastTip=activeJet*sin((t-.54)*11.2-1.35+s*.55)+.55*activeJet*sin(t*24-1.1+s*.4);
    const shooTip=shoo*fan*sin(beat-1.10);
    // Expressive anime secondary hair motion: anticipation swing forward -> wind-blast sweep back -> retching whip -> gentle settle!
    r('Hair'+u,Q(
      -2.8*drift + 16*walk + 6*walkHop - 11*pre + 22*blast + 12*kick + 7*blastWave + 8*fan + 10*squat + 4.5*sitDown + 6*plop - 5*recover - 7*pray+12*rise+8*settle-4*curtsy,
      5.5*drive + 4.5*s*blast,
      6.2*s*drift + 8*walk*w + 6.5*s*walkHop - 6*s*pre + 13*s*blast + 7.5*s*kick + 6*blastWave - 8*flutter + 6.5*s*squat + 9*s*hop + 6*s*settle - 5*orbit+8*lean+12*s*jump+6*s*land-6*tiptoe+4*wave
    ));
    r('HairTips'+u,Q(
      5.2*tipDrift + 8*drive + 10.5*walkTip - 7*pre + 18*blast + 10*kick + 10*blastTip + 6.5*squat + 8*plop - 4*recover,
      6.5*drive + 5.5*s*blast,
      10*s*tipDrift - 13*walk*v + 8.5*s*walkTip + 16*s*blast + 10*blastTip - 11.5*shooTip + 7*s*squat + 12*s*settle - 7*s*curtsy+9*lean+13*s*throwUp+10*s*land-7*twistBook+4*bow
    ));

    // Legs: crouch on wind-up, micro-bounce absorbing rainbow recoil, playful dangling foot wiggle while seated!
    const rainKnee=Math.max(0,-heavePulse)*9+Math.max(0,-shiver)*2.5;
    const sitKick=seated*sin(2*seatedPhase+s*1.55),bend=18*pray+14*settle+10*curtsy+12*dip+23*startle+19*land+8*chuckle+19*hide-14*peer+17*snap+17*bow;
    const heel=s>0?tiptoe:0;
    r('Thigh'+u,Q(-80*sitDown-14*squat-12*sitRise-14*pre-rainKnee*.55-35*drive-15*sw+3.5*sitKick-bend-7*s*hop-16*s*jump-9*heel,0,-s*4*sitDown+s*4*hop-9*lean+9*s*jump+7*tiptoe-3*wave));
    r('Knee'+u,Q(83*sitDown+28*squat+23*sitRise+26*pre+rainKnee+38*sw-7.5*sitKick+2*bend+hop*(s>0?18:7)+jump*(s>0?18:37)+43*heel,0,0));
    r('Boot'+u,Q(-4*sitDown-14*squat-11*sitRise-12*pre-rainKnee*.45-15*sw+5*drive+11*sitKick-bend+10*hop+15*jump+13*heel,0,s*3*sitKick+9*lean-5*tiptoe+3*wave));

    const arm='Arm'+u,el='Elbow'+u,hand='Hand'+u;
    const A=P(arm).clone(),E=P(el).clone(),B=P(hand).clone(),origin=P('Chest');
    const a=A.clone(),e=E.clone(),b=B.clone();
    const shift=(p,x,y,z,k)=>p.lerp(V(C+x,y,z),k);
    // Relaxed neutral pose + cheerful bouncy walk arm swing
    shift(e,s*(.185+.004*breath),.377+.003*breath,.023+.056*drive,1);
    shift(b,s*(.235+.007*breath),.292+.003*breath,.049+.132*drive,1);

    // Sit: neatly folded hands on lap
    const tuck=sit*env(.28,1.18,4.63,5.44);
    shift(e,s*.156,.372-.006*plop,.074,tuck);shift(b,s*.081,.304-.008*plop,.163,tuck);
    b.z+=.045*(squat+sitRise);e.z+=.027*(squat+sitRise);

    // Rainbow anticipation: neatly tuck clenched fists in front of tummy ("唔——！")
    shift(e,s*.196,.378,.052,pre);shift(b,s*.166,.326,.140,pre);
    // Rainbow blast (Original GIF signature!): crisp < > elbows flared out-back, clenched gloved fists tucked at waist pumping with every heave!
    shift(e,s*(.234+.012*shiver+.010*kick),.376+.012*heavePulse+.014*kick,-.032,blast);
    shift(b,s*(.194+.009*heavePulse+.006*shiver),.302+.016*heavePulse+.010*kick,.042,blast);

    let twist=-s*3*breath+s*48*tuck+s*18*blast;
    // Front-facing palms stay clear of the chin. Lead with the elbows,
    // then rotate the wrists outward as the light lifts from the hands.
    const open=wish*env(.82,1.13,1.49,2.37);
    if(wish){
      shift(a,s*.105,.480,.043,cup);
      shift(e,s*.160,.367+.044*rise,.108,cup);
      shift(b,s*.063,.421+.061*rise,.210,cup);
      shift(e,s*.211,.488+.033*rise,.083,reach);
      shift(b,s*.292,.567+.042*rise+.024*s*orbit,.164,reach);
      shift(e,s*.165,.366,.085,curtsy);
      shift(b,s*.102,.335,.188,curtsy);
      twist+=s*(23*cup-19*open+32*curtsy);
    }
    if(bubble||pop){
      // Keep the bottle upright in the left palm. The other wrist traces
      // the arc from the neck of the bottle to the lips, then to the sky.
      shift(a,s*.113,.479,.040,hold);
      shift(e,s*.194,.383,.107,hold);
      shift(b,s*.165,.380,.181,hold);
      if(s>0){
        shift(e,.150,.408,.152,dip);shift(b,.006,.469,.229,dip);
        shift(e,.197,.401,.151,blow);shift(b,.136,.469+.010*puff,.254,blow);
        shift(e,.216,.398,.094,float);shift(b,.235,.402,.162,float);
        shift(e,.227,.485,.085,wave);shift(b,.292+.044*flick,.560-.009*flick,.134,wave);
        twist+=-37*dip-16*blow-19*float-32*flick;
      }else{
        shift(e,-.176,.367,.094,dip);shift(b,-.098,.372,.212,dip);
        shift(e,-.187,.358,.072,float);shift(b,-.196,.334,.142,float);
        twist+=23*hold;
      }
      shift(e,s*.214,.360,.108,startle);shift(b,s*.135,.444,.199,startle);
      shift(a,s*.121,.488,.023,throwUp);
      shift(e,s*.244,.477,.101,throwUp);shift(b,s*.299,.582+.020*s,.136,throwUp);
      shift(e,s*.168,.380,.134,laugh);
      shift(b,s*.080,.499+.013*chuckle+.018*s,.262,laugh);
      twist+=s*(16*startle-13*throwUp+24*laugh);
    }
    if(peek||found){
      // Convert the fixed book corners back through the spine. Without
      // counter-rotation the book would follow the face and hide both eyes.
      const corner=V(C+s*.234-.047*lean,.540,.276)
        .sub(pp).sub(sub(P('Spine'),P('Pelvis'))).applyQuaternion(spine.clone().invert())
        .sub(sub(origin,P('Spine'))).applyQuaternion(chest.clone().invert()).add(origin);
      shift(a,s*.113,.474,.052,lift);
      shift(e,s*.191,.387,.107,lift);
      shift(b,s*(.113+.096*read),.363+.039*read,.196,lift);
      shift(e,s*.234-.053*lean,.405+.031*s*lean,.156,hide);
      b.lerp(corner,hide);
      shift(e,s*.168,.363,.133,hug);shift(b,s*.096-.044,.420+.013*s,.233,hug);
      if(s>0){
        shift(e,.231,.439,.102,flourish);
        shift(b,.287,.542,.164,flourish);
      }
      twist+=s*(17*lift-12*hide+21*hug-26*flourish);
    }
    if(s>0){
       // Shoo: gloved palm pressed neatly over nose/mouth in disgusted recoil
       const lip=V(C+-.014,.595,.279).sub(P('Head')).applyQuaternion(head).add(P('Head'));
       const dir=V(-.56,.80,.14).normalize().applyQuaternion(head);
       const wrist=lip.addScaledVector(dir,-.039);
       shift(a,.112,.482,.049,cover);
       shift(e,.157,.415+.006*flutter,.173,cover);b.lerp(wrist,cover);
       twist+=-69*cover;
    }else{
       // Shoo: brisk snappy 4-beat fanning hand in front of chest ("臭死了快扇走！")
       shift(a,-.113,.478,.041,fan);
       shift(e,-.154-.062*flap,.395+.042*flap,.148+.022*sin(beat),fan);
       shift(b,-.078-.255*flap,.422+.122*flap+.026*sin(beat),.215-.105*flap,fan);
       twist+=fan*(26-54*flap);
    }
    const q1=turn(sub(E,A),sub(e,a)),q2=turn(sub(B,E).applyQuaternion(q1),sub(b,e)).multiply(q1);
    const fore=sub(b,e).normalize();
    const palm=fore.clone().lerp(V(-s*.37,-.49,.79).normalize(),tuck);
    palm.lerp(V(-s*.82,.41,.40).normalize(),cup);
    palm.lerp(V(s*.50,.77,.33).normalize(),open);
    palm.lerp(V(-s*.63,-.20,.74).normalize(),curtsy);
    palm.lerp(V(-s*.68,-.38,.62).normalize(),pre);
    palm.lerp(V(-s*.42,-.78,.46).normalize(),blast);
    if(bubble||pop){
      palm.lerp(V(-s*.34,.83,.41).normalize(),hold);
      if(s>0){
        palm.lerp(V(-.86,.18,.39).normalize(),dip);
        palm.lerp(V(-.43,.80,.28).normalize(),blow);
        palm.lerp(V(.15+.56*flick,.86,.24).normalize(),wave);
      }
      palm.lerp(V(-s*.76,.51,.33).normalize(),startle);
      palm.lerp(V(s*.34,.82,.36).normalize(),throwUp);
      palm.lerp(V(-s*.62,.73,.30).normalize(),laugh);
    }
    if(peek||found){
      palm.lerp(V(-s*.69,.54,.47).normalize(),lift);
      palm.lerp(V(-s*.40,.81,.33).normalize(),hide);
      palm.lerp(V(-s*.80,.36,.44).normalize(),hug);
      if(s>0)palm.lerp(V(.50,.76,.32).normalize(),flourish);
    }
    if(s>0)palm.lerp(V(-.64,.76,.11).normalize().applyQuaternion(head),cover);
    if(s<0)palm.lerp(V(.72-1.52*flap,.82,.34).normalize(),fan);
    const q3=turn(sub(B,E).applyQuaternion(q2),palm).multiply(q2).premultiply(new T.Quaternion().setFromAxisAngle(palm.normalize(),twist*rad));
    r(arm,q1);r(el,q1.clone().invert().multiply(q2));r(hand,q2.clone().invert().multiply(q3));
    pos(arm,sub(a,origin));pos(el,sub(e,a).applyQuaternion(q1.clone().invert()));pos(hand,sub(b,e).applyQuaternion(q2.clone().invert()));
 }

 const blink=idle*(env(1.19,1.27,1.31,1.41)+env(3.64,3.73,3.75,3.84))+sit*(env(1.85,1.93,1.97,2.08)+env(3.85,3.93,3.97,4.08))+shoo*(.18*disgust+.78*env(1.12,1.20,1.24,1.36))+rain*(env(.40,.54,2.80,3.04)+.85*env(3.08,3.16,3.19,3.30));
 // A short breath uses the existing jaw. Only Rainbow owns the Squint track.
 const bubbleBreath=bubble*.146*env(.72,.93,1.47,1.67);
 const jaw=rain*env(.358,.526,2.62,2.98)+bubbleBreath;
 const prayerBlink=wish*(env(.29,.44,.69,.83)+env(2.08,2.22,2.45,2.67));
 const playBlink=bubble*(env(.21,.29,.32,.44)+.78*env(.88,1.04,1.21,1.47)+env(4.69,4.77,4.82,4.97))+
   pop*(env(.01,.068,.132,.204)+env(.51,.62,.81,.95)+env(.99,1.07,1.19,1.34))+
   peek*(env(.39,.49,.54,.70)+env(3.87,4.04,4.10,4.29))+found*(env(.02,.11,.18,.29)+env(.66,.84,1.06,1.28));
 set('PhoebeBody','weights',[sat(blink+prayerBlink+playBlink-jaw),jaw]);
 scale('Chair',sit*env(.01,.48,5.14,5.58));

 const mouth=rain*env(.36,.54,2.56,2.94)+bubbleBreath;
 // Keep OpenMouth transform locked to ink.mjs head-space aperture while pulsing smoothly with retch heaves!
 scale('OpenMouth',mouth*(1-.045*pre-.015*heavePulse),mouth*(1+.065*pre+.036*heavePulse+.014*shiver),mouth);
 pos('OpenMouth',sub(V(C,.570+.054*mouth,.259),P('Head')));
 const squint=rain*env(.32,.46,2.88,3.04);scale('Squint',squint);

 const sy=streamIn*(1+.036*heavePulse+.014*shiver),roll=-2.6*heavePulse-1.1*shiver;
 // Encode entrance sweep in scale.x (streamIn) and forward exit pinch-off in scale.z (streamOut)!
 scale('Spectrum',streamIn,sy,streamOut);r('Spectrum',Q(0,0,roll));

 // Flowing translucent stars & bokeh bubbles streaming outward along the live 3D rainbow spline!
 const {sampleStream}=require('./props.cjs');
 const frontU=.024+1.08*Math.pow(streamIn,.62), backU=-.08+1.06*Math.pow(streamOut,.84);
 const vLanes=[.16,.52,.22,.76,.84];
 for(let k=0;k<5;k++){
   const name='Glint'+k;
   const prog=((t*1.12+k*.20)%1+1)%1;
   const u=.14+.60*prog;
   const [sx,sz,roof,floor,thick]=sampleStream(u);
   const lane=vLanes[k]+.05*sin(t*6+k*1.7);
   const gy=roof+(floor-roof)*lane;
   const gz=sz+thick+.018;
   const a=V(sx,(gy-.620)*(1+.036*heavePulse),gz-.259).applyQuaternion(Q(0,0,roll));
   pos(name,sub(a.add(V(C,.620,.259)),P('Head')));
   const vis=ease(.02,.08,frontU-u)*(streamOut>.001?ease(.02,.09,u-backU):1)*ease(0,.12,prog)*(1-ease(.82,1,prog));
   const twinkle=.70+.38*sin(t*11+k*2.3);
   scale(name,rain*streamIn*(1-ease(.96,1,streamOut))*vis*twinkle);
 }
}
module.exports=g=>{for(const [name,dur] of Object.entries(durations))g.clip(name,dur,(t,d,set)=>pose(name,t,d,set))};
