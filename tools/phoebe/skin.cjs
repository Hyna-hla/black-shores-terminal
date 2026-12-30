const {THREE}=require('./config.cjs');
const C=.0085,sides=[-1,1],sat=x=>Math.max(0,Math.min(1,x)),ease=(a,b,x)=>{let f=sat((x-a)/(b-a));return f*f*(3-2*f)};
const V=(...p)=>new THREE.Vector3(...p),bones=[],names={},suffix=s=>s>0?'_L':'_R';
function add(name,parent,x,y,z){names[name]=bones.length;bones.push({name,parent,p:V(x,y,z)})}
add('Root',null,C,0,0);add('Pelvis','Root',C,.246,.022);add('Spine','Pelvis',C,.349,.014);add('Chest','Spine',C,.434,.015);add('Head','Chest',C,.529,.023);
for(const s of sides){
 const u=suffix(s);add('Hair'+u,'Head',C+s*.219,.588,-.109);add('HairTips'+u,'Hair'+u,C+s*.266,.399,-.124);
 add('Arm'+u,'Chest',C+s*.113,.473,.013);add('Elbow'+u,'Arm'+u,C+s*.191,.381,.012);add('Hand'+u,'Elbow'+u,C+s*.248,.305,.018);
 add('Thigh'+u,'Pelvis',C+s*.074,.232,.025);add('Knee'+u,'Thigh'+u,C+s*.074,.133,.025);add('Boot'+u,'Knee'+u,C+s*.074,.062,.026);
}
add('Skirt','Pelvis',C,.342,.034);add('Cape','Chest',C-.097,.454,-.063);
module.exports={C,sides,ease,sat,V,bones,names,suffix};
