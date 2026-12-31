// Data-only imports keep the desktop garden helpers independent of the 3D map.
export const islands = [
  { name:'听潮屿', latin:'Echo', x:0, z:2.32, scale:1.13, scene:'shores.png', residents:['aemeath','shorekeeper','cartethyia','iuno','mornye','sigrika','shu','surtr','lucielle'] },
  { name:'云帆岬', latin:'Sail', x:-5.64, z:-2.82, scale:.91, scene:'mist.webp', residents:['qingxiao','lily','hutao','si','sakiko','mutsumi','feiying','anna'] },
  { name:'星簇礁', latin:'Prism', x:5.4, z:-2.43, scale:.96, scene:'rinascita.jpg', residents:['denia','rover-female','rover-male','silver-wolf','morpheus','cinderella','elyms','lacrimosa','aya'] },
];
export const islandOf = id => Math.max(0,islands.findIndex(s=>s.residents.includes(id)));
export const seq = n => String(n+1).padStart(2,'0');
export const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
