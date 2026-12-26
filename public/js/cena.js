// A casa em 3D, em WebGL2 puro (sem biblioteca). Cada cômodo é uma maquete vista de frente: a parede do fundo
// é paralela à tela, então a TV é um retângulo exato e o vídeo encaixa em cima dela.
//
// A luz é de verdade: cada pessoa é uma lâmpada da cor dela, a TV ilumina com as cores do vídeo e o
// sol entra pelas janelas e pelo cobogó. As sombras saem de um campo de distâncias (SDF) dos móveis,
// calculado uma vez no navegador e guardado numa textura 3D; o mesmo campo diz por onde dá para andar.
// Os móveis de cada cômodo estão em comodos.js e as formas em malha.js.

import { PLANTAS, construir, construirAosPoucos } from './comodos.js';
import { CABECA, pessoa } from './figurino.js';
import { MAT, Malha, SALA, SDF, TV, hexLinear, norma } from './malha.js';
import { BOLA } from './jogos/regras.js';

export { CABECA, PLANTAS, SALA, TV, hexLinear };
export const CAMERA = { y: 16, z: 26 };
export const VAO = 2 * SALA.x + 0.42; // de um cômodo ao do lado, com a parede

const MAX_LUZES = 18;
const MAX_PESSOAS = 16;

// Quantos pixels a placa desenha para cada pixel da página: a base, que todo mundo tem, e o teto, para onde
// a sala sobe quando a placa aguenta (ver medirRitmo). Só em tela comum, em que 1 para 1 fica serrilhado; a
// do celular já é fina. Na tela cheia de um monitor 4K, o limite de pixels segura o peso.
const PIXELS_BASE = 4.6e6;
const PIXELS_TETO = 8.3e6;
export function densidades(w, h, tela = window.devicePixelRatio || 1) {
  const cabe = (pixels) => Math.sqrt(pixels / Math.max(1, w * h));
  const base = Math.min(tela, 2, cabe(PIXELS_BASE));
  return { base, teto: Math.max(base, Math.min(2, tela * 1.5, cabe(PIXELS_TETO))) };
}

function globo() {
  const m = new Malha();
  m.esfera([0, 0, 0], 0.42, [1, 1, 1], { mat: MAT.globo, seg: 36 });
  return m;
}

// O telão que desce nos cômodos sem tela fixa.
function telao() {
  const m = new Malha();
  m.caixa([(TV.x0 + TV.x1) / 2, (TV.y0 + TV.y1) / 2, TV.z - 0.03], [(TV.x1 - TV.x0) / 2 + 0.05, (TV.y1 - TV.y0) / 2 + 0.05, 0.02], 0.008, '#17181c');
  m.placa([TV.x0, TV.y0, TV.z], [TV.x1, TV.y0, TV.z], [TV.x1, TV.y1, TV.z], [TV.x0, TV.y1, TV.z], [0, 0, 1], '#000000', MAT.tv);
  m.cilindro([TV.x0 - 0.12, TV.y0 - 0.06, TV.z], 0.035, TV.x1 - TV.x0 + 0.24, '#2a2c33', { rz: -Math.PI / 2, seg: 12 });
  return m;
}

function bola() {
  const m = new Malha();
  m.esfera([0, 0, 0], BOLA.r, [1, 1, 1], { mat: MAT.bola, seg: 32 });
  return m;
}

// Dá para ficar em pé aqui? Usa o mesmo campo que faz as sombras.
export function livre(comodo, x, z, folga = 0.27) {
  if (Math.abs(x) > SALA.x - 0.38 || z > SALA.z - 0.35 || z < -SALA.z + 0.8) return false;
  const { sdf } = construir(comodo);
  const { nx, ny, cx, cz } = SDF;
  const i = Math.max(0, Math.min(nx - 1, Math.floor((x + SALA.x) / cx)));
  const k = Math.max(0, Math.min(SDF.nz - 1, Math.floor((z + SALA.z) / cz)));
  for (const j of [1, 3, 6, 10]) if (sdf[(k * ny + j) * nx + i] < folga) return false;
  return true;
}

// ---------- projeção ----------
// Câmera de maquete: olha reto para o fundo, com a lente deslocada para baixo.

export class Projecao {
  constructor() {
    this.w = this.h = 1;
    this.f = 1;
    this.cx = this.cy = 0;
    this.perto = 0; // de 0 (o cômodo inteiro) a 1 (a TV enchendo a tela, com a plateia embaixo)
    this.anda = 0; // a câmera escorregando para o cômodo do lado, em metros
  }

  // As margens são o que as barras cobrem de cada lado; o cômodo fica no meio do que sobra.
  ajustar(w, h, { topo = 0, base = 0, esq = 10, dir = 10 } = {}) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    const alto = (SALA.y + 0.1 - CAMERA.y) / (CAMERA.z + SALA.z); // topo da parede do fundo
    const baixo = (-0.35 - CAMERA.y) / (CAMERA.z - SALA.z - 0.2); // frente do piso
    const meia = (SALA.x + 0.25) / (CAMERA.z - SALA.z - 0.2);
    const util = Math.max(80, h - topo - base);
    const largo = Math.max(80, w - esq - dir);
    const f = Math.min(largo / (2 * meia), util / (alto - baixo));
    const cy = topo + (util - f * (alto - baixo)) * 0.5 + f * alto;
    // De perto: a TV na largura da tela, deixando um pedaço embaixo para quem está assistindo.
    const d = CAMERA.z - TV.z;
    // Os botões do canto ficam acima dela, não por cima do vídeo.
    const alem = 44;
    const f1 = Math.max(f, Math.min((largo * d) / (TV.x1 - TV.x0 + 0.1), ((util - alem) * 0.86 * d) / (TV.y1 - TV.y0)));
    const cy1 = topo + alem + (f1 * (TV.y1 - CAMERA.y)) / d;
    const k = this.perto;
    this.f = f + (f1 - f) * k;
    this.cx = esq + (w - esq - dir) / 2;
    this.cy = cy + (cy1 - cy) * k;
  }

  tela(x, y, z, desloca = 0) {
    const d = CAMERA.z - z;
    return { x: this.cx + (this.f * (x + desloca)) / d, y: this.cy - (this.f * (y - CAMERA.y)) / d, s: this.f / d };
  }

  // O ponto do chão embaixo do cursor.
  chao(px, py) {
    const d = (this.f * CAMERA.y) / Math.max(1, py - this.cy);
    return { x: ((px - this.cx) * d) / this.f, z: CAMERA.z - d };
  }

  // Um retângulo de frente para a câmera (a TV, a peça do jogo), em pixels.
  caixa({ x0, x1, y0, y1, z }) {
    const a = this.tela(x0, y1, z);
    const b = this.tela(x1, y0, z);
    return { left: a.x, top: a.y, width: b.x - a.x, height: b.y - a.y };
  }

  tv() {
    return this.caixa(TV);
  }
}

// ---------- shaders ----------

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec3 aP;
layout(location=1) in vec3 aN;
layout(location=2) in vec3 aC;
layout(location=3) in float aM;
uniform vec4 uLente;    // f, cx, cy, _
uniform vec2 uTela;
uniform vec4 uModelo;   // x, y, z, escala vertical
uniform vec2 uInclina;
uniform vec3 uTinta;
uniform float uPorte;   // em telas pequenas as pessoas ficam maiores
uniform float uDesloca; // o comodo do lado aparece ao lado enquanto a camera passa
uniform float uRola;    // o telao desenrolando, de 0 a 1
out vec3 vP; out vec3 vN; out vec3 vC; out vec3 vLocal; flat out float vM;
void main(){
  vec3 p = aP * uPorte;
  p.y *= uModelo.w;
  p.xz /= sqrt(max(uModelo.w, .2)); // estica e afina, como uma bolinha de borracha
  p.xz += uInclina * p.y;
  p += uModelo.xyz;
  p.y = 4.1 - (4.1-p.y)*uRola;
  vP = p; vN = aN; vC = aC * uTinta; vM = aM; vLocal = aP;
  float d = ${CAMERA.z.toFixed(1)} - p.z;
  vec2 px = vec2(uLente.y*d + uLente.x*(p.x+uDesloca), uLente.z*d - uLente.x*(p.y - ${CAMERA.y.toFixed(1)}));
  const float n = 15., f = 36.;
  gl_Position = vec4(2.*px.x/uTela.x - d, d - 2.*px.y/uTela.y, (f+n)/(f-n)*d - 2.*f*n/(f-n), d);
}`;

const COMUM = `
uniform vec3 uSolDir;
uniform vec3 uSolCor;
uniform vec4 uJan[3];
uniform int uNJ;
uniform float uCobogo, uAberto;
const vec3 CAM = vec3(0., ${CAMERA.y.toFixed(1)}, ${CAMERA.z.toFixed(1)});
const vec3 S = vec3(${SALA.x.toFixed(1)}, ${SALA.y.toFixed(1)}, ${SALA.z.toFixed(1)});
// Como o smoothstep, mas aceita os limites invertidos (no GLSL isso é indefinido).
float suave(float a, float b, float x){ float t = clamp((x-a)/(b-a), 0., 1.); return t*t*(3.-2.*t); }
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float ruido(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float furo(vec2 zy){ // o cobogo: 1 onde a luz passa
  vec2 q = (zy - vec2(-.1,.58)) / .47;
  vec2 lim = step(vec2(0.), q) * step(q, vec2(9.,6.));
  vec2 f = fract(q) - .5;
  float circulo = suave(.40,.34, length(f));
  float miolo = suave(.10,.15, abs(abs(f.x)-abs(f.y)) + .06*step(length(f),.0));
  return lim.x*lim.y*circulo*mix(.25,1.,miolo);
}
float janela(vec2 h, float b){ // 1 dentro de um vidro das janelas, com a borda borrada
  float r = 0.;
  for (int i=0;i<uNJ;i++){
    vec2 q = h-uJan[i].xy, d = abs(q)-uJan[i].zw;
    r = max(r, suave(b,-b, max(d.x,d.y)) * suave(.02-b*.3,.04+b, abs(q.x)) * suave(.02-b*.3,.04+b, abs(q.y-.4)));
  }
  return r;
}
// Quanto do sol (ou da lua) chega nesse ponto pelas janelas e pelo cobogo. No quintal, chega em tudo.
float abertura(vec3 p){
  if (uAberto > .5) return 1.;
  float tz = (-S.z - p.z)/uSolDir.z;
  float tx = uSolDir.x < -.001 ? (-S.x - p.x)/uSolDir.x : 1e3;
  if (tz < tx) return janela((p + uSolDir*tz).xy, .02 + .012*tz);
  return uCobogo > .5 ? furo((p + uSolDir*tx).zy) : 0.;
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp sampler3D;
in vec3 vP; in vec3 vN; in vec3 vC; in vec3 vLocal; flat in float vM;
out vec4 cor;
uniform sampler3D uSdf;
uniform sampler2D uCapa;
uniform float uT, uTv, uChuva, uFesta, uBrilho, uExpo, uDisco, uNoite, uPropria, uLuzAbajur;
uniform vec3 uCeuAlto, uCeuBaixo, uAmbAlto, uAmbBaixo, uCorte, uAzul, uClaro, uCorAbajur;
uniform vec3 uTvCor[3];
uniform vec4 uL[${MAX_LUZES}];
uniform vec4 uLC[${MAX_LUZES}];
uniform int uNL, uNP, uSemente, uParede, uTapeteTipo;
uniform vec4 uTapete, uBola, uGiro;
uniform vec2 uVinil;
uniform vec3 uPorta[2];
uniform vec4 uP[${MAX_PESSOAS}];
uniform vec4 uAnel, uMarca;
${COMUM}
float sdf(vec3 p){
  if (p.y > 2.95) return .5;
  return texture(uSdf, (p + vec3(S.x,0.,S.z))/vec3(${(SDF.nx * SDF.cx).toFixed(2)},${(SDF.ny * SDF.cy).toFixed(2)},${(SDF.nz * SDF.cz).toFixed(2)})).r;
}
float grao(){ return fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))); }
float sombra(vec3 a, vec3 b, float g){
  vec3 dir = b-a; float L = length(dir); dir /= L;
  float t = .10 + g*.08, r = 1.;
  for (int i=0;i<13;i++){
    if (t > L-.3) break;
    float h = sdf(a+dir*t);
    r = min(r, 7.*(h+.03)/t);
    if (r < .03) break;
    t += clamp(h, .09, .8);
  }
  return suave(0.,1.,r);
}
// Sombra das pessoas: esferas para o corpo e a cabeca.
float vultos(vec3 a, vec3 b){
  vec3 dir = b-a; float L = length(dir); dir /= L;
  float s = 1.;
  for (int i=0;i<uNP;i++){
    if (float(i) == uPropria) continue;
    vec4 q = uP[i];
    for (int k=0;k<2;k++){
      vec3 oc = vec3(q.x, q.y + (k==0?.42:1.1), q.z) - a;
      float t = dot(oc,dir);
      if (t < .05 || t > L) continue;
      float d = length(oc-dir*t) - (k==0?.27:.37);
      s = min(s, suave(-.12-.03*t, .03+.09*t, d));
    }
  }
  return s;
}
vec3 taco(vec2 p, out float brilho){ // espinha de peixe
  const float w=.19, L=4.;
  vec2 q = mat2(.7071,-.7071,.7071,.7071)*p/w;
  vec2 c = floor(q), f = fract(q);
  float k = mod(c.x-c.y, 2.*L);
  vec2 id, uv;
  if (k < L) { id = vec2(c.x-k, c.y); uv = vec2((k+f.x)/L, f.y); }
  else { float j = 2.*L-1.-k; id = vec2(c.x, c.y-j)+.5; uv = vec2((j+f.y)/L, f.x); }
  float h = hash(id*.731);
  vec2 borda = min(uv, 1.-uv)*vec2(L,1.);
  float aa = max(fwidth(q.x), fwidth(q.y));
  float junta = suave(0., .035+aa, min(borda.x,borda.y));
  float veio = ruido(vec2(uv.x*3.+h*40., uv.y*9.+h*90.))*.6 + ruido(vec2(uv.x*9.+h*11., uv.y*34.))*.4;
  brilho = .55+.45*h;
  vec3 a = mix(vec3(.30,.135,.055), vec3(.50,.26,.115), h);
  return a*(.72+.5*veio)*mix(.45,1.,junta);
}
vec3 azulejo(vec2 p, float semente){ // quartos de circulo girados ao acaso, como os do Athos Bulcao
  vec2 q = p/.36, c = floor(q), f = fract(q);
  float h = floor(hash(c+semente)*4.);
  if (h==1.) f = vec2(1.-f.y, f.x); else if (h==2.) f = 1.-f; else if (h==3.) f = vec2(f.y, 1.-f.x);
  float aa = fwidth(q.x)+fwidth(q.y);
  float d = length(f), k = hash(c*1.7+semente+3.);
  float a = suave(.98+aa,.98-aa,d) * (k > .55 ? 1.-suave(.52+aa,.52-aa,d)*step(.0,k) : 1.);
  vec3 r = mix(uClaro, uAzul, a);
  vec2 b = min(fract(q), 1.-fract(q));
  return r * mix(.72, 1., suave(.0,.03+aa, min(b.x,b.y)));
}
vec3 ladrilho(vec2 p){ // ladrilho hidraulico: estrela de oito pontas
  vec2 q = p/.62, c = floor(q), f = abs(fract(q)-.5);
  float aa = (fwidth(q.x)+fwidth(q.y))*.7;
  vec2 g = f.x > f.y ? f : f.yx;
  float estrela = max(g.x+g.y*.45, (f.x+f.y)*.8);
  float a = suave(.31+aa,.31-aa, estrela), b = suave(.13+aa,.13-aa, length(f));
  float canto = suave(.17+aa,.17-aa, length(f-.5));
  vec3 r = mix(uClaro, uAzul, a); r = mix(r, vec3(.62,.30,.12), b); r = mix(r, uAzul*.55, canto);
  vec2 k = min(fract(q), 1.-fract(q));
  return r*(.86+.2*ruido(p*9.+c))*mix(.6,1.,suave(.0,.02+aa,min(k.x,k.y)));
}
vec3 cimento(vec2 p){ // cimento queimado com respingo de tinta
  vec3 r = vec3(.30,.29,.275)*(.78+.34*ruido(p*1.7)+.14*ruido(p*9.));
  for (int k=0;k<3;k++){
    float e = k==0 ? 1.15 : k==1 ? .52 : .21;
    vec2 q = p/e+float(k)*7.3, c = floor(q); float h = hash(c+float(k)*3.1);
    if (h < .62) continue;
    vec2 o = fract(q)-.5-.28*vec2(hash(c+1.7)-.5, hash(c+5.1)-.5);
    float d = length(o)*(1.+.35*ruido(o*14.+c)) ;
    vec3 tinta = .5+.5*cos(6.28318*(hash(c+9.)+vec3(0.,.33,.67))); tinta = pow(tinta, vec3(1.6))*.8+.03;
    r = mix(r, tinta, suave(.13+.16*h*h,.11+.16*h*h-.02, d)*.85);
  }
  return r;
}
vec3 grama(vec2 p){ // cortada em faixas, com as linhas do campo
  float faixa = step(.5, fract((p.x+.5)*.5));
  float n = ruido(p*42.)*.5+ruido(p*17.)*.3+ruido(p*3.)*.35;
  vec3 r = mix(vec3(.055,.17,.03), vec3(.085,.235,.045), faixa)*(.62+.7*n);
  vec2 q = p-vec2(0.,.42);
  float l = abs(max(abs(q.x)-4.95, abs(q.y)-3.62));
  if (abs(q.x)<4.95 && abs(q.y)<3.62) { l = min(l, abs(q.x)); l = min(l, abs(length(p-vec2(0.,.9))-.95)); l = min(l, length(p-vec2(0.,.9))-.03);
    vec2 a = abs(vec2(4.95-abs(p.x), p.y-.9))-vec2(1.15,1.75); if (max(a.x,a.y) < .03) l = min(l, abs(max(a.x,a.y))); }
  return mix(r, vec3(.72,.76,.68), suave(.045,.02,l)*(.62+.38*n));
}
vec3 tapete(vec2 p){
  vec2 q = p-uTapete.xy, b = abs(q)-uTapete.zw; float borda = max(b.x,b.y);
  if (uTapeteTipo == 0) { // calcadao de Copacabana
    float v = q.y*2.3 + .55*sin(p.x*3.1);
    float o = abs(fract(v*.5)-.5)*2., aa = fwidth(v)*1.2;
    return borda > 0. ? vec3(.74,.68,.56) : mix(vec3(.045,.05,.06), vec3(.74,.68,.56), suave(.5-aa,.5+aa,o));
  }
  if (uTapeteTipo == 1) { // ceu estrelado
    vec2 e = q/.52, c = floor(e), f = fract(e)-.5; float h = hash(c+3.);
    float a = atan(f.y,f.x), d = length(f)*(1.+.42*cos(a*5.+h*6.));
    float est = h > .45 ? suave(.16+.05,.16-.01,d) : 0.;
    vec3 r = mix(vec3(.075,.095,.30), vec3(.85,.72,.34), est);
    vec2 l = q-vec2(1.35,-.55); float lua = suave(.44,.42,length(l))*suave(.34,.36,length(l-vec2(.17,-.05)));
    r = mix(r, vec3(.90,.84,.62), lua);
    return borda > -.10 ? vec3(.80,.74,.60) : r;
  }
  if (uTapeteTipo == 3) { // carpete de cinema: riscos e bolinhas no escuro
    vec2 e = q/.74, c = floor(e), f = fract(e)-.5; float h = hash(c+11.), a = h*6.283, k = floor(h*4.);
    f = mat2(cos(a),-sin(a),sin(a),cos(a))*f; float aa = fwidth(e.x)*1.2;
    float d = k < 1. ? abs(length(f)-.20)-.03 : k < 2. ? max(abs(f.y-.09*sin(f.x*17.))-.03, abs(f.x)-.32) : k < 3. ? length(f)-.09 : max(abs(f.x+f.y)*.7-.03, length(f)-.26);
    vec3 cor = h > .66 ? vec3(.62,.30,.07) : h > .33 ? vec3(.42,.05,.10) : vec3(.07,.24,.40);
    return mix(vec3(.050,.022,.055), cor*.8, suave(aa,-aa,d));
  }
  // persa: moldura dupla e medalhoes
  vec2 e = abs(q); float m1 = abs(fract(e.x*1.6)-.5)+abs(fract(e.y*1.6)-.5);
  vec3 r = mix(vec3(.34,.035,.03), vec3(.05,.075,.19), step(.5,m1));
  r = mix(r, vec3(.72,.50,.22), suave(.05,.02,abs(m1-.5)));
  float med = length(q*vec2(.8,1.)); r = mix(r, vec3(.05,.075,.19), suave(.62,.60,med)); r = mix(r, vec3(.72,.50,.22), suave(.04,.02,abs(med-.60))+suave(.04,.02,abs(med-.34)));
  if (borda > -.34) r = mix(vec3(.05,.075,.19), vec3(.70,.46,.20), step(.55, abs(fract((e.x+e.y)*3.)-.5)*2.));
  if (borda > -.08) r = vec3(.34,.035,.03);
  return r;
}
vec3 pintura(vec2 uv, float s){ // um quadro abstrato para cada semente
  vec3 a = .5+.5*cos(6.28318*(s*.173+vec3(0.,.1,.2))), b = .5+.5*cos(6.28318*(s*.31+.4+vec3(0.,.33,.67)));
  vec3 r = mix(vec3(.80,.73,.60), a*a, step(uv.y, .35+.22*sin(uv.x*3.+s)));
  float k = mod(s,3.);
  r = mix(r, b*b, suave(.26,.25,length((uv-vec2(.36+.3*fract(s*.37),.62))*vec2(1.,.9))));
  if (k < 1.) r = mix(r, vec3(.05,.06,.08), suave(.022,.012,abs(uv.y-.2-.5*uv.x-.1*sin(uv.x*8.))));
  else if (k < 2.) r = mix(r, vec3(.9,.45,.12), step(abs(uv.x-.72),.09)*step(uv.y,.8));
  else r = mix(r, vec3(.08,.22,.42), suave(.17,.16,length(uv-vec2(.7,.3))));
  return r*(.86+.2*ruido(uv*46.));
}
vec3 paisagem(vec2 p){ // o que se ve pela janela: ceu, morros e a cidade
  vec3 c = mix(uCeuBaixo, uCeuAlto, suave(1.2,3.6,p.y));
  float est = step(.9965, hash(floor(p*46.))) * suave(2.,3.,p.y) * uNoite;
  c += est*.9*(1.-uChuva);
  vec2 l = p - vec2(4.62,3.02);
  c += uNoite*(1.-uChuva)*vec3(.9,.88,.75)*suave(.17,.155,length(l))*(1.-.35*ruido(l*14.));
  vec2 s = p - vec2(-4.5,2.05);
  c += (1.-uNoite)*(1.-uChuva)*uSolCor*.05*exp(-dot(s,s)*5.);
  float morro = 1.62 + .62*exp(-pow((p.x-4.1)*2.1,2.)) + .2*sin(p.x*2.2+1.) + .34*exp(-pow((p.x+3.95)*1.9,2.));
  vec3 serra = mix(uCeuBaixo, uCeuAlto, .5)*.42;
  c = mix(c, serra, suave(.012,-.012, p.y-morro));
  float col = floor(p.x*7.), predio = 1.3+.42*hash(vec2(col,3.));
  if (p.y < predio) {
    vec2 j = vec2(p.x*42., p.y*26.);
    float acesa = step(.62, hash(floor(j)+col)) * step(.25,fract(j.x))*step(.3,fract(j.y));
    c = serra*.55 + uNoite*acesa*vec3(1.,.62,.22)*.9;
  }
  if (uChuva > .01) {
    vec2 g = p*vec2(11., 2.2); g.y += uT*(1.6+hash(vec2(floor(g.x),1.))*1.4) + hash(vec2(floor(g.x),7.))*9.;
    float gota = step(.55,hash(floor(g)))*suave(.22,.0,abs(fract(g.x)-.5))*suave(.0,.9,fract(g.y))*suave(1.,.92,fract(g.y));
    c = mix(c, c*1.25+.05, gota*uChuva);
  }
  return c;
}
void main(){
  vec3 P = vP, N = normalize(vN), V = normalize(CAM-P);
  if (dot(N,V) < 0.) N = -N;
  int m = int(vM+.5);
  float g = grao();
  vec3 alb = vC, emi = vec3(0.);
  float esp = .04, lustro = 24., espelho = 0.;

  bool chao = m==1 || m==2 || (m>=15 && m<=17);
  if (m==1) { float b; alb = taco(P.xz, b); esp=.10*b; lustro=60.; espelho=.55*b; }
  else if (m==15) { alb = ladrilho(P.xz); esp=.09; lustro=70.; espelho=.42; }
  else if (m==16) { alb = cimento(P.xz); esp=.06; lustro=40.; espelho=.26; }
  else if (m==17) { alb = grama(P.xz); esp=0.; }
  else if (m==2) { alb = tapete(P.xz)*(.82+.3*ruido(P.xz*60.)); esp = 0.; }
  else if (m==3) { vec2 q = abs(N.x) > .5 ? vec2(sign(P.x)*(5.5+(P.z+4.6)*.55), P.y) : P.xy; cor = vec4(pow(1.-exp(-paisagem(q)*uExpo), vec3(1./2.2)), 1.); return; }
  else if (m==4) {
    vec2 uv = vec2((P.x-(${TV.x0.toFixed(2)}))/${(TV.x1 - TV.x0).toFixed(2)}, 1.-(P.y-${TV.y0.toFixed(2)})/${(TV.y1 - TV.y0).toFixed(2)});
    alb = vec3(.01);
    emi = uTv > .5 ? pow(texture(uCapa, uv).rgb, vec3(2.2))*.95*uBrilho : mix(vec3(.006,.007,.010), uTvCor[1]*.02, .5);
  }
  else if (m==5) { emi = uCorAbajur*uLuzAbajur*(.55+.25*abs(N.y)); alb = vec3(.75,.62,.42); }
  else if (m==6) {
    vec2 uv = vec2((P.x-4.17)/.66, (P.y-1.1)/.62); vec2 px = floor(uv*vec2(15.,17.));
    float inv = step(.5, hash(vec2(min(mod(px.x+floor(sin(uT*.7)*2.),5.), 4.-mod(px.x+floor(sin(uT*.7)*2.),5.)), mod(px.y,4.)+3.)))*step(5.,px.y)*step(px.y,13.)*step(.5,mod(px.y,4.));
    float nave = step(abs(px.x-7.-floor(sin(uT*.9)*5.)), 1.-step(1.5,px.y))*step(px.y,2.)*step(1.,px.y+.5);
    float tiro = step(abs(px.x-7.-floor(sin(uT*.9)*5.)),.1)*step(abs(px.y-mod(uT*9.,17.)),.6);
    emi = vec3(.01,.02,.05) + inv*mix(vec3(.1,1.,.4), vec3(1.,.25,.5), step(9.,px.y))*.9 + nave*vec3(.3,.8,1.) + tiro*vec3(1.,.9,.3);
    alb = vec3(.01);
  }
  else if (m==7 || m==12) {
    vec2 q = m==12 || abs(N.x) > .5 ? P.zy : P.xy;
    esp = 0.;
    if (uParede == 1) { // lambri pintado embaixo, papel de estrelinhas em cima
      if (P.y < 1.12) { float r = min(fract(q.x/.21),1.-fract(q.x/.21)); alb = vec3(.62,.66,.82)*mix(.45,1.,suave(0.,.09,r))*(.94+.1*ruido(q*vec2(30.,2.))); esp=.04; }
      else if (P.y < 1.18) alb = vec3(.80,.80,.86);
      else { vec2 e = q/.46+vec2(0.,.5*mod(floor(q.x/.46),2.)), f = fract(e)-.5; float a = atan(f.y,f.x);
        alb = vC*mix(1., .80, suave(.075,.05,length(f)*(1.+.4*cos(a*5.+hash(floor(e))*6.)))); }
    }
    else if (uParede == 2) { // tijolinho pintado de branco
      vec2 b = q/vec2(.44,.155); b.x += .5*mod(floor(b.y),2.); vec2 f = min(fract(b),1.-fract(b))*vec2(.44,.155);
      float h = hash(floor(b)); alb = vC*(.80+.16*h+.12*ruido(q*13.))*mix(.62,1.,suave(.0,.018,min(f.x,f.y)));
    }
    else if (uParede == 3) { // ripas de madeira
      float r = q.x/.17, f = min(fract(r),1.-fract(r)); float h = hash(vec2(floor(r),4.));
      alb = vC*(.55+.35*h)*(.75+.4*ruido(vec2(q.x*40.+h*50., q.y*2.2)))*mix(.12,1.,suave(.10,.19,f)); esp=.05; lustro=30.;
    }
    else if (uParede == 4 && P.y < 2.05) { // azulejo de metro, com uma faixa de desenho
      if (P.y > .96 && P.y < 1.32) alb = azulejo(q, float(uSemente));
      else { vec2 b = q/vec2(.32,.155); b.x += .5*mod(floor(b.y),2.); vec2 f = min(fract(b),1.-fract(b))*vec2(.32,.155);
        alb = vec3(.80,.79,.74)*(.9+.12*hash(floor(b)))*mix(.55,1.,suave(.0,.012,min(f.x,f.y))); }
      esp=.09; lustro=90.;
    }
    else if (uParede == 5) { alb = P.y < .72 ? azulejo(q, float(uSemente)) : vC*(.82+.25*ruido(q*5.)); esp = P.y < .72 ? .07 : 0.; lustro=70.; }
    else if (uParede == 6) { // boiserie: molduras em cima, lambri escuro embaixo
      if (P.y < 1.0) { float r = min(fract(q.x/.24),1.-fract(q.x/.24)); alb = vec3(.30,.165,.09)*mix(.4,1.,suave(0.,.07,r))*(.85+.25*ruido(vec2(q.x*34.,q.y*2.5))); esp=.05; lustro=30.; }
      else if (P.y < 1.07) alb = vec3(.36,.20,.11);
      else { vec2 c = vec2(abs(fract(q.x/1.36)-.5)*1.36, abs(q.y-2.58)); float d = max(c.x-.54, c.y-1.24);
        alb = vC*(.94+.08*ruido(q*6.))*(1.+.45*suave(.022,.008,abs(d)))*(1.-.35*suave(.03,.012,abs(d-.035))); }
    }
    else if (uParede == 0 && P.y < 1.08) { alb = azulejo(q, float(uSemente)); esp=.09; lustro=90.; }
    else if (uParede == 0 && P.y < 1.13) alb = vec3(.20,.085,.04);
    else alb = vC*(.95+.08*ruido(q*7.));
    if (m==12) {
      vec2 c = (q-vec2(-.1,.58))/.47;
      if (c.x>-.08 && c.x<9.08 && c.y>-.08 && c.y<6.08) {
        alb = vec3(.52,.215,.10)*(.85+.3*hash(floor(c)));
        vec2 b = min(fract(c),1.-fract(c)); alb *= mix(.6,1.,suave(0.,.05,min(b.x,b.y)));
        float f = furo(q);
        vec3 fora = mix(uCeuBaixo,uCeuAlto,.45);
        emi = fora*f*.9*uExpo*.6; alb *= 1.-f; esp = .02;
      }
    }
  }
  else if (m==8) { esp=.05; lustro=18.; }
  else if (m==9) {
    vec2 r = vLocal.xz-uVinil; float d=length(r), a=atan(r.y,r.x)+uDisco;
    alb = d<.075 ? vec3(.75,.12,.06)*(.6+.4*step(0.,sin(a*2.))) : vec3(.012)+.05*pow(abs(cos(atan(r.y,r.x)*1.-.6)),30.)*vec3(1.);
    alb *= d<.012 ? 0.:1.; esp=.12; lustro=40.;
  }
  else if (m==10) { esp=.10; lustro=22.; alb *= .85+.25*ruido(P.xz*22.+P.y*17.); }
  else if (m==11) { cor = vec4(uCorte, 1.); return; }
  else if (m==13) { emi = vec3(1.,.42,.10)*uLuzAbajur*(.35+1.5*suave(.02,.15,vLocal.y-.45))*(.9+.1*sin(uT*9.)*sin(uT*5.3)); }
  else if (m==14) {
    vec3 n = normalize(vLocal); float a = atan(n.z,n.x)+uT*.5;
    vec2 q = vec2(a*7., asin(n.y)*7.*1.2), c = floor(q);
    float k = hash(c+floor(uT*2.)); vec2 b=min(fract(q),1.-fract(q));
    alb = vec3(.6); emi = (k>.72? mix(vec3(1.,.2,.7),vec3(.3,1.,.9),hash(c+9.))*2.2 : vec3(.10,.08,.16))*suave(0.,.08,min(b.x,b.y));
  }

  else if (m==18) { // a porta: um pedaco do comodo do lado, aceso se tem gente la
    vec3 l = uPorta[P.x < 0. ? 0 : 1]; float k = suave(2.3,.3,P.y)*.55+.45;
    alb = vec3(.02); emi = l*k; esp = 0.;
  }
  else if (m==19) { alb = vC*.4; emi = vC*(.35+1.5*max(uLuzAbajur,.12)); }
  else if (m==20) { vec2 uv = fract(vec2((P.x+vC.x*.61803)/(2.*vC.y), P.y/(2.*vC.z))); alb = pintura(uv, vC.x); esp=.03; }
  else if (m==21) { // a bola, girando em volta do eixo em que rola
    vec3 n = normalize(vLocal), e = uGiro.xyz; float a = uGiro.w;
    n = n*cos(a)+cross(e,n)*sin(a)+e*dot(e,n)*(1.-cos(a));
    float d = 9.; const float F = .8507, G = .5257;
    for (int i=0;i<3;i++) { vec3 q = i==0 ? n : i==1 ? n.yzx : n.zxy; q = abs(q); d = min(d, length(q-vec3(0.,G,F))); }
    alb = mix(vec3(.02,.022,.03), vec3(.86,.86,.82), suave(.30,.33,d)); esp=.08; lustro=40.;
  }

  // Oclusao: cantos da sala e em volta dos moveis.
  float ao = 1.;
  for (int i=1;i<=3;i++) {
    float h = .11*float(i*i);
    vec3 q = P+N*h;
    float d = min(sdf(q)+.02, min(min(q.y, S.x-abs(q.x)), q.z+S.z));
    ao -= clamp(h-d, 0., h)*(1.05/float(i));
  }
  ao = clamp(ao, .18, 1.);
  if (P.y < .5 && uPropria < 0.) for (int i=0;i<uNP;i++) {
    vec2 d = P.xz-uP[i].xz; ao *= 1.-.55*exp(-dot(d,d)*7.)*suave(.6,.0,uP[i].y);
  }

  if (uBola.w > 0. && m != 21 && P.y < .5) { vec2 d = P.xz-uBola.xz; ao *= 1.-.72*exp(-dot(d,d)*26./(1.+uBola.y*3.))*suave(1.6,.0,uBola.y); }

  vec3 luz = mix(uAmbBaixo, uAmbAlto, N.y*.5+.5)*ao;
  vec3 bri = vec3(0.);
  vec3 O = P+N*.05;
  for (int i=0;i<uNL;i++) {
    if (uL[i].w == uPropria+100.) continue;
    vec3 L = uL[i].xyz-P; float d2 = dot(L,L), d = sqrt(d2); L /= d;
    float nl = dot(N,L); if (m==8) nl = nl*.6+.4;
    float R = uLC[i].w, a = max(0.,1.-pow(d/R,4.)); a = a*a/(1.+d2*.85);
    float at = max(nl,0.)*a;
    float pico = at*max(uLC[i].x,max(uLC[i].y,uLC[i].z));
    if (pico < .004) continue;
    float s = sombra(O, uL[i].xyz, g);
    if (uL[i].w < 0.) s *= vultos(O, uL[i].xyz);
    luz += uLC[i].rgb*at*s;
    vec3 H = normalize(L+V);
    bri += uLC[i].rgb*a*s*pow(max(dot(N,H),0.),lustro)*esp*3.;
  }
  if (uSolCor.x+uSolCor.y+uSolCor.z > .01) {
    float nl = max(dot(N,uSolDir),0.); if (m==8) nl = nl*.6+.3;
    if (nl > 0.) {
      float s = abertura(P);
      if (s > .01) { vec3 b = P+uSolDir*6.; s *= sombra(O,b,g)*vultos(O,b); luz += uSolCor*nl*s; }
    }
  }
  if (uFesta > .01) { // pontos do globo girando pela sala
    vec3 d = P-vec3(-3.3,3.5,2.7); vec3 n = normalize(d);
    vec2 q = vec2((atan(n.z,n.x)+uT*.35)*5., asin(clamp(n.y,-1.,1.))*6.), c = floor(q);
    float k = hash(c), p = suave(.36,.2,length(fract(q)-.5))*step(.45,k);
    vec3 cc = .5+.5*cos(6.28318*(k*3.+vec3(0.,.33,.67)));
    luz += uFesta*p*cc*1.5*max(.25,dot(N,-n));
  }

  vec3 c = alb*luz + bri + emi;
  if (uPropria >= 0.) { // quem fala acende por dentro
    float nivel = uP[int(uPropria)].w;
    float contra = pow(1.-max(dot(N,V),0.),2.5);
    c += vC*(.05+.38*nivel) + vC*contra*(.25+.6*nivel);
  }
  if (espelho > 0.) { // o taco encerado reflete a TV e as janelas
    vec3 R = reflect(-V,N); float t = (${TV.z.toFixed(2)}-P.z)/R.z; vec3 h = P+R*t;
    float bl = .06+.10*t, fr = .05+.5*pow(1.-max(dot(N,V),0.),4.);
    vec2 d = abs(h.xy-vec2(0.,${((TV.y0 + TV.y1) / 2).toFixed(2)}))-vec2(2.9,${((TV.y1 - TV.y0) / 2).toFixed(2)});
    float tv = suave(bl,-bl,d.x)*suave(bl,-bl,d.y);
    vec3 ct = mix(mix(uTvCor[0],uTvCor[1],suave(-2.6,-.4,h.x)),uTvCor[2],suave(.4,2.6,h.x));
    float jan = 0.;
    for (int i=0;i<uNJ;i++) { vec2 e = abs(h.xy-uJan[i].xy)-uJan[i].zw; jan = max(jan, suave(bl,-bl,e.x)*suave(bl,-bl,e.y)); }
    float livre = sombra(O, h, g);
    c += (ct*tv*1.1 + mix(uCeuBaixo,uCeuAlto,.5)*jan)*fr*espelho*livre;
  }
  if (chao) { // alcance da voz e o destino do clique, desenhados no chao
    float d = length(P.xz-uAnel.xy);
    float tr = suave(.05,.0,abs(d-uAnel.z))*step(.35,fract(atan(P.z-uAnel.y,P.x-uAnel.x)*6.366+uT*.15));
    c += tr*uAnel.w*vec3(.9,.8,.6)*.5;
    float e = length(P.xz-uMarca.xy);
    c += suave(.045,.0,abs(e-uMarca.z))*uMarca.w*vec3(1.,.8,.45)*.9;
  }
  // Feixes de luz no ar: soma do sol que atravessa o caminho ate a camera.
  if (uAberto < .5 && uSolCor.x+uSolCor.y+uSolCor.z > .35) {
    vec3 ro = P, rd = V;
    vec3 t3 = max((S*vec3(1.,1.,1.)-ro)/rd, (vec3(-S.x,0.,-S.z)-ro)/rd);
    float tm = min(min(t3.x,t3.y),t3.z), soma = 0.;
    for (int i=0;i<14;i++) soma += abertura(ro+rd*tm*((float(i)+g)/14.));
    c += uSolCor*soma/14.*tm*.0095;
  }
  c = 1.-exp(-c*uExpo);
  c = pow(c, vec3(1./2.2));
  cor = vec4(c + (g-.5)/160., 1.);
}`;

const HALO_VERT = `#version 300 es
precision highp float;
layout(location=0) in vec2 aQ;
uniform vec4 uLente; uniform vec2 uTela; uniform vec4 uHalo; uniform float uDesloca;
out vec2 vQ;
void main(){
  vQ = aQ;
  float d = ${CAMERA.z.toFixed(1)} - uHalo.z;
  vec2 px = vec2(uLente.y + uLente.x*(uHalo.x+uDesloca+aQ.x*uHalo.w)/d, uLente.z - uLente.x*(uHalo.y+aQ.y*uHalo.w - ${CAMERA.y.toFixed(1)})/d);
  const float n=15., f=36.; float dz = d-.45;
  gl_Position = vec4(2.*px.x/uTela.x-1., 1.-2.*px.y/uTela.y, ((f+n)/(f-n)*dz - 2.*f*n/(f-n))/dz, 1.);
}`;
const HALO_FRAG = `#version 300 es
precision highp float;
in vec2 vQ; out vec4 cor; uniform vec3 uCor;
void main(){ float d = length(vQ); float a = pow(max(0.,1.-d),2.4); float g = fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
  cor = vec4(uCor*a + (g-.5)/255.*step(.001,a), 0.); }`;

// ---------- a cena ----------

export class Cena {
  constructor(canvas, proj = new Projecao(), comodo = 'sala') {
    this.canvas = canvas;
    this.proj = proj;
    this.escala = 1; // qualidade: cai sozinha em placas de vídeo fracas e sobe até this.maximo nas que têm folga
    this.maximo = 1;
    this.capa = null;
    this.ok = false;
    this.comodos = new Map(); // id -> { vao, n, sdf }: o que já está na placa de vídeo
    this.pronta = this.abrir(comodo); // vira true quando dá para desenhar, false se a placa não tem 3D
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.ok = false;
    });
    canvas.addEventListener('webglcontextrestored', async () => {
      this.capa = null;
      const abertos = [...this.comodos.keys()];
      this.comodos.clear();
      await this.abrir(abertos[0] || comodo);
      this.redimensionar(this.proj.w, this.proj.h, this.margens);
    });
  }

  async abrir(comodo) {
    await construirAosPoucos(comodo);
    this.ok = await this.iniciar();
    if (this.ok) this.carregar(comodo);
    return this.ok;
  }

  // Deixa um cômodo pronto sem travar a página (o app chama isto para os vizinhos).
  async preparar(comodo) {
    await construirAosPoucos(comodo);
    if (this.ok) this.carregar(comodo);
  }

  carregar(comodo) {
    let c = this.comodos.get(comodo);
    if (c) return c;
    const { gl } = this;
    const { malha, sdf } = construir(comodo);
    c = this.enviar(malha);
    c.sdf = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_3D, c.sdf);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R16F, SDF.nx, SDF.ny, SDF.nz, 0, gl.RED, gl.FLOAT, sdf);
    for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE'], ['WRAP_R', 'CLAMP_TO_EDGE']]) {
      gl.texParameteri(gl.TEXTURE_3D, gl[`TEXTURE_${k}`], gl[v]);
    }
    this.comodos.set(comodo, c);
    return c;
  }

  async iniciar() {
    const gl = this.canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) return false;
    this.gl = gl;
    try {
      const [casa, halo] = [this.compilar(VERT, FRAG), this.compilar(HALO_VERT, HALO_FRAG)];
      // Perguntar "ficou pronto?" antes da hora faz o navegador parar tudo e esperar a placa de vídeo.
      const paralelo = gl.getExtension('KHR_parallel_shader_compile');
      const pronto = (x) => gl.isContextLost() || gl.getProgramParameter(x.p, paralelo.COMPLETION_STATUS_KHR);
      gl.flush();
      await new Promise((r) => setTimeout(r, 400));
      if (paralelo) while (!pronto(casa) || !pronto(halo)) await new Promise((r) => setTimeout(r, 30));
      if (gl.isContextLost()) return false;
      this.prog = this.conferir(casa);
      this.halo = this.conferir(halo);
    } catch (err) {
      console.warn('[sala] o 3D não abriu nesta placa de vídeo:', err.message);
      return false;
    }
    this.peao = this.enviar(pessoa());
    this.roupas = new Map(); // chave da peça -> o que já está na placa de vídeo
    this.globo = this.enviar(globo());
    this.telao = this.enviar(telao());
    this.bola = this.enviar(bola());
    this.texCapa = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texCapa);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    this.quadVao = gl.createVertexArray();
    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return true;
  }

  compilar(vs, fs) {
    const { gl } = this;
    const p = gl.createProgram();
    const partes = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([tipo, fonte]) => {
      const s = gl.createShader(tipo);
      gl.shaderSource(s, fonte);
      gl.compileShader(s);
      gl.attachShader(p, s);
      return s;
    });
    gl.linkProgram(p);
    return { p, partes };
  }

  conferir({ p, partes }) {
    const { gl } = this;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(partes.map((s) => gl.getShaderInfoLog(s)).join(' ') + gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const nome = gl.getActiveUniform(p, i).name.replace('[0]', '');
      u[nome] = gl.getUniformLocation(p, nome);
    }
    return { p, u };
  }

  enviar(malha) {
    const { gl } = this;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(malha.v), gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 1, 36]].forEach(([loc, tam, off]) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, tam, gl.FLOAT, false, 40, off);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(malha.i), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, n: malha.i.length };
  }

  redimensionar(w, h, margens = {}) {
    this.margens = margens;
    this.proj.ajustar(w, h, margens);
    const { base, teto } = densidades(w, h);
    this.maximo = teto / base;
    const dpr = base * Math.min(this.escala, this.maximo);
    const [cw, ch] = [Math.max(1, Math.round(w * dpr)), Math.max(1, Math.round(h * dpr))];
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
  }

  // Cada chapéu ou roupa vai para a placa de vídeo na primeira vez que alguém aparece com ele.
  roupa(f) {
    if (!this.roupas.has(f.chave)) this.roupas.set(f.chave, this.enviar(f.malha));
    return this.roupas.get(f.chave);
  }

  // A capa do vídeo, para a TV mostrar enquanto o player não está em cima dela.
  mostrarCapa(img) {
    this.capa = img;
    if (!this.ok || !img) return;
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texCapa);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], gl[v]);
  }

  // e: { t, clima, azulejo: { semente, cor, claro }, corte, disco, porte, vistas }
  // vista: { comodo, desloca, pessoas (com as roupas de cada uma), tv: { cores, forca, capa }, rola, portas, luzes, anel, marca, bola }
  // Quase sempre é uma vista só; passando de um cômodo para o outro, são as duas lado a lado.
  desenhar(e) {
    if (!this.ok) return;
    const { gl, proj } = this;
    const lente = [proj.f, proj.cx, proj.cy, 0];
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const treme = 1 + 0.05 * Math.sin(e.t * 9) * Math.sin(e.t * 5.3);
    for (const v of e.vistas) this.desenharComodo(e, v, lente, treme);

    // Halos: o brilho em volta das lâmpadas e de quem fala.
    const { u } = this.halo;
    gl.useProgram(this.halo.p);
    gl.uniform4fv(u.uLente, lente);
    gl.uniform2f(u.uTela, proj.w, proj.h);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    gl.depthMask(false);
    gl.bindVertexArray(this.quadVao);
    const halo = (x, y, z, r, cor, forca) => {
      if (forca < 0.01) return;
      gl.uniform4f(u.uHalo, x, y, z, r);
      gl.uniform3fv(u.uCor, cor.map((v) => Math.sqrt(v) * forca));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const c = e.clima;
    const brilho = c.claro ? 0.35 : 1;
    for (const v of e.vistas) {
      gl.uniform1f(u.uDesloca, v.desloca);
      for (const l of PLANTAS[v.comodo].luzes) {
        if (l.halo) halo(l.p[0], l.halo[0], l.halo[1], l.halo[2], l.cor === 'abajur' ? c.abajur : l.cor, l.halo[3] * (l.sempre ? 1 : c.abajurF) * (l.treme ? treme : 1) * brilho);
      }
      if (c.festa > 0.02) halo(-3.3, 3.5, 2.9, 1.3, [1, 0.35, 0.8], 0.3 * c.festa);
      for (const q of v.pessoas) halo(q.x, q.y + 1.05, q.z, 1.25 + q.nivel * 0.7, q.cor, (0.05 + 0.42 * q.nivel) * brilho);
    }
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }

  desenharComodo(e, v, lente, treme) {
    const { gl, proj } = this;
    const { p, u } = this.prog;
    const c = e.clima;
    const planta = PLANTAS[v.comodo];
    const casa = this.carregar(v.comodo);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_3D, casa.sdf);

    // Luzes: [x, y, z, marca] e [r, g, b, alcance]. Marca negativa faz sombra das pessoas; 100+i é a luz da pessoa i.
    const luzes = [];
    const luz = (x, y, z, cor, forca, alcance, marca = 0) => {
      if (forca > 0.004 && luzes.length < MAX_LUZES) luzes.push([x, y, z, marca, cor[0] * forca, cor[1] * forca, cor[2] * forca, alcance]);
    };
    for (const l of planta.luzes) luz(...l.p, l.cor === 'abajur' ? c.abajur : l.cor, l.f * (l.sempre ? 1 : c.abajurF) * (l.treme ? treme : 1), l.r, l.sombra ? -1 : 0);
    const { tv } = v;
    if (tv.forca > 0.01) [-1.9, 0, 1.9].forEach((x, i) => luz(x, 2.2, -4.05, tv.cores[i], tv.forca * 1.9, 11, i === 1 ? -1 : 0));
    v.portas.forEach((cor, i) => cor && luz(i ? 5.1 : -5.1, 1.3, -2.3, cor, 1.1, 3.4));
    const gente = v.pessoas.slice(0, MAX_PESSOAS);
    gente.forEach((q, i) => luz(q.x, q.y + 1.3, q.z + 0.12, q.cor, c.gente * (0.42 + 2.4 * q.nivel), 4.6 + 3 * q.nivel, 100 + i));

    const janelas = planta.casca?.janelas || [];
    const um = (nome, valor) => u[nome] && gl.uniform1f(u[nome], valor);
    const inteiro = (nome, valor) => u[nome] && gl.uniform1i(u[nome], valor);
    gl.uniform4fv(u.uLente, lente);
    gl.uniform2f(u.uTela, proj.w, proj.h);
    inteiro('uSdf', 0);
    inteiro('uCapa', 1);
    if (luzes.length) {
      gl.uniform4fv(u.uL, luzes.flatMap((l) => l.slice(0, 4)));
      gl.uniform4fv(u.uLC, luzes.flatMap((l) => l.slice(4)));
    }
    inteiro('uNL', luzes.length);
    inteiro('uNP', gente.length);
    if (gente.length) gl.uniform4fv(u.uP, gente.flatMap((q) => [q.x, q.y, q.z, q.nivel]));
    if (janelas.length) gl.uniform4fv(u.uJan, janelas.flat());
    inteiro('uNJ', janelas.length);
    inteiro('uParede', planta.parede);
    inteiro('uTapeteTipo', planta.tapeteTipo ?? 0);
    gl.uniform4fv(u.uTapete, planta.tapete || [0, 0, 0, 0]);
    gl.uniform2fv(u.uVinil, planta.vinil || [0, 0]);
    gl.uniform3fv(u.uPorta, [0, 1].flatMap((i) => v.portas[i] || [0.012, 0.012, 0.018]));
    gl.uniform4fv(u.uBola, v.bola ? [v.bola.x, v.bola.y, v.bola.z, BOLA.r] : [0, 0, 0, 0]);
    inteiro('uSemente', e.azulejo.semente % 97);
    gl.uniform3fv(u.uAzul, e.azulejo.cor);
    gl.uniform3fv(u.uClaro, e.azulejo.claro);
    gl.uniform3fv(u.uTvCor, tv.cores.flatMap((x) => x.map((k) => k * tv.forca)));
    gl.uniform3fv(u.uCorte, e.corte);
    gl.uniform3fv(u.uSolDir, norma(c.solDir));
    gl.uniform3fv(u.uSolCor, c.sol);
    gl.uniform3fv(u.uCeuAlto, c.ceuAlto);
    gl.uniform3fv(u.uCeuBaixo, c.ceuBaixo);
    gl.uniform3fv(u.uAmbAlto, c.ambAlto);
    gl.uniform3fv(u.uAmbBaixo, c.ambBaixo);
    gl.uniform3fv(u.uCorAbajur, c.abajur);
    um('uT', e.t % 3600);
    um('uTv', tv.capa ? 1 : 0);
    um('uBrilho', tv.forca);
    um('uChuva', c.chuva);
    um('uFesta', c.festa);
    um('uExpo', c.expo);
    um('uDisco', e.disco);
    um('uNoite', c.noite);
    um('uLuzAbajur', c.abajurF);
    um('uCobogo', planta.casca?.cobogo ? 1 : 0);
    um('uAberto', planta.aberto ? 1 : 0);
    um('uDesloca', v.desloca);
    um('uPropria', -1);
    um('uRola', 1);
    gl.uniform4fv(u.uAnel, v.anel);
    gl.uniform4fv(u.uMarca, v.marca);

    const parado = () => {
      gl.uniform4f(u.uModelo, 0, 0, 0, 1);
      gl.uniform2f(u.uInclina, 0, 0);
      gl.uniform3f(u.uTinta, 1, 1, 1);
      um('uPorte', 1);
    };
    // As pessoas primeiro: o que elas cobrem da casa nem é calculado.
    gente.forEach((q, i) => {
      gl.bindVertexArray(this.peao.vao);
      gl.uniform4f(u.uModelo, q.x, q.y, q.z, q.estica);
      gl.uniform2f(u.uInclina, q.ix, q.iz);
      gl.uniform3fv(u.uTinta, q.cor);
      um('uPropria', i);
      um('uPorte', e.porte || 1);
      gl.drawElements(gl.TRIANGLES, this.peao.n, gl.UNSIGNED_INT, 0);
      // O que a pessoa veste anda, pula e estica junto com ela, mas com as cores da peça.
      if (!q.roupas?.length) return;
      gl.uniform3f(u.uTinta, 1, 1, 1);
      for (const f of q.roupas) {
        const r = this.roupa(f);
        gl.bindVertexArray(r.vao);
        gl.drawElements(gl.TRIANGLES, r.n, gl.UNSIGNED_INT, 0);
      }
    });
    um('uPropria', -1);
    parado();
    const peca = (qual, x, y, z) => {
      gl.bindVertexArray(qual.vao);
      gl.uniform4f(u.uModelo, x, y, z, 1);
      gl.drawElements(gl.TRIANGLES, qual.n, gl.UNSIGNED_INT, 0);
      parado();
    };
    if (v.bola) {
      gl.uniform4fv(u.uGiro, v.bola.giro);
      peca(this.bola, v.bola.x, v.bola.y + BOLA.r, v.bola.z);
    }
    if (c.festa > 0.02) peca(this.globo, -3.3, 3.5 + (1 - c.festa) * 2.5, 2.7);
    if (v.rola > 0.01 && !planta.tvFixa) {
      um('uRola', v.rola);
      peca(this.telao, 0, 0, 0);
      um('uRola', 1);
    }
    gl.bindVertexArray(casa.vao);
    gl.drawElements(gl.TRIANGLES, casa.n, gl.UNSIGNED_INT, 0);
  }
}
