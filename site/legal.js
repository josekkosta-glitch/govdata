// Botón "Imprimir o guardar en PDF" de las páginas legales.
document.querySelectorAll('[data-imprimir]').forEach(b=>b.addEventListener('click',()=>print()));
