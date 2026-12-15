import { createTreeBranch } from './tree-branches.js';
import { createTreeMinimap } from './tree-minimap.js';
import { treeData } from './tree-data.js';

const canvas = document.getElementById('tree-canvas');
const landscapes = canvas.querySelector('.tree-landscapes');
const nodeLayer = document.getElementById('nodes-container');
const branchLayer = document.getElementById('tree-svg');
const layout = document.getElementById('main-layout');
const focusButton = document.getElementById('toggle-mode');
const breadcrumb = document.getElementById('breadcrumb');
const infoTitle = document.getElementById('info-title');
const infoText = document.getElementById('info-text');
const photoCredit = document.getElementById('tree-photo-credit');
const photoCredits = JSON.parse(photoCredit.dataset.credits);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const nodes = [];
const branches = [];
let activeNode;
let requestedLandscape;
let isFocusMode = false;
let viewCenter = { x: 2500, y: 2500 };
let drag;
let viewportFrame;
let cameraAnimationEnd = 0;

const minimap = createTreeMinimap({
    onNavigate(x, y) {
        viewCenter = { x, y };
        positionCamera();
    },
});

function readCameraViewport() {
    const transform = new DOMMatrixReadOnly(getComputedStyle(nodeLayer).transform);
    return {
        x: -transform.m41,
        y: -transform.m42,
        width: canvas.clientWidth,
        height: canvas.clientHeight,
    };
}

function trackViewport() {
    if (viewportFrame !== undefined) return;
    viewportFrame = requestAnimationFrame((time) => {
        viewportFrame = undefined;
        minimap.updateViewport(readCameraViewport());
        if (time < cameraAnimationEnd) trackViewport();
    });
}

function positionCamera(animate = false) {
    const x = canvas.clientWidth / 2 - viewCenter.x;
    const y = canvas.clientHeight / 2 - viewCenter.y;
    const duration = animate && !reducedMotion.matches ? 1200 : 0;
    nodeLayer.style.transition = duration
        ? `transform ${duration}ms cubic-bezier(0.4, 0, 0.2, 1)`
        : 'none';
    nodeLayer.style.transform = `translate(${x}px, ${y}px)`;
    cameraAnimationEnd = performance.now() + duration;
    trackViewport();
}

canvas.addEventListener('pointerdown', (event) => {
    if (drag || event.button !== 0 || event.target.closest('.node, #ui-controls, .tree-minimap, .tree-photo-credit')) return;

    const viewport = readCameraViewport();
    viewCenter = {
        x: viewport.x + viewport.width / 2,
        y: viewport.y + viewport.height / 2,
    };
    drag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        center: viewCenter,
    };
    canvas.setPointerCapture(event.pointerId);
    positionCamera();
});

canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.pointerId) return;
    viewCenter = {
        x: drag.center.x + drag.startX - event.clientX,
        y: drag.center.y + drag.startY - event.clientY,
    };
    positionCamera();
});

canvas.addEventListener('lostpointercapture', (event) => {
    if (event.pointerId === drag?.pointerId) drag = undefined;
});

new ResizeObserver(() => positionCamera()).observe(canvas);

function showLandscape(name) {
    requestedLandscape = name;
    const existing = landscapes.querySelector(`[data-landscape="${name}"]`);

    if (existing) {
        if (existing.naturalWidth > 0) revealLandscape(existing);
        return;
    }

    const image = new Image();
    image.alt = '';
    image.decoding = 'async';
    image.dataset.landscape = name;
    image.addEventListener('load', () => {
        if (requestedLandscape === name) revealLandscape(image);
    }, { once: true });
    image.addEventListener('error', () => image.remove(), { once: true });
    image.src = new URL(`../img/ciel-nocturne/${name}.webp`, import.meta.url).href;
    landscapes.appendChild(image);
}

function revealLandscape(image) {
    for (const scene of landscapes.children) scene.classList.toggle('is-visible', scene === image);
    const { credit, url } = photoCredits[image.dataset.landscape];
    photoCredit.textContent = credit;
    photoCredit.href = url;
}

function addNode(data, x, y, angle, spread, parent = null) {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'node';
    element.textContent = data.title;
    element.style.left = `${x}px`;
    element.style.top = `${y}px`;

    const node = {
        data, element, x, y, angle, spread, parent,
        depth: parent ? parent.depth + 1 : 0,
        expanded: false,
    };
    element.addEventListener('click', () => visitNode(node));
    nodeLayer.appendChild(element);
    nodes.push(node);
    return node;
}

function visitNode(node, animate = true) {
    activeNode = node;
    showLandscape(node.data.landscape);

    for (const entry of nodes) {
        entry.element.classList.toggle('is-dimmed', entry !== node);
        entry.element.classList.remove('is-focused');
        entry.element.removeAttribute('aria-current');
        entry.element.querySelector('.node-description')?.remove();
    }

    node.element.setAttribute('aria-current', 'true');

    if (isFocusMode) {
        node.element.classList.add('is-focused');

        const description = document.createElement('span');
        description.className = 'node-description';
        description.textContent = node.data.text;
        node.element.appendChild(description);
    }

    infoTitle.textContent = node.data.title;
    infoText.textContent = node.data.text;

    const path = [];
    for (let entry = node; entry; entry = entry.parent) path.unshift(entry.data.title);
    breadcrumb.textContent = path.join(' > ');

    viewCenter = { x: node.x, y: node.y };
    positionCamera(animate);

    const children = Object.values(node.data.children);
    if (!node.expanded && children.length) {
        node.expanded = true;
        setTimeout(() => expandNode(node, children), reducedMotion.matches ? 0 : 500);
    }

    minimap.updateTree({ nodes, branches, activeNode });
}

function expandNode(parent, children) {
    const spread = parent.spread * 0.75;
    children.forEach((child, index) => {
        const angle = children.length === 1
            ? parent.angle
            : parent.angle + spread * (index / (children.length - 1) - 0.5);
        // Space out the nodes that will later open onto more branches.
        const distance = 235 + 30 * Object.keys(child.children).length;
        const x = parent.x + Math.cos(angle) * distance;
        const y = parent.y + Math.sin(angle) * distance;

        const branch = createTreeBranch({
            fromX: parent.x,
            fromY: parent.y,
            toX: x,
            toY: y,
            depth: parent.depth,
            index,
        });
        branchLayer.appendChild(branch.element);
        branches.push(branch.path);
        addNode(child, x, y, angle, spread * 0.8, parent);
    });

    minimap.updateTree({ nodes, branches, activeNode });
}

focusButton.addEventListener('click', () => {
    isFocusMode = !isFocusMode;
    focusButton.textContent = isFocusMode ? '✨ Mode Focus : ON' : '✨ Mode Focus : OFF';
    focusButton.setAttribute('aria-pressed', String(isFocusMode));
    layout.classList.toggle('mode-focus-active', isFocusMode);
    visitNode(activeNode);
});

const root = addNode(treeData, viewCenter.x, viewCenter.y, 0, Math.PI * 2);
visitNode(root, false);
