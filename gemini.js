import * as THREE from 'three';

// --- Global State ---
const PARTICLE_COUNT = 8000;
let scene, camera, renderer, particles, geometry;
let currentShape = 'sphere';
const shapes = {};
const videoElement = document.getElementById('webcam');
const gestureText = document.getElementById('gesture-name');

/**
 * 1. MATHEMATICAL SHAPE GENERATORS
 * These functions pre-calculate the X, Y, Z coordinates for each template.
 */
const initShapes = () => {
    const sphere = new Float32Array(PARTICLE_COUNT * 3);
    const heart = new Float32Array(PARTICLE_COUNT * 3);
    const saturn = new Float32Array(PARTICLE_COUNT * 3);
    const flower = new Float32Array(PARTICLE_COUNT * 3);

    for(let i = 0; i < PARTICLE_COUNT; i++) {
        const i3 = i * 3;

        // --- SPHERE (Fibonacci Lattice for even distribution) ---
        const phi = Math.acos(-1 + (2 * i) / PARTICLE_COUNT);
        const theta = Math.sqrt(PARTICLE_COUNT * Math.PI) * phi;
        sphere[i3]   = 10 * Math.cos(theta) * Math.sin(phi);
        sphere[i3+1] = 10 * Math.sin(theta) * Math.sin(phi);
        sphere[i3+2] = 10 * Math.cos(phi);

        // --- HEART (Parametric Heart Equation) ---
        const t = Math.random() * Math.PI * 2;
        heart[i3]   = 0.7 * (16 * Math.pow(Math.sin(t), 3));
        heart[i3+1] = 0.7 * (13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t));
        heart[i3+2] = (Math.random() - 0.5) * 5;

        // --- SATURN (Sphere + Thin Disk) ---
        if (i < PARTICLE_COUNT * 0.5) {
            const r = 7 * Math.pow(Math.random(), 0.5);
            const p1 = Math.random() * Math.PI * 2;
            const p2 = Math.random() * Math.PI;
            saturn[i3] = r * Math.sin(p2) * Math.cos(p1);
            saturn[i3+1] = r * Math.sin(p2) * Math.sin(p1);
            saturn[i3+2] = r * Math.cos(p2);
        } else {
            const r = 12 + Math.random() * 6;
            const a = Math.random() * Math.PI * 2;
            saturn[i3] = r * Math.cos(a);
            saturn[i3+1] = (Math.random() - 0.5) * 1.5; // Thin ring
            saturn[i3+2] = r * Math.sin(a);
        }

        // --- FLOWER (Mathematical Rose Curve) ---
        const fTheta = Math.random() * Math.PI * 2;
        const k = 5; // Number of petals
        const r = 12 * Math.cos(k * fTheta);
        flower[i3]   = r * Math.cos(fTheta);
        flower[i3+1] = r * Math.sin(fTheta);
        flower[i3+2] = (Math.random() - 0.5) * 3;
    }
    
    shapes.sphere = sphere;
    shapes.heart = heart;
    shapes.saturn = saturn;
    shapes.flower = flower;
};

/**
 * 2. GESTURE TRACKING LOGIC
 * Connects MediaPipe landmarks to Three.js properties.
 */
const onResults = (results) => {
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        const hand = results.multiHandLandmarks[0];
        
        // --- PINCH TO SCALE ---
        // Distance between Thumb Tip (4) and Index Tip (8)
        const dist = Math.hypot(hand[4].x - hand[8].x, hand[4].y - hand[8].y);
        const targetScale = THREE.MathUtils.mapLinear(dist, 0.03, 0.3, 0.4, 3.0);
        particles.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.1);

        // --- OPEN PALM TO MORPH ---
        // Detect if Middle finger (12) is stretched above Palm Center (9)
        const isPalmOpen = hand[12].y < hand[9].y - 0.1;
        if (isPalmOpen && Math.random() > 0.98) { 
            const keys = Object.keys(shapes);
            currentShape = keys[(keys.indexOf(currentShape) + 1) % keys.length];
            gestureText.innerText = `SHAPE: ${currentShape.toUpperCase()}`;
            particles.material.color.setHSL(Math.random(), 0.8, 0.5);
        }

        // --- POSITION TRACKING ---
        // Map 0-1 camera coords to -30 to 30 scene coords
        const targetX = (hand[9].x - 0.5) * -60;
        const targetY = (hand[9].y - 0.5) * -40;
        particles.position.x += (targetX - particles.position.x) * 0.1;
        particles.position.y += (targetY - particles.position.y) * 0.1;
    }
};

/**
 * 3. ANIMATION LOOP
 * Performs the per-frame math to move particles.
 */
const animate = () => {
    requestAnimationFrame(animate);

    const posAttr = geometry.attributes.position;
    const targetData = shapes[currentShape];

    // LERP Logic: Move current particle position 10% closer to the target shape every frame
    for (let i = 0; i < posAttr.array.length; i++) {
        posAttr.array[i] += (targetData[i] - posAttr.array[i]) * 0.1;
    }
    posAttr.needsUpdate = true;

    // Constant rotation for a 3D feel
    particles.rotation.y += 0.003;
    renderer.render(scene, camera);
};

// --- Initialization Calls ---
const initThree = () => {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.z = 40;
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.appendChild(renderer.domElement);

    initShapes();
    geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(shapes.sphere), 3));
    
    particles = new THREE.Points(geometry, new THREE.PointsMaterial({
        color: 0x00d2ff, size: 0.18, transparent: true, blending: THREE.AdditiveBlending
    }));
    scene.add(particles);
};

const initMediaPipe = () => {
    const hands = new window.Hands({ locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}` });
    hands.setOptions({ maxNumHands: 1, minDetectionConfidence: 0.6 });
    hands.onResults(onResults);
    new window.Camera(videoElement, { onFrame: async () => await hands.send({image: videoElement}) }).start();
};

initThree();
initMediaPipe();
animate();