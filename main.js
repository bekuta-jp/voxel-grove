import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js";

const canvas = document.querySelector("#world");
const startButton = document.querySelector("#startButton");
const statusLabel = document.querySelector("#status");
const hotbar = document.querySelector("#hotbar");
const mineMeter = document.querySelector("#mineMeter");
const mineFill = document.querySelector("#mineFill");
const inventoryPanel = document.querySelector("#inventoryPanel");
const closeInventoryButton = document.querySelector("#closeInventory");
const craftGridElement = document.querySelector("#craftGrid");
const craftResultButton = document.querySelector("#craftResult");
const inventoryGrid = document.querySelector("#inventoryGrid");
const recipeList = document.querySelector("#recipeList");

const WORLD_RADIUS = 18;
const MAX_RAY_DISTANCE = 7;
const PLAYER_HEIGHT = 1.75;
const PLAYER_RADIUS = 0.32;
const EYE_HEIGHT = 1.58;
const GRAVITY = 24;

const blockTypes = {
  grass: { name: "Grass", color: "#5fa84e", dark: "#39723b", hardness: 0.6, preferredTool: "shovel", drop: "dirt" },
  dirt: { name: "Dirt", color: "#8b5a35", dark: "#5f3b24", hardness: 0.5, preferredTool: "shovel", drop: "dirt" },
  stone: { name: "Stone", color: "#8b8e90", dark: "#5e6264", hardness: 1.5, preferredTool: "pickaxe", drop: "stone" },
  wood: { name: "Wood", color: "#a06937", dark: "#6d4023", hardness: 2, preferredTool: "axe", drop: "wood" },
  leaves: { name: "Leaves", color: "#3f8f48", dark: "#236132", hardness: 0.2, preferredTool: "axe", drop: "leaves" },
  sand: { name: "Sand", color: "#d8c174", dark: "#aa8f4c", hardness: 0.5, preferredTool: "shovel", drop: "sand" },
  planks: { name: "Planks", color: "#c89354", dark: "#8d5b31", hardness: 2, preferredTool: "axe", drop: "planks" },
  crafting_table: { name: "Crafting Table", color: "#b7793d", dark: "#6b3f21", hardness: 2.5, preferredTool: "axe", drop: "crafting_table" },
};

const itemTypes = {
  ...blockTypes,
  stick: { name: "Stick", color: "#b98652", dark: "#6a3d22", glyph: "/" },
  wooden_pickaxe: { name: "Wood Pickaxe", color: "#b98652", dark: "#53341f", glyph: "P", tool: "pickaxe", speed: 2 },
  wooden_shovel: { name: "Wood Shovel", color: "#b98652", dark: "#53341f", glyph: "S", tool: "shovel", speed: 2 },
  wooden_axe: { name: "Wood Axe", color: "#b98652", dark: "#53341f", glyph: "A", tool: "axe", speed: 2 },
};

const recipes = [
  { name: "Wood -> Planks", inputs: ["wood"], output: { item: "planks", count: 4 }, shapeless: true },
  { name: "Planks -> Sticks", inputs: [null, "planks", null, "planks"], output: { item: "stick", count: 4 } },
  { name: "Crafting Table", inputs: ["planks", "planks", "planks", "planks"], output: { item: "crafting_table", count: 1 } },
  { name: "Wood Pickaxe", inputs: ["planks", "planks", "stick", null], output: { item: "wooden_pickaxe", count: 1 } },
  { name: "Wood Shovel", inputs: ["planks", null, "stick", null], output: { item: "wooden_shovel", count: 1 } },
  { name: "Wood Axe", inputs: ["planks", "planks", "planks", "stick"], output: { item: "wooden_axe", count: 1 } },
];

const hotbarSlots = ["dirt", "stone", "wood", "planks", "crafting_table", "wooden_pickaxe", "wooden_shovel", "wooden_axe"];
let selectedSlot = 0;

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
const inventory = new Map([
  ["dirt", 12],
  ["wood", 4],
]);
const craftGrid = [null, null, null, null];

let inventoryOpen = false;
let mouseDown = false;
let mining = null;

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
buildCraftGrid();
generateTerrain();
rebuildMeshes();
placePlayerOnGround();
updateCamera();
renderInventory();

startButton.addEventListener("click", () => canvas.requestPointerLock());
document.addEventListener("pointerlockchange", () => {
  startButton.classList.toggle("is-hidden", document.pointerLockElement === canvas);
});

document.addEventListener("mousemove", (event) => {
  if (document.pointerLockElement !== canvas || inventoryOpen) return;
  player.yaw -= event.movementX * 0.0022;
  player.pitch -= event.movementY * 0.0022;
  player.pitch = THREE.MathUtils.clamp(player.pitch, -1.45, 1.45);
});

document.addEventListener("keydown", (event) => {
  if (event.code === "KeyE") {
    event.preventDefault();
    toggleInventory();
    return;
  }

  if (inventoryOpen) {
    if (event.code === "Escape") closeInventory();
    return;
  }

  keys.add(event.code);
  const number = Number(event.key);
  if (Number.isInteger(number) && number >= 1 && number <= hotbarSlots.length) {
    selectedSlot = number - 1;
    syncHotbar();
  }
});

document.addEventListener("keyup", (event) => keys.delete(event.code));

window.addEventListener("contextmenu", (event) => event.preventDefault());

document.addEventListener("mousedown", (event) => {
  if (document.pointerLockElement !== canvas || inventoryOpen) return;
  const hit = getTargetBlock();
  if (!hit) return;
  if (event.button === 0) {
    mouseDown = true;
    startMining(hit);
  }
  if (event.button === 2) placeBlock(hit);
});

document.addEventListener("mouseup", (event) => {
  if (event.button === 0) {
    mouseDown = false;
    stopMining();
  }
});

closeInventoryButton.addEventListener("click", closeInventory);
craftResultButton.addEventListener("click", takeCraftResult);

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

renderer.setAnimationLoop(() => {
  const delta = Math.min(clock.getDelta(), 0.045);
  if (!inventoryOpen) updatePlayer(delta);
  updateMining(delta);
  updateCamera();
  updateHighlight();
  updateStatus();
  renderer.render(scene, camera);
});

function buildHotbar() {
  hotbarSlots.forEach((type, index) => {
    const button = document.createElement("button");
    button.className = "hotbar-slot";
    button.type = "button";
    button.dataset.key = String(index + 1);
    button.ariaLabel = itemTypes[type].name;
    button.addEventListener("click", () => {
      selectedSlot = index;
      syncHotbar();
      canvas.requestPointerLock();
    });

    button.append(makeItemIcon(type));
    hotbar.append(button);
  });
  syncHotbar();
}

function syncHotbar() {
  [...hotbar.children].forEach((button, index) => {
    const item = hotbarSlots[index];
    button.classList.toggle("is-active", index === selectedSlot);
    button.classList.toggle("is-empty", getItemCount(item) <= 0);
    button.title = `${itemTypes[item].name}: ${getItemCount(item)}`;
  });
}

function makeItemIcon(item) {
  const icon = document.createElement("span");
  const type = itemTypes[item];
  icon.className = "item-icon";
  icon.style.background = `linear-gradient(135deg, ${type.color}, ${type.dark})`;
  icon.textContent = type.glyph ?? "";
  return icon;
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

function startMining(hit) {
  const key = keyOf(...hit.coord);
  if (mining?.key === key) return;
  const type = blocks.get(key);
  if (!type) return;
  mining = {
    key,
    coord: hit.coord,
    type,
    elapsed: 0,
    needed: getBreakTime(type),
  };
  updateMineMeter();
}

function stopMining() {
  mining = null;
  mineMeter.classList.remove("is-visible");
  mineFill.style.width = "0%";
}

function updateMining(delta) {
  if (!mouseDown || inventoryOpen || !mining) return;
  const hit = getTargetBlock();
  if (!hit || keyOf(...hit.coord) !== mining.key) {
    if (hit) startMining(hit);
    else stopMining();
    return;
  }

  mining.elapsed += delta;
  updateMineMeter();

  if (mining.elapsed >= mining.needed) {
    breakBlock(mining.coord, mining.type);
    const nextHit = getTargetBlock();
    if (nextHit && mouseDown) startMining(nextHit);
    else stopMining();
  }
}

function updateMineMeter() {
  if (!mining) return;
  const progress = THREE.MathUtils.clamp(mining.elapsed / mining.needed, 0, 1);
  mineMeter.classList.add("is-visible");
  mineFill.style.width = `${Math.round(progress * 100)}%`;
}

function getBreakTime(type) {
  const block = blockTypes[type];
  const held = getHeldItem();
  const tool = held ? itemTypes[held]?.tool : null;
  const properTool = tool && block.preferredTool === tool;
  const baseTime = block.hardness * (canHarvest(type, held) ? 1.5 : 5);
  const speed = properTool ? itemTypes[held].speed : 1;
  const seconds = Math.ceil((baseTime / speed) * 20) / 20;
  return Math.max(0.08, seconds);
}

function canHarvest(type, held) {
  if (type !== "stone") return true;
  return itemTypes[held]?.tool === "pickaxe";
}

function breakBlock(coord, type) {
  const [x, y, z] = coord;
  if (y <= 0) return;
  removeBlock(x, y, z);
  const drop = blockTypes[type]?.drop;
  if (drop && canHarvest(type, getHeldItem())) addItem(drop, 1);
  rebuildMeshes();
  renderInventory();
}

function placeBlock(hit) {
  const [x, y, z] = hit.coord;
  const nx = x + hit.normal.x;
  const ny = y + hit.normal.y;
  const nz = z + hit.normal.z;
  const key = keyOf(nx, ny, nz);
  const held = getHeldItem();
  if (!blockTypes[held] || getItemCount(held) <= 0) return;
  if (blocks.has(key)) return;

  setBlock(nx, ny, nz, held);
  if (playerCollides()) {
    removeBlock(nx, ny, nz);
  } else {
    removeItem(held, 1);
  }
  rebuildMeshes();
  renderInventory();
}

function updateStatus() {
  const held = getHeldItem();
  const heldText = held ? `${itemTypes[held].name}: ${getItemCount(held)}` : "Empty";
  statusLabel.textContent = `x: ${player.position.x.toFixed(1)} y: ${player.position.y.toFixed(1)} z: ${player.position.z.toFixed(1)} | ${heldText}`;
}

function getHeldItem() {
  return hotbarSlots[selectedSlot] ?? null;
}

function getItemCount(item) {
  return inventory.get(item) ?? 0;
}

function addItem(item, count) {
  inventory.set(item, getItemCount(item) + count);
}

function removeItem(item, count) {
  const next = Math.max(0, getItemCount(item) - count);
  if (next === 0) inventory.delete(item);
  else inventory.set(item, next);
}

function toggleInventory() {
  if (inventoryOpen) closeInventory();
  else openInventory();
}

function openInventory() {
  inventoryOpen = true;
  keys.clear();
  stopMining();
  if (document.pointerLockElement) document.exitPointerLock();
  inventoryPanel.classList.add("is-open");
  inventoryPanel.setAttribute("aria-hidden", "false");
  renderInventory();
}

function closeInventory() {
  inventoryOpen = false;
  inventoryPanel.classList.remove("is-open");
  inventoryPanel.setAttribute("aria-hidden", "true");
}

function buildCraftGrid() {
  for (let index = 0; index < 4; index += 1) {
    const button = document.createElement("button");
    button.className = "slot";
    button.type = "button";
    button.ariaLabel = `Craft slot ${index + 1}`;
    button.addEventListener("click", () => clearCraftSlot(index));
    craftGridElement.append(button);
  }
}

function renderInventory() {
  renderHotbarCounts();
  renderCraftGrid();
  renderCraftResult();
  renderInventoryGrid();
  renderRecipes();
  syncHotbar();
}

function renderHotbarCounts() {
  [...hotbar.children].forEach((button, index) => {
    button.querySelector(".slot-count")?.remove();
    const count = getItemCount(hotbarSlots[index]);
    if (count > 0) button.append(makeCount(count));
  });
}

function renderCraftGrid() {
  [...craftGridElement.children].forEach((slot, index) => {
    renderSlot(slot, craftGrid[index], craftGrid[index] ? 1 : 0);
  });
}

function renderCraftResult() {
  const recipe = getMatchingRecipe();
  craftResultButton.disabled = !recipe;
  renderSlot(craftResultButton, recipe?.output.item ?? null, recipe?.output.count ?? 0);
}

function renderInventoryGrid() {
  inventoryGrid.replaceChildren();
  Object.keys(itemTypes).forEach((item) => {
    const count = getItemCount(item);
    if (count <= 0) return;
    const slot = document.createElement("button");
    slot.className = "slot";
    slot.type = "button";
    slot.ariaLabel = itemTypes[item].name;
    slot.addEventListener("click", () => addToCraftGrid(item));
    renderSlot(slot, item, count);
    inventoryGrid.append(slot);
  });
}

function renderRecipes() {
  recipeList.replaceChildren();
  recipes.forEach((recipe) => {
    const button = document.createElement("button");
    button.className = "recipe-button";
    button.type = "button";
    button.disabled = !canAffordRecipe(recipe);
    button.addEventListener("click", () => loadRecipe(recipe));

    const name = document.createElement("span");
    name.className = "recipe-name";
    name.textContent = itemTypes[recipe.output.item].name;

    const cost = document.createElement("span");
    cost.className = "recipe-cost";
    cost.textContent = describeRecipeCost(recipe);

    button.append(name, cost);
    recipeList.append(button);
  });
}

function renderSlot(slot, item, count) {
  slot.replaceChildren();
  if (!item || count <= 0) return;
  slot.append(makeItemIcon(item), makeCount(count));
}

function makeCount(count) {
  const label = document.createElement("span");
  label.className = "slot-count";
  label.textContent = String(count);
  return label;
}

function addToCraftGrid(item) {
  const emptyIndex = craftGrid.findIndex((entry) => entry === null);
  if (emptyIndex === -1 || getItemCount(item) <= 0) return;
  removeItem(item, 1);
  craftGrid[emptyIndex] = item;
  renderInventory();
}

function clearCraftSlot(index) {
  const item = craftGrid[index];
  if (!item) return;
  addItem(item, 1);
  craftGrid[index] = null;
  renderInventory();
}

function takeCraftResult() {
  const recipe = getMatchingRecipe();
  if (!recipe) return;
  craftGrid.fill(null);
  addItem(recipe.output.item, recipe.output.count);
  renderInventory();
}

function getMatchingRecipe() {
  return recipes.find((recipe) => recipeMatches(recipe, craftGrid));
}

function recipeMatches(recipe, grid) {
  const inputs = recipe.inputs;
  if (recipe?.shapeless) {
    return compactItems(inputs).sort().join("|") === compactItems(grid).sort().join("|");
  }
  return [inputs, mirrorRecipe(inputs)].some((pattern) =>
    pattern.every((item, index) => (item ?? null) === (grid[index] ?? null))
  );
}

function compactItems(items) {
  return items.filter(Boolean);
}

function mirrorRecipe(inputs) {
  return [inputs[1] ?? null, inputs[0] ?? null, inputs[3] ?? null, inputs[2] ?? null];
}

function canAffordRecipe(recipe) {
  const needed = countItems(recipe.inputs.filter(Boolean));
  return Object.entries(needed).every(([item, count]) => getItemCount(item) >= count);
}

function loadRecipe(recipe) {
  if (!canAffordRecipe(recipe)) return;
  craftGrid.forEach((item, index) => {
    if (item) addItem(item, 1);
    craftGrid[index] = null;
  });
  recipe.inputs.forEach((item, index) => {
    if (!item) return;
    removeItem(item, 1);
    craftGrid[index] = item;
  });
  renderInventory();
}

function countItems(items) {
  return items.reduce((counts, item) => {
    counts[item] = (counts[item] ?? 0) + 1;
    return counts;
  }, {});
}

function describeRecipeCost(recipe) {
  return Object.entries(countItems(recipe.inputs.filter(Boolean)))
    .map(([item, count]) => `${itemTypes[item].name} x${count}`)
    .join(", ");
}
