// O espelho do guarda-roupa: desenha o boneco vestido, e as miniaturas de cada peça, com uma luz fixa de estúdio.
// É um WebGL à parte e bem mais leve que o da casa, num canvas escondido; cada foto é copiada para onde vai aparecer.

import { CABECA, figura, pessoa } from './figurino.js';
import { MAT, hexLinear } from './malha.js';

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in float aM;
uniform vec4 uArea; uniform vec3 uTinta;
out vec3 vN; out vec3 vC; out vec3 vP; flat out float vM;
void main(){
  vN = aN; vC = aC*uTinta; vP = aP; vM = aM;
  vec2 q = vec2(aP.x, aP.y-.57*aP.z); // a mesma vista de cima da casa
  gl_Position = vec4((q-uArea.xy)/uArea.zw, -(aP.z+.57*aP.y)*.3, 1.);
}`;
const FRAG = `#version 300 es
precision highp float;
in vec3 vN; in vec3 vC; in vec3 vP; flat in float vM; out vec4 cor;
void main(){
  vec3 N = normalize(vN), V = normalize(vec3(0.,.5,.87)), L = normalize(vec3(-.55,.95,.75));
  vec3 luz = mix(vec3(.30,.27,.33), vec3(.62,.64,.72), N.y*.5+.5) + vec3(1.5,1.38,1.2)*max(dot(N,L),0.) + vec3(.35,.4,.6)*max(dot(N,normalize(vec3(.9,.2,.35))),0.);
  luz *= mix(.55, 1., smoothstep(-.05,.35,vP.y)); // o pé fica na sombra
  vec3 c = vC*luz + pow(max(dot(N,normalize(L+V)),0.),28.)*.10;
  if (vM > ${(MAT.lampadinha - 0.5).toFixed(1)}) c = vC*2.6;
  cor = vec4(pow(1.-exp(-c*1.25), vec3(1./2.2)), 1.);
}`;

// O que cada foto mostra: [centro x, centro y, meia largura], na vista da casa.
export const ENQUADRES = { tudo: [0, 1.06, 1.02], cabeca: [0.02, 1.52, 0.72], corpo: [0, 0.3, 0.62] };

export class Provador {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.enviadas = new Map();
    this.ok = this.iniciar();
  }

  iniciar() {
    const gl = (this.gl = this.canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true }));
    if (!gl) return false;
    const p = gl.createProgram();
    for (const [tipo, fonte] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(tipo);
      gl.shaderSource(s, fonte);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return false;
    this.prog = p;
    this.uArea = gl.getUniformLocation(p, 'uArea');
    this.uTinta = gl.getUniformLocation(p, 'uTinta');
    return true;
  }

  peca(chave, malha) {
    let x = this.enviadas.get(chave);
    if (x) return x;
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
    this.enviadas.set(chave, (x = { vao, n: malha.i.length }));
    return x;
  }

  // Fotografa o boneco de cor `cor` com a roupa dada e copia para o canvas de destino, que já tem o tamanho certo.
  fotografar(destino, { cor, roupa = {}, enquadre = 'tudo' }) {
    const { gl } = this;
    if (!this.ok || gl.isContextLost()) return false;
    const { width: w, height: h } = destino;
    if (this.canvas.width !== w || this.canvas.height !== h) Object.assign(this.canvas, { width: w, height: h });
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(this.prog);
    const [cx, cy, meia] = ENQUADRES[enquadre];
    gl.uniform4f(this.uArea, cx, cy, meia, (meia * h) / w);
    const desenhar = (x, tinta) => {
      gl.uniform3fv(this.uTinta, tinta);
      gl.bindVertexArray(x.vao);
      gl.drawElements(gl.TRIANGLES, x.n, gl.UNSIGNED_INT, 0);
    };
    this.corpo ||= pessoa();
    desenhar(this.peca('pessoa', this.corpo), hexLinear(cor));
    for (const lugar of ['corpo', 'cabeca']) {
      const f = figura(lugar, roupa[lugar]);
      if (f) desenhar(this.peca(f.chave, f.malha), [1, 1, 1]);
    }
    gl.bindVertexArray(null);
    const c = destino.getContext('2d');
    c.clearRect(0, 0, w, h);
    c.drawImage(this.canvas, 0, 0);
    return true;
  }

  // Onde fica a cabeça na foto, em fração do destino: { x, y, lado }, para o rosto (que é HTML) cair em cima dela.
  // Com outra altura, é outro ponto do boneco: o peito, onde vai a inicial.
  static cabeca(enquadre, w, h, alt = CABECA.y) {
    const [cx, cy, meia] = ENQUADRES[enquadre];
    const alto = (meia * h) / w;
    return { x: 0.5 - cx / meia / 2, y: 0.5 - (alt - cy) / alto / 2, lado: CABECA.r / meia };
  }
}
