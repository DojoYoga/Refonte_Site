/**
 * CONFIGURATION DE L'ARBRE DE DÉCISION
 * impact: influence sur le cardio (positif = accélération, négatif = ralentissement)
 */
const tree = {
    start: { 
        id: "start", 
        q: "Quelle est l'ambiance dominante lors de vos désaccords ?", 
        options: [
            { text: "Explosive : les tons montent vite", next: "cycle_attaque", impact: 4 }, 
            { text: "Silencieuse : on s'évite ou on boude", next: "cycle_retrait", impact: 1 }
        ] 
    },
    cycle_attaque: { 
        id: "cycle_attaque", 
        q: "Quand le ton monte, quel est le sentiment le plus fort ?", 
        options: [
            { text: "L'injustice : j'ai l'impression de tout porter", next: "besoin_reconnaissance", impact: 2 }, 
            { text: "L'impuissance : je ne me sens pas entendu(e)", next: "besoin_ecoute", impact: 1 }
        ] 
    },
    cycle_retrait: { 
        id: "cycle_retrait", 
        q: "Que craignez-vous le plus dans le conflit ?", 
        options: [
            { text: "Que la relation se brise définitivement", next: "peur_rupture", impact: 3 }, 
            { text: "De dire des mots qui dépassent ma pensée", next: "besoin_protection", impact: -2 }
        ] 
    },
    besoin_reconnaissance: { 
        id: "besoin_reconnaissance", 
        q: "Comment réagit votre partenaire à vos demandes ?", 
        options: [
            { text: "Il/Elle se sent critiqué(e) et se défend", next: "result_lutte", impact: 3 }, 
            { text: "Il/Elle minimise mes sentiments", next: "result_mepris", impact: 1 }
        ] 
    },
    besoin_ecoute: { 
        id: "besoin_ecoute", 
        q: "Avez-vous l'impression de répéter toujours la même chose ?", 
        options: [
            { text: "Oui, c'est un dialogue de sourds", next: "result_lutte", impact: 2 }, 
            { text: "Non, on finit par ne plus rien se dire", next: "result_lassitude", impact: -1 }
        ] 
    },
    peur_rupture: { 
        id: "peur_rupture", 
        q: "Face à cette peur, que faites-vous ?", 
        options: [
            { text: "Je m'adapte et j'étouffe mes besoins", next: "result_evitement", impact: -2 }, 
            { text: "Je cherche désespérément à obtenir une réaction", next: "result_lutte", impact: 3 }
        ] 
    },
    besoin_protection: { 
        id: "besoin_protection", 
        q: "Ce silence est-il devenu pesant ?", 
        options: [
            { text: "Oui, nous sommes comme des colocataires", next: "result_lassitude", impact: 1 }, 
            { text: "Non, c'est notre façon de maintenir la paix", next: "result_evitement", impact: -2 }
        ] 
    }
};

const results = {
    result_lutte: { title: "Cycle de Lutte pour le Pouvoir", text: "Votre dynamique est marquée par une défense réactive. Chaque échange devient un champ de bataille où personne ne veut perdre.", insight: "La CNV apprend à parler de ses besoins sans accuser l'autre, ce qui fait tomber les boucliers." },
    result_lassitude: { title: "L'Épuisement du Lien", text: "Le sentiment d'impuissance s'est installé. La distance s'agrandit pour éviter de souffrir davantage.", insight: "La thérapie permet de sortir de la résignation pour retrouver des petits pas de connexion concrets." },
    result_evitement: { title: "L'Évitement Protecteur", text: "Le calme règne, mais au prix de votre authenticité. Vous maintenez une paix fragile en sacrifiant votre expression.", insight: "Nous travaillerons à restaurer la sécurité pour que chacun puisse s'exprimer sans peur de la rupture." },
    result_mepris: { title: "Déséquilibre de Reconnaissance", text: "Un sentiment de minimisation altère la base du respect mutuel dans votre couple.", insight: "Restaurer l'empathie et la valeur de l'autre est la priorité pour reconstruire une base saine." }
};

const moodMessages = {
    1: "Apaisement profond",
    2: "Calme intérieur",
    3: "Équilibre fragile",
    4: "Tension naissante",
    5: "Rythme en hausse",
    6: "Vigilance activée",
    7: "Alerte émotionnelle",
    8: "Zone de turbulence",
    9: "Surcharge système",
    10: "Tempête imminente"
};

function getMoodMessage(val) {
    const level = Math.round(val);
    return moodMessages[level] || "Analyse en cours...";
}

// --- VARIABLES D'ÉTAT ---
let intensity = 2; // Échelle de 1 à 10
let currentNode = tree.start;

// --- MOTEUR DU CARDIO ---
let pulseAnimation = null;

function applyPulse(val) {
    const pulseLine = document.getElementById('pulse-line');
    const moodIndicator = document.getElementById('mood-indicator'); // Cible le nouveau texte
    if (!pulseLine) return;

    // 1. Initialisation unique de l'animation si elle n'existe pas
    if (!pulseAnimation) {
        pulseAnimation = pulseLine.animate([
            { strokeDashoffset: 800 },
            { strokeDashoffset: 0 }
        ], {
            duration: 4000, // Durée de base (sera modulée)
            iterations: Infinity,
            easing: 'linear'
        });
        pulseLine.style.strokeDasharray = "400";
    }

    // 2. Calcul du Playback Rate (la vitesse de lecture)
    // val de 1 à 10 -> playbackRate de 0.5 à 5.0
    let targetSpeed = val / 2; 
    
    // On change la vitesse de l'animation sans la redémarrer
    pulseAnimation.playbackRate = targetSpeed;

    // 3. Gestion de la couleur et du MESSAGE
    let color = "var(--pulse-calm)";
    if (val > 4) color = "var(--pulse-elevated)";
    if (val > 7) color = "var(--pulse-high)";
    
    pulseLine.style.stroke = color;

    // MISE À JOUR DU MESSAGE DYNAMIQUE
    if (moodIndicator) {
        moodIndicator.innerText = getMoodMessage(val);
        moodIndicator.style.color = color; // Le texte prend la couleur du cardio
    }
}

// --- NAVIGATION ---
function nextQuestion(optionIndex) {
    const selectedOption = currentNode.options[optionIndex];
    if (!selectedOption) return;

    // Mise à jour de l'intensité (spectre 1-10)
    intensity += selectedOption.impact;
    intensity = Math.max(1, Math.min(10, intensity));

    const nextStepId = selectedOption.next;

    if (results[nextStepId]) {
        showResult(results[nextStepId]);
    } else if (tree[nextStepId]) {
        currentNode = tree[nextStepId];
        updateUI();
    }
}

// --- AFFICHAGE ---
function updateUI() {
    const quizQuestion = document.getElementById('quiz-question');
    const btns = document.querySelectorAll('.quiz-btn');
    
    if (quizQuestion && btns.length >= 2) {
        quizQuestion.innerText = currentNode.q;
        btns[0].innerText = currentNode.options[0].text;
        btns[1].innerText = currentNode.options[1].text;
    }

    applyPulse(intensity);
}

function showResult(resultData) {
    // 1. Cache le quiz et affiche les résultats
    document.getElementById('quiz-step').style.display = 'none';
    document.getElementById('result-step').style.display = 'block';
    
    // 2. Remplit les textes
    document.getElementById('result-title').innerText = resultData.title;
    document.getElementById('result-text').innerText = resultData.text;
    document.getElementById('cnv-insight').innerText = resultData.insight;

    // 3. Affiche le bloc Calendly qui est déjà dans le HTML
    const calendlyBlock = document.getElementById('calendly-result');
    if (calendlyBlock) {
        calendlyBlock.style.display = 'block';
    }

    // 4. Logique de pulsation (ton code existant)
    if (window.calmInterval) clearInterval(window.calmInterval);
    window.calmInterval = setInterval(() => {
        if (intensity > 2) {
            intensity = parseFloat((intensity - 0.1).toFixed(2)); 
            applyPulse(intensity);
        } else {
            intensity = 2;
            applyPulse(2);
            clearInterval(window.calmInterval);
        }
    }, 50);
}

// --- RÉINITIALISATION ---
function resetQuiz() {
    currentNode = tree.start;
    intensity = 2;
    document.getElementById('result-step').style.display = 'none';
    document.getElementById('quiz-step').style.display = 'block';
    
    // On supprime l'agenda pour libérer de la mémoire et repartir à zéro
    const calendlyContainer = document.getElementById('calendly-area');
    if (calendlyContainer) calendlyContainer.innerHTML = '';

    applyPulse(2);
    updateUI();
}

// --- INJECTION CSS ANIMATION ---
const styleSheet = document.createElement('style');
styleSheet.innerHTML = `
@keyframes dash {
  from { stroke-dashoffset: 400; }
  to { stroke-dashoffset: 0; }
}`;
document.head.appendChild(styleSheet);

// --- LANCEMENT ---
updateUI();
