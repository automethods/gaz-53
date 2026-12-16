import {t} from './language.mjs';
import * as T from 'three';

// Service tools and access points that are absent from R05 are teaching aids.
// Positions are in the same model coordinates as the source GLBs, in meters.
const tools = {
  'clutch-pedal': [t('Педаль зчеплення · навчальний привод'), [-.40,.23,1.31], 'pedal'],
  'plug-boot': [t('Наконечник свічкового проводу'), [.252,.233,.109], 'boot'],
  'plug-tool': [t('Свічковий ключ'), [.34,.255,.134], 'socket'],
  'wire-gauge': [t('Дротяний щуп'), [.35,.294,.168], 'wire'],
  'compression-gauge': [t('Компресометр'), [.38,.39,.151], 'gauge'],
  'throttle-link': [t('Умовна тяга дроселя карбюратора'), [.052,.381,.201], 'lever'],
  'oil-drain-plug': [t('Зливна пробка піддона'), [.018,-.217,.370], 'plug'],
  'oil-seal': [t('Ущільнення пробки'), [.039,-.237,.385], 'seal'],
  'oil-tray': [t('Ємність для відпрацьованої оливи'), [.018,-.39,.370], 'tray'],
  'oil-filler': [t('Оливоналивний патрубок'), [.036,.307,-.040], 'filler'],
  'oil-funnel': [t('Лійка для оливи'), [.036,.414,-.040], 'funnel'],
  'oil-dipstick': [t('Щуп рівня оливи'), [-.236,.168,.267], 'dipstick'],
  'oil-filter-cover': [t('Кожух відцентрового фільтра'), [-.142,.268,.122], 'filter-cover'],
  'oil-filter-rotor': [t('Ротор відцентрового фільтра'), [-.142,.258,.122], 'filter-rotor'],
  'ignition-control': [t('Навчальне керування пуском двигуна'), [.316,.058,.396], 'button'],
  'oil-pressure': [t('Навчальний покажчик тиску оливи'), [.348,.302,.366], 'mini-gauge'],
  'rocker-arm': [t('Коромисло · умовний розріз'), [.222,.260,.089], 'rocker'],
  'lash-locknut': [t('Контргайка коромисла'), [.248,.267,.089], 'nut'],
  'lash-screw': [t('Регулювальний гвинт'), [.248,.278,.089], 'screw'],
  'lash-gauge': [t('Плоский щуп'), [.243,.233,.171], 'blade'],
  'toe-front': [t('Мірна рейка біля передніх точок ободів'), [0,-.2875,.576], 'toe-bar'],
  'toe-rear': [t('Мірна рейка біля задніх точок ободів'), [0,-.2875,1.076], 'toe-bar'],
  'camber-gauge': [t('Вертикаль і площина правого переднього колеса'), [1.01,-.268,.658], 'angle'],
  'kingpin-gauge': [t('Вісь правого шворня та вертикаль'), [.745,-.271,.787], 'angle'],
  'tie-clamp-left': [t('Лівий стяжний хомут тяги'), [-.648,-.3565,.994], 'clamp'],
  'tie-clamp-right': [t('Правий стяжний хомут тяги'), [.648,-.3565,.994], 'clamp'],
  'frame-stand': [t('Стійка опора рами'), [.48,-.776,1.41], 'frame-stand'],
  'axle-stand': [t('Окрема стійка опора під балкою'), [.525,-.788,.826], 'axle-stand'],
  'wheel-chock': [t('Противідкотні упори'), [1.022,-.79,4.997], 'chock'],
  'transmission-jack': [t('Монтажний пристрій під коробкою'), [.05,-.645,1.49], 'jack'],
  'shift-link': [t('Привод перемикання · умовна точка від’єднання'), [.05,.019,1.418], 'link'],
  'clutch-link': [t('Привод зчеплення · умовна точка від’єднання'), [-.205,-.085,1.167], 'link'],
  'brake-link': [t('Привод стоянкового гальма · умовна точка від’єднання'), [-.146,-.147,1.598], 'link'],
  'speedometer-link': [t('Трос спідометра · умовна точка від’єднання'), [.17,-.135,1.593], 'link'],
  'transmission-fill': [t('Контрольна пробка оливи'), [.122,-.056,.167], 'plug'],
  'transmission-breather': [t('Сапун картера коробки'), [.057,.116,.184], 'breather'],
  'hub-indicator': [t('Індикатор осьового переміщення'), [1.066,-.267,.714], 'indicator'],
  'shaft-support-front': [t('Опора проміжного вала'), [.04,-.69,2.22], 'shaft-stand'],
  'shaft-support-rear': [t('Опора заднього вала'), [.036,-.74,3.54], 'shaft-stand'],
  'shaft-indicator': [t('Індикатор биття вала'), [.159,-.24,3.544], 'indicator'],
  'shaft-bench': [t('Стенд для двох карданних валів · навчальна модель'), [.04,-.70,2.912], 'bench'],
  'balance-weight': [t('Коригувальний вантаж · умовне місце'), [.083,-.561,3.545], 'weight'],
};

const anchors = {
  'clutch-pedal':'clutch', 'plug-boot':'spark-plug', 'plug-tool':'spark-plug',
  'wire-gauge':'spark-plug', 'compression-gauge':'spark-plug', 'throttle-link':'carburetor',
  'oil-drain-plug':'oil-pan', 'oil-seal':'oil-pan', 'oil-tray':'oil-pan', 'oil-filler':'engine-shell',
  'oil-dipstick':'engine-shell', 'oil-filter-cover':'engine-shell', 'oil-filter-rotor':'engine-shell',
  'ignition-control':'starter', 'oil-pressure':'engine-shell', 'rocker-arm':'intake-valve',
  'lash-locknut':'intake-valve', 'lash-screw':'intake-valve', 'lash-gauge':'intake-valve',
  'toe-front':'front-wheels', 'toe-rear':'front-wheels', 'camber-gauge':'front-wheels', 'kingpin-gauge':'front-axle',
  'tie-clamp-left':'tie-rod', 'tie-clamp-right':'tie-rod', 'frame-stand':'frame', 'axle-stand':'front-axle',
  'wheel-chock':'rear-wheels', 'transmission-jack':'gearbox', 'shift-link':'gearbox', 'clutch-link':'clutch',
  'brake-link':'brakes', 'speedometer-link':'gearbox', 'transmission-fill':'gearbox-shell',
  'transmission-breather':'gearbox-shell', 'hub-indicator':'front-hub-bearing',
  'shaft-support-front':'cardan-front', 'shaft-support-rear':'cardan-rear', 'shaft-indicator':'cardan-rear',
  'shaft-bench':'cardan', 'balance-weight':'cardan-rear',
};

export const guidedToolLabels = Object.fromEntries(Object.entries(tools).map(([id, [label]]) => [id, label]));

export function createGuidedTools(world) {
  const root = new T.Group();
  root.name = 'Guided service aids';
  world.add(root);
  const gold = new T.MeshStandardMaterial({color:0xe6a43e, metalness:.26, roughness:.37});
  const black = new T.MeshStandardMaterial({color:0x192a29, roughness:.69});
  const steel = new T.MeshStandardMaterial({color:0x9caea6, metalness:.49, roughness:.37});
  const oil = new T.MeshStandardMaterial({color:0x9d5425, metalness:.04, roughness:.2});
  const face = new T.MeshBasicMaterial({color:0xe4ddbb});
  const stripe = new T.MeshBasicMaterial({color:0xe5fca9});
  const needleMaterial = new T.MeshBasicMaterial({color:0xc23821});
  const yAxis = new T.Vector3(0,1,0);
  const scratch = new T.Vector3();
  const scratch2 = new T.Vector3();
  const origin = new T.Vector3();
  const dialNeedles = new Map();
  const entries = new Map();

  function mesh(group, geometry, material, position) {
    const item = new T.Mesh(geometry,material);
    item.position.fromArray(position);
    group.add(item);
    return item;
  }
  function box(group, dimensions, position, material = gold) {
    return mesh(group, new T.BoxGeometry(...dimensions), material, position);
  }
  function cyl(group, top, base, height, position, material = steel, rotation = [0,0,0], sides = 24) {
    const item = mesh(group, new T.CylinderGeometry(top,base,height,sides), material, position);
    item.rotation.set(...rotation);
    return item;
  }
  function ring(group, radius, thickness, position, material = steel, rotation = [0,0,0]) {
    const item = mesh(group, new T.TorusGeometry(radius, thickness, 8, 24), material, position);
    item.rotation.set(...rotation);
    return item;
  }
  function tube(group, points, radius, material = steel) {
    const curve = new T.CatmullRomCurve3(points.map(point => new T.Vector3(...point)),false,'centripetal');
    return mesh(group,new T.TubeGeometry(curve,Math.min(24, points.length*5),radius,8,false),material,[0,0,0]);
  }
  function gauge(group, id, radius) {
    cyl(group,radius,radius,.018,[0,0,0],gold,[Math.PI/2,0,0]);
    mesh(group,new T.CircleGeometry(radius*.85,36),face,[0,0,.0095]);
    ring(group,radius*.92,.0025,[0,0,.012],black);
    for (let i=0;i<9;i++) {
      const angle = (-135+i*33.75)*Math.PI/180;
      const item = box(group,[.0018,radius*.14,.001],[Math.sin(angle)*radius*.68,Math.cos(angle)*radius*.68,.011],black);
      item.rotation.z = -angle;
    }
    const pivot = new T.Group();
    pivot.position.z=.013;
    group.add(pivot);
    box(pivot,[.0023,radius*.75,.002],[0,radius*.24,0],needleMaterial);
    cyl(pivot,.004,.004,.002,[0,0,0],black,[Math.PI/2,0,0]);
    dialNeedles.set(id,pivot);
  }
  function stand(group, height) {
    box(group,[.28,.032,.285],[0,-.025,0],black);
    cyl(group,.079,.13,height*.55,[0,height*.275,0],gold,[0,Math.PI/4,0],4);
    cyl(group,.037,.039,height*.48,[0,height*.75,0],steel,[0,Math.PI/4,0],4);
    box(group,[.157,.041,.092],[0,height,0],gold);
    box(group,[.03,.026,.092],[-.068,height+.025,0],steel);
    box(group,[.03,.026,.092],[.068,height+.025,0],steel);
  }
  const builders = {
    pedal(group) {
      tube(group,[[0,-.115,-.047],[0,-.055,-.015],[0,.045,.009]],.011);
      box(group,[.081,.02,.077],[0,.047,-.012],black);
      for (const z of [-.035,-.012,.011]) box(group,[.072,.0025,.005],[0,.058,z],steel);
    },
    boot(group) {
      const body = cyl(group,.014,.013,.043,[0,0,0],black);
      body.rotation.z=-Math.PI*.25;
      tube(group,[[.014,.016,0],[.033,.038,.003],[.022,.059,.02],[.009,.078,.06]], .004,black);
    },
    socket(group) {
      cyl(group,.009,.012,.122,[0,.034,0],steel,[0,0,-Math.PI/4],8);
      cyl(group,.014,.013,.028,[-.032,.002,0],steel,[0,0,-Math.PI/4],6);
      cyl(group,.005,.005,.112,[.024,.071,0],gold,[Math.PI/2,0,0]);
    },
    wire(group) {
      cyl(group,.006,.007,.063,[.008,.012,0],gold,[0,0,-.46]);
      ring(group,.012,.0013,[-.008,-.021,0],steel);
    },
    gauge(group,id) {gauge(group,id,.055);},
    'mini-gauge'(group,id) {gauge(group,id,.04);},
    indicator(group,id) {
      gauge(group,id,.038);
      box(group,[.027,.1,.032],[0,-.076,0],black);
      cyl(group,.004,.005,.043,[0,-.013,-.024],steel,[Math.PI/2,0,0]);
    },
    lever(group) {
      box(group,[.044,.013,.012],[0,0,0],gold);
      cyl(group,.009,.009,.013,[.017,0,0],steel,[0,0,0],6);
    },
    plug(group) {
      cyl(group,.016,.018,.012,[0,0,0],gold,[0,0,0],6);
      cyl(group,.012,.012,.013,[0,.009,0],steel);
    },
    seal(group) {ring(group,.014,.002,[0,0,0],oil,[Math.PI/2,0,0]);},
    tray(group) {
      box(group,[.32,.014,.23],[0,0,0],black);
      for (const sign of [-1,1]) {
        box(group,[.32,.035,.012],[0,.015,sign*.109],black);
        box(group,[.012,.035,.23],[sign*.155,.015,0],black);
      }
    },
    filler(group) {
      cyl(group,.021,.022,.073,[0,-.025,0]);
      cyl(group,.026,.026,.014,[0,.013,0],gold,[0,0,0],12);
    },
    funnel(group) {
      cyl(group,.058,.014,.064,[0,.025,0],gold);
      cyl(group,.012,.01,.056,[0,-.031,0],steel);
      ring(group,.056,.003,[0,.057,0],black,[Math.PI/2,0,0]);
    },
    dipstick(group) {
      ring(group,.016,.003,[0,0,0],gold);
      box(group,[.008,.135,.002],[0,-.078,0],steel);
      for (const y of [-.121,-.134]) box(group,[.010,.002,.003],[0,y,0],gold);
    },
    'filter-cover'(group) {
      cyl(group,.034,.044,.065,[0,.010,0],steel,[0,0,0],16);
      cyl(group,.045,.045,.008,[0,-.022,0],gold);
      cyl(group,.008,.008,.017,[0,.047,0],steel,[0,0,0],6);
    },
    'filter-rotor'(group) {
      const deposits=cyl(group,.028,.034,.034,[0,.019,0],oil,[0,0,0],16);
      deposits.userData.deposits=true;
      cyl(group,.009,.017,.066,[0,.024,0],steel);
      cyl(group,.041,.041,.013,[0,-.011,0],steel);
    },
    button(group) {
      cyl(group,.018,.021,.013,[0,0,0],black,[Math.PI/2,0,0]);
      cyl(group,.013,.013,.011,[0,0,.009],gold,[Math.PI/2,0,0]);
    },
    rocker(group) {
      box(group,[.050,.011,.014],[0,0,0]);
      cyl(group,.012,.012,.021,[-.007,.001,0],steel,[Math.PI/2,0,0]);
    },
    nut(group) {cyl(group,.008,.008,.006,[0,0,0],gold,[0,0,0],6);},
    screw(group) {cyl(group,.006,.006,.012,[0,0,0],steel);box(group,[.008,.002,.002],[0,.006,0],black);},
    blade(group) {
      box(group,[.065,.0025,.013],[0,0,0],steel);
      box(group,[.034,.005,.021],[.033,0,0],gold);
    },
    'toe-bar'(group) {
      box(group,[1.36,.018,.018],[0,0,0]);
      for (const sign of [-1,1]) box(group,[.029,.026,.11],[sign*.695,0,.005],steel);
      box(group,[.25,.04,.034],[0,0,0],black);
      for (const x of [-.09,-.045,0,.045,.09]) box(group,[.004,.012,.001],[x,.007,.018],stripe);
    },
    angle(group) {
      box(group,[.014,.49,.014],[0,0,0],gold);
      box(group,[.013,.49,.013],[.048,0,.015],steel);
      for (const y of [-.18,-.12,-.06,0,.06,.12,.18]) box(group,[.039,.005,.008],[.004,y,0],face);
    },
    clamp(group) {
      ring(group,.028,.006,[0,0,0],steel,[0,Math.PI/2,0]);
      box(group,[.025,.018,.027],[0,-.033,0],gold);
    },
    'frame-stand'(group){stand(group,.65);},
    'axle-stand'(group){stand(group,.48);},
    'shaft-stand'(group){stand(group,.40);},
    chock(group) {
      const shape = new T.Shape();
      shape.moveTo(-.11,0);shape.lineTo(.11,0);shape.lineTo(.11,.125);shape.closePath();
      const item = mesh(group,new T.ExtrudeGeometry(shape,{depth:.20,bevelEnabled:false}),gold,[.10,0,0]);
      item.rotation.y=-Math.PI/2;
    },
    jack(group) {
      box(group,[.43,.052,.57],[0,-.094,0],black);
      for (const x of [-.17,.17]) for (const z of [-.22,.22]) cyl(group,.055,.055,.045,[x,-.12,z],steel,[0,0,Math.PI/2]);
      cyl(group,.04,.10,.26,[0,.056,0],gold);
      box(group,[.27,.030,.24],[0,.197,0],steel);
      for (const x of [-.11,.11]) box(group,[.025,.027,.24],[x,.206,0],gold);
    },
    link(group) {
      cyl(group,.013,.013,.083,[0,0,0],gold,[Math.PI/2,0,0]);
      ring(group,.023,.005,[0,0,.052],steel);
    },
    breather(group) {
      cyl(group,.011,.014,.022,[0,0,0],gold,[0,0,0],6);
      cyl(group,.014,.014,.009,[0,.012,0],steel);
    },
    bench(group) {
      box(group,[.30,.073,2.56],[0,-.027,0],black);
      for (const z of [-1.23,-.03,1.17]) {
        box(group,[.26,.19,.12],[0,.09,z],gold);
        for (const sign of [-1,1]) cyl(group,.043,.043,.08,[sign*.065,.197,z],steel,[Math.PI/2,0,0]);
      }
    },
    weight(group){box(group,[.036,.022,.084],[0,0,0]);},
  };

  function nodeFor(id) {
    if (entries.has(id)) return entries.get(id);
    const [label, xyz, type] = tools[id];
    const node = new T.Group();
    node.userData.partId = id;
    node.userData.source = 'schematic';
    node.userData.anchorPart = anchors[id];
    builders[type](node,id);
    root.add(node);
    const entry = {node, part:{id,label,source:'schematic'}, local:new T.Vector3(), xyz};
    entries.set(id,entry);
    return entry;
  }
  const hose = cyl(root,.005,.005,1,[0,0,0],black);
  const oilFlow = cyl(root,.007,.009,.18,[0,0,0],oil);
  const fluid = box(root,[.277,.004,.186],[.018,-.381,.370],oil);
  const levelDrop = box(root,[.015,.009,.010],[.124,-.054,.167],oil);
  const marks = ['cardan-flange-front','cardan-joint','cardan-flange-rear'].map(id => ({
    id, left:box(root,[.013,.009,.045],[0,0,0],stripe), right:box(root,[.013,.009,.045],[0,0,0],stripe),
  }));

  function node(id) { return nodeFor(id).node; }
  function show(id) {
    const item = node(id);
    item.visible = true;
    return item;
  }
  function lift(id, y, x = 0, z = 0) {
    const item = node(id);
    item.position.fromArray(tools[id][1]).add(scratch.set(x,y,z));
    return item;
  }
  function needle(id, amount) {
    dialNeedles.get(id).rotation.z = 2.30 - 4.60 * amount;
  }
  function aidConnection(item, a, b) {
    scratch2.copy(b).sub(a);
    item.position.copy(a).addScaledVector(scratch2,.5);
    item.scale.y=scratch2.length();
    item.quaternion.setFromUnitVectors(yAxis,scratch2.normalize());
    item.visible=true;
  }
  function compressionDial(cylinder, installation, reading, {camera}) {
    const bank = cylinder <= 4 ? 1 : -1;
    const z = [.106,.229,.352,.475,.082,.205,.328,.451][cylinder-1];
    // The full engine has one authored cutaway plug. Other adapters are shown
    // using the respective R05 cylinder centers and the same arrangement.
    origin.set(bank*.218,.207,z);
    const item = show('compression-gauge');
    item.position.set(bank*(.35+.10*(1-installation)), .384+.025*(1-installation), z+.019);
    item.lookAt(camera.position);
    needle('compression-gauge', reading / 1.15);
    if (installation > 0) aidConnection(hose,origin,item.position);
  }
  function valveGauge(target, p, {locate}) {
    const item = show('lash-gauge');
    const end = locate(target,origin);
    if (end) item.position.copy(end).add(scratch.set(.025,.037,.085*(1-p)+.018));
    item.rotation.y = Math.PI*.43;
  }
  function plugLift(p, {move,spin}) {
    move('spark-plug',.125*p,.134*p,.025*p);
    spin('spark-plug',p*Math.PI*4,[.707,.707,0]);
  }
  function toe(p, {spin}) {
    // Deliberately enlarged visual change. The readouts are example distances.
    const radians = .15 - .105*p;
    spin('wheel-front-left',-radians,[0,1,0]);
    spin('wheel-front-right',radians,[0,1,0]);
  }
  function axle(side, value, {move}) {
    move(side+'-axle',0,value,0);
    move(side+'-wheels',0,value,0);
    move(side+'-hubs',0,value,0);
    move(side+'-hub-bearing',0,value,0);
  }
  function useJack(drop, slide, {move}) {
    move('gearbox',0,-drop,slide);
    lift('transmission-jack',-drop,0,slide);
  }
  function shafts(drop, {move}) {
    move('cardan',0,-drop,0);
  }
  function shaftDrive(drop, travel, rotation, view) {
    view.move('cardan',0,-drop+travel,0);
    view.spin('cardan-front',rotation);
    view.spin('cardan-rear',rotation);
  }
  function markFlanges(ids, {locate}) {
    root.updateMatrixWorld(true);
    for (const {id,left,right} of marks) {
      if (!ids.includes(id)) continue;
      const center = locate(id,origin);
      if (!center) continue;
      left.position.copy(center).add(scratch.set(.035,-.028,-.02));
      right.position.copy(center).add(scratch.set(.035,-.028,.027));
      left.visible = right.visible = true;
    }
  }

  function apply(action, p, view) {
    const {effect,targets,cylinder=1,reading=0,anchor} = action;
    const target = targets[0];
    const {move,spin,getEntry,locate,camera} = view;
    const eased = p*p*(3-2*p);
    const wave = Math.sin(Math.PI*p);
    switch (effect) {
      case 'clutch-engage':
        node('clutch-pedal').rotation.x=.55*(1-p);
        move('clutch-disc',0,0,.068*(1-p));
        spin('clutch-disc',p*Math.PI*2);
        break;
      case 'clutch-release':
        node('clutch-pedal').rotation.x=.55*p;
        move('clutch-disc',0,0,.068*p);
        break;
      case 'clutch-slip':
        node('clutch-pedal').rotation.x=.55-.32*p;
        move('clutch-disc',0,0,.068-.041*p);
        spin('clutch-disc',p*p*Math.PI*2);
        break;
      case 'cardan-articulation':
        axle('rear',.16*p,view);
        move('cardan-rear',0,.040*p,-.055*p);
        spin('cardan-rear',-.115*p,[1,0,0]);
        break;
      case 'drive-final':
        shaftDrive(0,0,p*Math.PI*4,view);
        for (const wheel of ['left','right']) for (const tire of ['inner','outer']) spin(`wheel-rear-${wheel}-${tire}`,p*Math.PI*4/6.83);
        break;
      case 'drive-right-turn':
        for (const [wheel,rate] of [['left',1.32],['right',.68]]) for (const tire of ['inner','outer']) spin(`wheel-rear-${wheel}-${tire}`,p*Math.PI*4*rate);
        break;
      case 'suspension-front':
        axle('front',.12*p,view);
        move('front-springs',0,.031*p,0);
        break;
      case 'suspension-rear':
        axle('rear',.17*p,view);
        move('rear-springs',0,.058*p,0);
        move('cargo-bed',0,-.045*p,0);
        break;
      case 'suspension-damper':
        axle('front',Math.sin(p*Math.PI*6)*.16*(1-p),view);
        move('front-damper',0,Math.sin(p*Math.PI*6)*.05*(1-p),0);
        break;
      case 'hub-expose':
        move('wheel-front-right',.43*eased,0,0);
        break;
      case 'rear-halfshaft':
        move('rear-axle-flange',.50*eased,0,0);
        break;
      case 'boot-off':
      case 'boot-on': {
        const travel=effect==='boot-off'?eased:1-eased;
        lift('plug-boot',travel*.077,travel*.064,-.015*travel);
        if (p>0) show('plug-boot');
        break;
      }
      case 'plug-remove':
        plugLift(eased,view);
        lift('plug-tool',.095*eased,.077*eased,-.025);
        node('plug-tool').rotation.z=p*Math.PI*2;
        break;
      case 'plug-removed':
        plugLift(1,view);
        if (view.lessonId==='compression') getEntry('spark-plug').node.visible=false;
        break;
      case 'spark-gap':
        plugLift(1,view);
        if (locate('spark-plug',origin)) {
          show('wire-gauge').position.copy(origin).add(scratch.set(-.018+.06*(1-p),-.018,.004));
        }
        break;
      case 'plug-install':
        plugLift(1-eased,view);
        break;
      case 'plug-tighten':
        if (locate('spark-plug',origin)) show('plug-tool').position.copy(origin).add(scratch.set(.034,.033,0));
        node('plug-tool').rotation.y=p*Math.PI*.65;
        break;
      case 'throttle-open':
        node('throttle-link').rotation.y=Math.PI*.45*p;
        break;
      case 'gauge-fit':
      case 'gauge-zero':
      case 'gauge-crank':
      case 'gauge-hold': {
        const fit=effect==='gauge-fit' && action.type==='operate'?p:1;
        const indication=effect==='gauge-crank'?reading*p:effect==='gauge-hold'?reading:0;
        compressionDial(cylinder,fit,indication,view);
        if (getEntry('spark-plug')) getEntry('spark-plug').node.visible=false;
        break;
      }
      case 'oil-tray-in':
        lift('oil-tray',0,.29*(1-p),0);
        break;
      case 'oil-drain':
        lift('oil-drain-plug',-.022*p,.106*p,0).rotation.y=p*Math.PI*4;
        oilFlow.position.set(.018,-.302,.370);
        oilFlow.scale.y=.73*(1-p);
        oilFlow.visible=p>0&&p<1;
        fluid.visible=p>.22;
        break;
      case 'oil-close':
        lift('oil-drain-plug',-.022*(1-p),.106*(1-p),0).rotation.y=p*Math.PI*3;
        oilFlow.visible=false;
        fluid.visible=true;
        break;
      case 'filter-open':
      case 'filter-close': {
        const travel=effect==='filter-open'?p:1-p;
        lift('oil-filter-cover',.093*travel,-.068*travel,0);
        if (effect==='filter-open'||p<1) show('oil-filter-rotor');
        else node('oil-filter-rotor').visible=false;
        break;
      }
      case 'filter-clean':
        show('oil-filter-rotor').rotation.y=p*Math.PI*2;
        node('oil-filter-rotor').children.find(child=>child.userData.deposits).visible=p<=.65;
        break;
      case 'oil-fill':
        if (p<1) show('oil-funnel');
        else node('oil-funnel').visible=false;
        oilFlow.position.set(.036,.349,-.040);
        oilFlow.scale.y=.38*wave;
        oilFlow.visible=p>0&&p<1;
        break;
      case 'dipstick-wipe':
        lift('oil-dipstick',.104*Math.sin(Math.PI*p),-.035*wave,0);
        break;
      case 'dipstick-read':
        lift('oil-dipstick',.101*p,-.04*p,0).rotation.z=-.66*p;
        break;
      case 'oil-start':
        show('oil-pressure').lookAt(camera.position);
        needle('oil-pressure',.62*p);
        node('ignition-control').rotation.z=-.28*wave;
        break;
      case 'oil-stop':
        show('oil-pressure').lookAt(camera.position);
        needle('oil-pressure',.62*(1-p));
        break;
      case 'valve-cover-off':
        move('valve-cover',.104*p,.128*p,0);
        break;
      case 'lash-measure':
        valveGauge(anchor??'intake-valve',p,view);
        break;
      case 'lash-unlock':
        lift('lash-locknut',.011*p).rotation.y=p*Math.PI;
        break;
      case 'lash-adjust':
        lift('lash-screw',-.005*p).rotation.y=p*Math.PI*2;
        valveGauge('intake-valve',p,view);
        break;
      case 'lash-lock':
        lift('lash-locknut',.011*(1-p)).rotation.y=-p*Math.PI;
        break;
      case 'toe-straight':
        spin('wheel-front-left',-.15*(1-p),[0,1,0]);
        spin('wheel-front-right',.15*(1-p),[0,1,0]);
        break;
      case 'toe-read-before':
      case 'toe-read-after':
        toe(effect==='toe-read-after'?1:0,view);
        show(target).position.z += .06*(1-p);
        break;
      case 'angle-read':
        node(target).children[1].rotation.z=(target==='camber-gauge'?.075:.21)*p;
        if (action.view==='side') node(target).rotation.y=Math.PI/2;
        break;
      case 'tie-unlock':
        toe(0,view);
        lift(target,-.018*p).rotation.x=p*.65;
        break;
      case 'tie-adjust':
        toe(p,view);
        spin('tie-rod',p*Math.PI*2,[1,0,0]);
        break;
      case 'tie-lock':
        toe(1,view);
        for (const id of targets) lift(id,-.018*(1-p)).rotation.x=.65*(1-p);
        break;
      case 'support-frame':
      case 'support-axle':
      case 'cardan-support':
        lift(target,0,.37*(1-p),0);
        break;
      case 'spring-unload':
        axle('front',-.075*p,view);
        move('front-spring-pack',0,-.029*p,0);
        break;
      case 'spring-unclamp':
        move('spring-clamp',0,-.16*eased,0);
        break;
      case 'spring-unpin':
        move('spring-shackle',.11*p,.046*p,0);
        break;
      case 'spring-lower':
        move('front-spring-pack',.33*p,-.21*p,0);
        break;
      case 'spring-install':
        move('front-spring-pack',.33*(1-p),-.21*(1-p),0);
        move('spring-shackle',.11*(1-p),.046*(1-p),0);
        move('spring-clamp',0,-.16*(1-p),0);
        break;
      case 'spring-load':
        lift('axle-stand',0,.46*p,0);
        lift('frame-stand',0,.51*p,0);
        axle('front',-.075*(1-p),view);
        break;
      case 'selector-test':
        if (target==='selector') move('selector',0,0,.031*Math.sin(p*4*Math.PI));
        else node(target).rotation.x=Math.sin(p*4*Math.PI)*.45;
        break;
      case 'transmission-open':
      case 'transmission-level':
      case 'transmission-close': {
        const travel=effect==='transmission-open'?p:effect==='transmission-close'?1-p:1;
        lift('transmission-fill',0,.060*travel,0).rotation.z=Math.PI*2*travel;
        levelDrop.visible=effect==='transmission-level';
        break;
      }
      case 'chock-set':
        lift('wheel-chock',0,.45*(1-p),0);
        break;
      case 'transmission-support':
        lift('transmission-jack',0,.44*(1-p),0);
        break;
      case 'transmission-links':
        for (const id of targets) lift(id,-.08*p,.13*p,0);
        break;
      case 'transmission-cardan-off':
        move('cardan-front',0,-.115*p,.12*p);
        move('cardan-flange-front',0,-.115*p,.12*p);
        break;
      case 'transmission-slide':
        useJack(0,.27*p,view);
        break;
      case 'transmission-lower':
        useJack(.34*p,.27,view);
        break;
      case 'transmission-seat':
        useJack(.34*(1-Math.min(1,p*2)),.27*Math.min(1,(1-p)*2),view);
        break;
      case 'transmission-restore':
        move('cardan-front',0,-.11*(1-p),.12*(1-p));
        move('cardan-flange-front',0,-.11*(1-p),.12*(1-p));
        for (const id of targets.filter(id=>tools[id])) lift(id,-.08*(1-p),.13*(1-p));
        break;
      case 'hub-spin':
        spin('wheel-front-right',p*Math.PI*2);
        break;
      case 'hub-play':
        move('wheel-front-right',.035*Math.sin(p*Math.PI*4),0,0);
        move('front-hub-bearing',.035*Math.sin(p*Math.PI*4),0,0);
        show('hub-indicator').lookAt(camera.position);
        needle('hub-indicator',.38+.25*Math.sin(p*Math.PI*4));
        break;
      case 'cardan-mark':
        if (p>.55) markFlanges(targets,view);
        break;
      case 'cardan-detach':
        move('cardan-flange-front',0,0,.096*p);
        move('cardan-flange-rear',0,0,-.089*p);
        move('shaft-bearing',0,-.043*p,0);
        markFlanges(marks.map(mark=>mark.id),view);
        break;
      case 'cardan-lower':
      case 'cardan-raise':
        shafts(.31*(effect==='cardan-lower'?p:1-p),view);
        markFlanges(marks.map(mark=>mark.id),view);
        break;
      case 'cardan-attach':
        move('cardan-flange-front',0,0,.096*(1-p));
        move('cardan-flange-rear',0,0,-.089*(1-p));
        move('shaft-bearing',0,-.043*(1-p),0);
        markFlanges(marks.map(mark=>mark.id),view);
        break;
      case 'cardan-indicator':
      case 'cardan-runout':
      case 'balance-run':
      case 'balance-retest': {
        const speed=effect==='cardan-indicator'?0:effect==='cardan-runout'?2:8;
        const reduced=effect==='balance-retest'?.12:effect==='cardan-runout'?.28:.49;
        shaftDrive(.31,.033*reduced*Math.sin(speed*p*Math.PI),speed*p*Math.PI,view);
        const item=lift('shaft-indicator',-.31);
        item.visible=true;
        item.lookAt(camera.position);
        needle('shaft-indicator',.5+reduced*Math.sin(speed*p*Math.PI));
        break;
      }
      case 'balance-mount':
        shafts(.31*p,view);
        break;
      case 'balance-weight-fit':
        shafts(.31,view);
        lift('balance-weight',.09*(1-p),.12*(1-p));
        break;
      case 'cardan-slip-check':
        move('cardan-rear',0,0,.067*Math.sin(p*Math.PI*2));
        break;
    }
  }

  function update(view) {
    const {action, completed=[], progress=0, model, lessonId, stepId, camera} = view;
    for (const {node:item, xyz} of entries.values()) {
      item.visible=false;
      item.position.fromArray(xyz);
      item.rotation.set(0,0,0);
      item.scale.setScalar(1);
      for (const child of item.children) child.visible=true;
    }
    for (const item of [hose,oilFlow,fluid,levelDrop,...marks.flatMap(({left,right})=>[left,right])]) item.visible=false;
    const all=[...completed,action].filter(Boolean);
    const visibleIds=new Set([...(action?.targets??[]),...(action?.aids??[])]);
    if (!action) for (const id of [...(all.at(-1)?.targets??[]),...(all.at(-1)?.aids??[])]) visibleIds.add(id);
    for (const id of visibleIds) if (tools[id]) show(id);
    if (model==='engine'&&lessonId==='spark-plugs'&&stepId==='check-gap') plugLift(1,view);
    if (model==='engine'&&lessonId==='valve-lash'&&['measure-lash','set-lash'].includes(stepId)) {
      view.move('valve-cover',.104,.128,0);
    }
    if (model==='engine'&&lessonId==='engine-oil'&&stepId==='drain'&&completed.some(item=>item.effect==='oil-tray-in')) show('oil-tray');
    if (model==='chassis'&&lessonId==='hub-bearings'&&stepId==='inspect'&&completed.length) moveHub(view);
    if (model==='chassis'&&lessonId==='cardan-service'&&['inspect','balance'].includes(stepId)&&all.some(item=>item.aids?.includes('shaft-bench'))) {
      if (!action || action.effect!=='balance-mount') shafts(.31,view);
    }
    for (const item of completed) apply(item,1,view);
    if (action) apply(action,progress,view);
    // Persist the current assembly state while displaying only the aids
    // relevant to the active instruction and explicitly kept measurements.
    if (action?.cylinder || (!action && all.at(-1)?.cylinder)) node('compression-gauge').lookAt(camera.position);
    if (model!=='engine'||lessonId!=='compression') hose.visible=false;
    if (lessonId==='compression'&&stepId==='crank-and-read'&&action?.type==='choose') {
      hose.visible=false;
      node('compression-gauge').visible=false;
    }
    root.updateMatrixWorld(true);
    return new Map([...entries].filter(([,entry])=>entry.node.visible));
  }

  function moveHub({move}) { move('wheel-front-right',.43,0,0); }

  function dispose() {
    const materials=new Set([gold,black,steel,oil,face,stripe,needleMaterial]);
    root.traverse(item=>item.geometry?.dispose());
    for (const material of materials) material.dispose();
    world.remove(root);
  }

  return {root,update,dispose};
}
