import * as THREE from 'three';

// Visible sun, moon and stars that follow the day/night cycle.

function discTexture(inner, outer, glow) {
  const S = 64;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
  g.addColorStop(0, inner);
  g.addColorStop(glow, outer);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Sky {
  constructor(scene) {
    this.sun = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 46),
      new THREE.MeshBasicMaterial({
        map: discTexture('rgba(255,252,220,1)', 'rgba(255,214,110,0.85)', 0.42),
        transparent: true,
        fog: false,
        depthWrite: false,
      })
    );
    this.moon = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 26),
      new THREE.MeshBasicMaterial({
        map: discTexture('rgba(226,232,244,1)', 'rgba(160,172,200,0.7)', 0.5),
        transparent: true,
        fog: false,
        depthWrite: false,
      })
    );
    scene.add(this.sun);
    scene.add(this.moon);

    // Static star dome (positions relative to the player each frame).
    const starCount = 420;
    const pos = new Float32Array(starCount * 3);
    let s = 987654321;
    const rnd = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < starCount; i++) {
      // Random direction on the upper 3/4 of a sphere.
      const theta = rnd() * Math.PI * 2;
      const phi = Math.acos(rnd() * 1.6 - 0.6);
      const r = 340;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xdfe8ff,
      size: 1.6,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.stars.frustumCulled = false;
    scene.add(this.stars);
  }

  // sunDir: normalized direction from player toward the sun.
  update(sunDir, playerPos, camera, nightFactor) {
    const R = 330;
    this.sun.position
      .copy(playerPos)
      .addScaledVector(sunDir, R);
    this.moon.position
      .copy(playerPos)
      .addScaledVector(sunDir, -R);
    this.sun.quaternion.copy(camera.quaternion);
    this.moon.quaternion.copy(camera.quaternion);

    this.stars.position.copy(playerPos);
    this.starMat.opacity = nightFactor * 0.9;
    this.moon.material.opacity = 0.25 + nightFactor * 0.75;
  }
}
