/**
 * DONNÉES DE L'ARBRE
 */
/**
 * DONNÉES DE L'ARBRE AVEC COULEURS THÉMATIQUES
 */
const treeData = {
    title: "Racines",
    text: "Tout part de vos fondations. Explorez les ramifications de votre paysage intérieur pour mieux comprendre vos mécanismes.",
    color: "#8a6c12", // Couleur de départ (crème)
    children: {
        "peur": {
            title: "La Peur",
            text: "La peur est une sentinelle. Elle cherche à nous protéger d'un danger, mais elle peut devenir envahissante quand elle s'attaque à des menaces imaginaires.",
            color: "#ff780a", // Teinte pêche douce
            children: {
                "anxiete": { 
                    title: "Anxiété", 
                    text: "Une peur diffuse tournée vers l'avenir. C'est l'esprit qui tente de contrôler l'incertain.", 
                    children: {
                        "anticipation": { 
                            title: "Anticipation", 
                            text: "Le scénario catastrophe que l'on crée avant l'événement.",
                            color: "#b10076", 
                            children: {} 
                        },
                        "perfectionnisme": { 
                            title: "Perfectionnisme", 
                            text: "La peur de l'échec déguisée en exigence.",
                            color: "#ce2a7c", 
                            children: {} 
                        }
                    } 
                },
                "phobie": { 
                    title: "Phobies", 
                    text: "Une peur intense et irrationnelle focalisée sur un objet ou une situation précise.", 
                    color: "#ff3b0a",
                    children: {} 
                },
                "trauma": { 
                    title: "Traumatismes", 
                    text: "Quand le passé reste bloqué dans le présent sous forme de peur vive.", 
                    color: "#422914",
                    children: {} 
                }
            }
        },
        "bonheur": {
            title: "Le Bonheur",
            text: "Le bonheur n'est pas une destination mais une compétence qui se cultive au quotidien.",
            color: "#190cce", // Teinte vert d'eau
            children: {
                "gratitude": { 
                    title: "Gratitude", 
                    text: "Reconnaître et apprécier ce qui est déjà là.", 
                    color: "#6457d4",
                    children: {} 
                },
                "sens": { title: "Sens de vie", 
                    text: "Trouver sa mission et ce qui nous fait vibrer.",
                    color: "#0a487a",
                    children: {} 
                },
                "lien": { 
                    title: "Lien Social", 
                    text: "La qualité de nos relations est le premier pilier du bien-être.",
                    color: "#9face6", 
                    children: {} 
                }
            }
        },
        "emotions": {
            title: "Émotions",
            text: "Chaque émotion est une boussole indiquant un besoin non satisfait.",
            color: "#6acf94", // Teinte bleu ciel
            children: {
                "colere": { 
                    title: "Colère", 
                    text: "La gardienne de nos limites. Elle signale une injustice.",
                    color: "#03c259", 
                    children: {} 
                },
                "tristesse": { 
                    title: "Tristesse", 
                    text: "Le temps nécessaire pour intégrer une perte.", 
                    color: "#42945b",
                    children: {} 
                },
                "joie": { 
                    title: "Joie", 
                    text: "L'énergie de la célébration et du partage.",
                    color: "#043120", 
                    children: {} 
                }
            }
        }
    }
};

let history = []; 
let isDragging = false;
let isFocusMode = false;
let startMouseX, startMouseY;
let currentTranslateX = 0;
let currentTranslateY = 0;

const currentX = 2500; 
const currentY = 2500;

/**
 * LOGIQUE DE CHEMIN (BREADCRUMB)
 */
function findPath(currentData, targetTitle, path = []) {
    if (currentData.title === targetTitle) return [...path, currentData];
    if (currentData.children) {
        for (let key in currentData.children) {
            const result = findPath(currentData.children[key], targetTitle, [...path, currentData]);
            if (result) return result;
        }
    }
    return null;
}

/**
 * NAVIGATION MANUELLE
 */
function initPanAndZoom() {
    const canvas = document.getElementById('tree-canvas');
    const container = document.getElementById('nodes-container');

    canvas.addEventListener('mousedown', (e) => {
        if (e.target.id === 'tree-canvas' || e.target.id === 'nodes-container' || e.target.tagName === 'svg' || e.target.tagName === 'path') {
            isDragging = true;
            const style = window.getComputedStyle(container);
            const matrix = new WebKitCSSMatrix(style.transform);
            startMouseX = e.clientX - matrix.m41;
            startMouseY = e.clientY - matrix.m42;
        }
    });

    window.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        currentTranslateX = e.clientX - startMouseX;
        currentTranslateY = e.clientY - startMouseY;
        container.style.transition = 'none';
        container.style.transform = `translate(${currentTranslateX}px, ${currentTranslateY}px)`;
    });

    window.addEventListener('mouseup', () => { isDragging = false; });
}

/**
 * VOYAGE VERS UN NOEUD
 */
/**
 * VOYAGE VERS UN NOEUD ET MISE À JOUR DE L'AMBIANCE
 */
function travelToNode(element, data) {
    const container = document.getElementById('nodes-container');
    const x = parseFloat(element.style.left);
    const y = parseFloat(element.style.top);
    
    // 1. MISE À JOUR DE LA COULEUR DE FOND (TRANSITION DOUCE)
    const activeColor = data.color || element.getAttribute('data-color') || "#fdfcf9";
    document.body.style.transition = "background-color 1.5s cubic-bezier(0.4, 0, 0.2, 1)";
    document.body.style.backgroundColor = activeColor;

    // 2. RESET VISUEL DES AUTRES NOEUDS
    document.querySelectorAll('.node').forEach(n => {
        n.classList.add('is-dimmed');
        n.classList.remove('is-focused');
        n.style.borderColor = "rgba(0,0,0,0.05)";
        n.style.background = "white"; // Reset fond si précédemment focus
        const desc = n.querySelector('.node-description');
        if (desc) desc.remove();
    });

    // 3. CENTRAGE DE LA VUE
    container.style.transition = 'transform 1.2s cubic-bezier(0.4, 0, 0.2, 1)';
    // En mode focus on centre au milieu, sinon on laisse la place à la sidebar (1/3 de l'écran)
    const offsetView = isFocusMode ? (window.innerWidth / 2) : (window.innerWidth / 3);
    currentTranslateX = offsetView - x;
    currentTranslateY = (window.innerHeight / 2) - y;
    container.style.transform = `translate(${currentTranslateX}px, ${currentTranslateY}px)`;

    // 4. AFFICHAGE DES INFORMATIONS (MODE FOCUS VS NORMAL)
    if (isFocusMode) {
        element.classList.remove('is-dimmed');
        element.classList.add('is-focused');
        
        // Applique un léger gradient basé sur la couleur du nœud pour le focus
        element.style.background = `linear-gradient(135deg, #2c2c2c 0%, ${activeColor} 400%)`;
        
        const desc = document.createElement('div');
        desc.className = 'node-description';
        desc.innerText = data.text;
        element.appendChild(desc);
    } else {
        element.classList.remove('is-dimmed');
        element.style.borderColor = activeColor; // Souligne le nœud actif par sa couleur
        
        // Mise à jour de la sidebar
        const titleEl = document.getElementById('info-title');
        const textEl = document.getElementById('info-text');
        if (titleEl) titleEl.innerText = data.title;
        if (textEl) textEl.innerText = data.text;
    }

    // 5. MISE À JOUR DU CHEMIN (BREADCRUMB)
    history = findPath(treeData, data.title);
    const breadcrumb = document.getElementById('breadcrumb');
    if (breadcrumb && history) {
        breadcrumb.innerText = history.map(h => h.title).join(' > ');
    }

    // 6. EXPANSION (DÉPLOIEMENT DES ENFANTS)
    if (!element.getAttribute('data-opened')) {
        if (data.children && Object.keys(data.children).length > 0) {
            const parentAngle = parseFloat(element.getAttribute('data-angle')) || 0;
            const parentRange = parseFloat(element.getAttribute('data-range')) || 2.5;
            
            // On attend un peu que le voyage commence pour faire apparaître les branches
            setTimeout(() => {
                renderTree(data, x, y, parentAngle, parentRange * 0.75);
            }, 500);
            
            element.setAttribute('data-opened', 'true');
        }
    }
}

/**
 * RENDU DES BRANCHES
 */
function renderTree(data, originX, originY, baseAngle = 0, spreadRange = 2.5) {
    const container = document.getElementById('nodes-container');
    let svg = document.getElementById('tree-svg');
    const keys = Object.keys(data.children);
    const count = keys.length;
    
    const branchColor = data.color || "#e0ddd5"; 

    keys.forEach((key, index) => {
        const child = data.children[key];
        if (!child.color) child.color = branchColor;

        // --- OPTIMISATION 1 : Calcul de l'angle ---
        // On réduit l'écart si on est déjà loin dans l'arbre pour éviter les retours en arrière
        let angle = (count === 1) 
            ? baseAngle 
            : (baseAngle - spreadRange / 2) + (index * (spreadRange / (count - 1)));

        // --- OPTIMISATION 2 : Distance dynamique ---
        // On augmente la distance si le nœud a lui-même beaucoup d'enfants pour libérer de l'espace
        const childCount = child.children ? Object.keys(child.children).length : 0;
        const distance = 450 + (childCount * 50); 

        const targetX = originX + Math.cos(angle) * distance;
        const targetY = originY + Math.sin(angle) * distance;

        // Rendu du chemin (Bezier Curve)
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        const cp1x = originX + (targetX - originX) * 0.5;
        path.setAttribute("d", `M ${originX} ${originY} C ${cp1x} ${originY}, ${cp1x} ${targetY}, ${targetX} ${targetY}`);
        path.setAttribute("class", "tree-line");
        
        path.style.stroke = branchColor; 
        path.style.filter = "brightness(0.75)"; 
        path.style.strokeWidth = "2px";
        
        svg.appendChild(path);

        // Création du nœud
        const node = document.createElement('div');
        node.className = 'node';
        node.innerText = child.title;
        node.style.left = `${targetX}px`;
        node.style.top = `${targetY}px`;
        
        // Indicateur visuel
        node.style.borderBottom = `4px solid ${child.color}`;
        
        node.setAttribute('data-angle', angle);
        // --- OPTIMISATION 3 : Réduction du range pour la génération suivante ---
        // On réduit le spreadRange de 20% à chaque niveau pour éviter les collisions latérales
        node.setAttribute('data-range', spreadRange * 0.8);
        node.setAttribute('data-color', child.color);

        node.addEventListener('click', (e) => {
            e.stopPropagation();
            travelToNode(node, child);
        });
        container.appendChild(node);
    });
}

/**
 * INIT
 */
document.addEventListener('DOMContentLoaded', () => {
    initPanAndZoom();
    
    const toggleBtn = document.getElementById('toggle-mode');
    const mainLayout = document.getElementById('main-layout');

    toggleBtn.addEventListener('click', () => {
        isFocusMode = !isFocusMode;
        toggleBtn.innerText = isFocusMode ? "✨ Mode Focus : ON" : "✨ Mode Focus : OFF";
        mainLayout.classList.toggle('mode-focus-active');
        
        // Recalibrage sur le noeud actuel
        if (history.length > 0) {
            const currentTitle = history[history.length - 1].title;
            const allNodes = document.querySelectorAll('.node');
            allNodes.forEach(n => {
                if(n.innerText.split('\n')[0] === currentTitle) n.click();
            });
        }
    });

    const container = document.getElementById('nodes-container');
    const startNode = document.createElement('div');
    startNode.className = 'node';
    startNode.innerText = treeData.title;
    startNode.style.left = `${currentX}px`;
    startNode.style.top = `${currentY}px`;
    startNode.setAttribute('data-angle', 0);
    startNode.setAttribute('data-range', Math.PI * 2);
    startNode.onclick = (e) => { e.stopPropagation(); travelToNode(startNode, treeData); };
    
    container.appendChild(startNode);
    travelToNode(startNode, treeData);
});