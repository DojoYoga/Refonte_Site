const svgNamespace = 'http://www.w3.org/2000/svg';
const center = 90;
const horizonRadius = 73;
const zenith = Math.PI / 2;
const keyboardStep = Math.PI / 15;

const arrows = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, 1],
    ArrowDown: [0, -1],
};

function svgElement(tag, attributes = {}) {
    const element = document.createElementNS(svgNamespace, tag);
    for (const [attribute, value] of Object.entries(attributes)) element.setAttribute(attribute, value);
    return element;
}

function compassPoint(yaw, radius) {
    return {
        x: center + radius * Math.sin(yaw),
        y: center - radius * Math.cos(yaw),
    };
}

function clampPitch(pitch) {
    return Math.max(0, Math.min(zenith, pitch));
}

function project({ yaw, pitch }) {
    return compassPoint(yaw, horizonRadius * (1 - clampPitch(pitch) / zenith));
}

function grid() {
    const group = svgElement('g', { 'aria-hidden': 'true', 'pointer-events': 'none' });
    group.append(svgElement('circle', {
        cx: center, cy: center, r: horizonRadius,
        fill: 'var(--surface-sage)', stroke: 'var(--text-color)', 'stroke-width': 1,
    }));

    for (const radius of [horizonRadius / 3, 2 * horizonRadius / 3]) {
        group.append(svgElement('circle', {
            cx: center, cy: center, r: radius, fill: 'none', stroke: 'var(--text-color)', 'stroke-opacity': 0.35, 'stroke-width': 0.8,
        }));
    }

    for (const [index, label] of ['N', 'E', 'S', 'O'].entries()) {
        const yaw = index * zenith;
        const rim = compassPoint(yaw, horizonRadius);
        const caption = compassPoint(yaw, horizonRadius + 10);
        const text = svgElement('text', {
            x: caption.x, y: caption.y, 'text-anchor': 'middle', 'dominant-baseline': 'central',
            fill: 'var(--text-color)', 'font-size': 8, 'font-weight': 600,
        });
        text.textContent = label;
        group.append(svgElement('line', {
            x1: center, y1: center, x2: rim.x, y2: rim.y, stroke: 'var(--text-color)', 'stroke-opacity': 0.35, 'stroke-width': 0.8,
        }), text);
    }
    return group;
}

function sameItems(next, previous) {
    return next.length === previous.length && next.every((item, index) => item === previous[index]);
}

function traceRoute({ route }) {
    return route.map((position, index) => {
        const { x, y } = project(position);
        return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
    }).join(' ');
}

export function createHemisphereMap(svg, { onTurn, onSelect }) {
    const sector = svgElement('path', {
        class: 'hemisphere-map-sector', fill: 'var(--surface-clay)', 'fill-opacity': 0.75,
        stroke: 'var(--text-color)', 'stroke-width': 0.9, 'stroke-opacity': 0.9, 'pointer-events': 'none',
    });
    const branches = svgElement('path', {
        fill: 'none', stroke: 'var(--text-color)', 'stroke-width': 1.35, 'stroke-linecap': 'round',
        'stroke-linejoin': 'round', 'pointer-events': 'none',
    });
    const viewPoint = svgElement('circle', {
        class: 'hemisphere-map-viewpoint', r: 4.4, fill: 'var(--surface-clay)', stroke: 'var(--text-color)',
        'stroke-width': 1.2, 'pointer-events': 'none',
    });
    const markers = svgElement('g', { class: 'hemisphere-map-nodes' });
    svg.setAttribute('viewBox', `0 0 ${center * 2} ${center * 2}`);
    svg.style.touchAction = 'none';
    svg.style.userSelect = 'none';
    svg.style.cursor = 'crosshair';
    svg.replaceChildren(grid(), sector, branches, viewPoint, markers);

    const dots = new Map();
    let nodeList = [];
    let edgeList = [];
    let selected;
    let camera = { yaw: 0, pitch: 0 };

    function addMarker(node) {
        const { x, y } = project(node);
        const marker = svgElement('g', {
            class: 'hemisphere-map-node', role: 'button', tabindex: 0,
            'aria-label': `Explorer ${node.data.title}`, style: 'cursor:pointer',
        });
        const caption = svgElement('title');
        caption.textContent = node.data.title;
        const dot = svgElement('circle', { cx: x, cy: y, stroke: 'var(--surface-sage)' });
        marker.append(caption, svgElement('circle', { cx: x, cy: y, r: 8, fill: 'transparent' }), dot);
        marker.addEventListener('click', (event) => {
            event.stopPropagation();
            onSelect(node);
        });
        marker.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            event.stopPropagation();
            onSelect(node);
        });
        markers.appendChild(marker);
        dots.set(node, { marker, dot });
    }

    function updateSelection() {
        for (const [node, { marker, dot }] of dots) {
            const active = node === selected;
            marker.setAttribute('aria-pressed', String(active));
            dot.setAttribute('r', active ? 5 : 3.2);
            dot.setAttribute('fill', active ? 'var(--surface-night)' : 'var(--text-color)');
            dot.setAttribute('stroke-width', active ? 1.7 : 0.9);
        }
    }

    function update({ nodes, edges, activeNode, yaw, pitch, horizontalFov }) {
        const changed = !sameItems(nodes, nodeList);
        if (changed) {
            for (const [node, { marker }] of dots) {
                if (nodes.includes(node)) continue;
                marker.remove();
                dots.delete(node);
            }
            for (const node of nodes) if (!dots.has(node)) addMarker(node);
            nodeList = [...nodes];
        }
        if (changed || activeNode !== selected) {
            selected = activeNode;
            updateSelection();
        }
        if (!sameItems(edges, edgeList)) {
            branches.setAttribute('d', edges.map(traceRoute).join(' '));
            edgeList = [...edges];
        }

        camera = { yaw, pitch };
        const halfView = Math.min(Math.PI - 0.01, horizontalFov) / 2;
        const start = compassPoint(yaw - halfView, horizonRadius);
        const end = compassPoint(yaw + halfView, horizonRadius);
        sector.setAttribute('d', `M${center} ${center} L${start.x} ${start.y} A${horizonRadius} ${horizonRadius} 0 0 1 ${end.x} ${end.y} Z`);
        const viewpoint = project(camera);
        viewPoint.setAttribute('cx', viewpoint.x);
        viewPoint.setAttribute('cy', viewpoint.y);
    }

    function turnFromPointer(event) {
        const transform = svg.getScreenCTM();
        if (!transform) return;

        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse());
        const dx = point.x - center;
        const dy = center - point.y;
        const distance = Math.hypot(dx, dy);
        const yaw = distance > 0.5 ? Math.atan2(dx, dy) : camera.yaw;
        onTurn(yaw, clampPitch(zenith * (1 - distance / horizonRadius)));
    }

    svg.addEventListener('pointerdown', (event) => {
        if (!event.isPrimary || event.button !== 0) return;

        event.stopPropagation();
        if (event.target.closest('.hemisphere-map-node')) return;

        event.preventDefault();
        svg.focus({ preventScroll: true });
        svg.setPointerCapture(event.pointerId);
        turnFromPointer(event);
    });

    svg.addEventListener('pointermove', (event) => {
        if (!svg.hasPointerCapture(event.pointerId)) return;
        event.stopPropagation();
        turnFromPointer(event);
    });

    svg.addEventListener('keydown', (event) => {
        const direction = arrows[event.key];
        if (!direction && (event.key !== 'Enter' || !selected)) return;

        event.preventDefault();
        event.stopPropagation();
        if (direction) {
            onTurn(camera.yaw + direction[0] * keyboardStep, clampPitch(camera.pitch + direction[1] * keyboardStep));
        } else {
            onTurn(selected.yaw, selected.pitch);
        }
    });

    return { update };
}
