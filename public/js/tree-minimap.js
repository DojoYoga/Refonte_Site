const svgNamespace = 'http://www.w3.org/2000/svg';
const aspectRatio = 16 / 9;
const treePadding = 72;
const minimumWidth = 460;

const arrowDirections = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
};

export function createTreeMinimap({ onNavigate }) {
    const map = document.getElementById('tree-minimap');
    const viewportRect = map.querySelector('.tree-minimap-viewport');
    const branchPath = map.querySelector('.tree-minimap-branches');
    const markers = map.querySelector('.tree-minimap-nodes');
    let viewport;
    let bounds;
    let treeExtent;
    let returnNode;

    function fitMap() {
        const { minX, maxX, minY, maxY } = treeExtent;
        const width = Math.max(
            minimumWidth,
            maxX - minX + treePadding * 2,
            (maxY - minY + treePadding * 2) * aspectRatio,
            (viewport?.width || 0) + treePadding * 2,
            ((viewport?.height || 0) + treePadding * 2) * aspectRatio,
        );
        const height = width / aspectRatio;
        const x = (minX + maxX - width) / 2;
        const y = (minY + maxY - height) / 2;
        bounds = { x, y, width, height };
        map.setAttribute('viewBox', `${x} ${y} ${width} ${height}`);
    }

    function updateTree({ nodes, branches, activeNode }) {
        if (nodes.length === 0) return;

        returnNode = activeNode || nodes[0];
        const xs = nodes.map(({ x }) => x);
        const ys = nodes.map(({ y }) => y);
        treeExtent = {
            minX: Math.min(...xs), maxX: Math.max(...xs),
            minY: Math.min(...ys), maxY: Math.max(...ys),
        };
        fitMap();
        branchPath.setAttribute('d', branches.join(' '));
        markers.replaceChildren(...nodes.map((node) => {
            const circle = document.createElementNS(svgNamespace, 'circle');
            const selected = node === activeNode;
            circle.setAttribute('class', selected ? 'tree-minimap-node is-active' : 'tree-minimap-node');
            circle.setAttribute('cx', node.x);
            circle.setAttribute('cy', node.y);
            circle.setAttribute('r', selected ? '4.3%' : '3%');
            return circle;
        }));
    }

    function updateViewport(nextViewport) {
        const resized = viewport?.width !== nextViewport.width || viewport?.height !== nextViewport.height;
        viewport = nextViewport;
        if (resized && treeExtent) fitMap();

        const { x, y, width, height } = viewport;
        viewportRect.setAttribute('x', x);
        viewportRect.setAttribute('y', y);
        viewportRect.setAttribute('width', width);
        viewportRect.setAttribute('height', height);
    }

    function navigateFromPointer(event) {
        const screenTransform = map.getScreenCTM();
        if (!bounds || !screenTransform) return;

        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(screenTransform.inverse());
        const x = Math.max(bounds.x, Math.min(point.x, bounds.x + bounds.width));
        const y = Math.max(bounds.y, Math.min(point.y, bounds.y + bounds.height));
        onNavigate(x, y);
    }

    map.addEventListener('pointerdown', (event) => {
        if (!event.isPrimary || event.button !== 0) return;

        map.setPointerCapture(event.pointerId);
        navigateFromPointer(event);
    });

    map.addEventListener('pointermove', (event) => {
        if (map.hasPointerCapture(event.pointerId)) navigateFromPointer(event);
    });

    map.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && returnNode) {
            event.preventDefault();
            onNavigate(returnNode.x, returnNode.y);
            return;
        }

        const direction = arrowDirections[event.key];
        if (!direction || !viewport) return;

        event.preventDefault();
        const { x, y, width, height } = viewport;
        const step = Math.min(width, height) * 0.15;
        onNavigate(x + width / 2 + direction[0] * step, y + height / 2 + direction[1] * step);
    });

    return { updateTree, updateViewport };
}
