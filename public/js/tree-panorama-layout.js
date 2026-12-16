// Longitude, latitude (degrees). The three subtrees occupy separate sectors
// on the dome. Keep the corridor over the pole clear for Racines → Émotions.
const positions = {
    racines: [0, 10],
    peur: [-37, 20],
    anxiete: [-85, 36],
    anticipation: [-110, 9],
    perfectionnisme: [-128, 49],
    phobies: [-70, 4],
    traumatismes: [-42, 57],
    bonheur: [38, 20],
    gratitude: [76, 6],
    'sens-de-vie': [91, 39],
    'lien-social': [42, 57],
    emotions: [170, 49],
    colere: [123, 12],
    tristesse: [164, 10],
    joie: [206, 13],
};

export function buildPanoramaTree(data, parent = null) {
    const [yaw, pitch] = positions[data.landscape].map(angle => angle * Math.PI / 180);
    const horizontal = Math.cos(pitch);
    const direction = [Math.sin(yaw) * horizontal, Math.sin(pitch), Math.cos(yaw) * horizontal];
    const node = { data, parent, yaw, pitch, direction };
    node.children = Object.values(data.children).map(child => buildPanoramaTree(child, node));
    return node;
}

// Bend a chord perpendicular to its plane, then project it back on the dome.
// This stays continuous across the longitude seam and near the zenith.
export function branchRoute(from, to) {
    const [x, y, z] = from.direction;
    const [u, v, w] = to.direction;
    const normal = [y * w - z * v, z * u - x * w, x * v - y * u];
    const angle = Math.atan2(Math.hypot(...normal), x * u + y * v + z * w);
    const steps = Math.max(1, Math.ceil(angle / (Math.PI / 90)));
    return Array.from({ length: steps + 1 }, (_, index) => {
        const t = index / steps;
        const bend = 0.2 * t * (1 - t);
        const point = from.direction.map((start, k) =>
            start * (1 - t) + to.direction[k] * t + normal[k] * bend
        );
        const length = Math.hypot(...point);
        const direction = point.map(value => value / length);
        return {
            direction,
            yaw: Math.atan2(direction[0], direction[2]),
            pitch: Math.asin(direction[1]),
        };
    });
}
