document.addEventListener('DOMContentLoaded', () => {
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('is-visible');
            } else {
                // Pour que l'animation se "défasse" quand on remonte
                entry.target.classList.remove('is-visible');
            }
        });
    }, { 
        threshold: 0.15,
        rootMargin: '-5% 0px -10% 0px' 
    });

    document.querySelectorAll('.method-card').forEach(card => observer.observe(card));
});