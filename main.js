import * as THREE from "three";
import * as CANNON from "cannon-es";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

// DOM Elements
const uiLayer = document.getElementById("ui-layer");
const startBtn = document.getElementById("start-btn");
const hud = document.getElementById("hud");
const scoreEl = document.getElementById("score");
const heartsEl = document.getElementById("hearts");
const diamondCountEl = document.getElementById("diamond-count");
const gameTitle = document.getElementById("game-title");
const gameSubtitle = document.getElementById("game-subtitle");
const finalScoreEl = document.getElementById("final-score");
const finalScoreVal = document.getElementById("final-score-val");

const btnForest = document.getElementById("btn-forest");
const btnCave = document.getElementById("btn-cave");
const reviveBtn = document.getElementById("revive-btn");

// Global Game Variables
let scene, camera, renderer, clock;
let ambientLight, dirLight;
let floorPlane, pathPlane;
let chunk1, chunk2;

// Smooth Transition Targets
let targetAmbientLight = 0.6;
let targetDirLight = 0.8;
let targetSkyColor = new THREE.Color(0x87ceeb);
let targetFogColor = new THREE.Color(0x87ceeb);

// Player Variables
let playerGroup, fireGroup;
let torso, head, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot;
const laneWidth = 3.5;
const lanes = [-laneWidth, 0, laneWidth];
let currentLane = 1;
let targetX = lanes[currentLane];
let isJumping = false;
let isSliding = false;
let jumpVelocity = 0;
const gravity = -0.018;
const jumpForce = 0.4;
const basePlayerY = 0;

// Game State
let isGameRunning = false;
let score = 0;
let speed = 21;
let baseSpeed = 21;
let obstacleSpawnTimer = 0;

// Zone Management
let gameZone = "forest"; // 'forest' or 'cave'

// Health System
let health = 5;
const maxHealth = 5;
let invincibleTimer = 0;

// Collectibles
let diamondCount = 0;
let diamondSpawnTimer = 0;
const diamondPool = [];
const DIAMOND_POOL_SIZE = 10;

// Physics
let world;
let playerBody;

// Object Pooling for Obstacles
const obstaclePool = [];
const POOL_SIZE_PER_TYPE = 15;
const playerBox = new THREE.Box3();
const obstacleBox = new THREE.Box3();

function updateHearts() {
  let heartsHTML = "";
  for (let i = 0; i < maxHealth; i++) {
    if (i < health) heartsHTML += "❤️";
    else heartsHTML += "🖤";
  }
  heartsEl.innerText = heartsHTML;
}

function init() {
  clock = new THREE.Clock();

  // 1. Scene setup (Minecraft Sky)
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb); // Sky Blue
  scene.fog = new THREE.Fog(0x87ceeb, 30, 150);

  camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    1000,
  );
  camera.position.set(0, 6, 12);
  camera.lookAt(0, 2, -10);

  renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.getElementById("game-container").appendChild(renderer.domElement);

  // 2. Lighting (Daytime)
  ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
  scene.add(ambientLight);

  dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
  dirLight.position.set(20, 50, 20);
  dirLight.castShadow = true;
  dirLight.shadow.camera.near = 0.1;
  dirLight.shadow.camera.far = 200;
  dirLight.shadow.camera.left = -40;
  dirLight.shadow.camera.right = 40;
  dirLight.shadow.camera.top = 60;
  dirLight.shadow.camera.bottom = -60;
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  scene.add(dirLight);

  // 3. Environment & Track
  createTrack();

  // 4. Player Character
  loadModel();

  // 5. Initialize Object Pools
  initObstaclePool();
  initDiamondPool();

  // Physics Engine
  initPhysics();

  // 6. Event Listeners
  handleInput();
  window.addEventListener("resize", onWindowResize);
  startBtn.addEventListener("click", startGame);
  reviveBtn.addEventListener("click", reviveGame);

  btnForest.addEventListener("click", () => {
    selectedBiome = "forest";
    updateBiomeUI();
  });
  btnCave.addEventListener("click", () => {
    selectedBiome = "cave";
    updateBiomeUI();
  });

  updateBiomeUI();
  updateHearts();
  animate();
}

let selectedBiome = "forest";
let dirtMat;

function updateBiomeUI() {
  btnForest.style.borderStyle = selectedBiome === "forest" ? "inset" : "outset";
  btnCave.style.borderStyle = selectedBiome === "cave" ? "inset" : "outset";
  if (chunk1 && chunk2) {
    gameZone = selectedBiome;
    generateBiome(chunk1, gameZone);
    generateBiome(chunk2, gameZone);
  }
}

function createTrack() {
  // Grass Floor
  const floorGeo = new THREE.PlaneGeometry(300, 400);
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x55aa55,
    roughness: 1.0,
    metalness: 0.0,
  });
  floorPlane = new THREE.Mesh(floorGeo, grassMat);
  floorPlane.rotation.x = -Math.PI / 2;
  floorPlane.position.y = -0.1;
  floorPlane.receiveShadow = true;
  scene.add(floorPlane);

  // Dirt Path
  const pathGeo = new THREE.PlaneGeometry(laneWidth * 3.5, 400);
  dirtMat = new THREE.MeshStandardMaterial({
    color: 0x8b7355,
    roughness: 1.0,
    metalness: 0.0,
  });

  pathPlane = new THREE.Mesh(pathGeo, dirtMat);
  pathPlane.rotation.x = -Math.PI / 2;
  pathPlane.position.y = -0.05;
  pathPlane.receiveShadow = true;
  scene.add(pathPlane);

  // Environment Chunks
  chunk1 = new THREE.Group();
  scene.add(chunk1);
  chunk1.position.z = 0;

  chunk2 = new THREE.Group();
  scene.add(chunk2);
  chunk2.position.z = -800;

  // Initialize both chunks
  gameZone = selectedBiome;
  generateBiome(chunk1, gameZone);
  generateBiome(chunk2, gameZone);
}

function generateBiome(chunk, biome) {
  chunk.clear();

  if (biome === "forest") {
    pathPlane.material = dirtMat;
    targetAmbientLight = 0.6;
    targetDirLight = 0.8;
    targetSkyColor.setHex(0x87ceeb); // Bright sky
    targetFogColor.setHex(0x87ceeb); // Bright fog

    // Create blocky trees
    const trunkGeo = new THREE.BoxGeometry(1, 3, 1);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x654321,
      roughness: 1.0,
    });
    const leafGeo = new THREE.BoxGeometry(3, 3, 3);
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x228b22,
      roughness: 1.0,
    });

    for (let i = 0; i < 150; i++) {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.5;
      trunk.castShadow = true;
      const leaves = new THREE.Mesh(leafGeo, leafMat);
      leaves.position.y = 4.5;
      leaves.castShadow = true;
      tree.add(trunk);
      tree.add(leaves);
      const side = Math.random() > 0.5 ? 1 : -1;
      tree.position.x = side * (10 + Math.random() * 40);
      tree.position.z = -Math.random() * 800;
      chunk.add(tree);
    }

    // Animals (sathu)
    const pigGeo = new THREE.BoxGeometry(0.8, 0.8, 1.2);
    const pigMat = new THREE.MeshStandardMaterial({
      color: 0xffb6c1,
      roughness: 1.0,
    });
    const sheepGeo = new THREE.BoxGeometry(1.0, 1.0, 1.5);
    const sheepMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1.0,
    });

    for (let i = 0; i < 40; i++) {
      const animal = new THREE.Mesh(
        Math.random() > 0.5 ? pigGeo : sheepGeo,
        Math.random() > 0.5 ? pigMat : sheepMat,
      );
      const side = Math.random() > 0.5 ? 1 : -1;
      animal.position.x = side * (8 + Math.random() * 20);
      animal.position.z = -Math.random() * 450;
      animal.position.y = 0.5;
      animal.rotation.y = Math.random() * Math.PI * 2;
      animal.castShadow = true;
      chunk.add(animal);
    }

    // Villages (vilej)
    const woodGeo = new THREE.BoxGeometry(6, 4, 6);
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x8b5a2b,
      roughness: 1.0,
    });
    const roofGeo = new THREE.ConeGeometry(5, 3, 4);
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0x4a3018,
      roughness: 1.0,
    });

    for (let i = 0; i < 15; i++) {
      const house = new THREE.Group();
      const base = new THREE.Mesh(woodGeo, woodMat);
      base.position.y = 2;
      base.castShadow = true;
      base.receiveShadow = true;
      house.add(base);
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.y = 5.5;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      house.add(roof);
      const side = Math.random() > 0.5 ? 1 : -1;
      house.position.x = side * (18 + Math.random() * 30);
      house.position.z = -Math.random() * 800;
      house.rotation.y = (Math.random() - 0.5) * 0.5;
      chunk.add(house);
    }

    // High Quality Mountains
    const mountainGeo = new THREE.BoxGeometry(1, 1, 1);
    const mountainMat = new THREE.MeshStandardMaterial({
      color: 0x888888,
      roughness: 0.9,
      metalness: 0.1,
    });
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.8,
    });
    const grassMat = new THREE.MeshStandardMaterial({
      color: 0x55aa55,
      roughness: 1.0,
      metalness: 0.0,
    });

    for (let i = 0; i < 25; i++) {
      const kandu = new THREE.Group();
      const baseW = 40 + Math.random() * 40;
      const baseD = 40 + Math.random() * 40;
      const baseH = 20 + Math.random() * 20;
      const midW = baseW * 0.7;
      const midD = baseD * 0.7;
      const midH = 20 + Math.random() * 20;
      const topW = midW * 0.5;
      const topD = midD * 0.5;
      const topH = 10 + Math.random() * 20;

      const baseMesh = new THREE.Mesh(mountainGeo, mountainMat);
      baseMesh.scale.set(baseW, baseH, baseD);
      baseMesh.position.y = baseH / 2;
      kandu.add(baseMesh);

      const baseGrass = new THREE.Mesh(mountainGeo, grassMat);
      baseGrass.scale.set(baseW + 0.5, 2, baseD + 0.5);
      baseGrass.position.y = baseH;
      kandu.add(baseGrass);

      const midMesh = new THREE.Mesh(mountainGeo, mountainMat);
      midMesh.scale.set(midW, midH, midD);
      midMesh.position.y = baseH + midH / 2;
      kandu.add(midMesh);

      const midGrass = new THREE.Mesh(mountainGeo, grassMat);
      midGrass.scale.set(midW + 0.5, 2, midD + 0.5);
      midGrass.position.y = baseH + midH;
      kandu.add(midGrass);

      const topMesh = new THREE.Mesh(mountainGeo, mountainMat);
      topMesh.scale.set(topW, topH, topD);
      topMesh.position.y = baseH + midH + topH / 2;
      kandu.add(topMesh);

      const isSnowy = baseH + midH + topH > 65;
      const peakLayer = new THREE.Mesh(
        mountainGeo,
        isSnowy ? snowMat : grassMat,
      );
      peakLayer.scale.set(topW + 0.5, 2, topD + 0.5);
      peakLayer.position.y = baseH + midH + topH;
      kandu.add(peakLayer);

      kandu.position.x =
        (Math.random() > 0.5 ? 1 : -1) * (120 + Math.random() * 100);
      kandu.position.z = -Math.random() * 800 - 100;
      chunk.add(kandu);
    }

    // Clouds
    const cloudGeo = new THREE.BoxGeometry(6, 2, 4);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1.0,
      transparent: true,
      opacity: 0.9,
    });
    for (let i = 0; i < 20; i++) {
      const cloud = new THREE.Mesh(cloudGeo, cloudMat);
      cloud.position.x = (Math.random() - 0.5) * 200;
      cloud.position.y = 30 + Math.random() * 15;
      cloud.position.z = -Math.random() * 400 - 50;
      cloud.scale.set(1 + Math.random(), 1, 1 + Math.random());
      chunk.add(cloud);
    }
  } else {
    // True Cave Generation
    pathPlane.material = dirtMat;
    
    targetAmbientLight = 0.1;
    targetDirLight = 0.1;
    targetSkyColor.setHex(0x020205); // Pitch black cave
    targetFogColor.setHex(0x020205); // Dark fog

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x222222,
      roughness: 1.0,
    });

    // Solid Ceiling
    const ceilBoxGeo = new THREE.BoxGeometry(100, 5, 800);
    const solidCeiling = new THREE.Mesh(ceilBoxGeo, wallMat);
    solidCeiling.position.set(0, 40, -400);
    chunk.add(solidCeiling);

    // Solid Floor outside path
    const floorBoxGeo = new THREE.BoxGeometry(100, 5, 800);
    const leftFloor = new THREE.Mesh(floorBoxGeo, wallMat);
    leftFloor.position.set(-55, -2.5, -400);
    chunk.add(leftFloor);

    const rightFloor = new THREE.Mesh(floorBoxGeo, wallMat);
    rightFloor.position.set(55, -2.5, -400);
    chunk.add(rightFloor);

    // Wall Pillars
    const wallGeo = new THREE.BoxGeometry(10, 50, 10);
    for (let i = 0; i < 300; i++) {
      const wall = new THREE.Mesh(wallGeo, wallMat);
      const side = Math.random() > 0.5 ? 1 : -1;
      wall.position.x = side * (10 + Math.random() * 15);
      wall.position.z = -Math.random() * 800;
      wall.position.y = 20;
      wall.rotation.y = Math.random() * Math.PI;
      chunk.add(wall);
    }

    // Stalactites (hanging) & Stalagmites (ground)
    const coneGeo = new THREE.ConeGeometry(3, 15, 4);
    for (let i = 0; i < 120; i++) {
      // Stalactite
      const stalactite = new THREE.Mesh(coneGeo, wallMat);
      stalactite.position.x = (Math.random() - 0.5) * 40;
      stalactite.position.z = -Math.random() * 800;
      stalactite.position.y = 35;
      stalactite.rotation.x = Math.PI;
      chunk.add(stalactite);

      // Stalagmite
      const stalagmite = new THREE.Mesh(coneGeo, wallMat);
      const side = Math.random() > 0.5 ? 1 : -1;
      stalagmite.position.x = side * (10 + Math.random() * 20);
      stalagmite.position.z = -Math.random() * 800;
      stalagmite.position.y = 5;
      chunk.add(stalagmite);
    }

    // Glowing Crystals
    const crystalGeo = new THREE.BoxGeometry(1, 2, 1);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x00ffff,
      emissive: 0x00aaff,
      emissiveIntensity: 2,
    });
    for (let i = 0; i < 40; i++) {
      const crystal = new THREE.Mesh(crystalGeo, crystalMat);
      const side = Math.random() > 0.5 ? 1 : -1;
      crystal.position.x = side * (8 + Math.random() * 5);
      crystal.position.z = -Math.random() * 800;
      crystal.position.y = 2 + Math.random() * 3;
      crystal.rotation.x = Math.random() - 0.5;
      crystal.rotation.z = Math.random() - 0.5;

      const pLight = new THREE.PointLight(0x00ffff, 1, 30);
      crystal.add(pLight);
      chunk.add(crystal);
    }
  }
}

let mixer = null;
clock = new THREE.Clock();
let characterModel = null;

function loadModel() {
  playerGroup = new THREE.Group();
  scene.add(playerGroup);

  const loader = new GLTFLoader();
  loader.load(
    "/model.glb",
    (gltf) => {
      characterModel = gltf.scene;

      characterModel.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });

      if (gltf.animations && gltf.animations.length > 0) {
        mixer = new THREE.AnimationMixer(characterModel);
        const action = mixer.clipAction(gltf.animations[0]);
        action.play();
      }

      playerGroup.add(characterModel);
      fireGroup.position.set(0, 1, 0);
      playerGroup.add(fireGroup);
    },
    undefined,
    (error) => {
      console.log(
        "Custom model.glb not found, falling back to procedural character.",
      );
      createHumanoid();
    },
  );
}

function createHumanoid() {
  // playerGroup already created in loadModel

  // Minecraft Steve Colors
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xffcc99,
    roughness: 1,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: 0x00aaaa,
    roughness: 1,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x0000aa,
    roughness: 1,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x5c4033,
    roughness: 1,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x555555,
    roughness: 1,
  });

  // Torso
  const torsoGeo = new THREE.BoxGeometry(1, 1.5, 0.5);
  torso = new THREE.Mesh(torsoGeo, shirtMat);
  torso.position.y = 2.25;
  torso.castShadow = true;
  playerGroup.add(torso);

  // Head
  const headGeo = new THREE.BoxGeometry(1, 1, 1);
  head = new THREE.Mesh(headGeo, skinMat);
  const hairGeo = new THREE.BoxGeometry(1.02, 0.2, 1.02);
  const hair = new THREE.Mesh(hairGeo, hairMat);
  hair.position.y = 0.45;
  head.add(hair);
  head.position.y = 3.5;
  head.castShadow = true;
  playerGroup.add(head);

  // Arms
  const armGeo = new THREE.BoxGeometry(0.5, 1.5, 0.5);
  leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.75, 3.0, 0);
  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(0, -0.75, 0);
  leftArm.castShadow = true;
  const handGeo = new THREE.BoxGeometry(0.5, 0.4, 0.5);
  const leftHand = new THREE.Mesh(handGeo, skinMat);
  leftHand.position.set(0, -1.3, 0);
  leftArmPivot.add(leftHand);
  leftArmPivot.add(leftArm);
  playerGroup.add(leftArmPivot);

  rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.75, 3.0, 0);
  const rightArm = new THREE.Mesh(armGeo, shirtMat);
  rightArm.position.set(0, -0.75, 0);
  rightArm.castShadow = true;
  const rightHand = new THREE.Mesh(handGeo, skinMat);
  rightHand.position.set(0, -1.3, 0);
  rightArmPivot.add(rightHand);
  rightArmPivot.add(rightArm);
  playerGroup.add(rightArmPivot);

  // Legs
  const legGeo = new THREE.BoxGeometry(0.5, 1.5, 0.5);
  leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.25, 1.5, 0);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(0, -0.75, 0);
  leftLeg.castShadow = true;
  const shoeBox = new THREE.BoxGeometry(0.5, 0.2, 0.5);
  const leftShoe = new THREE.Mesh(shoeBox, shoeMat);
  leftShoe.position.set(0, -1.4, 0);
  leftLegPivot.add(leftShoe);
  leftLegPivot.add(leftLeg);
  playerGroup.add(leftLegPivot);

  rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.25, 1.5, 0);
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0, -0.75, 0);
  rightLeg.castShadow = true;
  const rightShoe = new THREE.Mesh(shoeBox, shoeMat);
  rightShoe.position.set(0, -1.4, 0);
  rightLegPivot.add(rightShoe);
  rightLegPivot.add(rightLeg);
  playerGroup.add(rightLegPivot);

  // Fire effect group (for taking damage from lava)
  fireGroup = new THREE.Group();
  const fireGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
  const fireMat = new THREE.MeshStandardMaterial({
    color: 0xff4400,
    emissive: 0xff2200,
    transparent: true,
    opacity: 0.9,
  });
  for (let i = 0; i < 15; i++) {
    const flame = new THREE.Mesh(fireGeo, fireMat);
    flame.position.set(
      (Math.random() - 0.5) * 1.5,
      Math.random() * 3,
      (Math.random() - 0.5) * 1.5,
    );
    fireGroup.add(flame);
  }
  fireGroup.visible = false;
  playerGroup.add(fireGroup);

  boatGroup = createBoat();
  playerGroup.add(boatGroup);

  playerGroup.position.set(0, basePlayerY, 0);
  scene.add(playerGroup);
}

function initObstaclePool() {
  for (let i = 0; i < POOL_SIZE_PER_TYPE; i++) {
    // Low Block
    const lowGroup = new THREE.Group();
    const lowGeo = new THREE.BoxGeometry(2.5, 1.5, 2.5);
    const lowMat = new THREE.MeshStandardMaterial({
      color: 0x8b5a2b,
      roughness: 1.0,
    });
    const lowMesh = new THREE.Mesh(lowGeo, lowMat);
    lowMesh.castShadow = true;
    lowMesh.receiveShadow = true;
    lowGroup.add(lowMesh);
    lowGroup.type = "low";
    lowGroup.active = false;
    lowGroup.visible = false;
    scene.add(lowGroup);
    obstaclePool.push(lowGroup);

    // High Barrier
    const highGroup = new THREE.Group();
    const postGeo = new THREE.BoxGeometry(0.5, 3, 0.5);
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x654321,
      roughness: 1.0,
    });
    const post1 = new THREE.Mesh(postGeo, postMat);
    post1.position.set(-1.25, 1.5, 0);
    post1.castShadow = true;
    const post2 = new THREE.Mesh(postGeo, postMat);
    post2.position.set(1.25, 1.5, 0);
    post2.castShadow = true;
    const beamGeo = new THREE.BoxGeometry(3, 1, 1);
    const beamMat = new THREE.MeshStandardMaterial({
      color: 0x8b5a2b,
      roughness: 1.0,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, 3, 0);
    beam.castShadow = true;
    highGroup.add(post1);
    highGroup.add(post2);
    highGroup.add(beam);
    highGroup.type = "high";
    highGroup.active = false;
    highGroup.visible = false;
    scene.add(highGroup);
    obstaclePool.push(highGroup);

    // Lava Pit
    const lavaGroup = new THREE.Group();
    const lavaGeo = new THREE.BoxGeometry(3, 0.4, 3);
    const lavaMat = new THREE.MeshStandardMaterial({
      color: 0xff4400,
      emissive: 0xff2200,
      emissiveIntensity: 0.8,
      roughness: 0.8,
    });
    const lavaMesh = new THREE.Mesh(lavaGeo, lavaMat);
    lavaMesh.position.y = 0.2;
    lavaGroup.add(lavaMesh);
    lavaGroup.type = "lava";
    lavaGroup.active = false;
    lavaGroup.visible = false;
    scene.add(lavaGroup);
    obstaclePool.push(lavaGroup);

    // Bottomless Pit (Instant Death)
    const pitGroup = new THREE.Group();
    const pitGeo = new THREE.BoxGeometry(3.5, 0.1, 3.5);
    const pitMat = new THREE.MeshBasicMaterial({ color: 0x111111 }); // Very dark to look like a hole
    const pitMesh = new THREE.Mesh(pitGeo, pitMat);
    pitMesh.position.y = 0.05; // Just above path plane
    pitGroup.add(pitMesh);
    pitGroup.type = "pit";
    pitGroup.active = false;
    pitGroup.visible = false;
    scene.add(pitGroup);
    obstaclePool.push(pitGroup);
  }
}

function initDiamondPool() {
  const geo = new THREE.OctahedronGeometry(0.9); // Make diamonds larger
  const mat = new THREE.MeshStandardMaterial({
    color: 0x00ffff,
    emissive: 0x008888,
    roughness: 0.2,
    metalness: 0.8,
  });
  for (let i = 0; i < DIAMOND_POOL_SIZE; i++) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.active = false;
    mesh.visible = false;
    scene.add(mesh);
    diamondPool.push(mesh);
  }
}

function initPhysics() {
  world = new CANNON.World();
  world.gravity.set(0, -50, 0); // High gravity for snappy jumps

  const playerShape = new CANNON.Box(new CANNON.Vec3(0.5, 1.25, 0.5));
  playerBody = new CANNON.Body({ mass: 5, shape: playerShape });
  playerBody.position.set(0, 1.25, 0);
  playerBody.fixedRotation = true;
  playerBody.updateMassProperties();
  world.addBody(playerBody);

  const groundShape = new CANNON.Plane();
  const groundBody = new CANNON.Body({ mass: 0, shape: groundShape });
  groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(groundBody);
}

function handleInput() {
  window.addEventListener("keydown", (e) => {
    // Prevent default scrolling for space, up, down
    if (e.key === " " || e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
    }

    if (!isGameRunning) return;

    if ((e.key === "ArrowLeft" || e.key === "a") && currentLane > 0) {
      currentLane--;
    } else if ((e.key === "ArrowRight" || e.key === "d") && currentLane < 2) {
      currentLane++;
    } else if (
      (e.key === " " ||
        e.code === "Space" ||
        e.key === "ArrowUp" ||
        e.key === "w") &&
      !isJumping &&
      !isSliding
    ) {
      isJumping = true;
      playerBody.velocity.y = 20; // Physics-based jump
    } else if (
      (e.key === "ArrowDown" || e.key === "s") &&
      !isJumping &&
      !isSliding
    ) {
      isSliding = true;
      setTimeout(() => {
        isSliding = false;
      }, 800);
    }

    targetX = lanes[currentLane];
  });

  // Mobile Touch Controls
  let touchStartX = 0;
  let touchStartY = 0;

  window.addEventListener(
    "touchstart",
    (e) => {
      touchStartX = e.changedTouches[0].screenX;
      touchStartY = e.changedTouches[0].screenY;
    },
    { passive: false },
  );

  window.addEventListener(
    "touchmove",
    (e) => {
      if (isGameRunning) {
        e.preventDefault();
      }
    },
    { passive: false },
  );

  window.addEventListener(
    "touchend",
    (e) => {
      if (!isGameRunning) return;

      let touchEndX = e.changedTouches[0].screenX;
      let touchEndY = e.changedTouches[0].screenY;

      const diffX = touchEndX - touchStartX;
      const diffY = touchEndY - touchStartY;
      const threshold = 30;

      if (Math.abs(diffX) > Math.abs(diffY)) {
        if (Math.abs(diffX) > threshold) {
          if (diffX > 0 && currentLane < 2) currentLane++;
          else if (diffX < 0 && currentLane > 0) currentLane--;
        }
      } else {
        if (Math.abs(diffY) > threshold) {
          if (diffY < 0 && !isJumping && !isSliding) {
            isJumping = true;
            playerBody.velocity.y = 20; // Physics-based jump
          } else if (diffY > 0 && !isJumping && !isSliding) {
            isSliding = true;
            setTimeout(() => {
              isSliding = false;
            }, 800);
          }
        }
      }
      targetX = lanes[currentLane];
    },
    { passive: false },
  );
}

function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function spawnObstacle() {
  const rand = Math.random();
  let type = "low";
  if (rand > 0.25 && rand <= 0.5) type = "high";
  else if (rand > 0.5 && rand <= 0.75) type = "lava";
  else if (rand > 0.75) type = "pit";

  const obs = obstaclePool.find((o) => !o.active && o.type === type);

  if (obs) {
    const laneIndex = Math.floor(Math.random() * 3);
    const obsX = lanes[laneIndex];

    obs.active = true;
    obs.visible = true;

    if (type === "low") obs.position.set(obsX, 0.75, -150);
    else if (type === "lava" || type === "pit") obs.position.set(obsX, 0, -150);
    else obs.position.set(obsX, 0, -150);
    
    // Force matrix update so collision box doesn't stay at (0,0,0) for one frame
    obs.updateMatrixWorld(true);
  }
}

function spawnDiamond() {
  const diam = diamondPool.find((d) => !d.active);
  if (diam) {
    const laneIndex = Math.floor(Math.random() * 3);
    diam.position.set(lanes[laneIndex], 1, -150);
    diam.active = true;
    diam.visible = true;
    
    // Force matrix update
    diam.updateMatrixWorld(true);
  }
}

function takeDamage() {
  if (invincibleTimer > 0) return;

  health--;
  updateHearts();

  if (health <= 0) {
    gameOver();
  } else {
    invincibleTimer = 80; // Invincibility frames (approx 1.3 seconds at 60fps)
    fireGroup.visible = true;
  }
}

function checkCollisions() {
  playerBox.setFromObject(playerGroup);
  // Forgiving bounding box, but keep min.y intact to detect ground traps!
  playerBox.min.x += 0.4;
  playerBox.max.x -= 0.4;
  playerBox.min.z += 0.4;
  playerBox.max.z -= 0.4;

  for (let i = 0; i < obstaclePool.length; i++) {
    const obs = obstaclePool[i];
    if (!obs.active) continue;

    if (obs.type === "high") {
      obstacleBox.setFromObject(obs.children[2]); // Only check collision against the top beam
    } else {
      obstacleBox.setFromObject(obs);
    }

    // Shrink obstacle horizontally
    obstacleBox.min.x += 0.2;
    obstacleBox.max.x -= 0.2;
    obstacleBox.min.z += 0.2;
    obstacleBox.max.z -= 0.2;

    if (playerBox.intersectsBox(obstacleBox)) {
      if (obs.type === "pit") {
        // Instant Game Over for pits
        gameOver();
      } else {
        // Take 1 heart damage for lava/other blocks
        takeDamage();
      }
      return;
    }
  }

  // Check diamonds
  for (let i = 0; i < diamondPool.length; i++) {
    const diam = diamondPool[i];
    if (!diam.active) continue;

    obstacleBox.setFromObject(diam);

    if (playerBox.intersectsBox(obstacleBox)) {
      diam.active = false;
      diam.visible = false;
      diamondCount++;
      diamondCountEl.innerText = diamondCount;
    }
  }
}

// Update Loop
function update() {
  // Smooth Environment Interpolation (runs even on menu)
  ambientLight.intensity = THREE.MathUtils.lerp(ambientLight.intensity, targetAmbientLight, 0.02);
  dirLight.intensity = THREE.MathUtils.lerp(dirLight.intensity, targetDirLight, 0.02);
  scene.background.lerp(targetSkyColor, 0.02);
  scene.fog.color.lerp(targetFogColor, 0.02);

  if (!isGameRunning) return;

  const time = Date.now() * 0.001;
  const delta = Math.min(clock.getDelta(), 0.1);
  if (mixer) mixer.update(delta);

  // Step physics world
  world.step(1 / 60, delta);

  // Sync player visual with physics body
  playerGroup.position.copy(playerBody.position);
  playerGroup.quaternion.copy(playerBody.quaternion);

  if (!isSliding && playerBody.position.y > 1.25) {
    // Keep visuals grounded
    playerGroup.position.y -= 1.25;
  } else if (!isSliding) {
    playerGroup.position.y = 0;
  }

  if (
    isJumping &&
    playerBody.position.y <= 1.26 &&
    playerBody.velocity.y <= 0
  ) {
    isJumping = false;
  }

  // Invincibility & Fire Animation
  if (invincibleTimer > 0) {
    invincibleTimer--;

    // Animate fire
    fireGroup.children.forEach((flame) => {
      flame.position.y += 0.2;
      flame.scale.setScalar(flame.scale.x * 0.95); // shrink
      if (flame.position.y > 4 || flame.scale.x < 0.1) {
        flame.position.y = Math.random();
        flame.scale.setScalar(1);
      }
    });

    // Blink player character
    playerGroup.visible = invincibleTimer % 10 > 4;

    if (invincibleTimer <= 0) {
      fireGroup.visible = false;
      playerGroup.visible = true;
    }
  }

  // Lane shifting
  playerBody.position.x += (targetX - playerBody.position.x) * 0.15;

  // Procedural Animation Logic (only if using fallback humanoid)
  if (leftArmPivot) {
    const runCycle = time * speed * 0.5;

    if (isJumping) {
      leftArmPivot.rotation.x = Math.PI / 4;
      rightArmPivot.rotation.x = Math.PI / 4;
      leftLegPivot.rotation.x = -Math.PI / 6;
      rightLegPivot.rotation.x = Math.PI / 6;
    } else if (isSliding) {
      playerGroup.position.y = basePlayerY - 1.5;
      torso.rotation.x = Math.PI / 4;
      head.position.z = 1.0;
      head.position.y = 2.5;

      leftArmPivot.rotation.x = Math.PI / 2;
      rightArmPivot.rotation.x = Math.PI / 2;
      leftLegPivot.rotation.x = 0;
      rightLegPivot.rotation.x = 0;
    } else {
      playerGroup.position.y = basePlayerY;
      torso.rotation.x = 0;
      head.position.z = 0;
      head.position.y = 3.5;

      leftArmPivot.rotation.x = Math.sin(runCycle) * 1.0;
      rightArmPivot.rotation.x = Math.sin(runCycle + Math.PI) * 1.0;
      leftLegPivot.rotation.x = Math.sin(runCycle + Math.PI) * 1.0;
      rightLegPivot.rotation.x = Math.sin(runCycle) * 1.0;
    }
  }

  // Move Environment Chunks
  chunk1.position.z += speed * delta;
  chunk2.position.z += speed * delta;

  // Move Obstacles
  for (let i = 0; i < obstaclePool.length; i++) {
    const obs = obstaclePool[i];
    if (obs.active) {
      obs.position.z += speed * delta;
      if (obs.position.z > camera.position.z + 10) {
        obs.active = false;
        obs.visible = false;
      }
    }
  }

  // Move Diamonds
  for (let i = 0; i < diamondPool.length; i++) {
    const diam = diamondPool[i];
    if (diam.active) {
      diam.position.z += speed * delta;
      diam.rotation.y += 0.05;
      diam.position.y = 1 + Math.sin(time * 5 + i) * 0.2; // Hover effect

      if (diam.position.z > camera.position.z + 10) {
        diam.active = false;
        diam.visible = false;
      }
    }
  }

  // Spawn Obstacles (Increase obstacle amount)
  obstacleSpawnTimer -= (speed * delta);
  if (obstacleSpawnTimer <= 0) {
    spawnObstacle();
    obstacleSpawnTimer = 20 + Math.random() * 15; // Spawn closer together
  }

  // Spawn Diamonds (Reduce distance between diamonds)
  diamondSpawnTimer -= (speed * delta);
  if (diamondSpawnTimer <= 0) {
    spawnDiamond();
    diamondSpawnTimer = 8 + Math.random() * 8; // Spawn much more frequently
  }

  // Score & Speed (Don't let speed increase too much)
  score += speed * delta * 0.1;
  scoreEl.innerText = Math.floor(score);
  if (speed < 36) {
    // Max speed limit
    speed += 0.1 * delta; // Increase speed slowly based on time
  }

  // Alternating Biome Logic (Every 200 Score)
  const biomeCycle = Math.floor(score / 200); // 0, 1, 2, 3...
  const shouldBeStartingBiome = biomeCycle % 2 === 0;
  
  let targetBiome = '';
  if (shouldBeStartingBiome) {
    targetBiome = selectedBiome; // What the user chose in the menu
  } else {
    // Alternate biome
    targetBiome = selectedBiome === 'forest' ? 'cave' : 'forest';
  }

  if (chunk1.position.z >= 800) {
    chunk1.position.z = chunk2.position.z - 800;
    if (gameZone !== targetBiome) { gameZone = targetBiome; }
    generateBiome(chunk1, gameZone);
  }
  
  if (chunk2.position.z >= 800) {
    chunk2.position.z = chunk1.position.z - 800;
    if (gameZone !== targetBiome) { gameZone = targetBiome; }
    generateBiome(chunk2, gameZone);
  }

  checkCollisions();
}

function animate() {
  requestAnimationFrame(animate);
  update();
  renderer.render(scene, camera);
}

// Game State Management
function startGame() {
  isGameRunning = true;
  score = 0;
  speed = baseSpeed;
  scoreEl.innerText = "0";

  // Reset Health & Diamonds
  health = maxHealth;
  updateHearts();
  diamondCount = 0;
  diamondCountEl.innerText = "0";
  invincibleTimer = 0;
  fireGroup.visible = false;
  playerGroup.visible = true;

  // Reset Physics Body
  playerBody.position.set(0, 1.25, 0);
  playerBody.velocity.set(0, 0, 0);
  playerBody.angularVelocity.set(0, 0, 0);
  playerBody.quaternion.set(0, 0, 0, 1);
  playerBody.fixedRotation = true;

  // Reset Player Variables
  currentLane = 1;
  targetX = lanes[currentLane];
  playerGroup.position.x = targetX;
  playerGroup.position.y = basePlayerY;
  playerGroup.rotation.set(0, 0, 0);
  isJumping = false;
  isSliding = false;

  // Reset Pools
  obstaclePool.forEach((obs) => {
    obs.active = false;
    obs.visible = false;
  });
  diamondPool.forEach((d) => {
    d.active = false;
    d.visible = false;
  });
  obstacleSpawnTimer = 0;
  diamondSpawnTimer = 0;

  uiLayer.classList.add("hidden");
  reviveBtn.classList.add("hidden");
  hud.classList.remove("hidden");
}

function gameOver() {
  isGameRunning = false;
  uiLayer.classList.remove("hidden");
  hud.classList.add("hidden");
  finalScoreEl.innerText = Math.floor(score);
  gameTitle.innerText = "YOU DIED";
  gameTitle.style.color = "#ff5555";
  gameSubtitle.innerText = "Try again?";

  // Ragdoll effect on crash!
  playerBody.fixedRotation = false;
  playerBody.angularVelocity.set(
    (Math.random() - 0.5) * 10,
    (Math.random() - 0.5) * 10,
    (Math.random() - 0.5) * 10,
  );
  playerBody.velocity.set(0, 5, 10);

  startBtn.innerText = "RESPAWN";

  if (diamondCount >= 100) {
    reviveBtn.classList.remove("hidden");
  } else {
    reviveBtn.classList.add("hidden");
  }
}

function reviveGame() {
  diamondCount -= 100;
  diamondCountEl.innerText = diamondCount;
  
  health = maxHealth;
  updateHearts();
  
  isGameRunning = true;
  uiLayer.classList.add("hidden");
  reviveBtn.classList.add("hidden");
  hud.classList.remove("hidden");

  // Reset Physics Body
  playerBody.position.set(targetX, 1.25, 0);
  playerBody.velocity.set(0, 0, 0);
  playerBody.angularVelocity.set(0, 0, 0);
  playerBody.quaternion.set(0, 0, 0, 1);
  playerBody.fixedRotation = true;

  playerGroup.position.set(targetX, basePlayerY, 0);
  playerGroup.rotation.set(0, 0, 0);
  isJumping = false;
  isSliding = false;

  invincibleTimer = 120; // 2 seconds of invincibility
  fireGroup.visible = true;
  playerGroup.visible = true;
}

// Initialize application
init();
