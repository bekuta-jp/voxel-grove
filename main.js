import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js";

const canvas = document.querySelector("#world");
const startButton = document.querySelector("#startButton");
const statusLabel = document.querySelector("#status");
const hotbar = document.querySelector("#hotbar");

const WORLD_RADIUS = 18;
const MAX_RAY_DISTANCE = 7;
const PLAYER_HEIGHT = 1.75;
const PLAYER_RADIUS = 0.32;
const EYE_HEIGHT = 1.58;
const GRAVITY = 24;

const blockTypes = {
  grass: { name: "Grass", color: "#5fa84e", dark: "#39723b" },
  dirt: { name: "Dirt", color: "#8b5a35", dark: "#5f3b24" },
  stone: { name: "Stone", color: "#8b8e90", dark: "#5e6264" },
  wood: { name: "Wood", color: "#a06937", dark: "#6d4023" },
  leaves: { name: "Leaves", color: "#3f8f48", dark: "#236132" },
  sand: { name: "Sand", color: "#d8c174", dark: "#aa8f4c" },
};

const placeableBlocks = ["grass", "dirt", "stone", "wood", "leaves", "sand"];
let selectedBlock = "grass";

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x84c9f4);
scene.fog = new THREE.Fog(0x84c9f4, 34, 76);

const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.08, 160);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const sun = new THREE.DirectionalLight(0xfff2cf, 2.5);
sun.position.set(24, 36, 18);
sun.castShadow = true;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 95;
sun.shadow.camera.left = -42;
sun.shadow.camera.right = 42;
sun.shadow.camera.top = 42;
sun.shadow.camera.bottom = -42;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun);
scene.add(new THREE.HemisphereLight(0xbde8ff, 0x587246, 1.8));

const worldGroup = new THREE.Group();
scene.add(worldGroup);

const blockGeometry = new THREE.BoxGeometry(1, 1, 1);
const materials = Object.fromEntries(
  Object.entries(blockTypes).map(([type, block]) => [type, makeBlockMaterial(block)])
);

const blocks = new Map();
const instanceCoords = {};
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(0, 0);
const clock = new THREE.Clock();
const keys = new Set();
const reusableBox = new THREE.Box3();

const player = {
  position: new THREE.Vector3(0, 10, 8),
  velocity: new THREE.Vector3(),
  yaw: 0,
  pitch: 0,
  grounded: false,
};

const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)),
  new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })
);
highlight.visible = false;
scene.add(highlight);

buildHotbar();
generateTerrain();
rebuildMeshes();
placePlayerOnGround();
updateCamera();

startButton.addEventListener("click", () => canvas.requestPointerLock());
document.addEventListener("pointerlockchange", () => {
  startButton.classList.toggle("is-hidden", document.pointerLockElement === canvas);
});

document.addEventListener("mousemove", (event) => {
  if (document.pointerLockElement !== canvas) return;
  player.yaw -= event.movementX * 0.0022;
  player.pitch -= event.movementY * 0.0022;
  player.pitch = THREE.MathUtils.clamp(player.pitch, -1.45, 1.45);
});

document.addEventListener("keydown", (event) => {
  keys.add(event.code);
  const number = Number(event.key);
  if (Number.isInteger(number) && number >= 1 && number <= placeableBlocks.length) {
    selectedBlock = placeableBlocks[number - 1];
    syncHotbar();
  }
});

document.addEventListener("keyup", (event) => keys.delete(event.code));

window.addEventListener("contextmenu", (event) => event.preventDefault());

document.addEventListener("mousedown", (event) => {
  if (document.pointerLockElement !== canvas) return;
  const hit = getTargetBlock();
  if (!hit) return;
  if (event.button === 0) breakBlock(hit.coord);
  if (event.button === 2) placeBlock(hit);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

renderer.setAnimationLoop(() => {
  const delta = Math.min(clock.getDelta(), 0.045);
  updatePlayer(delta);
  updateCamera();
  updateHighlight();
  updateStatus();
  renderer.render(scene, camera);
});

function buildHotbar() {
  placeableBlocks.forEach((type, index) => {
    const button = document.createElement("button");
    button.className = "hotbar-slot";
    button.type = "button";
    button.dataset.key = String(index + 1);
    button.ariaLabel = blockTypes[type].name;
    button.addEventListener("click", () => {
      selectedBlock = type;
      syncHotbar();
      canvas.requestPointerLock();
    });

    const swatch = document.createElement("span");
    swatch.className = "block-swatch";
    swatch.style.background = `linear-gradient(135deg, ${blockTypes[type].color}, ${blockTypes[type].dark})`;
    button.append(swatch);
    hotbar.append(button);
  });
  syncHotbar();
}

function syncHotbar() {
  [...hotbar.children].forEach((button, index) => {
    button.classList.toggle("is-active", placeableBlocks[index] === selectedBlock);
  });
}

function makeBlockMaterial(block) {
  const texture = new THREE.CanvasTexture(makeTexture(block.color, block.dark));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestMipMapNearestFilter;
  return new THREE.MeshLambertMaterial({ map: texture });
}

function makeTexture(base, dark) {
  const size = 64;
  const canvasTexture = document.createElement("canvas");
  canvasTexture.width = size;
  canvasTexture.height = size;
  const ctx = canvasTexture.getContext("2d");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 8) {
    for (let x = 0; x < size; x += 8) {
      const jitter = Math.random() * 0.18;
      ctx.fillStyle = blend(base, dark, 0.18 + jitter);
      ctx.fillRect(x, y, 8, 8);
    }
  }
  ctx.strokeStyle = "rgba(0,0,0,0.18)";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
  return canvasTexture;
}

function blend(a, b, amount) {
  const ac = new THREE.Color(a);
  const bc = new THREE.Color(b);
  ac.lerp(bc, amount);
  return `#${ac.getHexString()}`;
}

function generateTerrain() {
  for (let x = -WORLD_RADIUS; x <= WORLD_RADIUS; x += 1) {
    for (let z = -WORLD_RADIUS; z <= WORLD_RADIUS; z += 1) {
      const distance = Math.hypot(x, z);
      if (distance > WORLD_RADIUS + 0.4) continue;

      const hill = Math.sin(x * 0.34) * 1.4 + Math.cos(z * 0.27) * 1.2 + Math.sin((x + z) * 0.18);
      const height = Math.max(1, Math.floor(3 + hill - distance * 0.035));
      const isBeach = Math.abs(x + z * 0.45) > 20 && height <= 3;

      for (let y = 0; y <= height; y += 1) {
        const type = y === height ? (isBeach ? "sand" : "grass") : y > height - 3 ? "dirt" : "stone";
        setBlock(x, y, z, type);
      }

      if (!isBeach && height > 3 && pseudoRandom(x, z) > 0.965) {
        addTree(x, height + 1, z);
      }
    }
  }
}

function addTree(x, y, z) {
  for (let trunk = 0; trunk < 4; trunk += 1) setBlock(x, y + trunk, z, "wood");
  for (let dx = -2; dx <= 2; dx += 1) {
    for (let dy = 2; dy <= 4; dy += 1) {
      for (let dz = -2; dz <= 2; dz += 1) {
        if (Math.abs(dx) + Math.abs(dz) + Math.max(0, dy - 3) < 5) {
          setBlock(x + dx, y + dy, z + dz, "leaves");
        }
      }
    }
  }
}

function pseudoRandom(x, z) {
  return Math.abs(Math.sin(x * 127.1 + z * 311.7) * 43758.5453) % 1;
}

function keyOf(x, y, z) {
  return `${x},${y},${z}`;
}

function coordFromKey(key) {
  return key.split(",").map(Number);
}

function setBlock(x, y, z, type) {
  blocks.set(keyOf(x, y, z), type);
}

function removeBlock(x, y, z) {
  blocks.delete(keyOf(x, y, z));
}

function rebuildMeshes() {
  worldGroup.clear();
  Object.keys(instanceCoords).forEach((type) => {
    instanceCoords[type] = [];
  });

  const byType = {};
  blocks.forEach((type, key) => {
    if (!byType[type]) byType[type] = [];
    byType[type].push(coordFromKey(key));
  });

  Object.entries(byType).forEach(([type, coords]) => {
    const mesh = new THREE.InstancedMesh(blockGeometry, materials[type], coords.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.type = type;

    const matrix = new THREE.Matrix4();
    coords.forEach(([x, y, z], index) => {
      matrix.makeTranslation(x, y, z);
      mesh.setMatrixAt(index, matrix);
      if (!instanceCoords[type]) instanceCoords[type] = [];
      instanceCoords[type][index] = [x, y, z];
    });
    mesh.instanceMatrix.needsUpdate = true;
    worldGroup.add(mesh);
  });
}

function placePlayerOnGround() {
  for (let y = 24; y > 0; y -= 1) {
    if (blocks.has(keyOf(0, y, 0))) {
      player.position.set(0, y + 1.05, 6);
      return;
    }
  }
}

function updatePlayer(delta) {
  const forward = Number(keys.has("KeyW")) - Number(keys.has("KeyS"));
  const strafe = Number(keys.has("KeyD")) - Number(keys.has("KeyA"));
  const sprint = keys.has("ShiftLeft") || keys.has("ShiftRight");
  const speed = sprint ? 7.2 : 4.6;

  const move = new THREE.Vector3(strafe, 0, -forward);
  if (move.lengthSq() > 0) {
    move.normalize().multiplyScalar(speed);
    move.applyAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw);
  }

  player.velocity.x = move.x;
  player.velocity.z = move.z;
  player.velocity.y -= GRAVITY * delta;

  if (player.grounded && keys.has("Space")) {
    player.velocity.y = 8.4;
    player.grounded = false;
  }

  moveAxis("x", player.velocity.x * delta);
  moveAxis("z", player.velocity.z * delta);
  moveAxis("y", player.velocity.y * delta);

  if (player.position.y < -10) {
    player.position.set(0, 12, 8);
    player.velocity.set(0, 0, 0);
  }
}

function moveAxis(axis, amount) {
  if (amount === 0) return;
  player.position[axis] += amount;
  if (!playerCollides()) return;

  player.position[axis] -= amount;
  if (axis === "y") {
    player.grounded = amount < 0;
    player.velocity.y = 0;
  }
}

function playerCollides() {
  const minX = Math.floor(player.position.x - PLAYER_RADIUS);
  const maxX = Math.floor(player.position.x + PLAYER_RADIUS);
  const minY = Math.floor(player.position.y);
  const maxY = Math.floor(player.position.y + PLAYER_HEIGHT);
  const minZ = Math.floor(player.position.z - PLAYER_RADIUS);
  const maxZ = Math.floor(player.position.z + PLAYER_RADIUS);

  const playerBox = reusableBox.set(
    new THREE.Vector3(player.position.x - PLAYER_RADIUS, player.position.y, player.position.z - PLAYER_RADIUS),
    new THREE.Vector3(player.position.x + PLAYER_RADIUS, player.position.y + PLAYER_HEIGHT, player.position.z + PLAYER_RADIUS)
  );

  for (let x = minX; x <= maxX; x += 1) {
    for (let y = minY; y <= maxY; y += 1) {
      for (let z = minZ; z <= maxZ; z += 1) {
        if (!blocks.has(keyOf(x, y, z))) continue;
        const blockBox = new THREE.Box3(
          new THREE.Vector3(x - 0.5, y - 0.5, z - 0.5),
          new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5)
        );
        if (playerBox.intersectsBox(blockBox)) return true;
      }
    }
  }
  return false;
}

function updateCamera() {
  camera.position.set(player.position.x, player.position.y + EYE_HEIGHT, player.position.z);
  camera.rotation.order = "YXZ";
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;
}

function getTargetBlock() {
  raycaster.setFromCamera(pointer, camera);
  raycaster.far = MAX_RAY_DISTANCE;
  const hits = raycaster.intersectObjects(worldGroup.children, false);
  if (!hits.length) return null;

  const hit = hits[0];
  const type = hit.object.userData.type;
  const coord = instanceCoords[type]?.[hit.instanceId];
  if (!coord) return null;

  const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).round();
  return { coord, normal };
}

function updateHighlight() {
  const hit = getTargetBlock();
  highlight.visible = Boolean(hit);
  if (!hit) return;
  highlight.position.set(hit.coord[0], hit.coord[1], hit.coord[2]);
}

function breakBlock(coord) {
  const [x, y, z] = coord;
  if (y <= 0) return;
  removeBlock(x, y, z);
  rebuildMeshes();
}

function placeBlock(hit) {
  const [x, y, z] = hit.coord;
  const nx = x + hit.normal.x;
  const ny = y + hit.normal.y;
  const nz = z + hit.normal.z;
  const key = keyOf(nx, ny, nz);
  if (blocks.has(key)) return;

  setBlock(nx, ny, nz, selectedBlock);
  if (playerCollides()) {
    removeBlock(nx, ny, nz);
  }
  rebuildMeshes();
}

function updateStatus() {
  statusLabel.textContent = `x: ${player.position.x.toFixed(1)} y: ${player.position.y.toFixed(1)} z: ${player.position.z.toFixed(1)}`;
}
