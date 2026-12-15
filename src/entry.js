if (document.documentElement.dataset.site === 'studio') {
    document.getElementById('app').append(document.getElementById('site-footer'));
    document.getElementById('company').remove();
    document.title = 'KreateIA Studio | Imagen, vídeo y música con IA';
    document.querySelector('meta[name="theme-color"]').content = '#050505';
    import('./main.js').catch(error => {
        console.error('Error al abrir KreateIA Studio', error);
        const retry = document.createElement('a');
        retry.href = location.href;
        retry.textContent = 'No se pudo cargar KreateIA Studio. Reintentar';
        document.getElementById('app').prepend(retry);
    });
} else {
    import('./company.js');
}
