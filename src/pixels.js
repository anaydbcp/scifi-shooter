// Big square pixels: the world drawn small, then blown up with few colours and a woven pattern between them.
import * as THREE from 'three';

const LEAST = 2;
export class Pixels {
  constructor(renderer) {
    this.renderer = renderer; this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.u = { map: { value: this.target.texture }, part: { value: new THREE.Vector2(1, 1) }, size: { value: new THREE.Vector2(1, 1) }, steps: { value: 7 }, grey: { value: 0 }, tint: { value: new THREE.Color('#fff') } };
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 at; uniform sampler2D map; uniform vec2 part, size; uniform float steps, grey; uniform vec3 tint;
      float weave(vec2 p){ p = mod(p, 4.); vec2 a = mod(p, 2.), b = floor(p / 2.); float f = abs(a.x - a.y) * 2. + a.y, g = abs(b.x - b.y) * 2. + b.y; return (f * 4. + g + .5) / 16.; }
      void main(){ vec2 cell = floor(at * size); gl_FragColor = vec4(texture2D(map, (cell + .5) / size * part).rgb, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 c = gl_FragColor.rgb; c = mix(c, vec3(dot(c, vec3(.3, .59, .11))) * tint, grey); gl_FragColor.rgb = floor(c * steps + weave(cell)) / steps; }` })); quad.frustumCulled = false; this.scene.add(quad);
  }
  /** px: how many screen points one square covers; draw(): everything that belongs in the picture. look: { steps, grey, tint }. */
  render(px, draw, { steps = 7, grey = 0, tint = '#fff' } = {}) {
    const r = this.renderer, W = innerWidth, H = innerHeight, t = this.target, full = [Math.ceil(W / LEAST), Math.ceil(H / LEAST)]; if (t.width !== full[0] || t.height !== full[1]) t.setSize(...full); const w = Math.max(8, Math.ceil(W / px)), h = Math.max(8, Math.ceil(H / px)); t.viewport.set(0, 0, w, h); t.scissor.set(0, 0, w, h);
    r.setRenderTarget(t); draw(); r.setRenderTarget(null); this.u.part.value.set(w / t.width, h / t.height); this.u.size.value.set(w, h); this.u.steps.value = steps; this.u.grey.value = grey; this.u.tint.value.set(tint).convertLinearToSRGB(); r.autoClear = true; r.render(this.scene, this.cam);
  }
}
