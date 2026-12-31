import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

const AREAS = {
  Gaya: [85.0002, 24.7955],
  Kareemganj: [84.98825, 24.79534],
  'New Kareemganj': [84.99056, 24.79472],
  Aliganj: [84.98204, 24.79605]
};

const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.nchc.org.tw/api/interpreter'
];

export default function GameScene({ area = 'Kareemganj' }) {
  const host = useRef(null);
  const [message, setMessage] = useState('Connecting to OpenStreetMap data…');
  const [count, setCount] = useState({ roads: 0, buildings: 0 });
  const [locked, setLocked] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!host.current) return;
    const [lng, lat] = AREAS[area] || AREAS.Kareemganj;
    let alive = true;
    let raf = 0;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9eb5c0);
    scene.fog = new THREE.FogExp2(0x9eb5c0, 0.00075);
    const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 4500);
    camera.position.set(0, 1.72, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    host.current.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xdcecff, 0x675b49, 2));
    const sun = new THREE.DirectionalLight(0xffe0b3, 3.2);
    sun.position.set(-180, 260, -120);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1536, 1536);
    sun.shadow.camera.left = -260;
    sun.shadow.camera.right = 260;
    sun.shadow.camera.top = 260;
    sun.shadow.camera.bottom = -260;
    scene.add(sun);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(5000, 5000),
      new THREE.MeshStandardMaterial({ color: 0x77796c, roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.08;
    ground.receiveShadow = true;
    scene.add(ground);

    const city = new THREE.Group();
    scene.add(city);
    const buildingColliders = [];
    const buildingMaterials = [0xb9a58a, 0xc7bda8, 0x9d9a87, 0xd0c3a9].map(
      color => new THREE.MeshStandardMaterial({ color, roughness: 0.94 })
    );
    const roadMaterial = new THREE.MeshStandardMaterial({ color: 0x353a39, roughness: 1 });

    // Local X/Z coordinates: north is negative Z, matching the camera's forward direction.
    const toLocal = (x, y) => [
      (x - lng) * 111320 * Math.cos(lat * Math.PI / 180),
      -(y - lat) * 111320
    ];

    const addRoad = (coords, highway) => {
      if (coords.length < 2) return;
      const width = ({
        motorway: 10, trunk: 9, primary: 8, secondary: 7,
        tertiary: 6, residential: 4.2, unclassified: 4,
        service: 2.8, living_street: 3, footway: 1.4, path: 1.2
      })[highway] || 3;
      const points = coords.map(([x, y]) => {
        const p = toLocal(x, y);
        return new THREE.Vector3(p[0], 0.025, p[1]);
      });
      const curve = new THREE.CatmullRomCurve3(points);
      const mesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, Math.max(12, points.length * 5), Math.max(width * 0.48, 0.7), 6, false),
        roadMaterial
      );
      mesh.receiveShadow = true;
      city.add(mesh);
    };

    const addBuilding = (coords, tags = {}) => {
      if (coords.length < 4) return;
      const points = coords.map(([x, y]) => toLocal(x, y));
      const shape = new THREE.Shape();
      shape.moveTo(points[0][0], -points[0][1]);
      for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], -points[i][1]);
      shape.closePath();

      // Collision polygons use the same world-space X/Z coordinates as the mesh.
      buildingColliders.push(points.map(([x, south]) => [x, south]));
      const taggedHeight = Number.parseFloat(tags.height);
      const levels = Number(tags['building:levels']);
      const height = Number.isFinite(taggedHeight) && taggedHeight > 1
        ? Math.min(taggedHeight, 70)
        : Number.isFinite(levels) && levels > 0 ? Math.min(levels * 3.1, 55) : 6;

      const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
      geometry.rotateX(-Math.PI / 2);
      const materialIndex = Math.abs(Math.floor(points[0][0] + points[0][1])) % buildingMaterials.length;
      const mesh = new THREE.Mesh(geometry, buildingMaterials[materialIndex]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      city.add(mesh);
    };

    const pointInPolygon = (x, z, polygon) => {
      let inside = false;
      for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const [xi, zi] = polygon[i];
        const [xj, zj] = polygon[j];
        if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi + 1e-9) + xi)) inside = !inside;
      }
      return inside;
    };
    const blocked = (x, z) => buildingColliders.some(polygon => pointInPolygon(x, z, polygon));

    const keys = {};
    let yaw = 0;
    let pitch = 0;
    let last = performance.now();
    const onKeyDown = event => {
      keys[event.code] = true;
      if (['Space', 'ArrowUp', 'ArrowDown'].includes(event.code)) event.preventDefault();
    };
    const onKeyUp = event => { keys[event.code] = false; };
    const onMouseMove = event => {
      if (document.pointerLockElement === renderer.domElement) {
        yaw -= event.movementX * 0.0022;
        pitch = Math.max(-1.35, Math.min(1.35, pitch - event.movementY * 0.0018));
      }
    };
    const onPointerLock = () => setLocked(document.pointerLockElement === renderer.domElement);
    const onCanvasClick = () => renderer.domElement.requestPointerLock?.();
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('pointerlockchange', onPointerLock);
    renderer.domElement.addEventListener('click', onCanvasClick);

    const resize = () => {
      if (!host.current) return;
      const width = host.current.clientWidth;
      const height = host.current.clientHeight;
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host.current);
    resize();

    const fetchOverpass = async query => {
      let lastError = null;
      for (const endpoint of OVERPASS) {
        if (!alive) throw new Error('Scene closed');
        try {
          // GET avoids cross-origin preflight failures on some public mirrors.
          const response = await fetch(endpoint + '?data=' + encodeURIComponent(query), {
            method: 'GET', headers: { 'Accept': 'application/json' }, mode: 'cors',
            signal: AbortSignal.timeout(12000)
          });
          if (!response.ok) throw new Error('Map server HTTP ' + response.status);
          const json = await response.json();
          if (!Array.isArray(json.elements)) throw new Error('Invalid map response');
          return json;
        } catch (error) { lastError = error; }
      }
      throw new Error(lastError?.name === 'TimeoutError'
        ? 'All map servers timed out. Use RETRY MAP DATA.'
        : 'Map servers are unreachable from this browser. Use RETRY MAP DATA.');
    };

    const load = async () => {
      setMessage('Downloading mapped roads and building outlines…');
      const query = '[out:json][timeout:25];(way["building"](around:650,' + lat + ',' + lng + ');way["highway"](around:650,' + lat + ',' + lng + '););out body geom;';
      try {
        const data = await fetchOverpass(query);
        if (!alive) return;
        let roads = 0;
        let buildings = 0;
        for (const element of data.elements) {
          if (!element.geometry || element.geometry.length < 2) continue;
          const coords = element.geometry.map(point => [point.lon, point.lat]);
          if (element.tags?.building && coords.length >= 4) {
            addBuilding(coords, element.tags);
            buildings++;
          } else if (element.tags?.highway) {
            addRoad(coords, element.tags.highway);
            roads++;
          }
        }
        setCount({ roads, buildings });
        setMessage(buildings || roads
          ? 'OpenStreetMap data loaded. Untagged heights are approximate.'
          : 'The map server returned no mapped roads or buildings in this radius.');
      } catch (error) {
        if (alive) setMessage(error.message || 'Neighbourhood data could not be loaded.');
      }
    };
    load();

    const animate = now => {
      raf = requestAnimationFrame(animate);
      const delta = Math.min((now - last) / 1000, 0.04);
      last = now;
      camera.rotation.order = 'YXZ';
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;
      const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const movement = new THREE.Vector3();
      if (keys.KeyW || keys.ArrowUp) movement.add(forward);
      if (keys.KeyS || keys.ArrowDown) movement.sub(forward);
      if (keys.KeyD || keys.ArrowRight) movement.add(right);
      if (keys.KeyA || keys.ArrowLeft) movement.sub(right);
      if (movement.lengthSq() > 0) {
        movement.normalize().multiplyScalar((keys.ShiftLeft || keys.ShiftRight ? 10 : 5) * delta);
        const nextX = camera.position.x + movement.x;
        const nextZ = camera.position.z + movement.z;
        if (!blocked(nextX, nextZ)) {
          camera.position.x = nextX;
          camera.position.z = nextZ;
        } else {
          if (!blocked(camera.position.x + movement.x, camera.position.z)) camera.position.x += movement.x;
          if (!blocked(camera.position.x, camera.position.z + movement.z)) camera.position.z += movement.z;
        }
      }
      camera.position.y = 1.72;
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      observer.disconnect();
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('pointerlockchange', onPointerLock);
      renderer.domElement.removeEventListener('click', onCanvasClick);
      if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
      renderer.dispose();
      scene.traverse(object => {
        object.geometry?.dispose?.();
        if (object.material) {
          if (Array.isArray(object.material)) object.material.forEach(material => material.dispose());
          else object.material.dispose();
        }
      });
      host.current?.replaceChildren();
    };
  }, [area, reloadKey]);

  return (
    <div className="game-scene">
      <div className="game-canvas" ref={host} />
      <div className="game-crosshair">+</div>
      <div className="game-title"><b>GAYA / WALK MODE</b><span>{area.toUpperCase()} · OPEN-STREET GEOMETRY</span></div>
      <div className="game-help"><b>CLICK GAME TO CAPTURE MOUSE</b><span>W A S D · MOVE</span><span>MOUSE · LOOK 360°</span><span>SHIFT · RUN</span><span>ESC · RELEASE MOUSE</span></div>
      <div className="game-data">{message}<br />Road segments: {count.roads} · Building footprints: {count.buildings}{message.includes('RETRY MAP DATA') && <button className="game-retry" onClick={() => { setCount({ roads: 0, buildings: 0 }); setReloadKey(value => value + 1); }}>RETRY MAP DATA</button>}</div>
      {!locked && <button className="game-start" onClick={() => host.current?.querySelector('canvas')?.requestPointerLock?.()}>ENTER WALK MODE</button>}
    </div>
  );
}
