import { useLayoutEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { createArrival } from "./arrival";

import { enabled } from "../firstArrival";
type Rig = ReturnType<typeof createArrival>;
let resource: Promise<GLTF | null> | undefined;

function mountRider(rig: Rig, asset: GLTF) {
  const actor = clone(asset.scene);
  actor.position.z = 3.582;
  const mesh = actor.getObjectByName("Homesteader") as THREE.SkinnedMesh;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const mixer = new THREE.AnimationMixer(actor);
  const hands = [-1, 1].map(side => actor.getObjectByName("Forearm"+side) as THREE.Bone);
  const leather = new THREE.MeshStandardMaterial({color: 0x42281b, roughness: .87});
  const strand = new THREE.CylinderGeometry(.012,.012,1,6);
  const lines = hands.map(() => new THREE.Mesh(strand, leather));
  const up = new THREE.Vector3(0,1,0), start = new THREE.Vector3();
  const hand = new THREE.Vector3(), delta = new THREE.Vector3(), look = new THREE.Vector3();
  const chest = actor.getObjectByName("Spine") as THREE.Bone;
  let resting = false;
  function pose(time: number) {
    mixer.setTime(time < 10 ? time : 10 + (time-10)%6);
    if (time >= 10 && resting) return;
    resting = time >= 10;
    rig.front.updateMatrix();
    rig.rear.updateMatrix();

    // Convert the baked bridle ends and the animated grips into team space.
    for (let i=0;i<2;i++) {
      const side = i ? 1 : -1;
      const line = lines[i];
      start.set(.007+side*.31,2.1143,.5425).applyMatrix4(rig.front.matrix);
      hand.set(0,0,-.318*hands[i].scale.z).applyQuaternion(hands[i].quaternion).add(hands[i].position);
      hand.add(actor.position).lerp(delta.set(-.315+side*.185,1.87,4.12),
        THREE.MathUtils.smootherstep(time,5.94,6.06)).applyMatrix4(rig.rear.matrix);
      delta.subVectors(hand,start);
      line.position.copy(start).lerp(hand,.5);
      line.scale.y = delta.length();
      line.quaternion.setFromUnitVectors(up,delta.normalize());
    }
    if (time<10) {
      look.copy(chest.position).add(actor.position).applyMatrix4(rig.rear.matrix);
      look.y += .12;
      rig.focus.lerp(look, THREE.MathUtils.smootherstep(time,0,4.8));
    }
  }
  function mount() {
    rig.rear.add(actor);
    rig.front.parent?.add(...lines);
    mixer.clipAction(asset.animations[0]).play();
    return () => {
      actor.removeFromParent();
      lines.forEach(line=>line.removeFromParent());
      mixer.stopAllAction();
      mixer.uncacheRoot(actor);
      mesh.skeleton.dispose();
      strand.dispose();
      leather.dispose();
    };
  }
  return {mount,pose};
}

export function useRider(rig: Rig | null) {
  const [asset,setAsset] = useState<GLTF | null>();
  useLayoutEffect(()=>{
    if (!enabled || !rig) return;
    let active=true;
    resource ??= fetch("/homesteader.glb", { signal: AbortSignal.timeout(12000) })
      .then(response => {
        if (!response.ok) throw new Error(response.statusText);
        return response.arrayBuffer();
      })
      .then(data => new GLTFLoader(new THREE.LoadingManager()).parseAsync(data, ""))
      .then(result => {
        if (!result.animations.length || !["Spine","Forearm1","Forearm-1","Homesteader"].every(name => result.scene.getObjectByName(name))) {
          throw new Error("Incomplete settler rig");
        }
        return result;
      }).catch(() => {
        // Keep the existing wagon available offline if the preview fails.
        resource = undefined;
        return null;
      });
    resource.then(result=>{if(active) setAsset(result);});
    return ()=>{active=false;};
  },[rig]);
  const rider=useMemo(()=>!enabled || !rig ? null : asset && mountRider(rig,asset),[rig,asset]);
  useLayoutEffect(()=>rider?.mount(),[rider]);
  return rider;
}
