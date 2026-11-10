/* Kracmer Corners — https://naseherna.cz
   Copyright (c) 2026 Vladimír Kráčmer
   Free to use while it stays free for the people who play it, and while the
   name and the link above stay visible in the running game. Paid use needs an
   agreement. Full terms: the LICENSE file that came with this code. */

/* =======================================================================
   KRACMER CORNERS - standalone English version
   Destičky mají v každém rohu barevnou značku. Barvy nejsou uložené na
   destičkách, ale v mřížce bodů (W+1)x(H+1); destička si vezme čtyři body
   kolem sebe. Tím je shoda v rozích zaručená a plocha má vždy řešení.
   Správné řešení je jedno jediné - to podle obrázku. Značky jsou pomůcka.

   NOTE FOR READERS: the code, its names and its comments are in Czech,
   because this is a translation of the author's original game. Everything
   the player ever sees is in the TEXT table right below, so the game can be
   translated without touching a single line of the logic.

   POZNÁMKA PRO ÚDRŽBU: kód je úmyslně slovo za slovem stejný jako česká
   verze na naseherna.cz, jen bez napojení na web (přihlášení, hodnocení,
   analytika, cookies, zápis partií). Opravu v české verzi tedy jde přenést
   sem skoro doslova. Všechny texty pro hráče jsou v tabulce TEXT.
   ======================================================================= */

var VERZE = '1.3 (10 Nov 2026)';

/* ---------- všechny texty, které hráč vidí ----------------------------- */
var TEXT = {
  obrazky: {
    krajina: 'Landscape',
    mesto:   'City',
    more:    'Sea',
    balonky: 'Balloons',
    kruhy:   'Circles',
    vlastni: 'My own picture'
  },
  zobrazeni: { obrazek:'Picture', znacky:'Marks', oboji:'Both' },
  zasobnikDoPlochy: 'Grid',
  zasobnikDoRady:   'Row',
  zasobnikPopis:    'Tray',
  zasobnikPosouvani:' · drag sideways to scroll',
  zbyvaJedna:       '1 tile left',
  zbyvaVic:         function(n){ return n + ' tiles left'; },
  vsechnyNaPlose:   'All the tiles are on the board',
  plnoAleNesedi:    'Every tile is on the board, but the picture is not right yet.',
  snadnyObrazek:    function(stejne, celkem){
    return 'In this picture ' + stejne + ' tiles out of ' + celkem + ' look alike, '
         + 'so it will be easier to solve. On a smaller board it counts for more.';
  },
  vysledek: function(cas, tahy, otoceni){
    return 'Time <b>' + cas + '</b> · Moves <b>' + tahy + '</b> · Rotations <b>' + otoceni + '</b>';
  },
  vetsiJizNeni:  'no bigger board',
  vyberSoubor:   'Choose a file',
  vyberJinySoubor: 'Choose another file',
  napovedaVyber: 'Choose a picture file. It stays in your browser on your own device – nothing is uploaded anywhere.',
  napovedaVyrez: 'Drag the frame onto the part you want to play. The grid shows where the seams between the tiles will run.',
  napovedaKresleny: 'A drawn picture fits itself to the shape of the board. The grid shows where the seams between the tiles will run.',
  vyrezNepovedl: 'This picture could not be cropped.',
  verze: 'Version '
};

// Nabídka šířky i výšky plochy. Trojka se 22. 10. 2026 zrušila - plocha
// 3 destičky široká byla spíš ukázka než hra.
var ROZMERY = [4,6,8];

var NAST = {
  w:4, h:4,
  znacky:'ctvrtkolecko',   // ctvrtkolecko | tecka | zadne
  kolecko:30,              // poloměr čtvrtkolečka v rozích, 15-50 (% šířky destičky)
  otaceni:'klepnuti',      // klepnuti | tah
  zasobnik:'plocha',       // plocha | rada
  obrazek:'krajina',       // klíč z OBRAZKY, nebo 'vlastni'
  obrazekUrl:null
};


/* ---------- uložené nastavení ------------------------------------------
   Drží se jen volby, které zabírají pár bajtů. Vlastní obrázek (datová
   adresa) se neukládá - bývá velký a do úložiště prohlížeče se nevejde. */

var KLIC_NAST = 'kracmer-corners-nastaveni';

function ulozNastaveni(){
  try{
    localStorage.setItem(KLIC_NAST, JSON.stringify({
      w:NAST.w, h:NAST.h, znacky:NAST.znacky, zasobnik:NAST.zasobnik, kolecko:NAST.kolecko,
      obrazek:(NAST.obrazek==='vlastni' ? 'krajina' : NAST.obrazek)
    }));
  }catch(e){}
}

function nactiNastaveni(){
  try{
    var u=JSON.parse(localStorage.getItem(KLIC_NAST)||'null');
    if(!u) return;
    if(ROZMERY.indexOf(u.w)>=0) NAST.w=u.w;
    if(ROZMERY.indexOf(u.h)>=0) NAST.h=u.h;
    if(u.zasobnik==='rada'||u.zasobnik==='plocha') NAST.zasobnik=u.zasobnik;
    if(u.znacky) NAST.znacky=u.znacky;
    if(u.kolecko>=15 && u.kolecko<=50) NAST.kolecko=Math.round(u.kolecko);
    if(u.obrazek) NAST.obrazek=u.obrazek;
  }catch(e){}
}

/* ---------- okna (stejně jako v ostatních hrách na webu) --------------- */

var stopkyPredOknem = false;

function otevriOkno(id){
  stopkyPredOknem = !!(HRA && HRA.bezi);
  if(HRA) HRA.bezi = false;
  document.getElementById(id).classList.add('otevrene');
}
function zavriOkno(id){
  document.getElementById(id).classList.remove('otevrene');
  if(stopkyPredOknem && HRA && !HRA.hotovo && !pauza) spustCas();
}

var pauza = false;

var HRA = null;   // stav rozehrané hry
var el = {
  plocha: document.getElementById('plocha'),
  zasobnik: document.getElementById('zasobnik'),
  letec: document.getElementById('letec')
};

/* ---------- 1. generátor barev v rozích ---------------------------------
   Vyplňuje mřížku bodů a hlídá, aby žádné dvě destičky nebyly stejné ani
   po otočení. Když se to při daném počtu barev nepodaří, povolí dvojníky
   (na jednoznačnost řešení to nemá vliv - tu určuje obrázek).          */

// Hraje se vždy se čtyřmi barvami - pátá se na velkých plochách sice hodila
// (snáz se hledají neopakující se destičky), ale ubírala hře tvář a pletla se.
// Když se čtyřmi nejde plochu poskládat bez dvojníků, povolí se dvojníci;
// na jednoznačnost řešení to vliv nemá, tu určuje obrázek. (21. 10. 2026)
function pocetBarev(w,h){ return 4; }

function kanon(a,b,c,d){            // tvar destičky bez ohledu na otočení
  var v=[''+a+b+c+d, ''+d+a+b+c, ''+c+d+a+b, ''+b+c+d+a];
  v.sort();
  return v[0];
}

function zamichej(a){
  for(var i=a.length-1;i>0;i--){ var j=Math.random()*(i+1)|0; var t=a[i];a[i]=a[j];a[j]=t; }
  return a;
}

function generujBody(w,h,barev,unikatni,strop){
  var body=[], r, c;
  for(r=0;r<=h;r++){ body.push(new Array(w+1).fill(0)); }
  var pouzite={}, poradi=[], kroky=0, limit=strop||400000;
  for(r=0;r<=h;r++) for(c=0;c<=w;c++) poradi.push([r,c]);

  function dal(i){
    if(++kroky>limit) throw new Error('limit');
    if(i>=poradi.length) return true;
    var r=poradi[i][0], c=poradi[i][1];
    var barvy=[]; for(var k=1;k<=barev;k++) barvy.push(k);
    zamichej(barvy);
    for(var j=0;j<barvy.length;j++){
      body[r][c]=barvy[j];
      var klic=null;
      if(unikatni && r>0 && c>0){
        klic=kanon(body[r-1][c-1], body[r-1][c], body[r][c], body[r][c-1]);
        if(pouzite[klic]) continue;
        pouzite[klic]=true;
      }
      if(dal(i+1)) return true;
      if(klic) delete pouzite[klic];
    }
    body[r][c]=0;
    return false;
  }

  try{
    if(dal(0)) return body;
  }catch(e){ /* limit vyčerpán */ }
  return null;
}

/* Krátké pokusy s opakováním místo jednoho dlouhého hledání (29. 10. 2026).

   Hledání občas zabloudí do slepé větve a pak se v ní dlouho hrabe, přestože
   stačí začít znovu s jiným zamícháním barev a je to hned. Proto se místo
   jednoho pokusu s limitem 400 000 kroků dělá až 60 pokusů po 2 000 krocích.

   Na největší ploše 8 x 8 to zvedlo úspěšnost z 199 z 200 na 2 000 z 2 000
   a zkrátilo průměr ze 76 ms na 28 ms (nejhorší případ z ~1,2 s na 0,26 s).
   Menší plochy vycházely bez dvojníků vždycky a vycházejí dál.

   Pro pořádek, proč se vůbec může stát, že to nevyjde: pro čtyři barvy
   existuje 70 různých destiček (počítáno přes otočení), takže na plochu
   8 x 8 = 64 destiček se vejdou s rezervou šesti. Rozložení bez dvojníků
   tedy existuje, jen se k němu musí dojít. Co naopak NEEXISTUJE, je
   nekonečná mřížka, ve které by bylo všech 70 destiček právě jednou –
   viz PRAVIDLA.md. */
function bodyProHru(w,h){
  var barev=pocetBarev(w,h);
  for(var p=0;p<60;p++){
    var b=generujBody(w,h,barev,true,2000);   // bez dvojníků, krátký pokus
    if(b) return {body:b, barev:barev, unikatni:true};
  }
  // záchranná brzda: dvojníky povolíme. Na jednoznačnost řešení nemají
  // vliv, tu určuje obrázek.
  var z=generujBody(w,h,barev,false,400000);
  return {body:z, barev:barev, unikatni:false};
}

/* ---------- 2. obrázky na plochu ----------------------------------------
   Obrázky se nekreslí do souboru, ale rovnou v prohlížeči, a to do plátna
   v poměru stran hrací plochy. Díky tomu nikde nic nestahujeme a obrázek
   se netahá za uši, ať je plocha na výšku, na šířku nebo čtvercová.
   Každá kreslicí funkce dostane plátno W x H a kreslí v poměrech, ne v
   pevných pixelech. (21. 10. 2026)                                       */

/* Obrázek je buď KRESLENÝ (funkce `kresli`, přizpůsobí se tvaru plochy),
   nebo HOTOVÝ SOUBOR (`soubor`). U souboru se z něj bere výřez v poměru
   stran plochy - stejně jako u vlastní fotky, takže si ho hráč může
   i posunout. (22. 10. 2026)

   Samostatná verze má jen obrázky kreslené kódem, aby byla celá hra
   v pár souborech a nikam se nic nestahovalo. Přidat hotový soubor jde
   přesto - stačí další řádek, třeba:
       { k:'mountains', nazev:'Mountains', soubor:'pictures/mountains.jpg' }  */
var OBRAZKY = [
  { k:'krajina', nazev:TEXT.obrazky.krajina, kresli:kresliKrajinu },
  { k:'mesto',   nazev:TEXT.obrazky.mesto,   kresli:kresliMesto },
  { k:'more',    nazev:TEXT.obrazky.more,    kresli:kresliMore },
  { k:'balonky', nazev:TEXT.obrazky.balonky, kresli:kresliBalonky },
  { k:'kruhy',   nazev:TEXT.obrazky.kruhy,   kresli:kresliKruhy }
];

function obrazekJeSoubor(klic){
  var o=obrazekPodleKlice(klic);
  return !!(o && o.soubor);
}

function obrazekPodleKlice(k){
  for(var i=0;i<OBRAZKY.length;i++) if(OBRAZKY[i].k===k) return OBRAZKY[i];
  return prvniKresleny();
}

// první KRESLENÝ obrázek - záloha všude, kde se musí něco nakreslit
function prvniKresleny(){
  for(var i=0;i<OBRAZKY.length;i++) if(OBRAZKY[i].kresli) return OBRAZKY[i];
  return OBRAZKY[0];
}

// Plátno v poměru plochy; delší strana má 900 px, aby destičky byly ostré.
function kresliObrazek(klic, w, h){
  var dlouha=900, W, H;
  if(w>=h){ W=dlouha; H=Math.round(dlouha*h/w); }
  else    { H=dlouha; W=Math.round(dlouha*w/h); }
  var cv=document.createElement('canvas');
  cv.width=W; cv.height=H;
  var x=cv.getContext('2d');
  var o=obrazekPodleKlice(klic);
  (o.kresli || prvniKresleny().kresli)(x, W, H);
  return cv.toDataURL('image/png');
}

/* ---------- drobnosti do obrázků ---------------------------------------
   Prázdná plocha v obrázku znamená nesestavitelnou hru: destička z čistého
   nebe nebo z hladiny vypadá stejně jako sousední a dá se otočit jakkoli.
   Proto má každý obrázek rozptýlené drobnosti tak, aby jich i na největší
   ploše 8 x 8 padla aspoň jedna do každé destičky. (29. 10. 2026)

   Rozmisťují se po rozhozené mřížce 11 x 11, ne úplně náhodně - náhoda
   nechává díry. Tvary i velikosti se řídí pořadovým číslem, takže obrázek
   vypadá pokaždé stejně, ale žádné dvě destičky nejsou k nerozeznání. */

function nahodne(n){ var s=Math.sin(n*127.1+n*n*0.017)*43758.5453; return s-Math.floor(s); }

// projde rozhozenou mřížku a pro každé políčko zavolá kresbu
function poPlose(W,H,kolik,kresba){
  var i=0;
  for(var r=0;r<kolik;r++) for(var c=0;c<kolik;c++){
    var u=(c+0.15+0.7*nahodne(i*3+1))/kolik;
    var v=(r+0.15+0.7*nahodne(i*3+2))/kolik;
    kresba(W*u, H*v, nahodne(i*3+3), i);
    i++;
  }
}

function obloha(x,W,H,doY,hustota,tlum){
  tlum = tlum || 1;
  // měkké obláčky - nebe tím přestane být jednolitá plocha
  poPlose(W,H,hustota,function(cx,cy,n,i){
    if(cy>H*doY) return;
    var r=Math.min(W,H)*(0.045+n*0.06);
    var g=x.createRadialGradient(cx,cy,0,cx,cy,r);
    // každý třetí je tmavší - samé světlé obláčky splývají
    var tm=(i%3===0);
    g.addColorStop(0,(tm?'rgba(120,120,150,':'rgba(255,255,255,')+((0.22+n*0.40)*tlum).toFixed(2)+')');
    g.addColorStop(1,tm?'rgba(120,120,150,0)':'rgba(255,255,255,0)');
    x.fillStyle=g;
    x.beginPath(); x.ellipse(cx,cy,r*(1+n*0.6),r*(0.55+n*0.3),n*2,0,6.3); x.fill();
  });
}

function ptaci(x,W,H,pocet,barva,odY,doY){
  x.strokeStyle=barva; x.lineWidth=Math.max(1.2,Math.min(W,H)*0.004);
  for(var i=0;i<pocet;i++){
    var cx=W*(0.05+0.9*nahodne(i*5+11)), cy=H*(odY+(doY-odY)*nahodne(i*5+12));
    var s=Math.min(W,H)*(0.012+0.016*nahodne(i*5+13));
    x.beginPath();
    x.moveTo(cx-s,cy); x.quadraticCurveTo(cx-s*0.5,cy-s*0.7,cx,cy-s*0.15);
    x.quadraticCurveTo(cx+s*0.5,cy-s*0.7,cx+s,cy); x.stroke();
  }
}

function travaDetail(x,W,H,odY,hustota,barvy){
  poPlose(W,H,hustota,function(cx,cy,n,i){
    if(cy<H*odY) return;
    x.fillStyle=barvy[i%barvy.length];
    var r=Math.min(W,H)*(0.010+n*0.018);
    if(i%3===0){                       // trs trávy
      x.strokeStyle=barvy[i%barvy.length];
      x.lineWidth=Math.max(1,Math.min(W,H)*0.004);
      for(var k=-1;k<=1;k++){
        x.beginPath(); x.moveTo(cx+k*r,cy+r*1.6);
        x.quadraticCurveTo(cx+k*r*1.6,cy,cx+k*r*2.2,cy-r*1.4); x.stroke();
      }
    } else {                            // kytička
      x.beginPath(); x.arc(cx,cy,r,0,6.3); x.fill();
      x.fillStyle='rgba(255,255,255,.75)';
      x.beginPath(); x.arc(cx,cy,r*0.42,0,6.3); x.fill();
    }
  });
}

function vlnky(x,W,H,odY,hustota){
  // nejdřív měkké světlejší a tmavší skvrny - hladina přestane být jednolitá
  poPlose(W,H,hustota,function(cx,cy,n,i){
    if(cy<H*odY) return;
    var r=Math.min(W,H)*(0.05+n*0.07);
    var g=x.createRadialGradient(cx,cy,0,cx,cy,r);
    var sv=(i%2===0);
    g.addColorStop(0,(sv?'rgba(90,150,230,':'rgba(6,20,70,')+(0.30+n*0.3).toFixed(2)+')');
    g.addColorStop(1,(sv?'rgba(90,150,230,0)':'rgba(6,20,70,0)'));
    x.fillStyle=g;
    x.beginPath(); x.ellipse(cx,cy,r*(1+n*0.5),r*0.6,0,0,6.3); x.fill();
  });
  poPlose(W,H,hustota,function(cx,cy,n,i){
    if(cy<H*odY) return;
    var s=Math.min(W,H)*(0.035+n*0.055);
    x.strokeStyle='rgba(255,255,255,'+(0.35+n*0.45).toFixed(2)+')';
    x.lineWidth=Math.max(1.6,Math.min(W,H)*(0.005+n*0.006));
    x.beginPath(); x.moveTo(cx-s,cy);
    x.quadraticCurveTo(cx-s*0.4,cy-s*0.35,cx,cy);
    x.quadraticCurveTo(cx+s*0.4,cy+s*0.35,cx+s,cy); x.stroke();
  });
}

function svisleNebe(x,W,H,nahore,dole){
  var g=x.createLinearGradient(0,0,0,H);
  g.addColorStop(0,nahore); g.addColorStop(1,dole);
  x.fillStyle=g; x.fillRect(0,0,W,H);
}

function kresliKrajinu(x,W,H){
  svisleNebe(x,W,H,'#1f6ea8','#bfe3f5');
  obloha(x,W,H,0.55,16);
  var sr0=Math.min(W,H)*0.11, sx0=W*0.21, sy0=H*0.19;      // slunce vlevo nahoře
  var kot=x.createRadialGradient(sx0-sr0*0.3,sy0-sr0*0.3,sr0*0.1,sx0,sy0,sr0);
  kot.addColorStop(0,'#fff3b0'); kot.addColorStop(1,'#f0b92e');
  x.fillStyle=kot; x.beginPath(); x.arc(sx0,sy0,sr0,0,6.3); x.fill();
  x.fillStyle='rgba(214,150,30,.22)';
  var sk=[[0.35,-0.25,0.20],[-0.1,0.42,0.15],[0.52,0.3,0.12]];
  for(var q0=0;q0<sk.length;q0++){
    x.beginPath(); x.arc(sx0+sr0*sk[q0][0],sy0+sr0*sk[q0][1],sr0*sk[q0][2],0,6.3); x.fill();
  }
  x.strokeStyle='rgba(255,211,77,.75)';                    // paprsky
  x.lineWidth=Math.min(W,H)*0.012;
  for(var p=0;p<12;p++){
    var a=p*Math.PI/6, r1=Math.min(W,H)*0.135, r2=Math.min(W,H)*(0.17+0.03*(p%3));
    x.beginPath();
    x.moveTo(W*0.21+Math.cos(a)*r1,H*0.19+Math.sin(a)*r1);
    x.lineTo(W*0.21+Math.cos(a)*r2,H*0.19+Math.sin(a)*r2); x.stroke();
  }
  ptaci(x,W,H,14,'rgba(40,60,80,.85)',0.06,0.5);
  x.fillStyle='#8fc46a';                                   // zadní kopec
  x.beginPath(); x.moveTo(0,H); x.lineTo(0,H*0.62);
  x.quadraticCurveTo(W*0.35,H*0.44,W*0.62,H*0.63);
  x.quadraticCurveTo(W*0.82,H*0.74,W,H*0.56); x.lineTo(W,H); x.closePath(); x.fill();
  x.fillStyle='#2f7d4f';                                   // přední kopec
  x.beginPath(); x.moveTo(0,H); x.lineTo(0,H*0.78);
  x.quadraticCurveTo(W*0.28,H*0.66,W*0.54,H*0.80);
  x.quadraticCurveTo(W*0.78,H*0.92,W,H*0.74); x.lineTo(W,H); x.closePath(); x.fill();
  travaDetail(x,W,H,0.52,13,['#b7e08a','#5aa86a','#e8e24a','#ffffff','#cf5f7a']);
  var d=Math.min(W,H)*0.22;                                // domek vpravo
  x.fillStyle='#C00D1E'; x.fillRect(W*0.66,H*0.52,d,d*0.78);
  x.beginPath(); x.moveTo(W*0.66-d*0.1,H*0.52);
  x.lineTo(W*0.66+d*0.5,H*0.52-d*0.46); x.lineTo(W*0.66+d*1.1,H*0.52); x.closePath(); x.fill();
  x.fillStyle='#fff'; x.fillRect(W*0.66+d*0.33,H*0.52+d*0.34,d*0.3,d*0.44);
  x.strokeStyle='rgba(255,255,255,.6)'; x.lineWidth=Math.min(W,H)*0.025;   // cesta
  x.beginPath(); x.moveTo(W*0.06,H);
  x.quadraticCurveTo(W*0.36,H*0.84,W*0.5,H); x.stroke();
}

function kresliMesto(x,W,H){
  svisleNebe(x,W,H,'#102a52','#5b86c4');
  // hvězdy po celé obloze, různě velké
  obloha(x,W,H,0.62,13,0.55);
  poPlose(W,H,10,function(cx,cy,n,i){
    if(cy>H*0.62) return;
    var r=Math.min(W,H)*(0.003+n*0.006);
    x.fillStyle='rgba(255,255,255,'+(0.4+n*0.6).toFixed(2)+')';
    x.beginPath(); x.arc(cx,cy,r,0,6.3); x.fill();
    if(i%5===0){                                  // jiskřička
      x.strokeStyle='rgba(255,255,255,.7)'; x.lineWidth=Math.max(1,r*0.6);
      x.beginPath(); x.moveTo(cx-r*3,cy); x.lineTo(cx+r*3,cy);
      x.moveTo(cx,cy-r*3); x.lineTo(cx,cy+r*3); x.stroke();
    }
  });
  x.fillStyle='#f6f2d8';                                   // měsíc vpravo nahoře
  x.beginPath(); x.arc(W*0.82,H*0.16,Math.min(W,H)*0.08,0,6.3); x.fill();
  x.fillStyle='rgba(180,172,140,.55)';                     // krátery
  var kr=[[0.80,0.13,0.018],[0.845,0.175,0.013],[0.805,0.195,0.010]];
  for(var q=0;q<kr.length;q++){
    x.beginPath(); x.arc(W*kr[q][0],H*kr[q][1],Math.min(W,H)*kr[q][2],0,6.3); x.fill();
  }
  var domy=[[0.00,0.52,0.18,'#2b3a55'],[0.17,0.62,0.16,'#3d5273'],[0.32,0.46,0.14,'#24324a'],
            [0.45,0.58,0.18,'#3d5273'],[0.62,0.50,0.15,'#2b3a55'],[0.76,0.64,0.14,'#24324a'],
            [0.89,0.54,0.13,'#3d5273']];
  for(var i=0;i<domy.length;i++){
    var d=domy[i];
    x.fillStyle=d[3];
    x.fillRect(W*d[0],H*d[1],W*d[2],H*(1-d[1]));
    x.fillStyle='#f0c020';                                 // okna - hustěji než dřív
    for(var r2=0;r2<7;r2++) for(var c2=0;c2<3;c2++){
      var ox=W*d[0]+W*d[2]*(0.12+c2*0.30), oy=H*d[1]+H*0.05+r2*H*0.075;
      if(oy>H-H*0.03) break;
      if((i*3+r2*2+c2)%4!==0) x.fillRect(ox,oy,W*d[2]*0.2,H*0.042);
    }
  }
}

function kresliMore(x,W,H){
  svisleNebe(x,W,H,'#ffd9a0','#ff9a6b');                   // západ slunce
  obloha(x,W,H,0.55,12);
  // slunce - větší, s kotoučem i paprsky, ať je vidět i na jedné destičce
  var sx=W*0.3, sy=H*0.30, sr=Math.min(W,H)*0.16;
  var zar=x.createRadialGradient(sx,sy,sr*0.4,sx,sy,sr*2.1);
  zar.addColorStop(0,'rgba(255,230,120,.85)'); zar.addColorStop(1,'rgba(255,230,120,0)');
  x.fillStyle=zar; x.beginPath(); x.arc(sx,sy,sr*2.1,0,6.3); x.fill();
  var kot2=x.createRadialGradient(sx-sr*0.3,sy-sr*0.3,sr*0.1,sx,sy,sr);
  kot2.addColorStop(0,'#fff6c0'); kot2.addColorStop(1,'#f3b52c');
  x.fillStyle=kot2; x.beginPath(); x.arc(sx,sy,sr,0,6.3); x.fill();
  x.fillStyle='rgba(216,140,30,.20)';
  var sk2=[[0.3,-0.3,0.22],[-0.15,0.4,0.16],[0.5,0.25,0.13]];
  for(var q2=0;q2<sk2.length;q2++){
    x.beginPath(); x.arc(sx+sr*sk2[q2][0],sy+sr*sk2[q2][1],sr*sk2[q2][2],0,6.3); x.fill();
  }
  x.strokeStyle='rgba(255,210,63,.8)'; x.lineWidth=Math.min(W,H)*0.014;
  for(var p=0;p<16;p++){
    var a=p*Math.PI/8, r1=sr*1.18, r2=sr*(1.42+0.22*(p%3));
    x.beginPath(); x.moveTo(sx+Math.cos(a)*r1,sy+Math.sin(a)*r1);
    x.lineTo(sx+Math.cos(a)*r2,sy+Math.sin(a)*r2); x.stroke();
  }
  for(var pm=0;pm<6;pm++){
    var my=H*(0.08+0.045*pm), mw=W*(0.16+0.42*nahodne(pm*9+5)), mx=W*nahodne(pm*9+6);
    x.fillStyle='rgba('+(pm%2?'255,170,120':'150,90,80')+','+(0.30+0.3*nahodne(pm*9+7)).toFixed(2)+')';
    x.beginPath(); x.ellipse(mx,my,mw*0.5,H*0.016,0,0,6.3); x.fill();
  }
  ptaci(x,W,H,16,'rgba(90,60,40,.85)',0.06,0.48);
  x.fillStyle='#0A2989'; x.fillRect(0,H*0.52,W,H*0.48);    // moře
  // sluneční cesta po hladině - rozmazané pruhy, ne ostrý klín
  for(var sc=0;sc<14;sc++){
    var sy2=H*(0.53+sc*0.034), sw=sr*(0.35+sc*0.16)*(0.7+0.6*nahodne(sc*11+3));
    var sa=(0.42-sc*0.027)*(0.6+0.7*nahodne(sc*11+4));
    if(sa<=0.02) continue;
    var pr=x.createLinearGradient(sx-sw,0,sx+sw,0);
    pr.addColorStop(0,'rgba(255,214,110,0)');
    pr.addColorStop(0.5,'rgba(255,214,110,'+sa.toFixed(2)+')');
    pr.addColorStop(1,'rgba(255,214,110,0)');
    x.fillStyle=pr;
    x.fillRect(sx-sw,sy2,sw*2,H*(0.012+0.012*nahodne(sc*11+5)));
  }
  vlnky(x,W,H,0.54,10);
  var mv=Math.min(W,H)*0.42;                               // maják vpravo
  x.fillStyle='#fff'; x.fillRect(W*0.78,H*0.52-mv,W*0.08,mv);
  x.fillStyle='#C00D1E';
  for(var i2=0;i2<3;i2++) x.fillRect(W*0.78,H*0.52-mv+mv*(0.12+i2*0.28),W*0.08,mv*0.14);
  x.fillStyle='#33414f';
  x.beginPath(); x.moveTo(W*0.76,H*0.52-mv); x.lineTo(W*0.82,H*0.52-mv-mv*0.16);
  x.lineTo(W*0.88,H*0.52-mv); x.closePath(); x.fill();
  x.fillStyle='#00AE42';                                   // plachetnice vlevo
  x.beginPath(); x.moveTo(W*0.18,H*0.72); x.lineTo(W*0.18,H*0.55);
  x.lineTo(W*0.3,H*0.72); x.closePath(); x.fill();
  x.fillStyle='#33414f'; x.fillRect(W*0.14,H*0.72,W*0.2,H*0.04);
}

function kresliBalonky(x,W,H){
  svisleNebe(x,W,H,'#7fc4e8','#e8f6fd');
  obloha(x,W,H,0.90,18);
  ptaci(x,W,H,26,'rgba(60,80,100,.8)',0.05,0.8);
  var bar=['#C00D1E','#0A2989','#00AE42','#f0c020','#e36ab0','#6b4fa0'];
  // víc balónků a různě velkých, ať jich padne do každé části obrázku pár
  var bal=[[0.18,0.22,0.12],[0.46,0.14,0.09],[0.72,0.26,0.13],
           [0.3,0.55,0.11],[0.62,0.6,0.1],[0.85,0.52,0.08],
           [0.07,0.45,0.07],[0.56,0.36,0.065],[0.9,0.14,0.06],
           [0.38,0.73,0.055],[0.16,0.68,0.05],[0.74,0.74,0.045]];
  for(var i=0;i<bal.length;i++){
    var cx=W*bal[i][0], cy=H*bal[i][1], r=Math.min(W,H)*bal[i][2];
    x.fillStyle=bar[i%bar.length];
    x.beginPath(); x.ellipse(cx,cy,r,r*1.15,0,0,6.3); x.fill();
    x.fillStyle='rgba(255,255,255,.35)';
    x.beginPath(); x.ellipse(cx-r*0.35,cy-r*0.4,r*0.22,r*0.33,0,0,6.3); x.fill();
    x.strokeStyle='#5c6b7d'; x.lineWidth=Math.max(1,Math.min(W,H)*0.006);
    x.beginPath(); x.moveTo(cx,cy+r*1.15); x.lineTo(cx,cy+r*1.9); x.stroke();
    x.fillStyle='#8a6b3d';
    x.fillRect(cx-r*0.18,cy+r*1.9,r*0.36,r*0.26);
  }
  x.fillStyle='#8fc46a';                                   // louka dole
  x.beginPath(); x.moveTo(0,H); x.lineTo(0,H*0.88);
  x.quadraticCurveTo(W*0.5,H*0.8,W,H*0.9); x.lineTo(W,H); x.closePath(); x.fill();
  travaDetail(x,W,H,0.90,16,['#b7e08a','#5aa86a','#e8e24a','#ffffff','#cf5f7a']);
}

function kresliKruhy(x,W,H){
  var g=x.createLinearGradient(0,0,W,H);
  g.addColorStop(0,'#eef1f5'); g.addColorStop(1,'#cbd7e6');
  x.fillStyle=g; x.fillRect(0,0,W,H);
  var bar=['#C00D1E','#0A2989','#00AE42','#f0c020','#e36ab0','#6b4fa0','#33414f'];
  var sl=6, rd=5, i=0;
  for(var r=0;r<rd;r++) for(var c=0;c<sl;c++){
    var cx=W*(c+0.5)/sl, cy=H*(r+0.5)/rd;
    var pr=Math.min(W/sl,H/rd)*(0.3+((i*7)%5)*0.07);
    x.fillStyle=bar[(r*sl+c*3+r)%bar.length];
    x.beginPath(); x.arc(cx,cy,pr,0,6.3); x.fill();
    i++;
  }
}

/* ---------- 3. značky v rozích (SVG) ----------------------------------- */

function barvaCss(n){ return 'var(--b'+n+')'; }

function svgZnacky(tl,tr,br,bl){
  // viewBox 0..100, značky přesně v rozích, aby se v křížení složily
  var R=NAST.kolecko, D=Math.round(R/3);   // R = čtvrtkolečko, D = poloměr tečky
  function ctvrt(cx,cy,x1,y1,x2,y2,barva){
    return '<path d="M '+cx+' '+cy+' L '+x1+' '+y1+' A '+R+' '+R+' 0 0 1 '+x2+' '+y2+' Z" fill="'+barva+'"/>';
  }
  var s='<svg class="d-zn" viewBox="0 0 100 100" preserveAspectRatio="none">';
  if(NAST.znacky==='ctvrtkolecko'){
    s+=ctvrt(0,0,     R,0,     0,R,     barvaCss(tl));
    s+=ctvrt(100,0,   100,R,   100-R,0, barvaCss(tr));
    s+=ctvrt(100,100, 100-R,100, 100,100-R, barvaCss(br));
    s+=ctvrt(0,100,   0,100-R, R,100,   barvaCss(bl));
  }else if(NAST.znacky==='tecka'){
    var p=D+5;
    s+='<circle cx="'+p+'" cy="'+p+'" r="'+D+'" fill="'+barvaCss(tl)+'"/>';
    s+='<circle cx="'+(100-p)+'" cy="'+p+'" r="'+D+'" fill="'+barvaCss(tr)+'"/>';
    s+='<circle cx="'+(100-p)+'" cy="'+(100-p)+'" r="'+D+'" fill="'+barvaCss(br)+'"/>';
    s+='<circle cx="'+p+'" cy="'+(100-p)+'" r="'+D+'" fill="'+barvaCss(bl)+'"/>';
  }
  s+='</svg>';
  return s;
}

/* ---------- 4. postavení hry ------------------------------------------- */

function novaHra(){
  VYBRANA=null; T=null;
  var w=NAST.w, h=NAST.h;
  var g=bodyProHru(w,h);
  // fotka (vlastní i ze seznamu) se bere jako hotový výřez; než ho hráč
  // potvrdí v Nastavení, použije se soubor rovnou
  var vybrany = obrazekPodleKlice(NAST.obrazek);
  var obr = jeFotka()
    ? (NAST.obrazekUrl || vybrany.soubor || kresliObrazek(NAST.obrazek, w, h))
    : kresliObrazek(NAST.obrazek, w, h);

  HRA={
    w:w, h:h, body:g.body, barev:g.barev, unikatni:g.unikatni,
    obrazek:obr, desticky:[], pole:[], tahy:0, otoceni:0,
    start:null, bezi:false, hotovo:false, rezim:'obrazek',
    otisk:otiskRozdani()
  };

  document.documentElement.style.setProperty('--obrazek','url("'+obr+'")');

  // plocha a pole
  el.plocha.innerHTML='';
  el.plocha.style.gridTemplateColumns='repeat('+w+',1fr)';
  el.plocha.style.gridTemplateRows='repeat('+h+',1fr)';
  for(var i=0;i<w*h;i++){
    var p=document.createElement('div');
    p.className='pole'; p.dataset.index=i;
    el.plocha.appendChild(p);
    HRA.pole.push(null);
  }

  // destičky
  el.zasobnik.innerHTML='';
  var seznam=[];
  for(var r=0;r<h;r++){
    for(var c=0;c<w;c++){
      var d=postavDesticku(r,c);
      seznam.push(d);
    }
  }
  zamichej(seznam);
  seznam.forEach(function(d){
    d.rot = 90*(Math.random()*4|0);          // náhodné otočení
    d.prvek.style.setProperty('--rot', d.rot+'deg');
    doZasobniku(d);
  });
  HRA.desticky=seznam;

  pripravPodpisy();
  document.getElementById('zprava').classList.remove('vidim');
  prepocitejRozmery();
  nastavRezim('obrazek');
  HRA.tahy=0; HRA.otoceni=0; HRA.start=null; HRA.bezi=false; HRA.hotovo=false;
  obnovStav();
  popisZasobniku();
}

function postavDesticku(r,c){
  var w=HRA.w, h=HRA.h, b=HRA.body;
  var tl=b[r][c], tr=b[r][c+1], br=b[r+1][c+1], bl=b[r+1][c];

  var prvek=document.createElement('div');
  prvek.className='d';
  prvek.innerHTML='<div class="d-obr"></div>'+svgZnacky(tl,tr,br,bl);

  // výřez obrázku pomocí procent - funguje v jakékoli velikosti destičky
  var obr=prvek.firstChild;
  obr.style.setProperty('--bg-size',(w*100)+'% '+(h*100)+'%');
  obr.style.setProperty('--bg-pos',
      (w>1 ? (c*100/(w-1)) : 0)+'% '+(h>1 ? (r*100/(h-1)) : 0)+'%');

  var d={ id:r*w+c, domov:r*w+c, rot:0, prvek:prvek, misto:'zasobnik', slot:null, pole:null,
          rohy:[tl,tr,br,bl] };
  prvek.__d=d;
  prvek.addEventListener('pointerdown', stisk);
  return d;
}

/* ---------- 5. rozměry ------------------------------------------------- */

function prepocitejRozmery(){
  if(!HRA) return;
  var w=HRA.w, h=HRA.h;
  var vyskaOkna = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  var sirkaOkna = window.visualViewport ? window.visualViewport.width : window.innerWidth;
  // Na šířku stojí plocha vlevo přes celou výšku a vpravo je všechno ostatní -
  // stejně jako v Sudoku nebo Šoupačce. Stránka se přitom nikdy neposouvá.
  var naSirku = sirkaOkna > vyskaOkna && sirkaOkna >= 560;
  document.body.classList.toggle('na-sirku', naSirku);
  document.body.classList.toggle('nizke', naSirku && vyskaOkna < 560);

  var stranka=document.getElementById('stranka');
  var s=getComputedStyle(stranka);
  var okrajX=parseFloat(s.paddingLeft)+parseFloat(s.paddingRight);
  var okrajY=parseFloat(s.paddingTop)+parseFloat(s.paddingBottom);
  var mezeraSloupcu=parseFloat(s.columnGap)||24;
  var RAM=20;                                   // rámeček kolem plochy (2 x 8 px odsazení + 2 x 2 px okraj)

  var PRAVY_MIN=340, PRAVY_MAX=620;
  var vRade = (rezimZasobniku()==='rada');
  var pocet = w*h;
  var lista=vyskaPrvku('horni-lista');
  var stav=vyskaPrvku('stav-blok');
  var spodek=vyskaPrvku('spodek');
  var popisVyska=vyskaPrvku('zasobnik-popis') || 26;
  var zpravaVyska=vyskaPrvku('zprava') || 26;
  var RAMZ=18;                                  // rámeček zásobníku (2 x 8 px + okraje)
  var mezeryRadku=parseFloat(s.rowGap)||8;

  var sirkaPlochy, vyskaPlochy, sirkaZasobniku, vyskaZasobniku;
  if(naSirku){
    // vlevo plocha přes celou výšku, vpravo lišta, stav, zásobník a tlačítka
    sirkaPlochy = sirkaOkna-okrajX-mezeraSloupcu-PRAVY_MIN-RAM;
    vyskaPlochy = vyskaOkna-okrajY-RAM-zpravaVyska;
    vyskaZasobniku = vyskaOkna-okrajY-3*mezeryRadku-lista-stav-spodek-popisVyska-RAMZ;
  }else{
    sirkaPlochy = stranka.clientWidth-okrajX-RAM;
    vyskaPlochy = vyskaOkna-okrajY-4*mezeryRadku-lista-stav-spodek-zpravaVyska-popisVyska-RAMZ-RAM;
  }

  function omezKrok(k){ return Math.max(26, Math.min(Math.floor(k), 120)); }

  // Kolik výšky zaberou okénka v zásobníku (bez rámečku, ten je odečtený výš).
  function vyskaOkenek(sl){
    if(vRade) return sl;
    return radZasobniku(pocet, stranka.clientWidth-okrajX-RAMZ, sl)*(sl+MEZERA_SLOTU)-MEZERA_SLOTU;
  }

  /* Destička v zásobníku má vypadat stejně jako na ploše. Když se při
     největší možné ploše vejdou do zásobníku jen drobky, plocha se radši
     o kousek zmenší - dokud okénko není aspoň POMER_SLOTU z destičky na
     ploše. Okénko nikdy není větší než destička. (22. 10. 2026) */
  var krok, slot, krokMax;
  if(naSirku){
    krokMax = omezKrok(Math.min(sirkaPlochy/w, vyskaPlochy/h));
    for(krok=krokMax; krok>26; krok--){
      sirkaZasobniku = pravySloupec(krok);
      slot = slotProVsechny(pocet, sirkaZasobniku-RAMZ, vyskaZasobniku, krok);
      if(slot >= krok*POMER_SLOTU) break;
    }
    sirkaZasobniku = pravySloupec(krok);
    slot = slotProVsechny(pocet, sirkaZasobniku-RAMZ, vyskaZasobniku, krok);
  }else{
    // na výšku se plocha i zásobník dělí o jednu výšku displeje
    krokMax = omezKrok(sirkaPlochy/w);
    for(krok=krokMax; krok>26; krok--){
      slot = slotProZasobnik(krok);
      if(krok*h + vyskaOkenek(slot) <= vyskaPlochy && slot >= krok*POMER_SLOTU) break;
    }
    slot = slotProZasobnik(krok);
    // kdyby se ani při nejmenší ploše nevešly, okénka se zmenší pod destičku
    while(krok>26 && krok*h + vyskaOkenek(slot) > vyskaPlochy){
      krok--; slot = slotProZasobnik(krok);
    }
  }
  slot = Math.max(SLOT_MIN, Math.min(slot, krok));

  function pravySloupec(k){
    return Math.floor(Math.max(PRAVY_MIN, Math.min(PRAVY_MAX,
      sirkaOkna-okrajX-mezeraSloupcu-(k*w)-RAM)));
  }
  function slotProZasobnik(k){
    return vRade ? Math.max(28, Math.min(k, 72))
                 : slotProVsechny(pocet, stranka.clientWidth-okrajX-RAMZ, vyskaPlochy-k*h, k);
  }

  el.plocha.style.setProperty('--pl-w',(krok*w)+'px');
  el.plocha.style.setProperty('--pl-h',(krok*h)+'px');
  document.documentElement.style.setProperty('--slot', slot+'px');
  document.documentElement.style.setProperty('--mezera-slotu', MEZERA_SLOTU+'px');
  // při otočení displeje se podoba zásobníku mění, i když volba zůstává
  el.zasobnik.classList.toggle('rada', vRade);
  popisZasobniku();
  if(naSirku){
    stranka.style.setProperty('--deska-sirka',(krok*w+RAM)+'px');
    stranka.style.setProperty('--pravy-sloupec',sirkaZasobniku+'px');
  }
}

// výška prvku včetně vnějších okrajů - bez nich by výpočet o ně přestřelil
function vyskaPrvku(id){
  var e=document.getElementById(id);
  if(!e) return 0;
  var st=getComputedStyle(e);
  return e.offsetHeight + (parseFloat(st.marginTop)||0) + (parseFloat(st.marginBottom)||0);
}

var MEZERA_SLOTU = 4;    // mezera mezi okénky v zásobníku
var SLOT_MIN = 20;       // menší okénko už není k poznání
var POMER_SLOTU = 0.8;   // okénko smí být nejvýš o pětinu menší než destička na ploše

// Kolik řad zabere `pocet` okének velikosti `sl` v zásobníku široké `sirka`.
function radZasobniku(pocet, sirka, sl){
  var sloupcu = Math.max(1, Math.floor((sirka+MEZERA_SLOTU)/(sl+MEZERA_SLOTU)));
  return Math.ceil(pocet/sloupcu);
}

// Největší okénko, při kterém jsou vidět VŠECHNY destičky najednou.
// Víc než `strop` (velikost destičky na ploše) nikdy nedá.
function slotProVsechny(pocet, sirka, vyska, strop){
  for(var sl=Math.floor(strop||64); sl>SLOT_MIN; sl--){
    if(radZasobniku(pocet, sirka, sl)*(sl+MEZERA_SLOTU)-MEZERA_SLOTU <= vyska) return sl;
  }
  return SLOT_MIN;
}
window.addEventListener('resize', prepocitejRozmery);

/* ---------- 6. přesouvání destiček ------------------------------------- */

function doZasobniku(d, kamSlot){
  var stare=d.slot;
  var slot=kamSlot;
  if(!slot){
    slot=document.createElement('div');
    slot.className='slot';
    el.zasobnik.appendChild(slot);
  }
  // políčko se uvolní jen tehdy, když na něm pořád stojí tahle destička -
  // jinak by se smazal ten, kdo se na něj mezitím vyměnil
  if(d.pole!==null && HRA.pole[d.pole]===d){ HRA.pole[d.pole]=null; }
  slot.appendChild(d.prvek);
  d.misto='zasobnik'; d.slot=slot; d.pole=null;
  // Po přestěhování nesmí v zásobníku zůstat prázdné okénko - dělalo by díru
  // v řadě a počet okének by přestal sedět s počtem destiček.
  if(stare && stare!==slot && stare.parentNode===el.zasobnik && !stare.firstChild) stare.remove();
}

function naPole(d, index){
  var pole=el.plocha.children[index];
  if(d.slot){ var s=d.slot; d.slot=null; if(s.parentNode===el.zasobnik) s.remove(); }
  if(d.pole!==null && HRA.pole[d.pole]===d) HRA.pole[d.pole]=null;
  pole.appendChild(d.prvek);
  d.misto='pole'; d.pole=index;
  HRA.pole[index]=d;
}

var OPAKOVANI_MS = 1000;   // jak rychle se destička otáčí, když ji držíš
var T=null;         // probíhající dotek

// uklidí obě odpočítávání přidržení (první otočení i opakování)
function zrusCasovace(){
  if(!T) return;
  if(T.dlouhy){ clearTimeout(T.dlouhy); T.dlouhy=null; }
  if(T.opakovani){ clearInterval(T.opakovani); T.opakovani=null; }
}
var VYBRANA=null;   // destička vybraná klepnutím (náhrada tažení na dotyku)
var konecTahu=0;    // kdy skončilo poslední tažení (kvůli doklepnutí)

function vyber(d){
  if(VYBRANA===d){ zrusVyber(); return; }
  zrusVyber();
  VYBRANA=d;
  d.prvek.classList.add('vybrana');
  if(d.slot) d.slot.classList.add('vybrany');
}
function zrusVyber(){
  if(!VYBRANA) return;
  VYBRANA.prvek.classList.remove('vybrana');
  if(VYBRANA.slot) VYBRANA.slot.classList.remove('vybrany');
  VYBRANA=null;
}
function polozVybranou(index){
  var d=VYBRANA; if(!d) return;
  var soused=HRA.pole[index], odkudPole=d.pole, odkudSlot=d.slot;
  zrusVyber();
  if(soused===d) return;
  if(soused){
    // Tažená destička se napřed vzdá místa, odkud přišla - jinak ho naPole()
    // o kus dál uklidí jako "svoje" i s destičkou, která tam mezitím stojí.
    if(odkudPole!==null){ d.pole=null; naPole(soused, odkudPole); }
    else { d.slot=null; doZasobniku(soused, odkudSlot); }
  }
  naPole(d, index);
  HRA.tahy++;
  spustCas(); obnovStav(); popisZasobniku(); zkontroluj();
}

function stisk(ev){
  if(!HRA || HRA.hotovo) return;
  if(ev.button!==undefined && ev.button!==0) return;
  var prvek=ev.currentTarget, d=prvek.__d;
  ev.preventDefault();
  if(T) return;                     // druhý prst při rozehraném gestu ignorujeme

  var r=prvek.getBoundingClientRect();
  T={
    d:d, id:ev.pointerId, x0:ev.clientX, y0:ev.clientY,
    cx:r.left+r.width/2, cy:r.top+r.height/2, w:r.width, h:r.height,
    dx:ev.clientX-r.left, dy:ev.clientY-r.top,
    rezim:null, rot0:d.rot, uhel0:0, dlouhy:null, opakovani:null, posledniCil:null
  };
  T.uhel0=Math.atan2(ev.clientY-T.cy, ev.clientX-T.cx);

  if(NAST.otaceni==='klepnuti'){
    // Přidržení otáčí doleva, a dokud držíš, otáčí se o 90° dál a dál.
    // Dvanáct otočení dokola je rychlejší než dvanáct klepnutí. (22. 10. 2026)
    T.dlouhy=setTimeout(function(){
      if(!T || T.rezim) return;
      T.rezim='dlouhy'; otoc(d,-90);
      var opak=setInterval(function(){
        if(!T || T.opakovani!==opak || T.rezim!=='dlouhy' || !HRA || HRA.hotovo){
          clearInterval(opak); return;
        }
        otoc(d,-90);
      }, OPAKOVANI_MS);
      T.opakovani=opak;
    }, 550);
  }else{
    // v režimu tahu: delší přidržení přepne z otáčení na přesouvání
    T.dlouhy=setTimeout(function(){
      if(T && !T.rezim){ T.povolitTah=true; T.d.prvek.style.opacity='.65'; }
    }, 450);
  }
  // posloucháme na okně - destička se během tažení přesouvá v DOM,
  // čímž by se zachycení ukazatele na ní zrušilo
  window.addEventListener('pointermove', pohyb, {passive:false});
  window.addEventListener('pointerup', pusteni);
  window.addEventListener('pointercancel', pusteni);
}

function pohyb(ev){
  if(!T || ev.pointerId!==T.id) return;
  if(ev.cancelable) ev.preventDefault();
  var d=T.d, vzdal=Math.hypot(ev.clientX-T.x0, ev.clientY-T.y0);
  T.lx=ev.clientX; T.ly=ev.clientY;

  if(!T.rezim){
    if(vzdal<9) return;
    zrusCasovace();
    // V řadě se na mobilu do úzkého táhla netrefíš. Tažení destičky do strany
    // proto posouvá celou řadu a teprve tažení nahoru (nebo dolů) destičku
    // bere. (22. 10. 2026)
    if(d.misto==='zasobnik' && rezimZasobniku()==='rada'
       && Math.abs(ev.clientX-T.x0) > Math.abs(ev.clientY-T.y0)){
      T.rezim='posun'; T.posun0=el.zasobnik.scrollLeft;
    }
    // tah od destičky otáčí jen u destiček položených na ploše
    else if(NAST.otaceni==='tah' && d.misto==='pole' && !T.povolitTah){ T.rezim='otaceni'; d.prvek.classList.add('otacim'); }
    else { T.rezim='tah'; zacniTah(d); }
  }

  if(T.rezim==='posun'){
    el.zasobnik.scrollLeft = T.posun0 - (ev.clientX-T.x0);
  }else if(T.rezim==='tah'){
    el.letec.style.transform='translate('+(ev.clientX-T.dx)+'px,'+(ev.clientY-T.dy)+'px)';
    zvyrazniCil(ev.clientX, ev.clientY);
  }else if(T.rezim==='otaceni'){
    var uhel=Math.atan2(ev.clientY-T.cy, ev.clientX-T.cx);
    var stupne=(uhel-T.uhel0)*180/Math.PI;
    d.prvek.style.setProperty('--rot',(T.rot0+stupne)+'deg');
  }
}

function pusteni(ev){
  if(!T || ev.pointerId!==T.id) return;
  var d=T.d;
  zrusCasovace();
  d.prvek.style.opacity='';
  window.removeEventListener('pointermove', pohyb);
  window.removeEventListener('pointerup', pusteni);
  window.removeEventListener('pointercancel', pusteni);

  // u pointercancel nemusí být souřadnice k dispozici - vezmeme poslední známé
  var kx=(T.lx!==undefined?T.lx:ev.clientX), ky=(T.ly!==undefined?T.ly:ev.clientY);
  if(ev.type==='pointerup'){ kx=ev.clientX; ky=ev.clientY; }

  if(T.rezim==='posun'){
    konecTahu=Date.now();          // ať se posunutí nebere jako klepnutí
  }else if(T.rezim==='tah'){
    skonciTah(d, kx, ky);
  }else if(T.rezim==='otaceni'){
    var uhel=Math.atan2(ky-T.cy, kx-T.cx);
    var stupne=(uhel-T.uhel0)*180/Math.PI;
    var novy=Math.round((T.rot0+stupne)/90)*90;
    d.prvek.classList.remove('otacim');
    if(novy!==d.rot){ d.rot=novy; HRA.otoceni++; }
    d.prvek.style.setProperty('--rot', d.rot+'deg');
    spustCas(); obnovStav(); zkontroluj();
  }else if(!T.rezim){
    // klepnutí
    if(d.misto==='zasobnik'){
      vyber(d);                                   // vyber ze zásobníku
    }else if(VYBRANA){
      polozVybranou(d.pole);                      // doklepnutí na obsazené pole = prohození
    }else if(NAST.otaceni==='klepnuti'){
      otoc(d, 90);
    }
  }
  if(T.rezim==='tah') konecTahu=Date.now();
  T=null;
}

function otoc(d, o){
  d.rot+=o;
  d.prvek.style.setProperty('--rot', d.rot+'deg');
  HRA.otoceni++;
  spustCas(); obnovStav(); zkontroluj();
}

function zacniTah(d){
  // Původní destička zůstává v DOM a jen se schová; létá její kopie.
  // Kdybychom přesouvali ji samotnou, prohlížeč na dotykových zařízeních
  // vyhodnotí vyjmutí prvku jako zrušení gesta (pointercancel) a tažení skončí.
  var kopie=d.prvek.cloneNode(true);
  kopie.classList.add('tahnu');
  kopie.style.width=T.w+'px'; kopie.style.height=T.h+'px';
  kopie.style.setProperty('--rot', d.rot+'deg');
  el.letec.style.width=T.w+'px'; el.letec.style.height=T.h+'px';
  el.letec.innerHTML='';
  el.letec.appendChild(kopie);
  el.letec.style.transform='translate('+(T.x0-T.dx)+'px,'+(T.y0-T.dy)+'px)';
  d.prvek.classList.add('skryta');
}

function zvyrazniCil(x,y){
  var cil=cilPod(x,y);
  if(T.posledniCil && T.posledniCil!==cil) T.posledniCil.classList.remove('cil');
  if(cil) cil.classList.add('cil');
  T.posledniCil=cil;
}

function zrusZvyrazneni(){
  var p=el.plocha.querySelectorAll('.pole.cil');
  Array.prototype.forEach.call(p,function(x){ x.classList.remove('cil'); });
  el.zasobnik.classList.remove('cil');
}

function cilPod(x,y){
  // cíl hledáme podle souřadnic, ne podle elementu pod prstem -
  // nad prstem totiž letí kopie destičky
  var pole=el.plocha.children, i, r;
  for(i=0;i<pole.length;i++){
    r=pole[i].getBoundingClientRect();
    if(x>=r.left && x<=r.right && y>=r.top && y<=r.bottom) return pole[i];
  }
  r=el.zasobnik.getBoundingClientRect();
  if(x>=r.left && x<=r.right && y>=r.top-10 && y<=r.bottom+10) return el.zasobnik;
  return null;
}

function skonciTah(d, x, y){
  var cil=cilPod(x,y);
  zrusZvyrazneni();
  d.prvek.classList.remove('skryta');

  var odkudPole=d.pole, odkudSlot=d.slot;

  if(cil && cil.classList && cil.classList.contains('pole')){
    var index=+cil.dataset.index, soused=HRA.pole[index];
    if(soused===d){ naPole(d,index); }
    else{
      if(soused){
        // prohození: co tam stálo, jde na místo tažené destičky. Tažená se ho
        // musí vzdát dřív, než ji naPole() položí jinam - viz polozVybranou().
        if(odkudPole!==null){ d.pole=null; naPole(soused, odkudPole); }
        else{ d.slot=null; doZasobniku(soused, odkudSlot); }
      }
      naPole(d,index);
      HRA.tahy++;
    }
  }else if(cil===el.zasobnik){
    if(d.misto==='pole'){ doZasobniku(d); HRA.tahy++; }
    else{ doZasobniku(d, odkudSlot); }
  }else{
    // mimo - destička se vrátí, odkud přišla
    if(odkudPole!==null) naPole(d, odkudPole);
    else doZasobniku(d, odkudSlot);
  }

  el.letec.innerHTML='';
  zrusVyber();
  spustCas(); obnovStav(); popisZasobniku(); zkontroluj();
}

/* klepnutí na prázdné pole položí vybranou destičku */
el.plocha.addEventListener('click', function(ev){
  if(!HRA || HRA.hotovo || !VYBRANA) return;
  if(Date.now()-konecTahu < 250) return;         // doznívající tažení
  var pole=ev.target.closest ? ev.target.closest('.pole') : null;
  if(!pole) return;
  polozVybranou(+pole.dataset.index);
});

/* ---------- 7. kontrola, čas, stav ------------------------------------- */

/* Podpisy destiček: jak který kousek obrázku vypadá ve všech čtyřech
   otočeních. Hra pak neuznává „jsou to ty původní kusy“, ale „obrázek
   vypadá správně“ - jinak by u jednobarevných ploch (nebe, tráva) hráč
   složil obrázek úplně správně a hra by to neuznala.

   OPRAVA 10. 11. 2026: podpis se dřív zaokrouhloval na osm stupňů barvy
   (dat[i]>>5) a porovnával se na přesnou shodu. Dva různé kousky z jedné
   plochy - a hlavně jeden a tentýž kousek ve čtyřech otočeních - pak
   vyšly jako stejné, takže hra uznala i špatně otočenou destičku a hru
   ukončila jako vyhranou. Teď se ukládá plná barva a porovnává se
   průměrná odchylka: drobný šum fotky projde, skutečně jiný kousek ne. */
var PODPIS_K = 20;        // jemnost otisku kousku (20 × 20 bodů)
var PODPIS_PRAH = 10;     // průměrná odchylka barvy ještě brána jako shoda (0-255)

function stejnyPodpis(a,b){
  if(!a || !b || a.length!==b.length) return false;
  var soucet=0;
  for(var i=0;i<a.length;i++) soucet += Math.abs(a[i]-b[i]);
  return (soucet/a.length) <= PODPIS_PRAH;
}

/* Sedí barevná kolečka v rozích? Rohy jsou vidět stejně jako obrázek, takže
   k dohrané hře patří i ony - samotný obrázek nestačí, protože v jednobarevném
   místě vypadá destička stejně ve všech čtyřech otočeních.
   Pořadí v d.rohy je [vlevo nahoře, vpravo nahoře, vpravo dole, vlevo dole].
   Otočení o k × 90° doprava posune roh z levého horního do pravého horního,
   takže na j-tém rohu políčka leží roh d.rohy[(j - k + 4) % 4]. */
function rohySedi(d,k,index){
  if(!d || !d.rohy || !HRA || !HRA.body) return true;
  var w=HRA.w, b=HRA.body, r=Math.floor(index/w), c=index%w;
  var ma=[ b[r][c], b[r][c+1], b[r+1][c+1], b[r+1][c] ];
  for(var j=0;j<4;j++) if(d.rohy[(j-k+4)%4] !== ma[j]) return false;
  return true;
}

function pripravPodpisy(){
  HRA.podpisy=null;
  var w=HRA.w, h=HRA.h, K=PODPIS_K;
  var img=new Image();
  img.onload=function(){
    try{
      var sirka=img.naturalWidth/w, vyska=img.naturalHeight/h;
      var cv=document.createElement('canvas'); cv.width=K; cv.height=K;
      var x=cv.getContext('2d');
      var tab=[];
      for(var r=0;r<h;r++) for(var c=0;c<w;c++){
        var ctvero=[];
        for(var o=0;o<4;o++){
          x.setTransform(1,0,0,1,0,0);
          x.clearRect(0,0,K,K);
          x.translate(K/2,K/2); x.rotate(o*Math.PI/2); x.translate(-K/2,-K/2);
          x.drawImage(img, c*sirka, r*vyska, sirka, vyska, 0,0,K,K);
          var dat=x.getImageData(0,0,K,K).data;
          var v=new Uint8Array(K*K*3), j=0;
          for(var i=0;i<dat.length;i+=4){ v[j++]=dat[i]; v[j++]=dat[i+1]; v[j++]=dat[i+2]; }
          ctvero.push(v);
        }
        tab.push(ctvero);
      }
      HRA.podpisy=tab;
      posudObrazek();
    }catch(e){ HRA.podpisy=null; }   // obrázek, ze kterého nejde číst
  };
  img.src=HRA.obrazek;
}

/* Kolik destiček má na ploše vizuálního dvojníka - u fotek s velkou
   plochou oblohy nebo stěny jich bývá hodně a skládání je pak snadné. */
function posudObrazek(){
  var t=HRA.podpisy, n=t.length, stejne=0, i, j, o, ma;
  for(i=0;i<n;i++){
    ma=false;
    for(j=0;j<n && !ma;j++){
      if(i===j) continue;
      for(o=0;o<4;o++) if(stejnyPodpis(t[j][o], t[i][0])) ma=true;
    }
    if(ma) stejne++;
  }
  HRA.zamenitelne=stejne;
  if(stejne > n*0.25){
    zpravaHry(TEXT.snadnyObrazek(stejne, n));
  }
}

/* Hláška pod plochou. Když se objeví nebo zmizí, změní se i výška, kterou
   zabírá, a plocha se musí přepočítat - jinak by spodní tlačítka utekla
   pod displej. (22. 10. 2026) */
function zpravaHry(text){
  var z=document.getElementById('zprava');
  var bylo=z.classList.contains('vidim') ? z.textContent : '';
  if(text) z.textContent=text;
  z.classList.toggle('vidim', !!text);
  if(bylo!==(text||'')) prepocitejRozmery();
}

function zkontroluj(){
  if(!HRA || HRA.hotovo) return false;
  var vse=true;
  for(var i=0;i<HRA.w*HRA.h;i++){
    var d=HRA.pole[i];
    if(!d){ vse=false; break; }
    var k=((Math.round(d.rot/90)%4)+4)%4;
    if(HRA.podpisy){
      if(!stejnyPodpis(HRA.podpisy[d.domov][k], HRA.podpisy[i][0])){ vse=false; break; }
    }else{
      if(d.domov!==i || k!==0){ vse=false; break; }
    }
    // Rohová kolečka musí sedět taky - jinak by v jednobarevném místě obrázku
    // prošla i špatně otočená destička (oprava 10. 11. 2026).
    if(!rohySedi(d,k,i)){ vse=false; break; }
  }
  if(!vse){ hlasPrubeh(); return false; }
  HRA.hotovo=true; HRA.bezi=false;
  zrusVyber();
  pripravOknoVyhry();
  setTimeout(function(){ otevriOkno('oznameni'); }, 350);
  return true;
}

/* Okno po dohrání: nadpis - výsledek - náhled - Jdu hrát - OK. */
function pripravOknoVyhry(){
  var cas=formatCas(uplynulo());
  document.getElementById('oznameni-vysledek').innerHTML =
    TEXT.vysledek(cas, HRA.tahy, HRA.otoceni);
  var nah=document.getElementById('oznameni-nahled');
  nah.style.backgroundImage='url("'+HRA.obrazek+'")';
  nah.style.setProperty('--nahled-pomer', HRA.w+' / '+HRA.h);

  // Jdu hrát: stejná plocha, nebo o stupeň větší
  var vetsi=vetsiPlocha(HRA.w, HRA.h);
  document.getElementById('volba-plocha-stejna').textContent=HRA.w+' × '+HRA.h;
  var tlVetsi=document.getElementById('btn-vyhra-vetsi');
  tlVetsi.disabled=!vetsi;
  document.getElementById('volba-plocha-vetsi').textContent=
    vetsi ? (vetsi.w+' × '+vetsi.h) : TEXT.vetsiJizNeni;
  tlVetsi.dataset.w=vetsi?vetsi.w:''; tlVetsi.dataset.h=vetsi?vetsi.h:'';
}

// o stupeň větší plocha: obě strany o krok nahoru, dokud je kam
function vetsiPlocha(w,h){
  var iw=ROZMERY.indexOf(w), ih=ROZMERY.indexOf(h);
  if(iw<0) iw=0; if(ih<0) ih=0;
  if(iw>=ROZMERY.length-1 && ih>=ROZMERY.length-1) return null;
  return { w:ROZMERY[Math.min(iw+1, ROZMERY.length-1)],
           h:ROZMERY[Math.min(ih+1, ROZMERY.length-1)] };
}

function hlasPrubeh(){
  // ať hráč pozná, že si hra všimla, že má plocha plno
  var plno = HRA.pole.every(function(d){ return !!d; });
  zpravaHry(plno ? TEXT.plnoAleNesedi : '');
}

function spustCas(){
  if(HRA && !HRA.bezi && !HRA.hotovo){ HRA.bezi=true; HRA.start=Date.now(); }
}
function uplynulo(){ return (HRA && HRA.start) ? Math.floor((Date.now()-HRA.start)/1000) : 0; }
function formatCas(s){ var m=Math.floor(s/60); var z=s%60; return m+':'+(z<10?'0':'')+z; }

setInterval(function(){
  if(HRA && HRA.bezi) document.getElementById('casomira').textContent=formatCas(uplynulo());
},500);

function obnovStav(){
  document.getElementById('tahy').textContent=HRA?HRA.tahy:0;
  document.getElementById('otoceni').textContent=HRA?HRA.otoceni:0;
  document.getElementById('text-obtiznosti').textContent=NAST.w+' × '+NAST.h;
}

/* Zásobník umí dvě podoby: do plochy (destičky se lámou do řádků, vidíš
   všechny najednou) a do řady (jeden pruh, posouvá se do stran a zabere
   míň místa). Volba se drží v NAST, ať přežije novou hru. (21. 10. 2026) */
function nastavZasobnik(jakyRezim){
  NAST.zasobnik = (jakyRezim==='rada') ? 'rada' : 'plocha';
  el.zasobnik.classList.toggle('rada', rezimZasobniku()==='rada');
  // na tlačítku stojí, co se stane po stisku (ikona vedle textu zůstává)
  popisTlacitka('btn-zasobnik', NAST.zasobnik==='rada' ? TEXT.zasobnikDoPlochy : TEXT.zasobnikDoRady);
  popisZasobniku();
  ulozNastaveni();
  prepocitejRozmery();
}

// Na displeji na šířku je zásobník vpravo, kde je místa dost, a do řady se
// nedává nikdy - přepínač je tam schovaný. (22. 10. 2026)
function rezimZasobniku(){
  return document.body.classList.contains('na-sirku') ? 'plocha' : NAST.zasobnik;
}

// text tlačítka se mění jen ve <span>, aby se nesmazala ikonka
function popisTlacitka(id, text){
  var b=document.getElementById(id), s=b.querySelector('span');
  if(s) s.textContent=text; else b.textContent=text;
}

document.getElementById('btn-zasobnik').addEventListener('click', function(){
  nastavZasobnik(NAST.zasobnik==='rada' ? 'plocha' : 'rada');
});

function slovoDesticek(n){
  return n===1 ? TEXT.zbyvaJedna : TEXT.zbyvaVic(n);
}

function popisZasobniku(){
  var zbyva=HRA?HRA.desticky.filter(function(d){return d.misto==='zasobnik';}).length:0;
  // krátký popisek, ať zabere jeden řádek; podrobnosti jsou v Nápovědě
  document.getElementById('zasobnik-popis').textContent =
    zbyva ? (TEXT.zasobnikPopis + ' – ' + slovoDesticek(zbyva)
             + (rezimZasobniku()==='rada' ? TEXT.zasobnikPosouvani : ''))
          : TEXT.vsechnyNaPlose;
  el.zasobnik.classList.toggle('prazdny', zbyva===0);
}

/* ---------- 8. zobrazení ----------------------------------------------- */

var REZIMY=[
  {k:'obrazek', popis:TEXT.zobrazeni.obrazek},
  {k:'znacky',  popis:TEXT.zobrazeni.znacky},
  {k:'oboji',   popis:TEXT.zobrazeni.oboji}
];

function nastavRezim(k){
  HRA.rezim=k;
  el.plocha.className='plocha rezim-'+k;
  // Pozor: celý className se tu přepisuje, takže by zmizela i podoba
  // zásobníku (plocha / řada). Proto se hned nastaví znovu. (21. 10. 2026)
  el.zasobnik.className='zasobnik rezim-'+k;
  el.zasobnik.classList.toggle('rada', rezimZasobniku()==='rada');
  popisZasobniku();
  var r=REZIMY.filter(function(x){return x.k===k;})[0];
  popisTlacitka('btn-zobrazeni', r.popis);
  // skupina přepínacích tlačítek (ukazuje se jen na šířku) - vyznačit vybrané
  Array.prototype.forEach.call(
    document.querySelectorAll('#prepinac-zobrazeni .prep'),
    function(b){
      var je = b.getAttribute('data-rezim')===k;
      b.classList.toggle('vybrano', je);
      b.setAttribute('aria-pressed', je ? 'true' : 'false');
    });
}

document.getElementById('btn-zobrazeni').addEventListener('click', function(){
  if(!HRA) return;
  var i=REZIMY.map(function(x){return x.k;}).indexOf(HRA.rezim);
  nastavRezim(REZIMY[(i+1)%REZIMY.length].k);
});

Array.prototype.forEach.call(
  document.querySelectorAll('#prepinac-zobrazeni .prep'),
  function(b){
    b.addEventListener('click', function(){
      if(!HRA) return;
      nastavRezim(b.getAttribute('data-rezim'));
    });
  });

var tlP=document.getElementById('btn-predloha');
['pointerdown','pointerenter'].forEach(function(e){
  tlP.addEventListener(e,function(ev){
    if(ev.type==='pointerdown'||ev.buttons){ el.plocha.classList.add('predloha'); tlP.classList.add('drzim'); }
  });
});
['pointerup','pointerleave','pointercancel'].forEach(function(e){
  tlP.addEventListener(e,function(){ el.plocha.classList.remove('predloha'); tlP.classList.remove('drzim'); });
});

/* ---------- 9. okno Nastavení ------------------------------------------ */

(function(){
  ['v-sirka','v-vyska'].forEach(function(id){
    var box=document.getElementById(id);
    ROZMERY.forEach(function(n){
      var b=document.createElement('button');
      b.className='volba'; b.dataset.v=String(n); b.textContent=String(n);
      box.appendChild(b);
    });
  });
  var vo=document.getElementById('v-obrazek');
  function polozka(klic, nazev, pozadi){
    var b=document.createElement('button');
    b.type='button'; b.className='volba'; b.dataset.v=klic;
    var m=document.createElement('span');
    m.className='mini';
    if(pozadi) m.style.backgroundImage='url("'+pozadi+'")';
    var n=document.createElement('span'); n.textContent=nazev;
    b.appendChild(m); b.appendChild(n);
    vo.appendChild(b);
  }
  // náhledy kreslených se kreslí v poměru 4:3, ať jsou všechny stejně vysoké;
  // u hotového souboru je náhledem rovnou on sám
  OBRAZKY.forEach(function(o){
    polozka(o.k, o.nazev, o.soubor || kresliObrazek(o.k, 4, 3));
  });
  polozka('vlastni', TEXT.obrazky.vlastni, null);
})();

function vyberSkupinu(idSkupiny, hodnota){
  var sk=document.getElementById(idSkupiny);
  Array.prototype.forEach.call(sk.children,function(b){
    b.classList.toggle('aktivni', b.dataset.v===hodnota);
  });
}

document.getElementById('v-sirka').addEventListener('click',function(ev){
  var b=ev.target.closest('.volba'); if(!b) return;
  NAST.w=+b.dataset.v; vyberSkupinu('v-sirka', b.dataset.v);
  ukazVelikostPlochy();
  obnovNahled(true);
});
document.getElementById('v-vyska').addEventListener('click',function(ev){
  var b=ev.target.closest('.volba'); if(!b) return;
  NAST.h=+b.dataset.v; vyberSkupinu('v-vyska', b.dataset.v);
  ukazVelikostPlochy();
  obnovNahled(true);
});

// Z poměru stran obrázku vybere nejbližší dvojici z nabídky 3/4/6/8.
// Porovnává se logaritmus poměru, aby 3:8 a 8:3 byly stejně daleko.
function velikostZPomeru(pomer){
  var nej=null, nejOdchylka=Infinity;
  ROZMERY.forEach(function(w){
    ROZMERY.forEach(function(h){
      var o=Math.abs(Math.log(w/h)-Math.log(pomer));
      if(o<nejOdchylka){ nejOdchylka=o; nej={w:w,h:h}; }
    });
  });
  return nej;
}

function nastavVelikost(w,h){
  NAST.w=w; NAST.h=h;
  vyberSkupinu('v-sirka', String(w));
  vyberSkupinu('v-vyska', String(h));
  ukazVelikostPlochy();
  ulozNastaveni();
}

/* Destička s velikostí plochy v horní liště má ukazovat to, co je právě
   vybrané v Nastavení. Dřív se přepisovala až při rozdání (obnovStav), takže
   za otevřeným oknem svítila stará hodnota. (5. 11. 2026) */
function ukazVelikostPlochy(){
  document.getElementById('text-obtiznosti').textContent=NAST.w+' × '+NAST.h;
}
/* Rozbalovátko s náhledy. Zavřené ukazuje jen vybraný obrázek a jeho název. */
var vobTl=document.getElementById('v-obrazek-tl');
var vobPanel=document.getElementById('v-obrazek');

function rozbalObrazky(ano){
  vobPanel.hidden=!ano;
  vobTl.setAttribute('aria-expanded', ano ? 'true' : 'false');
}

function nastavVyberObrazku(klic){
  NAST.obrazek=klic;
  var polozky=vobPanel.querySelectorAll('.volba');
  var nazev='', mini='';
  Array.prototype.forEach.call(polozky,function(b){
    var je=b.dataset.v===klic;
    b.classList.toggle('aktivni', je);
    if(je){
      nazev=b.lastChild.textContent;
      mini=b.firstChild.style.backgroundImage;
    }
  });
  document.getElementById('v-obrazek-nazev').textContent=nazev||TEXT.obrazky.vlastni;
  /* U vlastního souboru ukazuje náhled vybranou fotku, dokud žádná není,
     zůstane šrafa. Dřív se bral jen NAST.obrazekUrl, který vzniká až z výřezu
     při OK - hned po vybrání souboru proto zůstávala šrafa, i když fotka už
     byla vybraná. Teď se nejdřív sáhne po samotném souboru. (5. 11. 2026) */
  var m=document.getElementById('v-obrazek-mini');
  var vlastniNahled = VLASTNI_URL || NAST.obrazekUrl;
  m.style.backgroundImage = (klic==='vlastni')
    ? (vlastniNahled ? 'url("'+vlastniNahled+'")' : '')
    : mini;
  var bv=document.getElementById('btn-vlastni');
  if(bv) bv.classList.toggle('aktivni', klic==='vlastni');
  ulozNastaveni();
}

vobTl.addEventListener('click',function(){ rozbalObrazky(vobPanel.hidden); });

vobPanel.addEventListener('click',function(ev){
  var b=ev.target.closest('.volba'); if(!b) return;
  rozbalObrazky(false);
  nastavVyberObrazku(b.dataset.v);
  nasadObrazekDoNahledu();
  obnovNahled(true);
  // „Vlastní soubor“ rovnou otevře výběr souboru. Okno se ale musí přestavit
  // i tehdy, když hráč výběr souboru zruší - jinak by mu zůstal viset náhled
  // předchozího obrázku a tlačítko na soubor by nebylo vidět. (22. 10. 2026)
  if(NAST.obrazek==='vlastni' && !VYREZ.url) document.getElementById('soubor-obrazek').click();
});

// tlačítko se složkou vedle nabídky: rovnou vlastní obrázek ze souboru
document.getElementById('btn-vlastni').addEventListener('click',function(){
  rozbalObrazky(false);
  nastavVyberObrazku('vlastni');
  nasadObrazekDoNahledu();
  obnovNahled(true);
  document.getElementById('soubor-obrazek').click();
});

// klepnutí mimo nabídku ji zavře
document.addEventListener('pointerdown',function(ev){
  if(vobPanel.hidden) return;
  if(ev.target.closest('.vyber-obrazku')) return;
  rozbalObrazky(false);
});
document.getElementById('soubor-obrazek').addEventListener('change',function(ev){
  var f=ev.target.files && ev.target.files[0]; if(!f) return;
  nactiVlastniSoubor(f);
});
// vlastní tlačítko místo systémového „Vybrat soubor“, ať je stejně vysoké
document.getElementById('btn-soubor').addEventListener('click',function(){
  document.getElementById('soubor-obrazek').click();
});

/* Vysvětlivky pod značkou i: klepnutí text ukáže, další ho schová.
   Okno Nastavení tak zůstane nízké. (22. 10. 2026) */
document.querySelectorAll('.ico-info').forEach(function(b){
  b.setAttribute('aria-expanded','false');
  b.addEventListener('click',function(){
    var text=document.getElementById(b.dataset.info);
    var ukaz=text.hidden;
    text.hidden=!ukaz;
    b.setAttribute('aria-expanded', ukaz ? 'true' : 'false');
  });
});

/* ---------- 9b. náhled plochy a výřez vlastního obrázku ----------------
   Všechno je rovnou v okně Nastavení, žádné druhé okno navíc. V náhledu je
   vidět mřížka plochy, takže hráč hned ví, kudy povedou švy mezi destičkami.
   U kresleného obrázku je náhled celý obrázek, u vlastní fotky je to
   posouvatelný výřez v poměru stran plochy. Soubor se jen přečte v
   prohlížeči, nikam se neodesílá. (21. 10. 2026)                        */

var VYREZ={x:0,y:0,sx:0,sy:0,url:null};
var vObal=document.getElementById('nahled-obal');
var vObr=document.getElementById('vyrez-obr');
var vRamec=document.getElementById('vyrez-ramec');
var vPosuvnik=document.getElementById('vyrez-velikost');
var vRadekPosuvniku=document.getElementById('radek-posuvnik');
var vRadekSouboru=document.getElementById('radek-soubor');
var vNapoveda=document.getElementById('napoveda-obrazek');

// vlastní fotka hráče
function jeVlastni(){ return NAST.obrazek==='vlastni'; }
// cokoliv, z čeho se bere výřez: vlastní fotka i hotový soubor ze seznamu
function jeFotka(){ return jeVlastni() || obrazekJeSoubor(NAST.obrazek); }

// mřížka v rámečku podle šířky a výšky plochy
function nakresliMrizku(){
  // dvojitá čára tmavá + světlá, ať je mřížka vidět na tmavém i světlém obrázku
  var t='rgba(0,0,0,.5)', s='rgba(255,255,255,.75)';
  vRamec.style.backgroundImage =
    'linear-gradient(to right, '+t+' 0 1px, '+s+' 1px 2px, transparent 2px),' +
    'linear-gradient(to bottom, '+t+' 0 1px, '+s+' 1px 2px, transparent 2px)';
  vRamec.style.backgroundSize = (100/NAST.w)+'% '+(100/NAST.h)+'%';
}

// Zaměřovač má poměr stran plochy a vejde se do obrázku; posuvník říká,
// kolik z té největší možné velikosti se použije.
function nastavRamecZPosuvniku(){
  var sirka=vObr.clientWidth, vyska=vObr.clientHeight;
  if(!sirka || !vyska) return;
  var pomer=NAST.w/NAST.h;
  var maxS=Math.min(sirka, vyska*pomer), maxV=maxS/pomer;
  var d=(+vPosuvnik.value)/100;
  VYREZ.sx=Math.round(maxS*d);
  VYREZ.sy=Math.round(maxV*d);
}

function vykresliRamec(){
  vRamec.style.left=VYREZ.x+'px';
  vRamec.style.top=VYREZ.y+'px';
  vRamec.style.width=VYREZ.sx+'px';
  vRamec.style.height=VYREZ.sy+'px';
  nakresliMrizku();
}

function srovnejDoObrazku(){
  var sirka=vObr.clientWidth, vyska=vObr.clientHeight;
  VYREZ.x=Math.max(0, Math.min(VYREZ.x, sirka-VYREZ.sx));
  VYREZ.y=Math.max(0, Math.min(VYREZ.y, vyska-VYREZ.sy));
}

// Po změně šířky, výšky nebo obrázku se náhled přestaví. Načtení obrázku je
// ale pomalejší než klikání, takže si každé volání vezme svoje číslo a starší
// dokončení se zahodí - jinak dokreslí mřížku k obrázku, který už neplatí.
var NAHLED_ID = 0;

function obnovNahled(stredit){
  var moje = ++NAHLED_ID;
  // řádek s tlačítkem na soubor má smysl jen u vlastního obrázku
  vRadekSouboru.hidden = !jeVlastni();
  popisTlacitka('btn-soubor', VYREZ.url ? TEXT.vyberJinySoubor : TEXT.vyberSoubor);
  if(jeFotka() && !VYREZ.url){
    vObal.hidden=true; vRadekPosuvniku.hidden=true;
    vNapoveda.textContent=TEXT.napovedaVyber;
    return;
  }
  vObal.hidden=false;
  vRadekPosuvniku.hidden=!jeFotka();
  vNapoveda.textContent = jeFotka() ? TEXT.napovedaVyrez : TEXT.napovedaKresleny;

  if(jeFotka()){
    vRamec.classList.remove('bez-tahu');
    if(vObr.src!==VYREZ.url) vObr.src=VYREZ.url;
    var srovnej=function(){
      nastavRamecZPosuvniku();
      if(stredit){
        VYREZ.x=Math.round((vObr.clientWidth-VYREZ.sx)/2);
        VYREZ.y=Math.round((vObr.clientHeight-VYREZ.sy)/2);
      }
      srovnejDoObrazku(); vykresliRamec();
    };
    var pozdeji=function(){
      requestAnimationFrame(function(){ if(moje===NAHLED_ID) srovnej(); });
    };
    vObr.onload=pozdeji;
    if(vObr.complete && vObr.naturalWidth) pozdeji();
  }else{
    // kreslený obrázek: náhled je celý obrázek, rámeček jen drží mřížku
    vRamec.classList.add('bez-tahu');
    vObr.onload=function(){
      requestAnimationFrame(function(){
        if(moje!==NAHLED_ID) return;
        VYREZ.x=0; VYREZ.y=0;
        VYREZ.sx=vObr.clientWidth; VYREZ.sy=vObr.clientHeight;
        vykresliRamec();
      });
    };
    vObr.src=kresliObrazek(NAST.obrazek, NAST.w, NAST.h);
  }
}

/* Obrázek ze seznamu, který je hotový soubor, se do náhledu nasadí stejně
   jako vlastní fotka - jen se nebere ze souboru hráče, ale z webu. Vlastní
   fotka se proto drží zvlášť, ať se při přepínání neztratí. (22. 10. 2026) */
var VLASTNI_URL = null;

function nasadObrazekDoNahledu(){
  var o=obrazekPodleKlice(NAST.obrazek);
  var nova = jeVlastni() ? VLASTNI_URL : (o && o.soubor) || null;
  if(nova===VYREZ.url) return;
  VYREZ.url=nova;
  if(nova){
    vPosuvnik.value=100;              // ze seznamu se bere celý obrázek
    vObr.src='';                      // ať se onload spustí i u stejného souboru
  }
}

function nactiVlastniSoubor(soubor){
  if(VLASTNI_URL) URL.revokeObjectURL(VLASTNI_URL);
  VLASTNI_URL=URL.createObjectURL(soubor);
  VYREZ.url=VLASTNI_URL;
  NAST.obrazek='vlastni';
  nastavVyberObrazku('vlastni');
  var pom=new Image();
  pom.onload=function(){
    // plochu nastavíme podle tvaru fotky, hráč si ji pak může změnit
    var p=velikostZPomeru(pom.naturalWidth/pom.naturalHeight);
    nastavVelikost(p.w,p.h);
    vPosuvnik.value=80;
    vObr.src='';                      // ať se onload spustí i u stejného souboru
    obnovNahled(true);
  };
  pom.src=VYREZ.url;
}

vPosuvnik.addEventListener('input',function(){
  var stred={x:VYREZ.x+VYREZ.sx/2, y:VYREZ.y+VYREZ.sy/2};
  nastavRamecZPosuvniku();
  VYREZ.x=Math.round(stred.x-VYREZ.sx/2);
  VYREZ.y=Math.round(stred.y-VYREZ.sy/2);
  srovnejDoObrazku(); vykresliRamec();
});

(function(){
  var tah=null;
  vRamec.addEventListener('pointerdown',function(ev){
    if(!jeFotka()) return;               // kreslený obrázek se neposouvá
    ev.preventDefault();
    tah={id:ev.pointerId, x:ev.clientX, y:ev.clientY, x0:VYREZ.x, y0:VYREZ.y};
    window.addEventListener('pointermove', posun, {passive:false});
    window.addEventListener('pointerup', konec);
    window.addEventListener('pointercancel', konec);
  });
  function posun(ev){
    if(!tah || ev.pointerId!==tah.id) return;
    if(ev.cancelable) ev.preventDefault();
    VYREZ.x=tah.x0+(ev.clientX-tah.x);
    VYREZ.y=tah.y0+(ev.clientY-tah.y);
    srovnejDoObrazku(); vykresliRamec();
  }
  function konec(){
    tah=null;
    window.removeEventListener('pointermove', posun);
    window.removeEventListener('pointerup', konec);
    window.removeEventListener('pointercancel', konec);
  }
})();

// Z vybraného výřezu udělá obrázek pro hrací plochu. Volá se při OK.
function pouzijVyrez(){
  if(!jeFotka() || !VYREZ.url || !vObr.clientWidth) return;
  var mer=vObr.naturalWidth/vObr.clientWidth;
  var sx=VYREZ.x*mer, sy=VYREZ.y*mer;
  var ssx=VYREZ.sx*mer, ssy=VYREZ.sy*mer;
  // delší strana nejvýš 1000 px, ať se velké fotky netahají přes paměť
  var mer2=Math.min(1, 1000/Math.max(ssx,ssy));
  var cilX=Math.max(120, Math.round(ssx*mer2)), cilY=Math.max(120, Math.round(ssy*mer2));
  var cv=document.createElement('canvas');
  cv.width=cilX; cv.height=cilY;
  cv.getContext('2d').drawImage(vObr, sx, sy, ssx, ssy, 0, 0, cilX, cilY);
  try{ NAST.obrazekUrl=cv.toDataURL('image/jpeg',0.92); }
  catch(e){ alert(TEXT.vyrezNepovedl); }
}



/* Co rozhoduje o tom, jestli se musí rozdat znovu: velikost plochy, vybraný
   obrázek a výřez z něj. Velikost koleček v rozích, podoba zásobníku ani
   způsob otáčení s rozdáním nedělají nic - ty se mění rovnou za hry.
   Proto se při OK porovná otisk a rozehraná hra zbytečně nezmizí.
   (5. 11. 2026 - hráče mrzelo, že mu změna velikosti koleček smetla plochu) */
function otiskRozdani(){
  return NAST.w+'x'+NAST.h+'|'+NAST.obrazek+'|'
       + (VYREZ.url ? VYREZ.url+'@'+VYREZ.x+','+VYREZ.y+','+VYREZ.sx+','+VYREZ.sy : '-');
}

// Nová hra otevírá stejné okno jako Nastavení, ale po OK rozdá vždycky.
var chceNovouHru = false;

function otevriNastaveni(proNovouHru){
  chceNovouHru = !!proNovouHru;
  otevriOkno('nastaveni-overlay');
  obnovNahled(true);
}

document.getElementById('btn-nastaveni').addEventListener('click',function(){
  otevriNastaveni(false);
});
document.getElementById('chip-obtiznost').addEventListener('click',function(){
  otevriNastaveni(false);
});
document.getElementById('btn-nastaveni-ok').addEventListener('click',function(){
  // rozehraná hra, do které se nesáhlo na nic, co mění rozdání, pokračuje dál
  var pokracuj = !chceNovouHru && HRA && !HRA.hotovo
                 && (HRA.tahy>0 || HRA.otoceni>0)
                 && otiskRozdani()===HRA.otisk;
  if(pokracuj){
    zavriOkno('nastaveni-overlay');
    return;
  }
  pouzijVyrez();                 // z posunutého výřezu se teprve teď udělá obrázek
  zavriOkno('nastaveni-overlay');
  spustNovouHru();
});
document.getElementById('btn-oznameni-ok').addEventListener('click',function(){
  zavriOkno('oznameni');
});
document.getElementById('btn-vyhra-stejne').addEventListener('click',function(){
  zavriOkno('oznameni');
  spustNovouHru();
});
document.getElementById('btn-vyhra-vetsi').addEventListener('click',function(){
  var b=this;
  if(!b.dataset.w) return;
  nastavVelikost(+b.dataset.w, +b.dataset.h);
  zavriOkno('oznameni');
  spustNovouHru();
});

// Nová hra nerozdává rovnou - napřed se otevře Nastavení, ať si hráč může
// vybrat jinou plochu nebo obrázek. Rozdá se až po OK. (22. 10. 2026)
document.getElementById('btn-nova-hra').addEventListener('click',function(){
  otevriNastaveni(true);
});
document.getElementById('btn-napoveda').addEventListener('click',function(){
  otevriOkno('napoveda-overlay');
});

/* ---------- 10. pauza, okna a start -----------------------------------
   Stejné chování jako v ostatních hrách na webu: čas stojí v pauze i
   v otevřeném okně, hra se nabídne nejdřív v Nastavení.              */

function nastavPauzu(zapnout){
  if(!HRA || HRA.hotovo) return;
  pauza = zapnout;
  document.getElementById('pauza-overlay').classList.toggle('otevrene', pauza);
  if(pauza){ HRA.bezi=false; }
  else if(HRA.tahy>0 || HRA.otoceni>0){ spustCas(); }
}
document.getElementById('btn-pauza').addEventListener('click',function(){ nastavPauzu(!pauza); });

document.querySelectorAll('[data-zavrit]').forEach(function(b){
  b.addEventListener('click',function(){
    var okno=b.closest('.overlay');
    if(!okno) return;
    if(okno.id==='pauza-overlay'){ nastavPauzu(false); return; }
    zavriOkno(okno.id);
  });
});

document.addEventListener('keydown',function(e){
  if(document.querySelector('.overlay.otevrene:not(#pauza-overlay)')) return;
  if(e.key==='p' || e.key==='P' || e.key===' '){ e.preventDefault(); nastavPauzu(!pauza); }
});

// odchod z aplikace / zhasnutý displej = pauza (ať čas neběží naprázdno)
document.addEventListener('visibilitychange',function(){
  if(document.hidden && HRA && HRA.bezi && !HRA.hotovo) nastavPauzu(true);
});

/* ---------- celá obrazovka ---------------------------------------------
   Tlačítko se ukáže jen tam, kde to prohlížeč umí. iPhone to neumí, tam
   tlačítko zůstane schované a pomůže si hru přidat na plochu. */
(function(){
  var tl=document.getElementById('chip-cela');
  if(!tl) return;
  var umi = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
  if(!umi) return;
  tl.hidden=false;
  function obnov(){
    var je=!!(document.fullscreenElement || document.webkitFullscreenElement);
    tl.classList.toggle('aktivni', je);
  }
  tl.addEventListener('click',function(){
    var e=document.documentElement;
    if(document.fullscreenElement || document.webkitFullscreenElement){
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    }else{
      (e.requestFullscreen || e.webkitRequestFullscreen).call(e);
    }
  });
  document.addEventListener('fullscreenchange', obnov);
  document.addEventListener('webkitfullscreenchange', obnov);
})();

function spustNovouHru(){
  pauza=false;
  document.getElementById('pauza-overlay').classList.remove('otevrene');
  novaHra();
}

/* výchozí volby v okně */
nactiNastaveni();
nastavVelikost(NAST.w, NAST.h);
nastavZasobnik(NAST.zasobnik);
nastavVyberObrazku(NAST.obrazek);
nasadObrazekDoNahledu();
obnovNahled(true);
document.getElementById('verze').textContent=TEXT.verze+VERZE;
document.getElementById('text-obtiznosti').textContent=NAST.w+' × '+NAST.h;
// hra se postaví hned, ať je co vidět, a Nastavení se nabídne nad ní
novaHra();
otevriNastaveni(true);

/* ---------- 10. pomůcka pro zkoušení ----------------------------------- */
window.__test={
  nast:NAST,
  stav:function(){ return HRA; },
  nova:novaHra,
  kontrola:zkontroluj,
  slozit:function(){            // složí plochu správně - na vyzkoušení kontroly
    HRA.desticky.slice().sort(function(a,b){return a.domov-b.domov;}).forEach(function(d){
      naPole(d, d.domov);
      d.rot=0; d.prvek.style.setProperty('--rot','0deg');
    });
    popisZasobniku();
    return zkontroluj();
  },
  kontrolaRohu:function(){      // ověří, že barvy v rozích skutečně sedí
    var w=HRA.w,h=HRA.h,b=HRA.body,chyb=0;
    for(var r=0;r<h;r++) for(var c=0;c<w;c++){
      var d=HRA.desticky.filter(function(x){return x.domov===r*w+c;})[0];
      if(d.rohy[0]!==b[r][c]||d.rohy[1]!==b[r][c+1]||d.rohy[2]!==b[r+1][c+1]||d.rohy[3]!==b[r+1][c]) chyb++;
    }
    return chyb;
  }
};

/* ---------- velikost koleček v rozích (Nastavení) ----------------------- */
(function(){
  var posuvnik=document.getElementById('kolecka-velikost');
  var nahled=document.getElementById('kolecka-nahled');
  if(!posuvnik || !nahled) return;
  // Náhled: čtyři destičky se potkávají v jednom bodě, takže se čtyři čtvrtkolečka
  // složí do celého kolečka. Plocha 100 × 100 jsou 2 × 2 destičky, proto r = R / 2.
  function vykresliNahled(){
    var r=NAST.kolecko/2;
    nahled.innerHTML='<svg viewBox="0 0 100 100" width="56" height="56" style="display:block;width:56px;height:56px" aria-hidden="true">'
      +'<path d="M50 0V100M0 50H100" stroke="#9aa6b4" stroke-width="1.5" fill="none"/>'
      +'<circle cx="50" cy="50" r="'+r+'" fill="'+barvaCss(1)+'"/></svg>';
  }
  function prekresliZnacky(){
    if(!HRA) return;
    HRA.desticky.forEach(function(d){
      var z=d.prvek.querySelector('.d-zn');
      if(z && d.rohy) z.outerHTML=svgZnacky(d.rohy[0],d.rohy[1],d.rohy[2],d.rohy[3]);
    });
  }
  posuvnik.value=NAST.kolecko;
  vykresliNahled();
  posuvnik.addEventListener('input',function(){
    NAST.kolecko=Math.max(15,Math.min(50,Math.round(+this.value)));
    vykresliNahled(); prekresliZnacky(); ulozNastaveni();
  });
})();
