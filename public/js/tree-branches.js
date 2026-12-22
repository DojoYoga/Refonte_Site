const svgNamespace = 'http://www.w3.org/2000/svg';
let branchId = 0;

function svg(tag, attributes = {}) {
    const element = document.createElementNS(svgNamespace, tag);
    for (const [name, value] of Object.entries(attributes)) {
        element.setAttribute(name, value);
    }
    return element;
}

function makeCurve(from, to, bend) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    return {
        from,
        first: { x: from.x + dx * 0.28 - dy * bend, y: from.y + dy * 0.28 + dx * bend },
        second: { x: from.x + dx * 0.68 + dy * bend * 0.45, y: from.y + dy * 0.68 - dx * bend * 0.45 },
        to,
    };
}

function sampleCurve({ from, first, second, to }, width, tip, phase) {
    return Array.from({ length: 25 }, (_, index) => {
        const t = index / 24;
        const u = 1 - t;
        const x = u ** 3 * from.x + 3 * u ** 2 * t * first.x + 3 * u * t ** 2 * second.x + t ** 3 * to.x;
        const y = u ** 3 * from.y + 3 * u ** 2 * t * first.y + 3 * u * t ** 2 * second.y + t ** 3 * to.y;
        const dx = u ** 2 * (first.x - from.x) + 2 * u * t * (second.x - first.x) + t ** 2 * (to.x - second.x);
        const dy = u ** 2 * (first.y - from.y) + 2 * u * t * (second.y - first.y) + t ** 2 * (to.y - second.y);
        const length = Math.hypot(dx, dy);
        const taper = u + tip * t;
        const ripple = 1 + 0.07 * Math.sin(t * 19 + phase) + 0.04 * Math.sin(t * 53);

        return { x, y, nx: -dy / length, ny: dx / length, half: width * taper * ripple / 2 };
    });
}

function trace(samples, offset) {
    return samples.map((point, index) => {
        const shift = point.half * offset(index);
        const x = Math.round((point.x + shift * point.nx) * 10) / 10;
        const y = Math.round((point.y + shift * point.ny) * 10) / 10;
        return `${x} ${y}`;
    }).join(' L ');
}

function drawStem(group, samples, fill) {
    const reverse = [...samples].reverse();
    const silhouette = `M ${trace(samples, () => -1)} L ${trace(reverse, () => 1)} Z`;
    const sheen = trace(samples.slice(1, -1), (index) => -0.43 + 0.11 * Math.sin(index * 0.5));

    group.append(
        svg('path', { d: silhouette, fill, stroke: 'var(--surface-night)', 'stroke-opacity': 0.65, 'stroke-width': 2.3, 'stroke-linejoin': 'round', 'paint-order': 'stroke' }),
        svg('path', { d: `M ${sheen}`, fill: 'none', stroke: 'var(--text-color)', 'stroke-width': 0.85, 'stroke-linecap': 'round', opacity: 0.63 }),
    );
}

function defineLeaf(defs, id) {
    const leafPaint = svg('linearGradient', { id: `${id}-leaf-color`, x1: 0, y1: 0, x2: 1, y2: 1 });
    leafPaint.append(svg('stop', { 'stop-color': 'var(--accent)' }), svg('stop', { offset: 1, 'stop-color': 'var(--accent-secondary)' }));
    defs.append(leafPaint);

    const leaf = svg('g', { id: `${id}-leaf` });
    leaf.append(
        svg('path', {
            d: 'M 0 0 C 2 -5 7 -8 16 -7 C 12 -1 7 3 0 0 Z',
            fill: `url(#${id}-leaf-color)`, stroke: 'var(--surface-night)', 'stroke-width': 0.64,
        }),
        svg('path', { d: 'M 1 0 Q 7 -3 13 -5.7', fill: 'none', stroke: 'var(--surface-raised)', 'stroke-width': 0.63 }),
    );
    defs.append(leaf);
}

function drawTwig(point, direction, size, id) {
    const rotation = Math.atan2(-point.nx, point.ny) * 180 / Math.PI;
    const twig = svg('g', { transform: `translate(${point.x} ${point.y}) rotate(${rotation}) scale(${size} ${size * direction})` });
    const stem = 'M 0 0 C 10 -2 14 -12 23 -18';
    twig.append(
        svg('path', { d: stem, fill: 'none', stroke: 'var(--surface-night)', 'stroke-width': 2.5, 'stroke-opacity': 0.65, 'stroke-linecap': 'round' }),
        svg('path', { d: stem, fill: 'none', stroke: 'var(--accent-secondary)', 'stroke-width': 1.35, 'stroke-linecap': 'round' }),
        svg('use', { href: `#${id}-leaf`, transform: 'translate(12 -8) rotate(22) scale(0.9)' }),
        svg('use', { href: `#${id}-leaf`, transform: 'translate(23 -18) rotate(-55) scale(0.78)' }),
    );
    return twig;
}

function addReveal(artwork, defs, path, from, to, id) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || typeof artwork.animate !== 'function') return;

    const padding = 76;
    const mask = svg('mask', {
        id,
        maskUnits: 'userSpaceOnUse',
        x: Math.min(from.x, to.x) - padding,
        y: Math.min(from.y, to.y) - padding,
        width: Math.abs(to.x - from.x) + 2 * padding,
        height: Math.abs(to.y - from.y) + 2 * padding,
    });
    const sweep = svg('path', {
        d: path, fill: 'none', stroke: 'white', 'stroke-width': 125, pathLength: 1, 'stroke-dasharray': 1,
    });
    mask.append(sweep);
    defs.append(mask);
    artwork.setAttribute('mask', `url(#${id})`);

    const effect = sweep.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
        duration: 950,
        easing: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)',
        fill: 'both',
    });
    effect.finished.finally(() => {
        artwork.removeAttribute('mask');
        mask.remove();
    }).catch(() => {});
}

export function createTreeBranch({ fromX, fromY, toX, toY, depth, index, turn }) {
    const id = `tree-branch-${branchId++}`;
    const from = { x: fromX, y: fromY };
    const to = { x: toX, y: toY };
    // Bend the two outer branches away from their siblings at the fork.
    const side = turn || ((depth + index) % 2 === 0 ? 1 : -1);
    const curve = makeCurve(from, to, side * (turn ? 0.135 : 0.065));
    const { first, second } = curve;
    const path = `M ${fromX} ${fromY} C ${first.x} ${first.y} ${second.x} ${second.y} ${toX} ${toY}`;
    const width = Math.max(3, 6 - depth * 1.5);
    const samples = sampleCurve(curve, width, 0.32, index);
    const element = svg('g', { class: 'tree-branch', 'aria-hidden': 'true' });
    const defs = svg('defs');
    const artwork = svg('g');
    const gradient = svg('linearGradient', {
        id: `${id}-bark`, gradientUnits: 'userSpaceOnUse', x1: fromX, y1: fromY, x2: toX, y2: toY,
    });

    for (const [offset, color] of [[0, 'var(--accent-secondary)'], [1, 'var(--accent)']]) {
        gradient.append(svg('stop', { offset, 'stop-color': color }));
    }
    defs.append(gradient);
    defineLeaf(defs, id);
    element.append(defs, artwork);

    drawStem(artwork, samples, `url(#${id}-bark)`);
    const scale = 1 - Math.min(0.23, depth * 0.08);
    artwork.append(drawTwig(samples[9 + index % 2], side, scale, id));
    if (depth < 2) {
        artwork.append(drawTwig(samples[15 + (index + 1) % 2], -side, scale * 0.83, id));
    }
    addReveal(artwork, defs, path, from, to, `${id}-reveal`);
    return { element, path };
}
