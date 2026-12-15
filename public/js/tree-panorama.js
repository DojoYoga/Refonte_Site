import { treeData } from './tree-data.js';
import { createHemisphereMap } from './tree-hemisphere-map.js';
import { cameraBasis, createPanoramaRenderer } from './tree-panorama-renderer.js';

const degree = Math.PI / 180;
const turn = Math.PI * 2;
const highestPitch = 86 * degree;
const svgNamespace = 'http://www.w3.org/2000/svg';

// Longitude and latitude of each concept on the upper hemisphere, in degrees.
const coordinates = {
    racines: [0, 10],
    peur: [-36, 21],
    anxiete: [-80, 36],
    anticipation: [-151, 59],
    perfectionnisme: [-68, 68],
    phobies: [-124, 22],
    traumatismes: [-106, 57],
    bonheur: [39, 20],
    gratitude: [80, 30],
    'sens-de-vie': [113, 45],
    'lien-social': [57, 62],
    emotions: [157, 21],
    colere: [201, 27],
    tristesse: [151, 63],
    joie: [245, 43],
};

const stage = document.getElementById('panorama-stage');
const background = document.getElementById('panorama-background');
const branchLayer = document.getElementById('panorama-branches');
const nodeLayer = document.getElementById('panorama-nodes');
const title = document.getElementById('panorama-title');
const description = document.getElementById('panorama-text');
const breadcrumb = document.getElementById('panorama-breadcrumb');
const childrenList = document.getElementById('panorama-children');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const nodes = [];
const edges = [];
const root = buildNode(treeData);
const camera = { yaw: root.yaw, pitch: root.pitch, fov: 63 * degree };
const panoramaSources = [8192, 4096, 2048].map((width) => ({
    width,
    url: new URL(`../img/ciel-nocturne/panorama-${width}.webp`, import.meta.url).href,
}));
const renderer = createPanoramaRenderer(background, panoramaSources);
const hemisphere = createHemisphereMap(document.getElementById('hemisphere-map'), {
    onTurn: (yaw, pitch) => aim(yaw, pitch),
    onSelect: (node) => selectNode(node),
});

let activeNode;
let width = 0;
let height = 0;
let drag;
let animation;
let frame = 0;

function direction(yaw, pitch) {
    const horizontal = Math.cos(pitch);
    return [Math.sin(yaw) * horizontal, Math.sin(pitch), Math.cos(yaw) * horizontal];
}

function wrappedYaw(yaw) {
    return ((yaw % turn) + turn) % turn;
}

function shortestTurn(from, to) {
    return wrappedYaw(to - from + Math.PI) - Math.PI;
}

function buildNode(data, parent = null) {
    const [longitude, latitude] = coordinates[data.landscape];
    const yaw = longitude * degree;
    const pitch = latitude * degree;
    const node = { data, parent, yaw, pitch, direction: direction(yaw, pitch) };
    node.children = Object.values(data.children).map((child) => buildNode(child, node));
    return node;
}

function makeButton(label, className) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    return button;
}

function addNode(node) {
    if (node.button) return;
    node.button = makeButton(node.data.title, 'panorama-node');
    node.button.hidden = true;
    node.button.addEventListener('click', () => selectNode(node));
    nodeLayer.appendChild(node.button);
    nodes.push(node);
    if (node.parent) addBranch(node.parent, node);
}

function addBranch(from, to) {
    const yawDelta = shortestTurn(from.yaw, to.yaw);
    const pitchDelta = to.pitch - from.pitch;
    const steps = Math.max(12, Math.ceil((Math.abs(yawDelta) + Math.abs(pitchDelta)) / (3 * degree)));
    // The branch reaching the far side of the dome runs lower, below the nearer forks.
    const arch = Math.abs(yawDelta) > 100 * degree ? -11 * degree : 5 * degree;
    const route = Array.from({ length: steps + 1 }, (_, step) => {
        const progress = step / steps;
        return {
            yaw: from.yaw + yawDelta * progress,
            pitch: Math.max(0, from.pitch + pitchDelta * progress + arch * Math.sin(Math.PI * progress)),
        };
    });
    const group = document.createElementNS(svgNamespace, 'g');
    group.classList.add('panorama-edge');
    group.classList.toggle('is-root', from === root);
    const halo = document.createElementNS(svgNamespace, 'path');
    halo.classList.add('panorama-branch-halo');
    const path = document.createElementNS(svgNamespace, 'path');
    path.classList.add('panorama-branch');
    group.append(halo, path);
    branchLayer.appendChild(group);
    edges.push({ from, to, route, points: route.map(({ yaw, pitch }) => direction(yaw, pitch)), group, halo, path });
}

function updateDetails(node, ancestors) {
    const crumbs = [];
    for (const ancestor of ancestors) {
        const button = makeButton(ancestor.data.title, 'panorama-crumb');
        button.addEventListener('click', (event) => selectNode(ancestor, event.detail === 0));
        const separator = document.createElement('span');
        separator.setAttribute('aria-hidden', 'true');
        separator.textContent = '›';
        crumbs.push(button, separator);
    }
    if (crumbs.length) {
        const current = document.createElement('span');
        current.textContent = node.data.title;
        current.setAttribute('aria-current', 'location');
        crumbs.push(current);
    }
    breadcrumb.replaceChildren(...crumbs);
    title.textContent = node.data.title;
    description.textContent = node.data.text;

    childrenList.replaceChildren(...node.children.map((child) => {
        const button = makeButton(child.data.title, 'panorama-child');
        button.addEventListener('click', (event) => selectNode(child, event.detail === 0));
        return button;
    }));
    childrenList.hidden = node.children.length === 0;
}

function selectNode(node, focusDetails = false, animate = true) {
    activeNode = node;
    for (const child of node.children) addNode(child);

    for (const entry of nodes) {
        if (entry === node) entry.button.setAttribute('aria-current', 'true');
        else entry.button.removeAttribute('aria-current');
    }
    const ancestors = [];
    for (let ancestor = node.parent; ancestor; ancestor = ancestor.parent) ancestors.unshift(ancestor);
    for (const edge of edges) {
        edge.group.classList.toggle('is-active', edge.to === node || ancestors.includes(edge.to));
        edge.group.classList.toggle('is-nearby', edge.from === node);
    }
    updateDetails(node, ancestors);
    if (focusDetails) title.focus({ preventScroll: true });
    aim(node.yaw, node.pitch, animate);
}

function aim(yaw, pitch, animate = false) {
    const targetPitch = Math.max(0, Math.min(highestPitch, pitch));
    animation = null;
    if (animate && !reducedMotion.matches) {
        const yawDelta = shortestTurn(camera.yaw, yaw);
        animation = {
            start: performance.now(),
            duration: 580 + 270 * Math.abs(yawDelta) / Math.PI,
            yaw: camera.yaw,
            pitch: camera.pitch,
            yawDelta,
            pitchDelta: targetPitch - camera.pitch,
        };
    } else {
        camera.yaw = wrappedYaw(yaw);
        camera.pitch = targetPitch;
    }
    scheduleDraw();
}

function dot(first, second) {
    return first[0] * second[0] + first[1] * second[1] + first[2] * second[2];
}

function project(point, basis, focal) {
    const depth = dot(point, basis.forward);
    if (depth < 0.035) return null;
    return {
        x: width / 2 + dot(point, basis.right) * focal / depth,
        y: height / 2 - dot(point, basis.up) * focal / depth,
    };
}

function drawBranches(basis, focal) {
    for (const edge of edges) {
        let drawing = false;
        let traced = '';
        for (const point of edge.points) {
            const projected = project(point, basis, focal);
            if (!projected) {
                drawing = false;
                continue;
            }
            traced += `${drawing ? 'L' : 'M'}${projected.x.toFixed(1)} ${projected.y.toFixed(1)}`;
            drawing = true;
        }
        edge.halo.setAttribute('d', traced);
        edge.path.setAttribute('d', traced);
    }
}

function draw(timestamp) {
    frame = 0;
    if (animation) {
        const progress = Math.max(0, Math.min(1, (timestamp - animation.start) / animation.duration));
        const eased = progress * progress * (3 - 2 * progress);
        camera.yaw = wrappedYaw(animation.yaw + animation.yawDelta * eased);
        camera.pitch = animation.pitch + animation.pitchDelta * eased;
        if (progress === 1) animation = null;
        else scheduleDraw();
    }
    if (width <= 0 || height <= 0) return;

    const vertical = Math.tan(camera.fov / 2);
    const focal = height / (2 * vertical);
    const basis = cameraBasis(camera.yaw, camera.pitch);
    renderer.draw(camera);
    drawBranches(basis, focal);
    for (const node of nodes) {
        const point = project(node.direction, basis, focal);
        const visible = point && point.x >= 24 && point.x <= width - 24 && point.y >= 28 && point.y <= height - 28;
        node.button.hidden = !visible;
        if (visible) {
            node.button.style.left = `${point.x}px`;
            node.button.style.top = `${point.y}px`;
        }
    }
    const horizontalFov = 2 * Math.atan(vertical * width / height);
    hemisphere.update({ nodes, edges, activeNode, yaw: camera.yaw, pitch: camera.pitch, horizontalFov });
}

function scheduleDraw() {
    if (!frame) frame = requestAnimationFrame(draw);
}

function centerSelection() {
    aim(activeNode.yaw, activeNode.pitch, true);
}

stage.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest('button, a, .panorama-map')) return;
    animation = null;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw: camera.yaw, pitch: camera.pitch };
    stage.focus({ preventScroll: true });
    stage.setPointerCapture(event.pointerId);
    stage.classList.add('is-dragging');
});

stage.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.id) return;
    const sensitivity = camera.fov / Math.max(height, 1);
    aim(drag.yaw + (drag.x - event.clientX) * sensitivity, drag.pitch + (event.clientY - drag.y) * sensitivity);
});

stage.addEventListener('lostpointercapture', (event) => {
    if (event.pointerId !== drag?.id) return;
    drag = undefined;
    stage.classList.remove('is-dragging');
});

const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
stage.addEventListener('keydown', (event) => {
    if (event.target !== stage) return;
    const movement = arrows[event.key];
    if (!movement && event.key !== 'Enter') return;
    event.preventDefault();
    if (movement) aim(camera.yaw + movement[0] * 8 * degree, camera.pitch + movement[1] * 8 * degree);
    else centerSelection();
});

document.getElementById('panorama-reset').addEventListener('click', centerSelection);

function resize() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    camera.fov = (width / Math.max(height, 1) < 0.85 ? 79 : 63) * degree;
    branchLayer.setAttribute('viewBox', `0 0 ${width} ${height}`);
    renderer.resize(width, height);
    scheduleDraw();
}

new ResizeObserver(resize).observe(stage);
title.tabIndex = -1;
addNode(root);
selectNode(root, false, false);
