
"use strict";

/* =========================================================
   MYCELIUM SEXTANT
   TWO-LEVEL CINEMATIC 2.5D ADVENTURE
========================================================= */

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const $ = id => document.getElementById(id);

const ui = {
    mission: $("missionName"),
    energy: $("energy"),
    relics: $("relics"),
    alignment: $("alignment"),
    objective: $("objective"),
    objectiveText: $("objectiveText"),
    progress: $("objectiveProgress"),
    count: $("objectiveCount"),
    overlay: $("overlay"),
    overlayTitle: $("overlayTitle"),
    overlayText: $("overlayText"),
    overlayEyebrow: $("overlayEyebrow"),
    start: $("startButton"),
    pause: $("pauseButton"),
    toast: $("toast"),
    audio: $("audioLabel")
};

const WORLD = { width: 1200, height: 720 };

let screen = {
    width: innerWidth,
    height: innerHeight,
    scale: 1,
    x: 0,
    y: 0
};

function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);

    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    canvas.style.width = innerWidth + "px";
    canvas.style.height = innerHeight + "px";

    screen.width = innerWidth;
    screen.height = innerHeight;
    screen.scale = Math.max(
        innerWidth / WORLD.width,
        innerHeight / WORLD.height
    );

    screen.x = (innerWidth - WORLD.width * screen.scale) / 2;
    screen.y = (innerHeight - WORLD.height * screen.scale) / 2;
}

addEventListener("resize", resize);
resize();

/* =========================================================
   GAME STATE
========================================================= */

let levelIndex = 0;
let game = null;

let running = false;
let paused = false;
let completed = false;
let completionPending = false;

let energy = 100;
let selectedMirror = 0;
let audioEnabled = true;

let particles = [];
let stars = [];
let spores = [];
let backgroundTime = 0;
let cameraShake = 0;
let toastTimer = 0;
let lastFrame = 0;
let audioContext = null;
let beamAnimation = null;

/* =========================================================
   TWO DIFFERENT LEVELS
========================================================= */

const missions = [
    {
        name: "THE FORGOTTEN GROVE",
        objective: "Awaken the ancient light towers",
        description:
            "A forgotten fungal civilization waits in darkness. Rotate the ancient mirror and restore all three light towers.",

        background: 0,
        accent: "#5effd0",
        source: { x: 115, y: 365 },

        mirrors: [
            {
                x: 500,
                y: 365,
                angle: -0.18,
                targetAngle: -0.18,
                active: true
            }
        ],

        targets: [
            { x: 930, y: 220, active: false },
            { x: 930, y: 365, active: false },
            { x: 930, y: 510, active: false }
        ],

        steps: [
            "Discover the ancient energy source",
            "Rotate the Grove mirror",
            "Activate all three light towers",
            "Unlock the forgotten gateway"
        ]
    },

    {
        name: "THE CRYSTAL ABYSS",
        objective: "Reconnect the shattered crystal network",
        description:
            "Deep below the Grove lies a frozen crystal chamber. Control two separate mirrors and restore the broken network.",

        background: 1,
        accent: "#c19aff",
        source: { x: 115, y: 365 },

        mirrors: [
            {
                x: 390,
                y: 270,
                angle: -0.25,
                targetAngle: -0.25,
                active: true
            },
            {
                x: 650,
                y: 460,
                angle: 0.26,
                targetAngle: 0.26,
                active: true
            }
        ],

        targets: [
            { x: 960, y: 170, active: false, mirror: 0 },
            { x: 960, y: 570, active: false, mirror: 1 }
        ],

        steps: [
            "Enter the Crystal Abyss",
            "Align the upper crystal mirror",
            "Align the lower crystal mirror",
            "Restore the ancient crystal core"
        ]
    }
];

/* =========================================================
   MISSION WALKTHROUGH
========================================================= */

let currentStep = 0;

function updateMissionSteps(step) {
    currentStep = Math.max(0, Math.min(3, step));

    $("stepMissionTitle").textContent = game.name;
    $("stepNumber").textContent =
        String(currentStep + 1).padStart(2, "0") + " / 04";

    game.steps.forEach((description, index) => {
        const element = $("step" + index);
        if (!element) return;

        element.classList.remove("active", "done");

        const circle = element.querySelector(".stepCircle");

        if (index < currentStep) {
            element.classList.add("done");
            if (circle) circle.textContent = "✓";
        } else {
            if (circle) circle.textContent = index + 1;
        }

        if (index === currentStep) {
            element.classList.add("active");
        }

        if (element.lastElementChild) {
            element.lastElementChild.textContent = description;
        }
    });

    $("stepFooter").textContent =
        currentStep === 3
            ? "FINAL OBJECTIVE"
            : "NEXT: " + game.steps[currentStep].toUpperCase();
}

/* =========================================================
   AUDIO
========================================================= */

function initializeAudio() {
    if (!audioContext) {
        const AudioClass =
            window.AudioContext || window.webkitAudioContext;

        if (AudioClass) audioContext = new AudioClass();
    }

    if (audioContext?.state === "suspended") {
        audioContext.resume();
    }
}

function playSound(frequency = 440, duration = 0.15, type = "sine") {
    if (!audioEnabled) return;

    initializeAudio();
    if (!audioContext) return;

    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(
        frequency,
        audioContext.currentTime
    );

    gain.gain.setValueAtTime(0.001, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(
        0.1,
        audioContext.currentTime + 0.025
    );
    gain.gain.exponentialRampToValueAtTime(
        0.001,
        audioContext.currentTime + duration
    );

    oscillator.connect(gain);
    gain.connect(audioContext.destination);

    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration);
}

function toggleAudio() {
    audioEnabled = !audioEnabled;
    ui.audio.textContent = audioEnabled ? "♪ AUDIO ON" : "♪ AUDIO OFF";

    if (audioEnabled) playSound(650, 0.2);
}

/* =========================================================
   PARTICLES
========================================================= */

function addParticle(x, y, options = {}) {
    particles.push({
        x,
        y,
        vx: options.vx ?? (Math.random() - 0.5) * 2,
        vy: options.vy ?? (Math.random() - 0.5) * 2,
        life: options.life ?? 1,
        maxLife: options.life ?? 1,
        size: options.size ?? Math.random() * 4 + 1,
        color: options.color ?? game.accent,
        glow: options.glow ?? 15
    });
}

function burst(x, y, color = "#63f5d2", amount = 40) {
    for (let i = 0; i < amount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 4 + 1;

        addParticle(x, y, {
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0.7 + Math.random(),
            size: Math.random() * 5 + 1,
            color
        });
    }
}

function updateParticles(dt) {
    particles.forEach(p => {
        p.x += p.vx * dt * 60;
        p.y += p.vy * dt * 60;
        p.vx *= 0.99;
        p.vy *= 0.99;
        p.life -= dt;
    });

    particles = particles.filter(p => p.life > 0);
}

function drawParticles() {
    particles.forEach(p => {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.shadowBlur = p.glow;
        ctx.shadowColor = p.color;
        ctx.fillStyle = p.color;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });
}

/* =========================================================
   ATMOSPHERE
========================================================= */

function createAtmosphere() {
    stars = [];
    spores = [];

    for (let i = 0; i < 120; i++) {
        stars.push({
            x: Math.random() * WORLD.width,
            y: Math.random() * WORLD.height,
            size: Math.random() * 2,
            phase: Math.random() * 10
        });
    }

    for (let i = 0; i < 65; i++) {
        spores.push({
            x: Math.random() * WORLD.width,
            y: Math.random() * WORLD.height,
            size: Math.random() * 3 + 1,
            speed: Math.random() * 18 + 5,
            phase: Math.random() * 10
        });
    }
}

createAtmosphere();

function drawBackground() {
    const palettes = [
        ["#041b1b", "#103b37", "#020a10"],
        ["#100b25", "#281947", "#080713"]
    ];

    const colors = palettes[levelIndex];

    const gradient = ctx.createLinearGradient(0, 0, 0, WORLD.height);
    gradient.addColorStop(0, colors[0]);
    gradient.addColorStop(0.55, colors[1]);
    gradient.addColorStop(1, colors[2]);

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    const lightColor = levelIndex === 0
        ? "rgba(65,255,205,0.09)"
        : "rgba(174,110,255,0.11)";

    for (let i = 0; i < 8; i++) {
        const x = 80 + i * 155;

        const glow = ctx.createRadialGradient(
            x, 120, 5, x, 120, 250
        );

        glow.addColorStop(0, lightColor);
        glow.addColorStop(1, "rgba(0,0,0,0)");

        ctx.fillStyle = glow;
        ctx.fillRect(x - 250, 0, 500, 450);
    }

    stars.forEach(star => {
        const alpha =
            0.2 + Math.sin(backgroundTime * 1.5 + star.phase) * 0.15;

        ctx.fillStyle = levelIndex === 0
            ? `rgba(160,255,225,${alpha})`
            : `rgba(210,175,255,${alpha})`;

        ctx.beginPath();
        ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
        ctx.fill();
    });

    drawCave();
    drawFloatingSpores();
    drawFog();
}

function drawCave() {
    ctx.fillStyle = "#03080e";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(WORLD.width, 0);

    for (let x = WORLD.width; x >= 0; x -= 30) {
        const y =
            65 +
            Math.sin(x * 0.012) * 25 +
            Math.sin(x * 0.027) * 15;

        ctx.lineTo(x, y);
    }

    ctx.closePath();
    ctx.fill();

    // Large cave pillars
    for (let i = 0; i < 9; i++) {
        const x = i * 155 + 15;
        const h = 110 + Math.sin(i * 2) * 35;

        const pillar = ctx.createLinearGradient(x, 0, x + 70, h);
        pillar.addColorStop(0, "#071019");
        pillar.addColorStop(1, levelIndex === 0 ? "#163a36" : "#302044");

        ctx.fillStyle = pillar;
        ctx.beginPath();
        ctx.moveTo(x - 15, 0);
        ctx.lineTo(x + 75, 0);
        ctx.lineTo(x + 55, h);
        ctx.lineTo(x + 20, h + 25);
        ctx.closePath();
        ctx.fill();
    }

    const floor = ctx.createLinearGradient(0, 590, 0, 720);
    floor.addColorStop(0, levelIndex === 0 ? "#143b35" : "#302044");
    floor.addColorStop(1, "#02060b");

    ctx.fillStyle = floor;
    ctx.beginPath();
    ctx.moveTo(0, 610);

    for (let x = 0; x <= WORLD.width; x += 25) {
        ctx.lineTo(x, 620 + Math.sin(x * 0.015) * 14);
    }

    ctx.lineTo(WORLD.width, WORLD.height);
    ctx.lineTo(0, WORLD.height);
    ctx.closePath();
    ctx.fill();

    // Perspective floor grid
    ctx.strokeStyle = levelIndex === 0
        ? "rgba(85,255,205,0.08)"
        : "rgba(180,130,255,0.1)";

    ctx.lineWidth = 1;

    for (let i = 0; i < 13; i++) {
        ctx.beginPath();
        ctx.moveTo(600, 610);
        ctx.lineTo(i * 100, 720);
        ctx.stroke();
    }
}

function drawFloatingSpores() {
    spores.forEach(spore => {
        spore.y -= spore.speed * 0.016;
        spore.x += Math.sin(backgroundTime + spore.phase) * 0.25;

        if (spore.y < 45) {
            spore.y = 700;
            spore.x = Math.random() * WORLD.width;
        }

        ctx.save();
        ctx.globalAlpha = 0.4;
        ctx.shadowBlur = 14;
        ctx.shadowColor = game.accent;
        ctx.fillStyle = levelIndex === 0 ? "#9effdc" : "#d7b2ff";

        ctx.beginPath();
        ctx.arc(spore.x, spore.y, spore.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });
}

function drawFog() {
    for (let i = 0; i < 5; i++) {
        const x = ((backgroundTime * 8 + i * 330) % 1500) - 150;

        const fog = ctx.createRadialGradient(
            x, 490, 10, x, 490, 300
        );

        fog.addColorStop(
            0,
            levelIndex === 0
                ? "rgba(75,220,170,0.07)"
                : "rgba(165,110,240,0.08)"
        );

        fog.addColorStop(1, "rgba(0,0,0,0)");

        ctx.fillStyle = fog;
        ctx.fillRect(x - 300, 200, 600, 500);
    }
}

/* =========================================================
   LEVEL 1 ENVIRONMENT — FORGOTTEN GROVE
========================================================= */

function drawMushroom(x, y, scale, color, phase = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    const pulse = 0.9 + Math.sin(backgroundTime * 2 + phase) * 0.08;

    ctx.fillStyle = "#071716";
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    const stem = ctx.createLinearGradient(-15, -100, 20, 0);
    stem.addColorStop(0, "#d1e8d8");
    stem.addColorStop(0.4, "#638e7e");
    stem.addColorStop(1, "#193b34");

    ctx.fillStyle = stem;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.quadraticCurveTo(-10, -55, -5, -90);
    ctx.quadraticCurveTo(8, -95, 14, -85);
    ctx.quadraticCurveTo(12, -35, 21, 0);
    ctx.closePath();
    ctx.fill();

    ctx.shadowBlur = 45 * pulse;
    ctx.shadowColor = color;

    const cap = ctx.createLinearGradient(0, -145, 0, -70);
    cap.addColorStop(0, color);
    cap.addColorStop(1, "#17483c");

    ctx.fillStyle = cap;
    ctx.beginPath();
    ctx.ellipse(0, -90, 72, 34, 0, Math.PI, Math.PI * 2);
    ctx.quadraticCurveTo(0, -160, -72, -90);
    ctx.fill();

    ctx.shadowBlur = 5;
    ctx.fillStyle = "rgba(255,255,255,0.7)";

    for (let i = 0; i < 7; i++) {
        ctx.beginPath();
        ctx.arc(-45 + i * 14, -110 - Math.sin(i) * 9, 3, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();
}

function drawGrove() {
    [
        [65, 540, 1.2, "#43e9bd"],
        [220, 580, 0.8, "#9b76ff"],
        [350, 545, 1.1, "#53c9ff"],
        [720, 570, 0.8, "#5de5bd"],
        [1060, 555, 1.25, "#9b75ff"],
        [1150, 590, 0.7, "#4ceac7"]
    ].forEach((m, i) => {
        drawMushroom(m[0], m[1], m[2], m[3], i);
    });

    // Root network
    ctx.save();
    ctx.strokeStyle = "rgba(65,255,190,0.22)";
    ctx.lineWidth = 4;
    ctx.shadowBlur = 15;
    ctx.shadowColor = "#4bffd0";

    for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 160, 650);
        ctx.bezierCurveTo(
            i * 160 + 45, 600,
            i * 160 - 40, 570,
            i * 160 + 60, 540
        );
        ctx.stroke();
    }

    ctx.restore();
}

/* =========================================================
   LEVEL 2 ENVIRONMENT — CRYSTAL ABYSS
========================================================= */

function drawCrystal(x, y, size, color, rotation = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);

    ctx.shadowBlur = 28;
    ctx.shadowColor = color;

    const gradient = ctx.createLinearGradient(
        -size, -size, size, size
    );

    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.3, color);
    gradient.addColorStop(1, "#251641");

    ctx.fillStyle = gradient;

    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.48, -size * 0.1);
    ctx.lineTo(size * 0.2, size);
    ctx.lineTo(-size * 0.4, size * 0.7);
    ctx.lineTo(-size * 0.6, -size * 0.2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
}

function drawCrystalCave() {
    drawCrystal(100, 470, 95, "#8b5bff", 0.2);
    drawCrystal(260, 580, 55, "#55dfff", -0.3);
    drawCrystal(810, 520, 90, "#a65dff", 0.2);
    drawCrystal(1080, 450, 70, "#7a83ff", -0.15);
    drawCrystal(590, 610, 38, "#d38aff", 0.1);
    drawCrystal(710, 160, 45, "#8c7cff", 0.4);
    drawCrystal(320, 160, 35, "#62dfff", -0.2);

    // Crystal formations on the ceiling
    for (let i = 0; i < 8; i++) {
        const x = 100 + i * 145;
        const h = 45 + Math.sin(i * 3) * 25;

        ctx.fillStyle = "#291b42";
        ctx.beginPath();
        ctx.moveTo(x - 15, 0);
        ctx.lineTo(x + 15, 0);
        ctx.lineTo(x, h);
        ctx.closePath();
        ctx.fill();
    }

    // Glowing abyss cracks
    ctx.save();
    ctx.strokeStyle = "rgba(177,105,255,0.3)";
    ctx.lineWidth = 3;
    ctx.shadowBlur = 20;
    ctx.shadowColor = "#a66aff";

    for (let i = 0; i < 7; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 190, 620);
        ctx.lineTo(i * 190 + 40, 655);
        ctx.lineTo(i * 190 + 20, 700);
        ctx.stroke();
    }

    ctx.restore();

    drawEnergyGate();
}

function drawEnergyGate() {
    const x = 810;
    const y = 365 + Math.sin(backgroundTime * 1.5) * 55;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(backgroundTime * 0.7);

    ctx.strokeStyle = "rgba(190,120,255,0.65)";
    ctx.lineWidth = 5;
    ctx.shadowBlur = 25;
    ctx.shadowColor = "#bd7aff";

    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(35, 0);
        ctx.lineTo(55, 0);
        ctx.stroke();
    }

    ctx.restore();
}

/* =========================================================
   ENERGY SOURCE
========================================================= */

function drawEnergySource() {
    const s = game.source;
    const pulse = 1 + Math.sin(backgroundTime * 3) * 0.07;

    ctx.save();
    ctx.translate(s.x, s.y);

    const glow = ctx.createRadialGradient(0, 0, 5, 0, 0, 115);
    glow.addColorStop(0, "rgba(100,255,220,0.3)");
    glow.addColorStop(1, "rgba(100,255,220,0)");

    ctx.fillStyle = glow;
    ctx.fillRect(-120, -120, 240, 240);

    ctx.rotate(backgroundTime * 0.45);
    ctx.strokeStyle = game.accent;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.65;

    ctx.beginPath();
    ctx.arc(0, 0, 57 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(48, 0);
        ctx.lineTo(68, 0);
        ctx.stroke();
    }

    ctx.rotate(-backgroundTime * 0.45);
    ctx.globalAlpha = 1;

    const core = ctx.createRadialGradient(0, 0, 2, 0, 0, 38);
    core.addColorStop(0, "#ffffff");
    core.addColorStop(0.3, "#b4fff1");
    core.addColorStop(0.7, game.accent);
    core.addColorStop(1, "#123c50");

    ctx.shadowBlur = 40;
    ctx.shadowColor = game.accent;
    ctx.fillStyle = core;

    ctx.beginPath();
    ctx.arc(0, 0, 32 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    ctx.fillStyle = "#cafff2";
    ctx.font = "12px monospace";
    ctx.textAlign = "center";
    ctx.fillText("ENERGY SOURCE", s.x, s.y + 95);
}

/* =========================================================
   PREMIUM 3D-STYLE MIRROR
========================================================= */

function drawMirror(mirror, index) {
    ctx.save();
    ctx.translate(mirror.x, mirror.y);

    const selected = selectedMirror === index;
    const color = levelIndex === 0 ? "#65ffe0" : "#c69aff";

    // Selection halo
    if (selected) {
        const halo = ctx.createRadialGradient(0, 0, 10, 0, 0, 115);
        halo.addColorStop(0, "rgba(120,255,230,0.15)");
        halo.addColorStop(1, "rgba(120,255,230,0)");

        ctx.fillStyle = halo;
        ctx.fillRect(-120, -120, 240, 240);

        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = 0.7;

        ctx.beginPath();
        ctx.arc(0, 0, 92 + Math.sin(backgroundTime * 3) * 4, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = 1;
    }

    // Heavy metallic pedestal
    ctx.save();
    ctx.translate(0, 35);

    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.beginPath();
    ctx.ellipse(0, 10, 90, 25, 0, 0, Math.PI * 2);
    ctx.fill();

    const base = ctx.createLinearGradient(0, -5, 0, 60);
    base.addColorStop(0, "#b5fff1");
    base.addColorStop(0.18, "#4c9d9b");
    base.addColorStop(0.5, "#183d4c");
    base.addColorStop(1, "#06121c");

    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.moveTo(-65, -8);
    ctx.lineTo(65, -8);
    ctx.lineTo(48, 36);
    ctx.lineTo(-48, 36);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Base light strip
    ctx.shadowBlur = 18;
    ctx.shadowColor = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.moveTo(-45, 22);
    ctx.lineTo(45, 22);
    ctx.stroke();

    ctx.restore();

    // Mechanical rotating assembly
    ctx.save();
    ctx.rotate(mirror.angle);

    // Outer gear
    ctx.shadowBlur = selected ? 28 : 14;
    ctx.shadowColor = color;

    const gear = ctx.createLinearGradient(0, -45, 0, 45);
    gear.addColorStop(0, "#f0fffd");
    gear.addColorStop(0.22, "#75e8de");
    gear.addColorStop(0.55, "#286f7c");
    gear.addColorStop(1, "#0b2433");

    ctx.fillStyle = gear;

    ctx.beginPath();

    for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r = i % 2 === 0 ? 73 : 65;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;

        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }

    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#d5fff8";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner circular frame
    const frame = ctx.createLinearGradient(-55, -55, 55, 55);
    frame.addColorStop(0, "#ffffff");
    frame.addColorStop(0.25, color);
    frame.addColorStop(0.7, "#286c80");
    frame.addColorStop(1, "#071b2c");

    ctx.fillStyle = frame;
    ctx.beginPath();
    ctx.arc(0, 0, 55, 0, Math.PI * 2);
    ctx.fill();

    // Reflective mirror glass
    const glass = ctx.createRadialGradient(-20, -22, 2, 0, 0, 52);
    glass.addColorStop(0, "#e9fffd");
    glass.addColorStop(0.2, levelIndex === 0 ? "#7dffe8" : "#e2c7ff");
    glass.addColorStop(0.55, levelIndex === 0 ? "#247e86" : "#7651b2");
    glass.addColorStop(1, "#091c30");

    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.arc(0, 0, 45, 0, Math.PI * 2);
    ctx.fill();

    // Reflective streaks
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, 43, 0, Math.PI * 2);
    ctx.clip();

    const streak = ctx.createLinearGradient(-40, -35, 40, 35);
    streak.addColorStop(0, "rgba(255,255,255,0.55)");
    streak.addColorStop(0.3, "rgba(255,255,255,0.04)");
    streak.addColorStop(0.6, "rgba(255,255,255,0.2)");
    streak.addColorStop(1, "rgba(255,255,255,0)");

    ctx.fillStyle = streak;
    ctx.fillRect(-50, -50, 100, 100);

    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-30, -30);
    ctx.lineTo(28, 25);
    ctx.stroke();

    ctx.restore();

    // Centre mechanical hub
    const hub = ctx.createRadialGradient(-5, -5, 1, 0, 0, 14);
    hub.addColorStop(0, "#ffffff");
    hub.addColorStop(0.3, color);
    hub.addColorStop(1, "#17354a");

    ctx.fillStyle = hub;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();

    // Metallic bolts
    for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const x = Math.cos(a) * 61;
        const y = Math.sin(a) * 61;

        ctx.fillStyle = "#eaffff";
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();

    // Angle indicator
    ctx.fillStyle = selected ? "#ffffff" : "#9bbab9";
    ctx.font = "11px monospace";
    ctx.textAlign = "center";

    ctx.fillText(
        "ANGLE " + Math.round(mirror.angle * 180 / Math.PI) + "°",
        0,
        -100
    );

    ctx.fillStyle = selected ? color : "#a0b8bd";
    ctx.font = "12px monospace";

    ctx.fillText(
        selected ? "◆ ACTIVE MIRROR" : "MIRROR " + (index + 1),
        0,
        112
    );

    ctx.restore();
}

/* =========================================================
   TARGET TOWERS
========================================================= */

function drawTarget(target, index) {
    const active = target.active;
    const pulse = 1 + Math.sin(backgroundTime * 3 + index) * 0.08;

    ctx.save();
    ctx.translate(target.x, target.y);

    const color = active ? "#a4fff0" : "#647c89";

    const glow = ctx.createRadialGradient(0, 0, 5, 0, 0, 105);
    glow.addColorStop(
        0,
        active ? "rgba(80,255,210,0.3)" : "rgba(90,130,145,0.12)"
    );
    glow.addColorStop(1, "rgba(50,100,120,0)");

    ctx.fillStyle = glow;
    ctx.fillRect(-110, -110, 220, 220);

    // Tower body
    const tower = ctx.createLinearGradient(-35, 0, 35, 0);
    tower.addColorStop(0, "#122a38");
    tower.addColorStop(0.5, "#557e87");
    tower.addColorStop(1, "#091720");

    ctx.fillStyle = tower;
    ctx.beginPath();
    ctx.moveTo(-29, 45);
    ctx.lineTo(-23, -42);
    ctx.lineTo(-12, -60);
    ctx.lineTo(12, -60);
    ctx.lineTo(23, -42);
    ctx.lineTo(29, 45);
    ctx.closePath();
    ctx.fill();

    // Crystal head
    ctx.shadowBlur = active ? 45 : 12;
    ctx.shadowColor = active ? color : "#637b89";
    ctx.fillStyle = active ? "#d8fff7" : "#526a75";

    ctx.beginPath();
    ctx.moveTo(0, -95);
    ctx.lineTo(23, -61);
    ctx.lineTo(0, -28);
    ctx.lineTo(-23, -61);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = color;
    ctx.globalAlpha = active ? 0.9 : 0.25;
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.ellipse(0, 5, 52 * pulse, 13, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();

    ctx.fillStyle = active ? "#91ffe6" : "#8ba6a9";
    ctx.font = "12px monospace";
    ctx.textAlign = "center";
    ctx.fillText(active ? "ONLINE" : "DORMANT", target.x, target.y + 72);
}

/* =========================================================
   BEAM PHYSICS
========================================================= */

function rayCircleHit(origin, direction, circle, radius) {
    const ox = circle.x - origin.x;
    const oy = circle.y - origin.y;

    const projection = ox * direction.x + oy * direction.y;
    if (projection < 0) return null;

    const closestX = origin.x + direction.x * projection;
    const closestY = origin.y + direction.y * projection;

    const distance = Math.hypot(
        circle.x - closestX,
        circle.y - closestY
    );

    if (distance > radius) return null;

    return Math.max(
        0,
        projection - Math.sqrt(radius * radius - distance * distance)
    );
}

function getBeamPath(mirror, target) {
    const source = game.source;

    const incomingAngle = Math.atan2(
        mirror.y - source.y,
        mirror.x - source.x
    );

    const outgoingAngle = Math.atan2(
        target.y - mirror.y,
        target.x - mirror.x
    );

    const direction = {
        x: Math.cos(2 * mirror.angle - incomingAngle),
        y: Math.sin(2 * mirror.angle - incomingAngle)
    };

    const hitDistance = rayCircleHit(
        mirror,
        direction,
        target,
        62
    );

    const end = hitDistance !== null
        ? {
            x: mirror.x + direction.x * hitDistance,
            y: mirror.y + direction.y * hitDistance
        }
        : {
            x: mirror.x + direction.x * 900,
            y: mirror.y + direction.y * 900
        };

    return {
        points: [source, mirror, end],
        direction,
        hit: hitDistance !== null,
        outgoingAngle
    };
}

function getBestTarget(mirror, mirrorIndex) {
    let best = null;
    let bestDistance = Infinity;

    game.targets.forEach((target, index) => {
        if (target.active) return;

        // In Level 2, each mirror has its own target.
        if (
            levelIndex === 1 &&
            target.mirror !== mirrorIndex
        ) return;

        const result = getBeamPath(mirror, target);

        if (result.hit) {
            const distance = Math.hypot(
                target.x - mirror.x,
                target.y - mirror.y
            );

            if (distance < bestDistance) {
                best = { target, index, result };
                bestDistance = distance;
            }
        }
    });

    return best;
}

/* =========================================================
   BEAM VISUALS
========================================================= */

function drawBeamPath(points, color = "#8affeb", width = 4) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Large glow
    ctx.strokeStyle = color;
    ctx.lineWidth = width * 7;
    ctx.globalAlpha = 0.12;
    ctx.shadowBlur = 35;
    ctx.shadowColor = color;

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    points.slice(1).forEach(p => ctx.lineTo(p.x, p.y));
    ctx.stroke();

    // Main beam
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = width;
    ctx.strokeStyle = "#eaffff";

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    points.slice(1).forEach(p => ctx.lineTo(p.x, p.y));
    ctx.stroke();

    // Coloured centre
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = color;

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    points.slice(1).forEach(p => ctx.lineTo(p.x, p.y));
    ctx.stroke();

    ctx.restore();
}

function drawBeam() {
    if (!beamAnimation) return;

    drawBeamPath(
        beamAnimation.points,
        game.accent,
        5
    );

    const p = Math.min(1, beamAnimation.time / 0.8);
    const a = beamAnimation.points[0];
    const b = beamAnimation.points[1];

    const x = a.x + (b.x - a.x) * p;
    const y = a.y + (b.y - a.y) * p;

    ctx.save();
    ctx.shadowBlur = 35;
    ctx.shadowColor = "#ffffff";
    ctx.fillStyle = "#ffffff";

    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
}

/* =========================================================
   HUD
========================================================= */

function updateHUD() {
    if (!game) return;

    const active = game.targets.filter(t => t.active).length;

    ui.mission.textContent =
        String(levelIndex + 1).padStart(2, "0") +
        " / 02 — " + game.name;

    ui.energy.textContent = Math.round(energy) + "%";
    ui.relics.textContent = active + " / " + game.targets.length;

    ui.alignment.textContent =
        active === game.targets.length ? "STABLE" : "UNSTABLE";

    ui.objective.textContent = game.objective;
    ui.objectiveText.textContent = game.description;

    ui.count.textContent =
        active + " / " + game.targets.length + " TARGETS ACTIVATED";

    ui.progress.style.width =
        (active / game.targets.length * 100) + "%";
}

/* =========================================================
   MISSION MANAGEMENT
========================================================= */

function loadMission(index) {
    levelIndex = index;
    game = structuredClone(missions[index]);

    energy = 100;
    selectedMirror = 0;
    beamAnimation = null;
    particles = [];

    completed = false;
    completionPending = false;
    paused = false;
    currentStep = 0;

    updateHUD();
    updateMissionSteps(0);

    if (ui.pause) ui.pause.textContent = "Ⅱ";
}

function resetMission() {
    loadMission(levelIndex);
    running = true;

    ui.overlay.classList.remove("show");
    showToast("EXPEDITION REINITIALIZED");
    playSound(520, 0.2);
}

/* =========================================================
   MIRROR SELECTION
========================================================= */

function selectMirror(index) {
    if (!running || paused || completed) return;

    selectedMirror = Math.max(
        0,
        Math.min(game.mirrors.length - 1, index)
    );

    playSound(430, 0.1);
    showToast("MIRROR " + (selectedMirror + 1) + " SELECTED");
}

function rotateMirror(direction) {
    if (!running || paused || completed) return;

    const mirror = game.mirrors[selectedMirror];

    mirror.targetAngle += direction * 0.045;

    mirror.targetAngle = Math.max(
        -1.35,
        Math.min(1.35, mirror.targetAngle)
    );

    playSound(260 + Math.random() * 80, 0.05);
    cameraShake = 1.5;
}

/* =========================================================
   FIRE ENERGY
========================================================= */

function fireBeam() {
    if (!running || paused || completed) return;

    if (energy < 10) {
        showToast("ENERGY TOO LOW");
        playSound(120, 0.2, "square");
        return;
    }

    const mirror = game.mirrors[selectedMirror];
    const best = getBestTarget(mirror, selectedMirror);

    energy -= 10;

    if (best) {
        beamAnimation = {
            points: best.result.points,
            time: 0,
            duration: 0.8
        };

        best.target.active = true;

        burst(
            best.target.x,
            best.target.y,
            game.accent,
            70
        );

        playSound(850, 0.35);
        showToast("CRYSTAL NETWORK ACTIVATED");

        const active = game.targets.filter(t => t.active).length;

        if (levelIndex === 0) {
            updateMissionSteps(Math.min(3, active));
        } else {
            updateMissionSteps(Math.min(3, active + 1));
        }

        if (active === game.targets.length && !completionPending) {
            completionPending = true;
        }
    } else {
        const target = {
            x: mirror.x + 600,
            y: mirror.y
        };

        const result = getBeamPath(mirror, target);

        beamAnimation = {
            points: result.points,
            time: 0,
            duration: 0.8
        };

        burst(mirror.x, mirror.y, "#ffb66e", 20);
        playSound(170, 0.25, "triangle");
        showToast("BEAM MISALIGNED — ROTATE THE MIRROR");
    }

    updateHUD();
}

/* =========================================================
   MISSION COMPLETION
========================================================= */

function finishMission() {
    if (completed) return;

    completed = true;
    completionPending = false;
    running = false;

    updateMissionSteps(3);

    if (levelIndex === 0) {
        ui.overlayEyebrow.textContent = "LEVEL 01 COMPLETED";
        ui.overlayTitle.innerHTML =
            "THE GROVE<br><span>AWAKENS</span>";

        ui.overlayText.textContent =
            "The forgotten towers shine again. A strange purple signal is coming from the Crystal Abyss.";

        ui.start.innerHTML = 'ENTER LEVEL 02 <span>→</span>';
        ui.start.onclick = nextMission;
    } else {
        ui.overlayEyebrow.textContent = "EXPEDITION COMPLETE";
        ui.overlayTitle.innerHTML =
            "THE CRYSTAL<br><span>HEART AWAKENS</span>";

        ui.overlayText.textContent =
            "Both regions have been restored. The ancient Mycelium network is alive again.";

        ui.start.innerHTML = 'PLAY AGAIN <span>↻</span>';

        ui.start.onclick = () => {
            loadMission(0);
            showStartScreen();
        };
    }

    ui.overlay.classList.add("show");

    playSound(700, 0.7);
    setTimeout(() => playSound(950, 0.7), 200);

    burst(600, 360, game.accent, 130);
}

function nextMission() {
    if (levelIndex >= 1) return;

    loadMission(1);
    running = true;

    ui.overlay.classList.remove("show");
    ui.start.onclick = startGame;

    showToast("CRYSTAL ABYSS DISCOVERED");
    playSound(600, 0.3);
}

/* =========================================================
   START / PAUSE
========================================================= */

function showStartScreen() {
    running = false;

    ui.overlay.classList.add("show");
    ui.overlayEyebrow.textContent = "A CINEMATIC UNDERGROUND ADVENTURE";

    ui.overlayTitle.innerHTML =
        "MYCELIUM<br><span>SEXTANT</span>";

    ui.overlayText.textContent =
        "Beneath the forgotten world, an ancient network is dying. Restore its light and discover the secrets hidden below.";

    ui.start.innerHTML = 'BEGIN EXPEDITION <span>→</span>';
    ui.start.onclick = startGame;
}

function startGame() {
    initializeAudio();

    if (completed) loadMission(0);

    running = true;
    paused = false;

    ui.overlay.classList.remove("show");
    ui.start.onclick = startGame;

    playSound(520, 0.2);
    lastFrame = performance.now();
}

function togglePause() {
    if (completed) return;
    if (!running && !paused) return;

    paused = !paused;

    if (paused) {
        ui.overlayEyebrow.textContent = "EXPEDITION PAUSED";
        ui.overlayTitle.innerHTML = "MISSION<br><span>PAUSED</span>";
        ui.overlayText.textContent =
            "Your expedition is on hold. Resume when you're ready.";

        ui.start.innerHTML = 'RESUME EXPEDITION <span>→</span>';
        ui.start.onclick = togglePause;

        ui.overlay.classList.add("show");
        ui.pause.textContent = "▶";
    } else {
        ui.overlay.classList.remove("show");
        ui.pause.textContent = "Ⅱ";
        ui.start.onclick = startGame;
    }
}

/* =========================================================
   TOAST
========================================================= */

function showToast(message) {
    ui.toast.textContent = message;
    ui.toast.classList.add("show");
    toastTimer = 2.2;
}

/* =========================================================
   SCENE
========================================================= */

function drawScene() {
    ctx.save();

    if (cameraShake > 0) {
        ctx.translate(
            (Math.random() - 0.5) * cameraShake,
            (Math.random() - 0.5) * cameraShake
        );
    }

    drawBackground();

    if (levelIndex === 0) {
        drawGrove();
    } else {
        drawCrystalCave();
    }

    game.targets.forEach((target, index) => {
        drawTarget(target, index);
    });

    game.mirrors.forEach((mirror, index) => {
        drawMirror(mirror, index);
    });

    drawEnergySource();
    drawBeam();
    drawParticles();

    // Cinematic vignette
    const vignette = ctx.createRadialGradient(
        WORLD.width / 2,
        WORLD.height / 2,
        220,
        WORLD.width / 2,
        WORLD.height / 2,
        760
    );

    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,0.55)");

    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    ctx.restore();
}

/* =========================================================
   WORLD COORDINATES
========================================================= */

function screenToWorld(clientX, clientY) {
    return {
        x: (clientX - screen.x) / screen.scale,
        y: (clientY - screen.y) / screen.scale
    };
}

/* =========================================================
   INPUT
========================================================= */

canvas.addEventListener("click", event => {
    const point = screenToWorld(event.clientX, event.clientY);

    if (!running || paused || completed) return;

    let nearest = -1;
    let distance = Infinity;

    game.mirrors.forEach((mirror, index) => {
        const d = Math.hypot(
            point.x - mirror.x,
            point.y - mirror.y
        );

        if (d < 105 && d < distance) {
            distance = d;
            nearest = index;
        }
    });

    if (nearest !== -1) selectMirror(nearest);
});

addEventListener("keydown", event => {
    if (
        ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]
            .includes(event.code)
    ) {
        event.preventDefault();
    }

    if (event.repeat) return;

    switch (event.code) {
        case "KeyA":
        case "ArrowLeft":
            rotateMirror(-1);
            break;

        case "KeyD":
        case "ArrowRight":
            rotateMirror(1);
            break;

        case "Space":
            fireBeam();
            break;

        case "KeyP":
            togglePause();
            break;

        case "KeyR":
            resetMission();
            break;

        case "KeyM":
            toggleAudio();
            break;

        case "Digit1":
            selectMirror(0);
            break;

        case "Digit2":
            selectMirror(1);
            break;
    }
});

ui.pause.addEventListener("click", togglePause);
ui.start.onclick = startGame;

/* =========================================================
   UPDATE
========================================================= */

function update(dt) {
    backgroundTime += dt;

    // Smooth mechanical mirror rotation
    game.mirrors.forEach(mirror => {
        const difference = mirror.targetAngle - mirror.angle;
        mirror.angle += difference * Math.min(1, dt * 9);
    });

    if (running && !paused) {
        updateParticles(dt);

        if (beamAnimation) {
            beamAnimation.time += dt;

            if (beamAnimation.time > beamAnimation.duration) {
                beamAnimation = null;
            }
        }

        if (energy < 100) {
            energy = Math.min(100, energy + dt * 1.2);
            ui.energy.textContent = Math.round(energy) + "%";
        }

        if (toastTimer > 0) {
            toastTimer -= dt;

            if (toastTimer <= 0) {
                ui.toast.classList.remove("show");
            }
        }

        if (cameraShake > 0) {
            cameraShake *= 0.88;
        }

        if (completionPending && !beamAnimation) {
            finishMission();
        }
    } else {
        updateParticles(dt * 0.35);
    }
}

/* =========================================================
   RENDER
========================================================= */

function render() {
    ctx.setTransform(
        screen.scale, 0,
        0, screen.scale,
        screen.x, screen.y
    );

    ctx.clearRect(
        -screen.x / screen.scale,
        -screen.y / screen.scale,
        screen.width / screen.scale,
        screen.height / screen.scale
    );

    if (!game) return;

    drawScene();
}

function loop(timestamp) {
    const dt = Math.min(
        (timestamp - lastFrame) / 1000 || 0,
        0.05
    );

    lastFrame = timestamp;

    update(dt);
    render();

    requestAnimationFrame(loop);
}

/* =========================================================
   INITIALIZE
========================================================= */

loadMission(0);
showStartScreen();

requestAnimationFrame(loop);
