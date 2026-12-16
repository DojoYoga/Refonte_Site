import { treeData } from './tree-data.js';
import { branchRoute, buildPanoramaTree } from './tree-panorama-layout.js';
import { createHemisphereMap } from './tree-hemisphere-map.js';
import { cameraBasis, createPanoramaRenderer } from './tree-panorama-renderer.js';

const degree = Math.PI / 180;
const turn = Math.PI * 2;
const highestPitch = 86 * degree;
const svgNamespace = 'http://www.w3.org/2000/svg';

const stage = document.getElementById('panorama-stage');
const background = document.getElementById('panorama-background');
const branchLayer = document.getElementById('panorama-branches');
const nodeLayer = document.getElementById('panorama-nodes');
const heading = stage.querySelector('.panorama-heading');
const panels = document.querySelectorAll('.panorama-control, .panorama-map, .panorama-photo-credit, .panorama-details, .site-navigation a');
const title = document.getElementById('panorama-title');
const description = document.getElementById('panorama-text');
const breadcrumb = document.getElementById('panorama-breadcrumb');
const childrenList = document.getElementById('panorama-children');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const nodes = [];
const edges = [];
const root = buildPanoramaTree(treeData);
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
let reserved = [];
let labelRadius = 0;
let drag;
let animation;
let frame = 0;

function wrappedYaw(yaw) {
    return ((yaw % turn) + turn) % turn;
}

function shortestTurn(from, to) {
    return wrappedYaw(to - from + Math.PI) - Math.PI;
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
    node.button.title = node.data.title;
    node.button.hidden = true;
    node.button.addEventListener('click', () => selectNode(node));
    nodeLayer.appendChild(node.button);
    nodes.push(node);
    if (node.parent) addBranch(node.parent, node);
}

function addBranch(from, to) {
    const route = branchRoute(from, to);
    const group = document.createElementNS(svgNamespace, 'g');
    group.classList.add('panorama-edge');
    group.classList.toggle('is-root', from === root);
    const halo = document.createElementNS(svgNamespace, 'path');
    halo.classList.add('panorama-branch-halo');
    const path = document.createElementNS(svgNamespace, 'path');
    path.classList.add('panorama-branch');
    group.append(halo, path);
    branchLayer.appendChild(group);
    edges.push({ from, to, route, group, halo, path });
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
        for (const { direction } of edge.route) {
            const projected = project(direction, basis, focal);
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

function fitsInView({ x, y }, halfWidth, halfHeight) {
    return x >= halfWidth && x <= width - halfWidth && y >= halfHeight && y <= height - halfHeight
        && !reserved.some(box => x + halfWidth > box.left && x - halfWidth < box.right
            && y + halfHeight > box.top && y - halfHeight < box.bottom);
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
        const visible = point && fitsInView(point, 12, 12);
        node.button.hidden = !visible;
        if (visible) {
            // Keep the junction clickable at the edge, even if its label would be clipped.
            node.button.classList.toggle('is-marker', !fitsInView(point, labelRadius, 24));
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

// Measure panels only when they resize, never during camera rotation.
function measurePanels() {
    const origin = stage.getBoundingClientRect();
    const bounds = element => {
        const rect = element.getBoundingClientRect();
        return {
            left: rect.left - origin.left, right: rect.right - origin.left,
            top: rect.top - origin.top, bottom: rect.bottom - origin.top,
        };
    };
    const header = bounds(heading);
    branchLayer.style.setProperty('--title-left', `${header.left - 10}px`);
    branchLayer.style.setProperty('--title-right', `${header.right + 10}px`);
    branchLayer.style.setProperty('--title-bottom', `${header.bottom + 5}px`);

    labelRadius = 4.5 * parseFloat(getComputedStyle(document.documentElement).fontSize);
    reserved = [header, ...Array.from(panels, bounds)];
    scheduleDraw();
}

new ResizeObserver(resize).observe(stage);
const panelObserver = new ResizeObserver(measurePanels);
for (const element of [stage, heading, ...panels]) panelObserver.observe(element);
title.tabIndex = -1;
addNode(root);
selectNode(root, false, false);
