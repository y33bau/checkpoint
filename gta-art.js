// Original vector artwork for the GTA VI tab: one themed banner per chapter and a hero banner.
// Everything is drawn here as inline SVG (no image files), in a neon sunset style of our own.
const gtaThemes={
  prologue:{sky:['#05040d','#1b1033','#3b1d4f'],sun:['#7b6cff','#2a1c66'],sea:'#0b0a1f',scene:'fence'},
  c1:{sky:['#0d1b2a','#1f5f63','#f29e5c'],sun:['#ffd37a','#ff7a59'],sea:'#0f3b3f',scene:'swamp'},
  c2:{sky:['#1a0f1f','#7a2f3c','#ffb067'],sun:['#ffe29a','#ff8a4c'],sea:'#2a1414',scene:'road'},
  c3:{sky:['#120a2b','#5a1a6b','#ff4fa3'],sun:['#ffe08a','#ff3d8b'],sea:'#1a0b33',scene:'city'},
  c4:{sky:['#0a1a3a','#2b6cb0','#ff9ec7'],sun:['#fff1b8','#ff7eb6'],sea:'#0e3c6e',scene:'beach'},
  c5:{sky:['#07030f','#3a0a24','#b3123d'],sun:['#ff9a6b','#c0143c'],sea:'#14040c',scene:'finale'},
  strangers:{sky:['#0c0620','#3b1470','#19c6c6'],sun:['#b6fff3','#7d3cff'],sea:'#160a33',scene:'neon'},
  'h-tasks':{sky:['#120d05','#5a3b0c','#f2b632'],sun:['#fff2b0','#f29f05'],sea:'#2a1d05',scene:'vault'},
  'h-exploration':{sky:['#03161a','#0f4c5c','#5ee6c8'],sun:['#e6fff6','#3ad1b0'],sea:'#05363f',scene:'waves'},
  'h-discovery':{sky:['#0b0b1e','#2c2c6b','#9a8cff'],sun:['#f1edff','#8c7bff'],sea:'#16163f',scene:'stars'},
};

function gtaPalm(x,y,s,color) {
  const top=[x+6*s,y-58*s];
  const fronds=[[-34,6],[-24,-10],[0,-16],[24,-8],[34,8],[-16,14],[18,16]].map(([dx,dy])=>
    'M'+top[0]+' '+top[1]+' q'+(dx*0.5*s)+' '+(dy*0.5*s-10*s)+' '+(dx*s)+' '+(dy*s+6*s)).join(' ');
  return '<path d="M'+x+' '+y+' q'+(2*s)+' '+(-30*s)+' '+(6*s)+' '+(-58*s)+'" stroke="'+color+'" stroke-width="'+(3.2*s)+'" fill="none" stroke-linecap="round"/>'+
    '<path d="'+fronds+'" stroke="'+color+'" stroke-width="'+(3*s)+'" fill="none" stroke-linecap="round"/>';
}

function gtaSkyline(base,color,seed,{from=0,to=400,glow=''}={}) {
  let html='',x=from,n=seed;
  while(x<to){
    n=(n*9301+49297)%233280;
    const w=10+n%16,h=14+(n>>3)%46;
    html+='<rect x="'+x+'" y="'+(base-h)+'" width="'+w+'" height="'+h+'" fill="'+color+'"/>';
    if(glow&&h>30)for(let wy=base-h+5;wy<base-4;wy+=7)html+='<rect x="'+(x+3)+'" y="'+wy+'" width="'+(w-6)+'" height="1.6" fill="'+glow+'" opacity=".55"/>';
    x+=w+1;
  }
  return html;
}

function gtaScene(theme) {
  const ink='#05030a';
  switch(theme.scene){
    case 'fence':
      return Array.from({length:21},(_,i)=>'<rect x="'+(i*20)+'" y="62" width="2" height="58" fill="'+ink+'"/>').join('')+
        '<path d="M0 66 H400 M0 96 H400" stroke="'+ink+'" stroke-width="2"/>'+
        '<path d="M0 62 '+Array.from({length:40},(_,i)=>'l5 -5 l5 5').join(' ')+'" stroke="'+ink+'" fill="none" stroke-width="1.5"/>'+
        '<path d="M330 0 L250 120 L300 120 Z" fill="#9fb4ff" opacity=".12"/>';
    case 'swamp':
      return '<path d="M0 92 Q60 80 120 90 T240 88 T400 86 V120 H0Z" fill="'+ink+'"/>'+
        gtaPalm(40,96,1,ink)+gtaPalm(330,94,1.15,ink)+gtaPalm(368,98,.8,ink)+
        '<path d="M150 96 h70 l-8 6 h-56z" fill="'+ink+'"/><rect x="176" y="86" width="18" height="10" fill="'+ink+'"/>';
    case 'road':
      return '<path d="M0 90 Q120 78 220 86 T400 84 V120 H0Z" fill="'+ink+'"/>'+
        '<path d="M150 120 L196 86 L204 86 L250 120Z" fill="#1d1416"/><path d="M200 120 V112 M200 106 V100 M200 95 V91" stroke="#ffcf7a" stroke-width="1.5"/>'+
        [30,110,290,370].map(x=>'<rect x="'+x+'" y="40" width="2.5" height="50" fill="'+ink+'"/><rect x="'+(x-8)+'" y="44" width="18" height="2" fill="'+ink+'"/>').join('')+
        '<path d="M0 46 Q70 56 140 46 T280 46 T400 46" stroke="'+ink+'" fill="none"/>'+
        '<rect x="300" y="70" width="40" height="18" fill="'+ink+'"/><rect x="306" y="60" width="28" height="8" fill="#ff4f6d" opacity=".85"/>';
    case 'city':
      return gtaSkyline(98,'#2a0f3d',7,{glow:'#ff7ac0'})+gtaSkyline(110,ink,3,{glow:'#ffd27a'})+
        gtaPalm(26,120,1.1,ink)+gtaPalm(372,120,1.2,ink)+'<rect y="110" width="400" height="10" fill="'+ink+'"/>';
    case 'beach':
      return gtaSkyline(84,'#14254d',11,{from:150,to:400,glow:'#ffe2f0'})+
        '<path d="M0 84 H400 V120 H0Z" fill="'+theme.sea+'"/>'+
        [92,99,106].map((y,i)=>'<path d="M0 '+y+' '+Array.from({length:20},()=>'q10 -3 20 0').join(' ')+'" stroke="#ffd6ea" stroke-width="1" fill="none" opacity="'+(.5-i*.12)+'"/>').join('')+
        '<path d="M0 108 Q100 100 200 110 T400 106 V120 H0Z" fill="#f1c8a8"/>'+gtaPalm(56,116,1.25,ink)+gtaPalm(92,118,.9,ink);
    case 'finale':
      return '<path d="M120 0 L60 120 H90Z M290 0 L330 120 H300Z" fill="#ffb3c7" opacity=".12"/>'+
        gtaSkyline(112,ink,5,{glow:'#ff5c7a'})+
        '<rect x="186" y="40" width="28" height="72" fill="'+ink+'"/><path d="M200 22 L186 40 H214Z" fill="'+ink+'"/>';
    case 'neon':
      return '<g fill="none" stroke-width="2.5">'+
        '<circle cx="80" cy="60" r="18" stroke="#19f0e0"/><path d="M74 54 q6 -8 12 0 q0 8 -6 10 v6 M80 76 v2" stroke="#ff4fd8"/>'+
        '<path d="M300 40 l14 26 h-28z" stroke="#ffe066"/><path d="M340 70 c10 -20 30 -20 34 0" stroke="#19f0e0"/>'+
        '<path d="M150 90 h100" stroke="#ff4fd8"/></g>'+
        '<path d="M0 100 Q100 92 200 102 T400 98 V120 H0Z" fill="'+ink+'"/>'+gtaPalm(380,118,.9,ink);
    case 'vault':
      return '<circle cx="320" cy="62" r="34" fill="none" stroke="#2a1d05" stroke-width="10"/><circle cx="320" cy="62" r="16" fill="#2a1d05"/>'+
        [0,60,120].map(a=>'<rect x="318" y="30" width="4" height="64" fill="#2a1d05" transform="rotate('+a+' 320 62)"/>').join('')+
        '<g fill="#2a1d05">'+[0,1,2].map(i=>'<rect x="'+(40+i*8)+'" y="'+(96-i*14)+'" width="60" height="12" rx="2"/>').join('')+'</g>'+
        '<rect y="108" width="400" height="12" fill="#2a1d05"/>';
    case 'waves':
      return [70,84,98,112].map((y,i)=>'<path d="M0 '+y+' '+Array.from({length:14},()=>'q15 -8 30 0').join(' ')+' V120 H0Z" fill="'+theme.sea+'" opacity="'+(.45+i*.18)+'"/>').join('')+
        '<path d="M300 60 l10 -24 l10 24z" fill="#05363f"/><rect x="306" y="60" width="8" height="30" fill="#05363f"/>';
    case 'stars':
      return Array.from({length:40},(_,i)=>{const x=(i*97)%400,y=(i*53)%80;return '<circle cx="'+x+'" cy="'+y+'" r="'+(i%3?0.8:1.5)+'" fill="#fff" opacity=".7"/>'}).join('')+
        '<path d="M0 104 Q120 86 240 100 T400 96 V120 H0Z" fill="#0b0b1e"/>'+
        '<path d="M90 96 l14 -10 l14 10 l-6 4 h-16z" fill="#0b0b1e"/>';
  }
  return '';
}

function gtaBanner(key,{height=120,sunY=70,sunR=34,uid=key}={}) {
  const theme=gtaThemes[key];
  if(!theme)return '';
  const id='ga-'+uid.replace(/[^a-z0-9-]/gi,'');
  const stripes=Array.from({length:6},(_,i)=>'<rect x="0" y="'+(sunY+4+i*6)+'" width="400" height="'+(1.2+i*0.6)+'" fill="#000"/>').join('');
  return '<svg class="gta-banner" viewBox="0 0 400 '+height+'" preserveAspectRatio="xMidYMid slice" role="presentation" aria-hidden="true">'+
    '<defs><linearGradient id="'+id+'-s" x1="0" y1="0" x2="0" y2="1">'+theme.sky.map((c,i)=>'<stop offset="'+(i/(theme.sky.length-1))+'" stop-color="'+c+'"/>').join('')+'</linearGradient>'+
    '<linearGradient id="'+id+'-u" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+theme.sun[0]+'"/><stop offset="1" stop-color="'+theme.sun[1]+'"/></linearGradient>'+
    '<mask id="'+id+'-m"><rect width="400" height="'+height+'" fill="#fff"/>'+stripes+'</mask></defs>'+
    '<rect width="400" height="'+height+'" fill="url(#'+id+'-s)"/>'+
    '<circle cx="200" cy="'+sunY+'" r="'+sunR+'" fill="url(#'+id+'-u)" mask="url(#'+id+'-m)"/>'+
    gtaScene(theme)+'</svg>';
}

// Hero for the top of the GTA VI tab and the home card: Vice City at dusk with a retro grid.
function gtaHeroBanner(progress=0,{compact=false}={}) {
  const h=compact?110:170;
  const grid=Array.from({length:9},(_,i)=>{const x=-200+i*100;return '<path d="M200 '+(h-46)+' L'+x+' '+h+'" stroke="#ff4fd8" stroke-width=".8" opacity=".55"/>'}).join('')+
    [0,6,14,26,42].map(d=>'<path d="M0 '+(h-46+d)+' H400" stroke="#ff4fd8" stroke-width=".8" opacity=".5"/>').join('');
  const stripes=Array.from({length:7},(_,i)=>'<rect x="0" y="'+(h-92+i*7)+'" width="400" height="'+(1+i*.7)+'" fill="#000"/>').join('');
  return '<svg class="gta-banner gta-hero-art" viewBox="0 0 400 '+h+'" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+
    '<defs><linearGradient id="gh-sky'+h+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0620"/><stop offset=".55" stop-color="#5b1a78"/><stop offset="1" stop-color="#ff5fa8"/></linearGradient>'+
    '<linearGradient id="gh-sun'+h+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe98a"/><stop offset="1" stop-color="#ff3d8b"/></linearGradient>'+
    '<mask id="gh-m'+h+'"><rect width="400" height="'+h+'" fill="#fff"/>'+stripes+'</mask></defs>'+
    '<rect width="400" height="'+h+'" fill="url(#gh-sky'+h+')"/>'+
    Array.from({length:24},(_,i)=>'<circle cx="'+((i*71)%400)+'" cy="'+((i*37)%(h/2))+'" r="'+(i%4?0.7:1.3)+'" fill="#fff" opacity=".6"/>').join('')+
    '<circle cx="200" cy="'+(h-60)+'" r="'+(compact?38:52)+'" fill="url(#gh-sun'+h+')" mask="url(#gh-m'+h+')"/>'+
    gtaSkyline(h-46,'#1d0a35',13,{glow:'#ffd0f0'})+
    '<rect y="'+(h-46)+'" width="400" height="46" fill="#120424"/>'+grid+
    gtaPalm(30,h-30,compact?1:1.35,'#05030a')+gtaPalm(70,h-40,compact?.7:.95,'#05030a')+gtaPalm(372,h-28,compact?1.05:1.4,'#05030a')+
    '<rect y="'+(h-4)+'" width="'+(4*Math.max(0,Math.min(100,progress)))+'" height="4" fill="#5ee6c8"/>'+
    '</svg>';
}

// Official GTA VI images published by Rockstar Games on rockstargames.com/VI, loaded from there (not copied
// into this repository) at a reduced width. Marketing art only, nothing from later in the story. When an
// image does not load, it removes itself and the drawn banner underneath stays visible.
const gtaPhotoBase='https://www.rockstargames.com/VI/_next/static/media/';
const gtaPhotos={
  hero:'poster_full.0az_iud2g3y4j.jpg',
  prologue:'trailer-1.06b6paykx247w.jpg',
  c1:'trailer-2.0l.7aqib91fz6.jpg',
  c2:'an-extended-look-mobile.0f0-3vo3w9u26.jpg',
  c3:'mobile.0mi46.hy2kwfa.jpg',
  c4:'launch-trailer-mobile.11.007xolt5y2.jpg',
  c5:'pre-load.0zuzm7cd1f3h1.jpg',
  strangers:'VINTAGE_VICE_CITY_PACK_01.05zaof7o1uz.3.jpg',
  'h-tasks':'meta.0t8ty~nlmxq2s.jpg',
  'h-exploration':'mobile.0xsc-b1pnezup.jpg',
  'h-discovery':'ultimate_mobile_en_us.03~7e7tlo4k4r.jpg',
};
const gtaPhotoCredit='Grafiki: Rockstar Games (rockstargames.com/VI). Projekt fanowski, niezwiązany z Rockstar Games ani Take-Two Interactive.';

function gtaPhoto(key,width=800,loading='lazy') {
  const file=gtaPhotos[key];
  if(!file)return '';
  return '<img class="gta-photo" alt="" src="'+gtaPhotoBase+file+'?akim=1&amp;imdensity=1&amp;imwidth='+width+'" loading="'+loading+'" decoding="async" '+
    'referrerpolicy="no-referrer" onerror="this.remove()">';
}
