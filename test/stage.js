// A camera in the empty station, for looking at the map: window.shoot([x,y,z],[x,y,z],fov)
import * as THREE from 'three';
import { load } from '../src/kit.js';
import { Stage } from '../src/stage.js';
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#c'), antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, .05, 600); renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
await load(() => {}); const stage = new Stage(renderer, scene); stage.shade(true, true); stage.build(0); window.stage = stage; window.renderer = renderer;
window.shoot = (from, to, fov = 74) => { cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(...from); cam.lookAt(...to); stage.update(.016, { x: from[0], z: from[2] }); const t = performance.now(); renderer.render(scene, cam); renderer.getContext().finish(); return { ms: performance.now() - t, tris: renderer.info.render.triangles, calls: renderer.info.render.calls }; }; window.ready = true;
