// 在已有 Three.js 项目中使用，安装 three 后按项目目录调整模型 URL。
import { AnimationMixer, LoopRepeat } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();

export async function loadGameProp(scene, url) {
  const gltf = await loader.loadAsync(url);
  scene.add(gltf.scene);
  const mixer = new AnimationMixer(gltf.scene);
  for (const clip of gltf.animations) {
    mixer.clipAction(clip).setLoop(LoopRepeat, Infinity).play();
  }
  return { model: gltf.scene, mixer };
}

// 每帧调用返回的 mixer.update(deltaSeconds)。
