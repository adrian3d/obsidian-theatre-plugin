const box = document.createElement('div');
box.className = 'lightbox';
box.innerHTML = '<img alt="">';
document.body.append(box);
box.addEventListener('click', () => box.classList.remove('open'));
document.addEventListener('keydown', e => { if (e.key === 'Escape') box.classList.remove('open'); });

document.querySelectorAll('figure img').forEach(img => {
  img.addEventListener('click', () => {
    const big = box.querySelector('img');
    big.src = img.src;
    big.alt = img.alt;
    box.classList.add('open');
  });
});
