// Calibrated on the 1024px plates, checked at desktop 120 & 220. Keep colour,
// iris motifs and distinctive facial features in the original artwork.
//   hair: contrast, reflected-light temperature (-1 blue .. +1 gold),
//         painted sheen line (UV), rim weight.
//   face: contact shadow, cheek strength, peach vs rose, iris separation.
// The third hair value follows the hair under hats, not the top of the hat.
const paint = {
  shorekeeper:   [[.94,-.92,.358,.80], [.78,.63,.29,.84]], // preserve the luminous points on the hood
  aemeath:       [[.91, .20,.362,.52], [.79,.54,.26,.83]],
  qingxiao:      [[.77,-.88,.406,.82], [.67,.71,.36,.60]], // star and forehead mark
  lily:          [[.90,-.47,.351,.91], [.78,.61,.14,1.05]],
  denia:         [[.99, .28,.368,.59], [.83,.68,.17,1.08]],
  'rover-female':[[1.11,-.35,.342,1.19],[.86,.56,.79,.83]],
  'rover-male':  [[1.17,-.62,.367,1.28],[.91,.42,.93,.89]],
  cartethyia:    [[1.12,.71,.307,.54], [.87,.59,.55,1.17]],
  iuno:          [[.94,-.82,.333,1.04],[.84,.57,.23,.92]],
  mornye:        [[1.17,-.68,.402,.51],[.70,.49,.08,.88]], // do not change the eye visible through the bangs
  sigrika:       [[.87, .84,.363,.59], [.89,.67,.58,.96]],
  hutao:         [[.82, .62,.452,1.04],[.95,.61,.38,.54]], // preserve white blossom
  si:            [[.94,-.31,.369,.59], [.76,.49,.42,.74]],
  sakiko:        [[1.08,-.60,.306,.61],[.93,.54,.71,.86]],
  mutsumi:       [[1.15,-.08,.311,.49],[.89,.48,.57,1.19]],
  'silver-wolf': [[1.02,-.96,.470,.77],[.95,.55,.21,1.23]],
  feiying:       [[.97, .32,.523,.63], [.78,.66,.15,.94]],
  shu:           [[.88, .53,.347,.66], [.84,.65,.65,1.05]],
  surtr:         [[.76, .55,.321,1.02],[.87,.59,.24,.91]],
  morpheus:      [[1.06,.75,.355,.64], [.80,.59,.82,.85]],
  cinderella:    [[.93,-.81,.366,.74], [.86,.62,.12,.82]],
  elyms:         [[1.08,-.72,.394,.55],[.75,.57,.31,.57]], // asymmetric heart and arrow
  lacrimosa:     [[.88,-.24,.350,.83], [.90,.69,.09,.73]],
  aya:           [[.96,-.84,.414,.58], [.84,.57,.49,.64]], // blue-gold star
  lucielle:      [[1.08,.87,.363,.58], [.78,.51,.71,.90]],
  anna:          [[.92, .69,.340,.70], [.92,.83,.28,.84]],
  phoebe:        [[1.08,.76,.335,.55], [.90,.87,.62,.98]],
  chisa:         [[1.15,-.43,.302,1.26],[.97,.69,.18,.85]],
  hsin:          [[1.12,-.21,.431,.54],[.74,.82,.67,.78]],
  hiyuki:        [[1.08,-.72,.398,.52],[.89,.76,.12,1.04]],
  lynae:         [[1.01,.73,.321,.59], [.77,.77,.41,.84]],
  suisui:        [[1.09,.87,.410,.48], [.80,.82,.93,.91]],
  jinhsi:        [[1.21,-.70,.393,.53],[.91,.86,.51,1.25]],
  phrolova:      [[1.07,-.32,.330,.78],[.79,.59,.19,.80]],
  camellya:      [[1.17,-.52,.474,.61],[.93,.87,.28,.94]],
  carlotta:      [[1.19,-.90,.345,.48],[.88,.85,.37,1.07]],
  changli:       [[.95, .86,.353,.65], [.82,.71,.79,.88]],
  suoming:       [[.80, .78,.415,.97], [.89,.70,.66,.81]],
  roccia:        [[.83,-.34,.411,.79], [.87,.71,.19,.82]],
  lupa:          [[.88, .42,.371,.76], [.85,.75,.54,.89]],
  galbrena:      [[1.10,-.91,.398,.60],[.88,.69,.22,1.03]],
  lucy:          [[.99,-.40,.310,.53], [.74,.68,.21,.73]], // eye liner is part of the painted sprite
  furina:        [[1.18,-.85,.480,.55],[.83,.80,.28,.71]],
};

export function illustrationFor(id) {
  if (!Object.hasOwn(paint,id)) return undefined;
  const [hair,face] = paint[id];
  return { hair: [...hair], face: [...face] };
}
